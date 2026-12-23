# Upload previously downloaded Dr Bulja PDF/DOCX files into EmDash staging Media.
# Requires: run inside Dr Bulja project root with `pnpm exec emdash` available.
# Does NOT edit Posts, publish content, delete media, or deploy the website.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)] [string] $ZipPath,
  [string] $ProjectDir = (Get-Location).Path,
  [string] $TargetUrl = 'https://drbulja-v2-staging.tienduy.workers.dev',
  [switch] $DryRun,
  [ValidateRange(0,1000)] [int] $MaxFiles = 0
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# Never accidentally upload to production when using the script unmodified.
if ($TargetUrl.TrimEnd('/') -ne 'https://drbulja-v2-staging.tienduy.workers.dev') {
  throw 'Safety check: only the Dr Bulja staging URL is allowed.'
}
$ZipPath = (Resolve-Path -LiteralPath $ZipPath).Path
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
if (!(Test-Path (Join-Path $ProjectDir 'package.json'))) { throw 'ProjectDir is not an Astro/EmDash project root (package.json missing).' }
if (!(Get-Command pnpm -ErrorAction SilentlyContinue)) { throw 'pnpm not found. Open PowerShell with Node.js and pnpm available.' }

$work = Join-Path ([IO.Path]::GetTempPath()) ('drbulja-docs-' + [Guid]::NewGuid().ToString('N'))
$staging = Join-Path $work 'extracted'
New-Item -ItemType Directory -Path $staging -Force | Out-Null
$results = [Collections.Generic.List[object]]::new()
# Do not merge stderr into PowerShell's error stream. On Windows PowerShell 5.1,
# $ErrorActionPreference='Stop' can treat native CLI progress as terminating errors.
function Invoke-EmdashCli {
  [CmdletBinding()]
  param([Parameter(Mandatory=$true)][string[]] $CliArgs)
  $stderrFile = Join-Path $work ('emdash-stderr-' + [Guid]::NewGuid().ToString('N') + '.txt')
  $prevPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $lines = @(& pnpm exec emdash @CliArgs 2> $stderrFile)
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prevPreference
  }
  $stdout = ($lines | Out-String).Trim()
  $stderr = if (Test-Path -LiteralPath $stderrFile) {
    Get-Content -LiteralPath $stderrFile -Raw -ErrorAction SilentlyContinue
  } else { '' }
  if ($code -ne 0) {
    throw ("EmDash exited with code $code.`nSTDERR: $stderr`nSTDOUT: $stdout")
  }
  if ([string]::IsNullOrWhiteSpace($stdout)) {
    throw ("EmDash returned empty JSON output.`nSTDERR: $stderr")
  }
  try { $json = $stdout | ConvertFrom-Json -ErrorAction Stop }
  catch { throw ("EmDash returned non-JSON stdout: $stdout`nSTDERR: $stderr") }
  return [PSCustomObject]@{ Json=$json; Stdout=$stdout; Stderr=$stderr; ExitCode=$code }
}

try {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [IO.Compression.ZipFile]::OpenRead($ZipPath)
  try {
    foreach ($entry in $zip.Entries) {
      if ([string]::IsNullOrWhiteSpace($entry.Name)) { continue }
      $name = $entry.Name
      $ext = [IO.Path]::GetExtension($name).ToLowerInvariant()
      if ($ext -notin @('.pdf','.docx')) { continue }
      $safeName = [regex]::Replace($name,'[^\p{L}\p{N}._ -]','_')
      $dest = Join-Path $staging $safeName
      $inputStream = $entry.Open()
      try {
        $outputStream = [IO.File]::Create($dest)
        try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose() }
      } finally { $inputStream.Dispose() }
      $bytes = [IO.File]::ReadAllBytes($dest)
      $valid = if ($ext -eq '.pdf') { $bytes.Length -ge 5 -and [Text.Encoding]::ASCII.GetString($bytes,0,5) -eq '%PDF-' } else { $bytes.Length -ge 4 -and $bytes[0] -eq 0x50 -and $bytes[1] -eq 0x4b }
      if (!$valid) { throw "Invalid file signature: $name" }
      $hash = (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash.ToLowerInvariant()
      $wpid = if ($name -match '-wp(\d+)-') { $Matches[1] } elseif ($name -like '*Multi*layered*PCB*') { '103' } else { '' }
      $results.Add([PSCustomObject]@{ WP_ID=$wpid; Filename=$name; Path=$dest; Bytes=$bytes.Length; SHA256=$hash; Status='PENDING'; Media_ID=''; Error='' })
    }
  } finally { $zip.Dispose() }
  if ($results.Count -ne 22) { Write-Warning "Expected 22 documents; found $($results.Count). Inspect ZIP contents." }
  $reportDir = Split-Path -Parent $ZipPath
  $report = Join-Path $reportDir 'drbulja-upload-staging-results.csv'
  $seen = @{}
  Push-Location $ProjectDir
  try {
    if (!$DryRun) {
      Write-Host ('Authentication preflight: ' + $TargetUrl)
      try {
        $who = Invoke-EmdashCli -CliArgs @('whoami','--url',$TargetUrl,'--json')
        $identity = if ($who.Json.email) { $who.Json.email } else { '(authenticated identity)' }
        Write-Host ('Authenticated: ' + $identity)
      } catch {
        Write-Warning ('EmDash authentication failed: ' + $_.Exception.Message)
        Write-Host 'Use: pnpm exec emdash login --url https://drbulja-v2-staging.tienduy.workers.dev'
        throw
      }
    }
    for ($i=0; $i -lt $results.Count; $i++) {
      if ($MaxFiles -gt 0 -and $i -ge $MaxFiles) { break }

      $r = $results[$i]
      if ($seen.ContainsKey($r.SHA256)) {
        $r.Status = 'DUPLICATE'
        $r.Media_ID = $seen[$r.SHA256]
        Write-Host "[$($i+1)/$($results.Count)] Duplicate SHA256: $($r.Filename)"
      } elseif ($DryRun) {
        $r.Status = 'DRY_RUN'
        Write-Host "[$($i+1)/$($results.Count)] Will upload: $($r.Filename)"
      } else {
        Write-Host "[$($i+1)/$($results.Count)] Upload: $($r.Filename)"
        try {
          $upload = Invoke-EmdashCli -CliArgs @('media','upload',$r.Path,'--url',$TargetUrl,'--json')
          $raw = $upload.Stdout
          $payload = $upload.Json
          $obj = $payload
          for($j=0; $j -lt 4; $j++) {
            $next = $null
            foreach($key in @('data','item','media')) {
              $prop = $obj.PSObject.Properties[$key]
              if($null -ne $prop -and $null -ne $prop.Value) { $next = $prop.Value; break }
            }
            if($null -eq $next) { break }
            $obj = $next
          }
          $id = ''
          foreach($key in @('id','mediaId')) {
            $prop = $obj.PSObject.Properties[$key]
            if($null -ne $prop -and ![string]::IsNullOrWhiteSpace([string]$prop.Value)) {
              $id = [string]$prop.Value
              break
            }
          }
          if (!$id) { throw "Upload response did not contain Media ID: $raw" }
          $verify = Invoke-EmdashCli -CliArgs @('media','get',$id,'--url',$TargetUrl,'--json')
          if (!$verify.Json) { throw "Media get returned empty data for $id" }
          $r.Media_ID = [string]$id
          $r.Status = 'UPLOADED'
          $seen[$r.SHA256] = [string]$id
        } catch {
          $r.Status = 'FAILED'
          $r.Error = [string]$_.Exception.Message
          $summary = (($r.Error -split '\r?\n') | Where-Object { $_ -and $_ -notmatch '^pnpm\s*:' } | Select-Object -First 4) -join ' | '
          Write-Warning "FAILED: $($r.Filename): $summary"
          Write-Host ('Full error saved in: ' + $report)
        }
      }
      $results | Select-Object WP_ID,Filename,Bytes,SHA256,Status,Media_ID,Error | Export-Csv -Path $report -NoTypeInformation -Encoding UTF8
    }
  } finally { Pop-Location }
  $results | Group-Object Status | ForEach-Object { Write-Host "$($_.Name): $($_.Count)" }
  Write-Host "REPORT: $report"
  if ($results.Where({$_.Status -eq 'FAILED'}).Count -gt 0) { exit 1 }
} finally {
  if(Test-Path $work) { Remove-Item $work -Recurse -Force }
}
