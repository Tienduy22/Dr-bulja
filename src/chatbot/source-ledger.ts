/** Public citation numbering comes from verified accepted claim provenance,
 * never from ephemeral Vectorize rank / retrieval chunk number.
 */
export type LedgerChunk={id:string;title:string;url:string;text:string};
export type LedgerClaim={text:string;sourceIds:string[]};
export type LedgerCitation={n:string;title:string;url:string};
export type LedgerResult={answer:string;sources:LedgerCitation[];valid:boolean;issues:string[]};
const sourceArtifact=/\bsource\s+s\d+\b/ig;
export function canonicalInternalUrl(raw:string):string|null{
 if(typeof raw!=='string'||!raw.startsWith('/')||raw.startsWith('//')||/[\\\x00-\x1f<>]/.test(raw))return null;
 // Only canonicalize the path / query syntax, never synthesize an external URL.
 try{const url=new URL(raw,'https://internal.invalid');if(url.origin!=='https://internal.invalid'||url.username||url.password)return null;
  if(!url.pathname.startsWith('/')||url.pathname.startsWith('//'))return null;
  return url.pathname.replace(/\/{2,}/g,'/')+url.search;
 }catch{return null;}
}
export function createSourceLedger(chunks:LedgerChunk[],claims:LedgerClaim[]):{
 citations:LedgerCitation[];claimMarkers:string[][];issues:string[];valid:boolean;
}{
 const byId=new Map(chunks.map(s=>[s.id,s]));const byUrl=new Map<string,LedgerCitation>();const markerRows:string[][]=[];const issues:string[]=[];
 for(let i=0;i<claims.length;i++){
  const markers:string[]=[];
  for(const id of claims[i].sourceIds){
   const s=byId.get(id);const url=s?canonicalInternalUrl(s.url):null;
   if(!s||!url){issues.push(`item_${i}:invalid_source_provenance`);continue;}
   let entry=byUrl.get(url);
   if(!entry){entry={n:String(byUrl.size+1),title:s.title,url};byUrl.set(url,entry);}
   const m=`[${entry.n}]`;if(!markers.includes(m))markers.push(m);
  }
  if(!markers.length)issues.push(`item_${i}:uncited_claim`);
  if(sourceArtifact.test(claims[i].text))issues.push(`item_${i}:internal_source_label`);
  sourceArtifact.lastIndex=0;
  markerRows.push(markers);
 }
 return {citations:[...byUrl.values()],claimMarkers:markerRows,issues,valid:!issues.length};
}
export function auditPublicCitations(answer:string,sources:LedgerCitation[]):string[]{
 const numbers=[...answer.matchAll(/\[(\d+)\]/g)].map(m=>m[1]);const supplied=sources.map(s=>s.n);
 const orphan=numbers.filter(n=>!supplied.includes(n));const unused=supplied.filter(n=>!numbers.includes(n));
 const dense=supplied.every((s,i)=>s===String(i+1));
 const urls=sources.map(s=>canonicalInternalUrl(s.url));
 const issues:string[]=[];
 if(orphan.length)issues.push('orphan_citation_marker');
 if(unused.length)issues.push('orphan_source');
 if(!dense||new Set(supplied).size!==supplied.length)issues.push('non_dense_citation_ids');
 if(urls.some(url=>!url)||new Set(urls).size!==urls.length)issues.push('invalid_or_duplicate_citation_url');
 if(/\bsource\s+s\d+\b/i.test(answer))issues.push('internal_source_label');
 if(/\[(?:s\d+|c\d+)\]/i.test(answer))issues.push('internal_citation_marker');
 return issues;
}
