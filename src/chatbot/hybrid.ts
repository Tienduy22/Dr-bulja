import {keywords} from './catalog.ts';

/** Deterministic lexical evidence: no query-specific golden case or source URL. */
const NORMALIZE:Record<string,string>={
  antennas:'antenna', filters:'filter', filtering:'filter', resonators:'resonator',
  couplers:'coupler', coupling:'coupler', shifters:'shifter', shifting:'shifter',
  ceramics:'ceramic', dielectric:'dielectric', printed:'pcb', boards:'pcb',
  microstrips:'microstrip', cavities:'cavity', cavity:'cavity', lenses:'lens',
  reflections:'reflection', reflect:'reflection', reflecting:'reflection',
  arrays:'array', dividers:'divider', splitters:'divider', splitter:'divider',
  networks:'network', tunability:'tunable', tunable:'tunable', tuning:'tunable',
  electrochromic:'electrochromic', electro:'electrochromic',
  beamforming:'beamform', steering:'beamform', steer:'beamform',
  characterization:'characterize', characterised:'characterize', characterized:'characterize',
  thickness:'profile', thinness:'profile', compact:'volume', miniaturization:'volume',
  size:'volume', sizes:'volume', beam:'beamform', beams:'beamform',
  reduced:'reduce', reducing:'reduce', reduction:'reduce',
  circuits:'circuit', circuitry:'circuit',
  temperatures:'temperature', thermal:'temperature', waveguides:'waveguide',
  siw:'siw', multilayer:'multilayer', layers:'layer', multilayered:'multilayer',
};
const LOW_INFO=new Set('rf microwave band pass high frequency basic novel surface near described published work design designing construction considerations approach approaches method methods structure using used use based frequency filter antenna'.split(' '));
function term(w:string){return NORMALIZE[w]??w.replace(/(?:ing|ed|s)$/,'');}
export function terms(text:string){const normalized=text.replace(/multi[ -]layer(?:ed)?/gi,'multilayer');return [...new Set(keywords(normalized).map(term).filter(w=>w.length>=2))];}
/** Strong lexical matches need several distinctive shared tokens; names alone do not permit a score bypass. */
export function titleAffinity(query:string,title:string){
 const q=new Set(terms(query)),titleTerms=terms(title);
 const unique=titleTerms.filter(w=>!LOW_INFO.has(w));
 const common=unique.filter(w=>q.has(w));
 const numbers=titleTerms.filter(w=>/^\d+(?:\.\d+)?$/.test(w));
 if(numbers.length&&numbers.some(w=>!q.has(w)))return 0;
 const coverage=common.length/Math.max(unique.length,1);
 // Long technical publication titles contain many qualifiers, so a natural
 // question may share three or more distinctive terms but cover less than half
 // the title. Keep the requirement for independent vector corroboration.
 // Multiple independent technical title terms are stronger corroboration than
 // a generic category match. Require >=3 distinct terms; vector evidence
 // remains mandatory before this title signal can admit a source.
 const countStrength=common.length>=3?Math.min(.90,.53+.12*(common.length-2)):0;
 return common.length>=2 ? Math.min(1,Math.max(coverage*(0.7+0.12*Math.min(common.length,3)),countStrength)) : 0;
}
/** Fraction of the question's distinctive vocabulary that a document title explains.
 * This is intentionally different from titleAffinity (title coverage): a very
 * generic title can cover 100% of its own words but only two words of a highly
 * specific technical question. Used for ranking, never for standalone admission.
 */
const QUESTION_FILLER=new Set('between tradeoff tradeoffs architecture architectures around near over under consider consideration considerations requested described describe published question asks what why how does did way study paper article performance about used using operate operating design designing'.split(' '));
export function queryTitleSpecificity(query:string,title:string){
 const q=[...new Set(terms(query).filter(t=>!LOW_INFO.has(t)&&!QUESTION_FILLER.has(t)))];
 const titleSet=new Set(terms(title).filter(t=>!LOW_INFO.has(t)));
 const common=q.filter(t=>titleSet.has(t));
 return Math.min(1,common.length/Math.max(3,Math.min(7,q.length)));
}
/** Lexical ranking of ACTIVE chunks from an independently vector-corroborated
 * published document. Not used to promote an otherwise unverified document. */
export function passageRelevance(question:string,text:string,heading=''){
 const q=new Set(terms(question).filter(t=>!LOW_INFO.has(t)&&!QUESTION_FILLER.has(t)));
 const snippet=new Set(terms(`${heading} ${text}`));
 const shared=[...q].filter(t=>snippet.has(t)).length;
 const joined=`${heading} ${text}`;
 const qNums=[...new Set((question.match(/\b\d+(?:[.,]\d+)?\b/g)||[]).map(v=>v.replace(',','.')))];
 const numericMatches=qNums.filter(n=>new RegExp(`(^|[^\\d])${n.replace('.','\\.')}($|[^\\d])`).test(joined)).length;
 let intent=0;
 if(/\b(?:tradeoffs?|compar(?:e|ison)|versus|\bvs\b)\b/i.test(question)){
  if(/\b(?:measur(?:ed|ement)|result|phase shift|FoM|figure.of.merit|insertion loss)\b/i.test(joined))intent+=2;
  if(/\b(?:parallel|series|both|whereas|compared)\b/i.test(joined))intent+=1;
 }
 if(/\b(?:evaluat(?:e|ion)|perform(?:ance)?|test(?:ed|ing)?|experiment|characteriz)\b/i.test(question)&&
    /\b(?:measur(?:ed|ement|ements)|simulat(?:ed|ion)|test(?:ed|ing)|experiment|result|validation)\b/i.test(joined))intent+=2;
 if(/\b(?:construction|implement(?:ed|ation)?|substrate|configuration|parameters?|dimensions?|specifications?)\b/i.test(question)&&
    /\b(?:conductor|multilayer|substrate|permittivity|thickness|configuration|construction|dimension|SIW|via|loss tangent|conductivity)\b/i.test(joined))intent+=2;
 // Reward nontrivial technical explanation and exact numeric anchors; devalue
 // navigation/empty/table-caption chunks without making prose mandatory.
 const depth=/\b(?:because|due to|results?|measured|simulated|composed of|consists of|achieved|in contrast|whereas|configuration)\b/i.test(joined)?1:0;
 return shared*2+numericMatches*1.5+intent+depth+(text.length>=130?0.3:-1);
}
/** A service can be corroborated slightly below the global cutoff only if a
 * distinctive term in its title appears in the question. Generic terms such
 * as 'antenna', 'filter' and 'design' alone never suffice. */
export function serviceAnchorMatch(query:string,title:string){
 const q=new Set(terms(query));
 const titleTerms=terms(title);
 const distinctive=titleTerms.filter(w=>!LOW_INFO.has(w)&&!/^[0-9]+$/.test(w));
 const generic=titleTerms.filter(w=>LOW_INFO.has(w));
 return distinctive.length>0&&distinctive.some(w=>q.has(w))&&
   (distinctive.filter(w=>q.has(w)).length>=2||generic.some(w=>q.has(w)))&&
   !titleTerms.filter(w=>/^\d+(?:\.\d+)?$/.test(w)).some(w=>!q.has(w));
}
export function eligibleHybridCandidate(query:string,c:RankedCandidate,threshold:number){
 return c.score>=threshold ||
   (c.score>=.55&&titleAffinity(query,c.title)>=.70) ||
   // A published vector near the configured cutoff can be retained when at
   // least two independent technical title tokens corroborate the question.
   // This narrowly helps semantic paraphrases without lowering the global
   // threshold or authorizing keyword-only matches.
   (c.origin==='vector'&&c.score>=Math.max(.62,threshold-.025)&&
     queryTitleSpecificity(query,c.title)>=.28&&
     [...new Set(terms(query).filter(t=>(!LOW_INFO.has(t)||t==='dielectric')&&terms(c.title).includes(t)))].length>=2) ||
   (c.collection==='services'&&c.origin==='vector'&&c.score>=Math.max(.60,threshold-.06)&&serviceAnchorMatch(query,c.title));
}
/** A technical question about an identical frequency is ambiguous if multiple
 * product designs share it and the question contains no distinguishing title
 * descriptor. Never choose one merely because it ranks higher semantically. */
export function ambiguousProductFocus(query:string,candidates:RankedCandidate[],threshold=.65){
 const fq=[...new Set((query.match(/\b\d+(?:\.\d+)?\s*ghz\b/gi)||[]).map(x=>x.replace(/\s+/g,'').toLowerCase()))];
 if(fq.length!==1)return false;
 const products=[...new Map(candidates.filter(c=>c.collection==='products'&&c.title.toLowerCase().replace(/\s+/g,'').includes(fq[0])).map(c=>[c.entry_id,c.title])).values()];
 if(products.length<2)return false;
 const q=new Set(terms(query));
 const tokenSets=products.map(t=>new Set(terms(t).filter(w=>!LOW_INFO.has(w)&&!/^[0-9]+$/.test(w))));
 // A keyword shared by all similarly named designs does not disambiguate.
 const explicitDescriptor=tokenSets.some((words,i)=>[...words].some(w=>q.has(w)&&tokenSets.some((other,j)=>i!==j&&!other.has(w))));
 if(explicitDescriptor)return false;
 // With two superficially similar products, an independently corroborated
 // title may be far more specific than its competitor. This is a narrow
 // alternative to a hard no-evidence result: require a strong published
 // vector score, a substantial gap and high lexical specificity. Do not
 // infer a source from the test fixture's expected URL.
 // Compute highest vector evidence per document (not whichever chunk was last).
 const byDocument=new Map<string,{score:number;affinity:number}>();
 for(const c of candidates.filter(c=>c.collection==='products'&&c.title.toLowerCase().replace(/\s+/g,'').includes(fq[0]))){
  const previous=byDocument.get(c.entry_id);
  const score=c.origin==='vector'?c.score:0;
  const affinity=titleAffinity(query,c.title);
  if(!previous)byDocument.set(c.entry_id,{score,affinity});
  else byDocument.set(c.entry_id,{score:Math.max(previous.score,score),affinity:Math.max(previous.affinity,affinity)});
 }
 const sorted=[...byDocument.values()].sort((a,b)=>b.affinity-a.affinity||b.score-a.score);
 if(sorted.length>=2&&sorted[0].score>=threshold&&sorted[0].affinity>=.90&&
    sorted[0].affinity-sorted[1].affinity>=.35&&sorted[0].score-sorted[1].score>=.02){
  return false;
 }
 return true;
}
/** A single requested GHz frequency must not borrow parameters from a
 * different explicitly frequency-labelled design. Comparisons mentioning
 * multiple frequencies remain allowed. Titles without a frequency are not
 * excluded (e.g. general technical background). */
export function frequencyConflict(query:string,title:string){
 const frequencies=(s:string)=>[...new Set([...s.toLowerCase().matchAll(/\b(\d+(?:[.,]\d+)?)\s*ghz\b/g)].map(m=>m[1].replace(',','.')))];
 const asked=frequencies(query),shown=frequencies(title);
 return asked.length===1&&shown.length>0&&!shown.includes(asked[0]);
}
export type RankedCandidate={id:string;collection:string;entry_id:string;title:string;url:string;text:string;score:number;origin:'vector'|'hybrid';lexical:number};
/** Keep exact products isolated from similarly named items in a single-document question. */
export function rankHybrid(query:string,candidates:RankedCandidate[],limit=6,threshold=.65){
 const map=new Map<string,RankedCandidate>();
 for(const c of candidates){
  const old=map.get(c.id);
  if(!old||c.score>old.score)map.set(c.id,c);
 }
 const scored=[...map.values()].filter(c=>!frequencyConflict(query,c.title)).map(c=>({...c,lexical:titleAffinity(query,c.title),specificity:queryTitleSpecificity(query,c.title)}));
 // If a near-exact, distinctive title exists, keep the answer within that document.
 const sortedTitles=[...scored].sort((a,b)=>(b.specificity*0.18+b.score*0.8+b.lexical*0.08)-(a.specificity*0.18+a.score*0.8+a.lexical*0.08));
 const bestTitle=sortedTitles[0];
 const secondDistinct=sortedTitles.find(c=>c.collection!==bestTitle?.collection||c.entry_id!==bestTitle?.entry_id);
 // Single-source isolation only when clearly dominant; comparisons keep both pages.
 const questionNumbers=[...new Set((query.match(/\b\d+(?:\.\d+)?\b/g)||[]))];
 // Do not isolate to a lexical winner when Vectorize strongly prefers another
 // published document. Staging regression: a generic PCB title (0.675) displaced
 // the correct multilayer paper (0.728) despite its first four chunks ranking high.
 const bestVectorScore=Math.max(0,...scored.filter(c=>c.origin==='vector').map(c=>c.score));
 const lexicalHasVectorSupport=bestTitle && bestTitle.score>=bestVectorScore-0.02;
 const target=lexicalHasVectorSupport&&bestTitle?.lexical>=.84&&bestTitle.specificity>=.65&&bestTitle.score>=.55&&
  bestTitle.specificity-(secondDistinct?.specificity||0)>=.28&&questionNumbers.length<=1 &&
  !/\b(?:approaches|various|different types|examples of)\b/i.test(query) ? `${bestTitle.collection}:${bestTitle.entry_id}`:null;
 scored.sort((a,b)=>{
  const aScore=a.score+0.08*a.lexical+0.17*a.specificity,bScore=b.score+0.08*b.lexical+0.17*b.specificity;
  return bScore-aScore||a.id.localeCompare(b.id);
 });
 const perPage=new Map<string,number>();const selected:typeof scored=[];const usedIds=new Set<string>();
 // One chunk per page first to avoid source starvation; second pass fills remaining slots.
 for(const pass of [1,2])for(const c of scored){
  if(selected.length>=limit)break;
  if(usedIds.has(c.id))continue;
  if(target&&`${c.collection}:${c.entry_id}`!==target)continue;
  if(!eligibleHybridCandidate(query,c,threshold))continue;
  const key=`${c.collection}:${c.entry_id}`;
  if((perPage.get(key)||0)!==pass-1)continue;
  perPage.set(key,pass);usedIds.add(c.id);selected.push(c);
 }
 return selected;
}
