/** Experimental query profile, only used by the isolated Graph A/B trial. */
import {VOCABULARY,V3_VOCABULARY,matchesAlias} from './graph-ontology.ts';
export function isConsultation(q:string){return /\b(?:we(?:'re| are| have| need| want)|our|my (?:team|engineer|company)|customer|supplier|your team|could (?:you|dr\.? bulja)|can (?:you|dr\.? bulja))\b/i.test(q)&&/\b(?:design|develop|manufactur\w*|prototype|specifications?|requirements?|operat\w*|recommend|help|confidential|NDA|pricing|consult\w*|contact|test\w*|filter|antenna)\b/i.test(q);}
export function graphQueryTargets(q:string,v3=false){
 const explicit=v3?q.match(/through the use or study of (.+?)\??$/i)?.[1]:undefined;
 const hits=VOCABULARY.filter(n=>(v3||!V3_VOCABULARY.some(v=>v.key===n.key))&&matchesAlias(explicit??q,n.aliases)).map(n=>`entity:${n.key}`);
 return v3&&hits.some(x=>!['entity:5g','entity:6g'].includes(x))?hits.filter(x=>!['entity:5g','entity:6g'].includes(x)):hits;
}
export function graphV2Route(q:string,v3=false):string{
 if(/\b(?:how many|count of|total number|list all|all published|every)\b/i.test(q))return 'exact_or_exhaustive';
 if(/\b(?:confidential|NDA|ownership|proprietary|guarantee|pricing|price|licen[sc]\w*)\b/i.test(q))return 'commercial_or_privacy';
 if(/\b(?:which|what)\b[^?.]{0,100}\b(?:do not|does not|never)\s+(?:use|study|contain)\b/i.test(q))return 'negative_relation';
 if(graphQueryTargets(q,v3).length||/\b(?:related|linked|connected|associated|shared|same technology)\b/i.test(q))return 'eligible';
 return 'no_graph_topic';
}
// Project requirements are NOT named product identities. Keep the raw query for
// embedding/answering, but do not constrain identity by incidental bandwidth or rejection limits.
export function trialDiscoveryQuery(q:string,v3=false){
 if(!isConsultation(q))return q;
 const topics=graphQueryTargets(q,v3).map(id=>VOCABULARY.find(n=>`entity:${n.key}`===id)?.label).filter(Boolean);
 const devices=[...new Set(q.match(/\b(?:bandpass filters?|cavity filters?|ceramic filters?|filters?|antennas?|rectennas?|phase shifters?|power dividers?|attenuators?|diplexers?|beamforming|beam steering|resonators?|couplers?|RF components?|wireless power transfer|prototyping|manufacturing|consulting)\b/gi)??[])].slice(0,8);
 return [...topics,...devices].join(' ')||q;
}
