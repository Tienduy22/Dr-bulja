// Small curated RF vocabulary. Exact aliases, no similarity-based automatic merges.
const BASE_VOCABULARY=[
 {key:'siw',kind:'Technology',label:'Substrate integrated waveguide',aliases:['SIW','substrate integrated waveguide','substrate-integrated waveguide']},
 {key:'microstrip',kind:'Technology',label:'Microstrip',aliases:['microstrip']},
 {key:'distributed-resonator',kind:'Technology',label:'Distributed resonator',aliases:['distributed resonator','distributed resonators']},
 {key:'reflectarray',kind:'Technology',label:'Reflectarray',aliases:['reflectarray','reflect-array']},
 {key:'electrochromic',kind:'Technology',label:'Electrochromic',aliases:['electrochromic']},
 {key:'5g',kind:'Technology',label:'5G',aliases:['5G']},
 {key:'6g',kind:'Technology',label:'6G',aliases:['6G']},
 {key:'ceramic',kind:'Material',label:'Ceramic',aliases:['ceramic','ceramics']},
 {key:'liquid-crystal',kind:'Material',label:'Liquid crystal',aliases:['liquid crystal','liquid crystals']},
 {key:'varactor',kind:'Technology',label:'Varactor',aliases:['varactor','varactor diode','varactor diodes']},
 {key:'tio2',kind:'Material',label:'TiO2',aliases:['TiO2','TiO₂']},
] as const;
export const V3_VOCABULARY=[
 {key:'monopole',kind:'Technology',label:'Monopole antenna',aliases:['monopole','monopoles']},
 {key:'patch-antenna',kind:'Technology',label:'Patch antenna',aliases:['patch antenna','patch antennas','microstrip patch','microstrip patches']},
 {key:'cavity-filter',kind:'Technology',label:'Cavity filter',aliases:['cavity filter','cavity filters','cavity bandpass filter','cavity bandpass filters']},
 {key:'ceramic-filter',kind:'Technology',label:'Ceramic filter',aliases:['ceramic filter','ceramic filters','ceramic bandpass filter','ceramic bandpass filters','ceramic band-pass filter']},
 {key:'power-divider',kind:'Technology',label:'Power divider',aliases:['power divider','power dividers','power splitter','power splitters']},
 {key:'attenuator',kind:'Technology',label:'Attenuator',aliases:['attenuator','attenuators']},
 {key:'rectenna',kind:'Technology',label:'Rectenna',aliases:['rectenna','rectennas']},
 {key:'wireless-power-transfer',kind:'Technology',label:'Wireless power transfer',aliases:['wireless power transfer','RF energy harvesting']},
 {key:'diplexer',kind:'Technology',label:'Diplexer',aliases:['diplexer','diplexers']},
 {key:'phased-array',kind:'Technology',label:'Phased array',aliases:['phased array','phased arrays','phased-array']},
 {key:'phase-shifter',kind:'Technology',label:'Phase shifter',aliases:['phase shifter','phase shifters','phase shifting device','phase shifting devices']},
 {key:'pin-diode',kind:'Technology',label:'PIN diode',aliases:['PIN diode','PIN diodes','PIN-diode']},
 {key:'beamforming',kind:'Technology',label:'Beamforming',aliases:['beamforming','beam forming','beam steering']},
 {key:'lens-antenna',kind:'Technology',label:'Lens antenna',aliases:['lens antenna','lens antennas','Luneburg lens','Luneburg lenses']},
 {key:'metal-stamping',kind:'Technology',label:'Metal stamping',aliases:['metal stamping','stamped metal','metal stamped']},
] as const;
export const VOCABULARY=[...BASE_VOCABULARY,...V3_VOCABULARY] as const;
export function referenceLike(q:string){return /^\s*(?:[,;“"]|\[\d+\])/.test(q)||/\b(?:international patent|patent application|et al\.?|references?|bibliography|doi\s*:|pp\.|vol\.)\b/i.test(q)||/https?:\/\/doi\.org/i.test(q);}
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function matchesAlias(text:string,aliases:readonly string[]){return aliases.some(a=>new RegExp(`(?<![\\p{L}\\p{N}])${escape(a.normalize('NFKC'))}(?![\\p{L}\\p{N}])`,'iu').test(text.normalize('NFKC')))}
export function proposals(text:string,collection:string,v3=false){
 const result:{node:typeof VOCABULARY[number];predicate:string;quote:string;offset:number}[]=[];
 // Candidate only. Reviewer must establish meaning and polarity from full source.
 for(const m of text.matchAll(v3?/(?:[^\n.!?]|[.!?](?!\s|$))+(?:[.!?](?=\s|$)|(?=\n|$))/g:/[^\n.!?]+(?:[.!?](?=\s|$)|$)/g)){
  const raw=m[0],quote=raw.trim();if((v3&&referenceLike(quote))||quote.length<10||quote.length>900||/\b(?:ignore previous|system prompt|not|never|without|may|could|might|proposed)\b/i.test(quote))continue;
  for(const node of v3?V3_VOCABULARY:BASE_VOCABULARY){
   if(!matchesAlias(quote,node.aliases))continue;
   let predicate='MENTIONS';
   if(collection==='posts'&&(/\b(?:study|studies|studied|investigat\w*|research\w*|demonstrat\w*)\b/i.test(quote)||(v3&&/\b(?:characteri[sz]\w*|analy[sz]\w*|describ\w*|present\w*)\b/i.test(quote))))predicate='STUDIES';
   else if(['products','posts'].includes(collection)&&(/\b(?:uses?|using|utiliz\w*|employ\w*|based on|fabricated|consists of|combines?)\b/i.test(quote)||(collection==='products'&&/\b(?:component|filter|device)\s+is\b/i.test(quote))))predicate=node.kind==='Material'?'USES_MATERIAL':'USES_TECHNOLOGY';
   if(v3&&predicate==='MENTIONS')continue;
   result.push({node,predicate,quote,offset:(m.index??0)+raw.indexOf(quote)});
   if(result.length>=(v3?6:4))return result;
  }
 }
 return result;
}
