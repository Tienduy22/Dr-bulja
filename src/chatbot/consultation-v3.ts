import type {SimpleItem} from './simple-answer-audit.ts';
import {calculateRF,renderRF} from './rf-calculator.ts';
export function businessBoundary(q:string){
 const privacy=/\b(?:confidential|proprietary|CAD|supplier pricing|data retention|stored|third.party AI|model training|privacy|personal data)\b/i.test(q)&&/\b(?:chatbot|upload|paste|share|guarantee|training|storage|privacy|stored)\b/i.test(q);
 const commercial=/\b(?:NDA|engineering fee|licen[sc]\w*|ownership|exclusive IP|own the final design|approximate price|development timeline|fixed price|fixed fee|price quote|quotation|request a quote)\b/i.test(q);
 if(privacy)return {kind:'privacy',text:'Do not paste confidential specifications, CAD drawings, credentials or supplier pricing into this chatbot. I cannot guarantee confidentiality, non-retention, absence of third-party AI processing, or exclusion from training. Contact Dr. Bulja through an approved secure channel to confirm the actual privacy terms before sharing sensitive data. NDA, pricing and intellectual-property ownership require explicit agreement with the company; this chatbot cannot make those commitments.'};
 if(commercial)return {kind:'commercial',text:'I cannot commit Dr. Bulja to an NDA, licensing terms, ownership, price or delivery schedule. Request written confirmation directly from the company before sharing confidential details or making a purchase decision. A non-confidential summary of your application and requirements is a suitable starting point.'};
 return null;
}
export function consultationSupplement(q:string){const boundary=businessBoundary(q);if(boundary)return boundary;const c=calculateRF(q);return c?{kind:'calculation',text:renderRF(c),calculation:c}:null;}
const words=(s:string)=>(s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]);
const important=(s:string)=>[...s.toLowerCase().matchAll(/[-+]?\d+(?:\.\d+)?\s*(?:ghz|mhz|khz|hz|dbm|dbi|db|w|mm|%|°c)?|\b(?:not|never|no|may|might|could|cannot|measured|simulated|theoretical|higher|lower|increase\w*|decrease\w*)\b/g)].map(m=>m[0].replace(/\s+/g,'')).sort().join('|');
// Conservative near-duplicate removal: only within same obligations/source IDs
// and identical numeric/polarity signatures. Never merges claims or citations.
export function deduplicateVerified(items:SimpleItem[]){const out:SimpleItem[]=[];for(const item of items){const a=words(item.text),set=new Set(a);const duplicate=out.some(x=>{const b=words(x.text);if([...x.obligationIds].sort().join()!==[...item.obligationIds].sort().join()||[...x.sourceIds].sort().join()!==[...item.sourceIds].sort().join()||important(x.text)!==important(item.text))return false;if(a.join(' ')===b.join(' '))return true;if(a.length<10||b.length<10)return false;const bs=new Set(b),intersection=[...set].filter(w=>bs.has(w)).length;return intersection/new Set([...set,...bs]).size>=.88;});if(!duplicate)out.push(item);}return out;}
// Separate requested numerical inputs from source claims: never whitelist them
// in a factual item. Pass them as labeled context and render them separately.
export function suppliedRequirements(q:string){return [...new Set([...q.matchAll(/[-+±−]?\d+(?:\.\d+)?\s*(?:GHz|MHz|kHz|dBm|dBi|dB|µW|μW|mW|W|mm|°C|degrees?|meters?)\b/gi)].map(m=>m[0]))].slice(0,18);}
export const V3_SYNTH=' For project advice, answer the actual request using conditional engineering reasoning grounded in cited principles; distinguish demonstrated evidence from proposed evaluation. Numeric customer requirements are DATA, not source measurements: do not repeat them in factual claims. The server separately supplies calculations. Do not imply ability to meet a specification merely because a related design exists. For missing feasibility, state what evidence is needed, without inventing commitments. For a related-publication question name other publications and the specific shared topic; do not repeat the anchor as an additional result. Avoid duplicate claims. Do not treat a patent or bibliography as a measured result.';
export const V3_AUDIT=' Distinguish a grounded conditional engineering recommendation from a claim about an actual demonstrated result; the former does not require a published measurement at the customer’s exact specifications, but the cited principle must support the reasoning. Do not require numeric values unless explicitly requested and available. Treat a clearly stated limitation or need for additional testing as legitimate when supported, not as an omitted answer. Never accept an unsupported factual number, guarantee, attribution or commercial claim. Do not require an exhaustive list if the question does not request one.';

/** Preserve abbreviations and split independent questions, not decimal points. */
export function consultationQuestions(q:string){
 const protectedText=q.replace(/\b(Dr|Mr|Ms|Prof|e\.g|i\.e)\./gi,'$1\uE000');
 const segments=protectedText.split(/(?<=[.!?])\s+(?=[A-Z])/).map(x=>x.replace(/\uE000/g,'.').trim());
 const questions=segments.filter(x=>x.endsWith('?')).flatMap(x=>x.split(/,?\s+and\s+(?=(?:what|how|why|which|when|where|could|can|would|is|are)\b)/i));
 return (questions.length?questions:[q]).slice(0,8).map(x=>x.trim());
}
