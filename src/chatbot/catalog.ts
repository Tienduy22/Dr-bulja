import {safeUrl} from './shared.ts';
export const ARCHIVES=[['researches','Researches'],['patents','Patents'],['tutorials','Tutorials'],['workshops','Workshops'],['solutions','Solutions'],['products','Products'],['services','Services'],['contact','Contact'],['about','About']];
export function contentPath(collection:string,slug:string){if(collection==='posts')return `/${slug}/`;if(collection==='pages')return slug==='home'?'/':`/${slug}/`;return `/${collection}/${slug}/`}
export function catalogFromEntries(entries:any[]){return [...entries.filter(e=>e.collection==='products'||e.collection==='services'||e.collection==='pages').map(e=>({id:`${e.collection}:${e.entry_id}`,kind:e.collection,title:e.title,url:safeUrl(contentPath(e.collection,e.slug)),summary:e.text.slice(0,300)})),...ARCHIVES.map(([slug,title])=>({id:`archive:${slug}`,kind:'archive',title,url:`/${slug}/`,summary:`Browse ${title.toLowerCase()} on Dr Bulja.`}))]}

// Catalog citations must be selected for an identifiable user intent or a
// sufficiently distinctive named item. Generic words ("price", "research",
// "Dr Bulja") must NEVER unlock an unrelated catalog entry.
const STOP=new Set('what which who where when why how does do did can could would should is are the a an for of on in at to from about with and or this that these those my your you our we i it please tell explain describe details information available provide provides publish published dr bulja website site article page current today tomorrow price prices cost costed design operating principle working mechanism'.split(' '));
export function keywords(text:string):string[]{
 return [...new Set(text.toLowerCase().replace(/[-–—]/g,' ').match(/[a-z0-9]+/g)?.filter(w=>w.length>=2&&!STOP.has(w))||[])];
}
export function catalogIntent(question:string):'products'|'services'|'researches'|'patents'|'tutorials'|'workshops'|'solutions'|'contact'|'about'|null{
 const q=question.toLowerCase();
 if(/\b(contact|email address|reach (you|dr bulja)|get in touch)\b/.test(q) && !/\b(contact (our|the) support)\b/.test(q))return 'contact';
 if(/\b(about (dr bulja|the (company|website|author))|who is dr bulja|who are you)\b/.test(q))return 'about';
 // A list/offer/browse intent is necessary for listing all catalog items.
 const list= /\b(list|show|browse|catalog|catalogue|offer|offers|provide|provides|available|sell|types of|what (?:are|kind of|kinds of|research|products|services|patents|tutorials|workshops|solutions))\b/.test(q);
 if(!list)return null;
 if(/\b(products?|devices?|equipment)\b/.test(q))return 'products';
 if(/\b(services?)\b/.test(q))return 'services';
 if(/\b(patents?)\b/.test(q))return 'patents';
 if(/\b(tutorials?)\b/.test(q))return 'tutorials';
 if(/\b(workshops?)\b/.test(q))return 'workshops';
 if(/\b(solutions?)\b/.test(q))return 'solutions';
 if(/\b(research|researches|papers|publications)\b/.test(q))return 'researches';
 return null;
}
export function isDetailedQuestion(question:string):boolean{
 return /\b(explain|how does|how do|why does|operating principle|working principle|design and|deriv|calculate|mechanism|implementation|methodology|simulation|measurement|performance|what causes|how is|technical specification|substrate|resonator|configuration|dielectric properties|what (?:substrate|materials?|configuration|dimensions?|parameters?|construction))\b/i.test(question);
}
export function selectCatalog(question:string,rows:any[],limit=20){
 const intent=catalogIntent(question);const qWords=keywords(question);
 const scored=rows.map(c=>{
   const title=String(c.title||'');const titleWords=keywords(title);
   const overlap=titleWords.filter(w=>qWords.includes(w));
   const exactPhrase=title.length>=8&&question.toLowerCase().replace(/[-–—]/g,' ').includes(title.toLowerCase().replace(/[-–—]/g,' '));
   const isArchive=String(c.id||'').startsWith('archive:');
   const archiveName=String(c.id||'').slice(8);
   const belongs=intent==='products'?c.kind==='products'||archiveName==='products':intent==='services'?c.kind==='services'||archiveName==='services':intent==='contact'?archiveName==='contact'||(/contact/i.test(title)&&c.kind==='pages'):intent==='about'?archiveName==='about'||(/about/i.test(title)&&c.kind==='pages'):archiveName===intent;
   // Specific title match needs multiple distinctive words. Single, common
   // matches like "filter" or "price" cannot authorize generation.
   const named=exactPhrase||(overlap.length>=2&&(overlap.length/titleWords.length>=0.45 || overlap.length>=3));
   const eligible=belongs||(!isArchive&&named);
   return {item:c,eligible,score:(belongs?100:0)+(named?30:0)+overlap.length};
 }).filter(x=>x.eligible).sort((a,b)=>b.score-a.score||String(a.item.title).localeCompare(String(b.item.title)));
 // Detailed scientific questions require supporting chunks, not only a short
 // catalog description. Caller enforces this when there are no chunks.
 return scored.slice(0,limit).map(x=>x.item);
}
