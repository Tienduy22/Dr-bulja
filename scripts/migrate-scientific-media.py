#!/usr/bin/env python3
"""One-time WordPress figure migration into EmDash Media and live content_html.

NO runtime dependency on seed. This script is a migration tool, not a renderer.
Only updates the `src` attribute of qualifying <img> tags in live EmDash entries.
The original seed and published scientific prose are never rewritten locally.
All image downloads, migration state, audit files and edit payloads live OUTSIDE source.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMAGE_TAG = re.compile(r"<img\b[^>]*>", re.IGNORECASE | re.DOTALL)
SRC_ATTR = re.compile(r"(?<![\w:-])src\s*=\s*(?P<quote>['\"])(?P<url>.*?)(?P=quote)", re.I | re.S)
ALT_ATTR = re.compile(r"(?<![\w:-])alt\s*=\s*(['\"])(.*?)\1", re.I | re.S)
EXTENSIONS = {"image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp"}
ALLOWED_GOOGLE_HOSTS = ("drive.google.com", "drive.usercontent.google.com")


def drive_id(url: str) -> str | None:
    """Only migrate explicitly identifiable public Google Drive image URLs."""
    p = urllib.parse.urlparse(html.unescape(url))
    if p.scheme != "https" or p.hostname not in ALLOWED_GOOGLE_HOSTS:
        return None
    parts = urllib.parse.parse_qs(p.query)
    found = (parts.get("id") or [None])[0]
    if not found:
        m = re.search(r"/file/d/([a-zA-Z0-9_-]+)", p.path)
        found = m.group(1) if m else None
    return found if found and re.fullmatch(r"[a-zA-Z0-9_-]{12,150}", found) else None


def image_tags(source: str):
    for match in IMAGE_TAG.finditer(source):
        attr = SRC_ATTR.search(match.group())
        if attr:
            url = html.unescape(attr.group("url")).strip()
            yield match, attr, url


def inventory(seed_path: Path):
    seed = json.loads(seed_path.read_text(encoding="utf-8"))
    all_entries = []
    sources: dict[str, dict] = {}
    unrecognised = []
    for collection, entries in seed.get("content", {}).items():
        for item in entries:
            content = item.get("data", {}).get("content_html", "") or ""
            seen = []
            for match, _attr, url in image_tags(content):
                file_id = drive_id(url)
                if not file_id:
                    unrecognised.append({"collection": collection, "slug": item["slug"], "url": url})
                    continue
                seen.append(file_id)
                alt = ALT_ATTR.search(match.group())
                original_alt = html.unescape(alt.group(2)) if alt else ""
                if file_id not in sources:
                    sources[file_id] = {"id": file_id, "url": url, "alt": original_alt, "occurrences": 0}
                if not sources[file_id]["alt"] and original_alt:
                    sources[file_id]["alt"] = original_alt
                sources[file_id]["occurrences"] += 1
            if seen:
                all_entries.append({"collection": collection, "slug": item["slug"], "status": item.get("status"), "ids": seen})
    return {"seed_name": seed_path.name,
            "references": sum(len(x["ids"]) for x in all_entries),
            "unique_images": len(sources), "entries": all_entries,
            "sources": sources, "unrecognised": unrecognised}


def file_mime(path: Path) -> str | None:
    with path.open("rb") as f:
        header = f.read(16)
    if header.startswith(b"\xff\xd8\xff"): return "image/jpeg"
    if header.startswith(b"\x89PNG\r\n\x1a\n"): return "image/png"
    if header.startswith((b"GIF87a", b"GIF89a")): return "image/gif"
    if header.startswith(b"RIFF") and header[8:12] == b"WEBP": return "image/webp"
    return None


class SafeRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        p = urllib.parse.urlsplit(newurl)
        host = (p.hostname or "").lower()
        if p.scheme != "https" or not (host in ALLOWED_GOOGLE_HOSTS or host.endswith(".googleusercontent.com")):
            raise RuntimeError("Download redirect refused: non-Google HTTPS host")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download_image(file_id: str, source_url: str, images_dir: Path, max_bytes: int, timeout: int) -> tuple[Path | None, str | None]:
    for path in images_dir.glob(file_id + ".*"):
        mime = file_mime(path) if path.is_file() else None
        if mime and path.stat().st_size <= max_bytes and path.suffix == EXTENSIONS[mime]:
            return path, None
    opener = urllib.request.build_opener(SafeRedirects())
    candidates = [source_url, f"https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm=t"]
    last_error = "unknown download failure"
    for url in dict.fromkeys(candidates):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; DrBuljaMediaImport/1.0)"})
            with opener.open(request, timeout=timeout) as resp:
                data = resp.read(max_bytes + 1)
            if len(data) > max_bytes:
                raise ValueError("Image exceeds upload size limit")
            if len(data) < 30:
                raise ValueError("Response is too small to be an image")
            tmp = images_dir / (file_id + ".download")
            tmp.write_bytes(data)
            mime = file_mime(tmp)
            if not mime:
                tmp.unlink(missing_ok=True)
                raise ValueError("Response is not a supported image (possibly a Google Drive HTML login page)")
            output = images_dir / (file_id + EXTENSIONS[mime])
            tmp.replace(output)
            return output, None
        except (ValueError, OSError, urllib.error.URLError, RuntimeError) as exc:
            last_error = f"{type(exc).__name__}: {exc}"
    return None, last_error


def run_cli(emdash_command: list[str], url: str, args: list[str], *, timeout: int = 90) -> dict:
    cmd = emdash_command + args + ["--url", url, "--json"]
    try:
        result = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=True, encoding="utf-8", errors="replace", timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError(f"EmDash CLI unavailable: {exc}") from exc
    if result.returncode:
        detail = (result.stderr or result.stdout).strip()
        raise RuntimeError(f"EmDash CLI {args[:3]} failed (exit {result.returncode}): {detail[-700:]}")
    try:
        # EmDash CLI may log authentication notices to stderr; only stdout is JSON.
        value = json.loads(result.stdout.lstrip("\ufeff").strip())
        if isinstance(value, dict) and value.get("error"):
            raise RuntimeError(str(value["error"]))
        return value
    except json.JSONDecodeError as exc:
        # A successful exit with empty stdout is not proof that we authenticated or read CMS data.
        stderr = result.stderr.strip()
        raise RuntimeError(
            f"EmDash CLI returned no valid JSON for {' '.join(args[:3])}. "
            f"stdout={result.stdout[:240]!r}; stderr={stderr[-450:]!r}. "
            "Run the same command with --json manually and check your local EmDash CLI."
        ) from exc




def list_result(value: object, label: str) -> tuple[list[dict], str | None]:
    """Unwrap supported CLI listing envelopes; malformed output is NEVER an empty list."""
    if isinstance(value, list):
        return value, None
    if not isinstance(value, dict):
        raise RuntimeError(f"{label}: expected JSON object/array, got {type(value).__name__}")
    root = value
    for _ in range(3):
        if isinstance(root, dict) and isinstance(root.get("data"), list):
            return root["data"], root.get("nextCursor") or root.get("next_cursor")
        if isinstance(root, dict) and isinstance(root.get("data"), dict) and not any(k in root for k in ("items", "results", "entries", "media")):
            root = root["data"]
        else:
            break
    if isinstance(root, list):
        return root, None
    for key in ("items", "entries", "results", "media", "content"):
        data = root.get(key) if isinstance(root, dict) else None
        if isinstance(data, list):
            pagination = root.get("pagination") if isinstance(root.get("pagination"), dict) else {}
            cursor = root.get("nextCursor") or root.get("next_cursor") or pagination.get("nextCursor")
            return data, cursor
    raise RuntimeError(f"{label}: no list found (keys={list(root)[:15] if isinstance(root, dict) else 'not an object'}). Refusing to mutate CMS.")


def load_live_ids(cli: list[str], target: str, expected: list[dict]) -> dict[tuple[str, str], str]:
    """CLI content get accepts IDs, not slugs. Resolve all slugs before any upload."""
    lookup: dict[tuple[str, str], str] = {}
    for collection in sorted({x["collection"] for x in expected}):
        cursor: str | None = None
        seen_cursors: set[str] = set()
        while True:
            args = ["content", "list", collection, "--status", "published", "--limit", "100"]
            if cursor: args += ["--cursor", cursor]
            results, next_cursor = list_result(run_cli(cli, target, args), f"content list {collection}")
            for obj in results:
                if not isinstance(obj, dict): continue
                entry = obj.get("item") if isinstance(obj.get("item"), dict) else obj
                if isinstance(entry.get("data"), dict) and isinstance(entry["data"].get("item"), dict):
                    entry = entry["data"]["item"]
                id_ = entry.get("id")
                slug = entry.get("slug")
                if isinstance(id_, str) and isinstance(slug, str):
                    key = (collection, slug)
                    if key in lookup and lookup[key] != id_:
                        raise RuntimeError(f"Ambiguous content slug {collection}/{slug}; refusing migration")
                    lookup[key] = id_
            if not next_cursor: break
            if not isinstance(next_cursor, str) or next_cursor in seen_cursors:
                raise RuntimeError(f"Invalid/cyclic cursor while listing {collection}")
            seen_cursors.add(next_cursor)
            cursor = next_cursor
    missing = sorted({(x["collection"], x["slug"]) for x in expected} - set(lookup))
    if missing:
        raise RuntimeError(f"Published CMS entries not found in content list ({len(missing)} missing): {missing[:5]} (stopping before upload)")
    return lookup


def unwrap_item(obj: dict) -> dict:
    """Support CLI raw direct objects and REST-style data.item envelopes."""
    for _ in range(4):
        if not isinstance(obj, dict): break
        if "item" in obj and isinstance(obj["item"], dict): obj = obj["item"]
        elif "media" in obj and isinstance(obj["media"], dict): obj = obj["media"]
        elif "data" in obj and isinstance(obj["data"], dict) and not ("id" in obj or "slug" in obj or "_rev" in obj):
            obj = obj["data"]
        else: break
    return obj


def local_media_url(record: dict, target: str) -> str:
    value = record.get("url") or record.get("src")
    if not isinstance(value, str) or not value:
        raise ValueError("Media response has no URL; inspect media get via EmDash CLI")
    if value.startswith("http"):
        parsed = urllib.parse.urlsplit(value)
        if parsed.scheme != urllib.parse.urlsplit(target).scheme or parsed.netloc != urllib.parse.urlsplit(target).netloc:
            raise ValueError("Media URL points outside target origin; manual EmDash media resolver review required")
        value = parsed.path
    if not re.fullmatch(r"/_emdash/api/media/file/[a-zA-Z0-9_./%~-]+", value):
        raise ValueError(f"Unsupported EmDash Media path: {value[:160]}")
    return value


def image_mappings_from_live(source: str, uploaded: dict[str, dict]):
    replacements = 0
    missing = set()
    def replace_tag(match: re.Match[str]) -> str:
        nonlocal replacements
        original = match.group()
        src = SRC_ATTR.search(original)
        if not src: return original
        file_id = drive_id(src.group("url"))
        if not file_id: return original
        record = uploaded.get(file_id)
        if not record or not record.get("verified", True) or not record.get("media_url"):
            missing.add(file_id)
            return original
        replacement = html.escape(record["media_url"], quote=True)
        replacements += 1
        return original[:src.start("url")] + replacement + original[src.end("url"):]
    changed = IMAGE_TAG.sub(replace_tag, source)
    return changed, replacements, missing


def atomic_json(file: Path, data: dict):
    tmp = file.with_name(file.name + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(file)


def parse_args():
    p = argparse.ArgumentParser(description="Dr Bulja one-time inline figures → EmDash Media migration")
    p.add_argument("phase", choices=["inventory", "stage", "probe", "apply", "verify"])
    p.add_argument("--seed", type=Path, default=ROOT / "seed/seed.json")
    p.add_argument("--work-dir", type=Path, help="External folder for downloads, reports, backups and resumable state")
    p.add_argument("--url", help="Explicit live EmDash target URL for apply/verify")
    p.add_argument("--confirm-target", help="For apply: exact origin equal to --url (prevents accidental production edits)")
    p.add_argument("--max-size-mib", type=int, default=8)
    p.add_argument("--timeout", type=int, default=35)
    p.add_argument("--emdash-command", default=("pnpm.cmd exec emdash" if os.name == "nt" else "pnpm exec emdash"), help="Installed EmDash CLI; mockable for tests")
    p.add_argument("--limit", type=int, default=0, help="Process first N unique images only; staging/QA, not full release")
    return p.parse_args()


def main():
    args = parse_args()
    inv = inventory(args.seed.resolve())
    print(f"Source: {inv['references']} figure occurrences; {inv['unique_images']} unique Drive images; {len(inv['entries'])} entries; {len(inv['unrecognised'])} unsupported URLs.")
    if args.phase == "inventory":
        print("Distribution:", dict(Counter(e["collection"] for e in inv["entries"])))
        return 0 if not inv["unrecognised"] else 2
    if not args.work_dir:
        print("ERROR: --work-dir must be an external directory, separate from source", file=sys.stderr)
        return 2
    work = args.work_dir.expanduser().resolve()
    if work == ROOT or ROOT in work.parents:
        print("ERROR: work directory must NOT be inside the source repository", file=sys.stderr)
        return 2
    work.mkdir(parents=True, exist_ok=True)
    images = work / "downloaded-images"
    images.mkdir(exist_ok=True)
    atomic_json(work / "inventory.json", inv)
    if inv["unrecognised"]:
        print("ERROR: unrecognised source image URLs in manifest; review before applying", file=sys.stderr)
        return 2
    if not 1 <= args.max_size_mib <= 16:
        print("ERROR: supported --max-size-mib range is 1..16", file=sys.stderr)
        return 2
    state_file = work / "migration-state.json"
    state = json.loads(state_file.read_text(encoding="utf-8")) if state_file.exists() else {"target": None, "uploaded": {}, "errors": {}, "edited": {}}
    image_ids = sorted(inv["sources"])
    if args.limit: image_ids = image_ids[:args.limit]
    if args.phase in ("stage", "apply"):
        for num, file_id in enumerate(image_ids, 1):
            source = inv["sources"][file_id]
            path, error = download_image(file_id, source["url"], images, args.max_size_mib * 1024 * 1024, args.timeout)
            if error:
                state["errors"][file_id] = error
                print(f"[{num}/{len(image_ids)}] SOURCE FAILED {file_id}: {error}")
            else:
                state["errors"].pop(file_id, None)
                print(f"[{num}/{len(image_ids)}] image cached {file_id} ({path.stat().st_size} bytes)")
            atomic_json(state_file, state)
        if args.phase == "stage":
            failed = [i for i in image_ids if i in state["errors"]]
            print(f"Stage: {len(image_ids)-len(failed)}/{len(image_ids)} unique images ready; missing: {len(failed)}. Details in {state_file}")
            return 0 if not failed else 1
    if not args.url:
        print("ERROR: --url is required for live EmDash operations", file=sys.stderr)
        return 2
    target = args.url.rstrip("/")
    target_parts = urllib.parse.urlsplit(target)
    if target_parts.scheme not in ("http", "https") or not target_parts.hostname or target_parts.path or target_parts.query:
        print("ERROR: --url must be a bare origin", file=sys.stderr)
        return 2
    if target_parts.scheme == "http" and target_parts.hostname not in ("localhost", "127.0.0.1"):
        print("ERROR: remote EmDash target must use HTTPS", file=sys.stderr)
        return 2
    if args.phase == "apply" and args.confirm_target != target:
        print("ERROR: --confirm-target must exactly match --url before CMS changes", file=sys.stderr)
        return 2
    if state["target"] and state["target"] != target:
        print(f"ERROR: migration state belongs to {state['target']}; use a different work directory", file=sys.stderr)
        return 2
    state["target"] = target
    atomic_json(state_file, state)
    cli = args.emdash_command.split()
    try:
        # `whoami` on some CLI installs prints dev-bypass information but no JSON.
        # A REAL read-only CMS query is a stronger preflight than whoami's exit code.
        media_preview = run_cli(cli, target, ["media", "list", "--limit", "1"])
        list_result(media_preview, "media list preflight")
        live_ids = load_live_ids(cli, target, inv["entries"])
        # Read back an actual entry ID before creating any Media.
        sample_collection, sample_slug = next(iter(live_ids))
        sample = unwrap_item(run_cli(cli, target, ["content", "get", sample_collection, live_ids[(sample_collection, sample_slug)], "--raw"]))
        if not isinstance(sample, dict) or sample.get("id") != live_ids[(sample_collection, sample_slug)]:
            raise RuntimeError("Content get preflight did not return the requested entry ID")
        print(f"EmDash read-only preflight OK: {len(live_ids)} published entries resolved by ID")
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    if args.phase == "probe":
        print("PROBE PASS — no media uploaded or content modified")
        return 0
    if args.phase == "apply":
        for num, file_id in enumerate(image_ids, 1):
            path = next((p for p in images.glob(file_id + ".*") if p.is_file() and file_mime(p)), None)
            if not path: continue
            record = state["uploaded"].get(file_id)
            if record:
                if record.get("sha256") != hashlib.sha256(path.read_bytes()).hexdigest():
                    record["verified"] = False
                    state["errors"][file_id] = "Downloaded source bytes differ from uploaded checksum; manual scientific source review required"
                    atomic_json(state_file, state)
                    continue
                try:
                    result = unwrap_item(run_cli(cli, target, ["media", "get", record["media_id"]]))
                    record["media_url"] = local_media_url(result, target)
                    record["verified"] = True
                    state["errors"].pop(file_id, None)
                    atomic_json(state_file, state)
                    print(f"[{num}/{len(image_ids)}] existing EmDash Media {file_id}")
                    continue
                except Exception as exc:
                    # Do not automatically create duplicate Media on ambiguous failed read.
                    record["verified"] = False
                    state["errors"][file_id] = f"Media revalidation failed: {exc}"
                    atomic_json(state_file, state)
                    continue
            try:
                out = unwrap_item(run_cli(cli, target, ["media", "upload", str(path), "--alt", inv["sources"][file_id]["alt"][:220]], timeout=150))
                media_id = out.get("id")
                if not isinstance(media_id, str) or not media_id:
                    raise ValueError("Upload returned no media ID; cannot safely resume")
                # Never invent URL from an ID; get real URL from EmDash itself.
                state["uploaded"][file_id] = {"media_id": media_id, "media_url": None, "verified": False, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "filename": path.name}
                atomic_json(state_file, state)  # prevent duplicate uploads if URL lookup fails
                url = local_media_url(out, target) if out.get("url") or out.get("src") else local_media_url(unwrap_item(run_cli(cli, target, ["media", "get", media_id])), target)
                state["uploaded"][file_id].update(media_url=url, verified=True)
                state["errors"].pop(file_id, None)
                atomic_json(state_file, state)
                print(f"[{num}/{len(image_ids)}] uploaded {file_id} → {media_id}")
            except Exception as exc:
                state["errors"][file_id] = f"Upload failed: {exc}"
                atomic_json(state_file, state)
                print(f"[{num}/{len(image_ids)}] UPLOAD FAILED {file_id}: {exc}")
    report = {"target": target, "source_count": inv["references"], "entries": [], "status": "INCOMPLETE"}
    for item in inv["entries"]:
        col, slug = item["collection"], item["slug"]
        result = {"collection": col, "slug": slug, "expected_figures": len(item["ids"])}
        report["entries"].append(result)
        if args.limit and not set(item["ids"]).issubset(set(image_ids)):
            result["status"] = "SKIPPED_LIMIT"; continue
        try:
            read_args = ["content", "get", col, live_ids[(col, slug)], "--raw"]
            entry = unwrap_item(run_cli(cli, target, read_args))
            if args.phase == "apply":
                if entry.get("status") != "published":
                    raise ValueError("Entry is not published; no automatic publication of private/draft entries")
                if entry.get("hasDraft") or entry.get("has_draft"):
                    raise ValueError("Entry has an unpublished draft; refusing to overwrite")
            if entry.get("id") != live_ids[(col, slug)]:
                raise ValueError("CMS returned a different content ID than the published listing")
            if entry.get("slug") not in (None, slug):
                raise ValueError("CMS slug did not match seeded entry; refusing wrong content update")
            data = entry.get("data", {})
            old = data.get("content_html", "")
            if not isinstance(old, str): raise ValueError("CMS content_html is missing / not a string")
            before = [src for _, _, src in image_tags(old)]
            revised, replacements, missing = image_mappings_from_live(old, state["uploaded"])
            result["live_figures_before"] = len(before)
            result["replacements"] = replacements
            result["missing_media"] = sorted(missing)
            if missing:
                result["status"] = "BLOCKED_MISSING_MEDIA"; continue
            if args.phase == "verify":
                third_party = [src for src in before if drive_id(src)]
                result["remaining_external"] = len(third_party)
                result["status"] = "PASS" if not third_party and len(before) >= result["expected_figures"] else "INCOMPLETE"
                continue
            if not replacements:
                migrated = not any(drive_id(s) for s in before) and len(before) >= result["expected_figures"]
                result["status"] = "ALREADY_MIGRATED" if migrated else "NO_REPLACEMENTS"
                continue
            if not isinstance(entry.get("id"), str) or not isinstance(entry.get("_rev"), str):
                raise ValueError("CMS entry has no ID/_rev; update requires optimistic locking")
            # All source figures in this live entry must have a mapped media URL.
            if any(drive_id(s) for _, _, s in image_tags(revised)):
                raise ValueError("Unexpected residual external figures after replacement")
            if not old:
                raise ValueError("Blank content not permitted")
            payload_file = work / (f"update-{col}-{hashlib.sha256(slug.encode()).hexdigest()[:10]}.json")
            backup_file = work / (f"backup-{col}-{hashlib.sha256(slug.encode()).hexdigest()[:10]}.json")
            if not backup_file.exists():
                atomic_json(backup_file, {"collection": col, "slug": slug, "id": entry["id"], "rev": entry["_rev"], "content_html": old})
            atomic_json(payload_file, {"content_html": revised})
            # Content get/update with _rev guarantees editor changes don't get silently overwritten.
            run_cli(cli, target, ["content", "update", col, entry["id"], "--rev", entry["_rev"], "--file", str(payload_file)], timeout=150)
            reloaded = unwrap_item(run_cli(cli, target, read_args))
            if reloaded.get("data", {}).get("content_html") != revised:
                raise RuntimeError("Read-back mismatch; inspect published vs draft status")
            state["edited"][f"{col}/{slug}"] = {"replacements": replacements, "sha256_after": hashlib.sha256(revised.encode()).hexdigest()}
            atomic_json(state_file, state)
            result["status"] = "PASS"
            print(f"UPDATED {col}/{slug}: {replacements} figures")
        except Exception as exc:
            result["status"] = "FAILED"
            result["reason"] = str(exc)
            print(f"ENTRY FAILED {col}/{slug}: {exc}")
        finally:
            atomic_json(work / ("verify-report.json" if args.phase == "verify" else "apply-report.json"), report)
    counts = Counter(item["status"] for item in report["entries"])
    success_count = sum(item.get("replacements", 0) if item["status"] == "PASS" and args.phase == "apply" else item["expected_figures"] if item["status"] in ("ALREADY_MIGRATED", "PASS") else 0 for item in report["entries"])
    unresolved = sum(item["expected_figures"] for item in report["entries"] if item["status"] not in ("PASS", "ALREADY_MIGRATED"))
    report["status"] = "PASS" if not unresolved and not args.limit else "INCOMPLETE"
    atomic_json(work / ("verify-report.json" if args.phase == "verify" else "apply-report.json"), report)
    print(f"CMS {args.phase}: status={report['status']}; entries={dict(counts)}; unresolved figure occurrences={unresolved}")
    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
