/** Deterministic technical-entity extraction for multilingual canonical queries.
 * Slots constrain retrieval; they are NOT model-generated factual answers. */
export type QuerySlots={frequencies:string[];ratios:string[];chemicalFormulas:string[];deviceTerms:string[];numericFields:string[]};
const devices=['siw','ceramic','conductor','reflectarray','reflect-array','microstrip','patch','antenna','filter','coupler','divider','phase shifter','resonator','electrochromic','waveguide'];
const fieldWords:{id:string;pattern:RegExp}[]=[
 {id:'thickness',pattern:/\b(?:thickness|substrate height)\b/i},
 {id:'permittivity',pattern:/\b(?:permittivity|dielectric constant|epsilon)\b|εr/i},
 {id:'loss_tangent',pattern:/\b(?:loss tangent|tan.?delta)\b|tan\s*δ/i},
 {id:'conductivity',pattern:/\bconductivit/i},
 {id:'phase',pattern:/\bphase shift|phase range|phase variation\b/i},
 {id:'fom',pattern:/\bfo[m]?\b|figure of merit/i},
];
export function querySlots(text:string):QuerySlots{
 const lower=text.normalize('NFKC').toLowerCase();
 const frequencies=[...new Set([...lower.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(ghz|mhz)\b/g)].map(m=>`${Number(m[1].replace(',','.'))}${m[2]}`))];
 const ratios=[...new Set([...lower.matchAll(/\b(\d+)\s*(?::|to|[-–])\s*(\d+)\b/g)].map(m=>`${Number(m[1])}:${Number(m[2])}`))];
 const chemicalFormulas=[...new Set([...text.matchAll(/\b(?:TiO[₂2]|NiO|WO[₃3]|LiNbO[₃3]|Ta[₂2]O[₅5]|SiO[₂2])\b/gi)].map(m=>m[0].toLowerCase().replace('₂','2').replace('₃','3').replace('₅','5')))];
 return {frequencies,ratios,chemicalFormulas,deviceTerms:devices.filter(w=>lower.includes(w)),numericFields:fieldWords.filter(w=>w.pattern.test(text)).map(w=>w.id)};
}
export function queryEntityConflict(question:string,documentTitle:string):boolean{
 const query=querySlots(question),title=querySlots(documentTitle);
 if(query.frequencies.length>0&&title.frequencies.length>0&&!title.frequencies.some(f=>query.frequencies.includes(f)))return true;
 if(query.ratios.length>0&&title.ratios.length>0&&!title.ratios.some(r=>query.ratios.includes(r)))return true;
 // Explicit chemical formulas in a named title cannot be silently swapped.
 if(query.chemicalFormulas.length&&title.chemicalFormulas.length&&
  !title.chemicalFormulas.some(x=>query.chemicalFormulas.includes(x)))return true;
 return false;
}
export function canonicalSlotMismatch(original:string,english:string):string[]{
 const a=querySlots(original),b=querySlots(english);const errors:string[]=[];
 for(const key of ['frequencies','ratios','chemicalFormulas'] as const){
  for(const value of a[key])if(!b[key].includes(value))errors.push(`lost_${key}:${value}`);
 }
 return errors;
}
