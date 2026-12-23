/** Deterministic calculation from explicitly supplied inputs. Never CMS measurements. */
export type RFCalculation={kind:'insertion_loss';inputW:number;losses:{dB:number;outputW:number;missingW:number}[];formula:string;assumption:string};
export function insertionLossPower(inputW:number,dB:number){if(!Number.isFinite(inputW)||inputW<=0||inputW>1e7||!Number.isFinite(dB)||dB<0||dB>100)throw Error('Invalid passive filter inputs');const outputW=inputW*Math.pow(10,-dB/10);return {dB,outputW,missingW:inputW-outputW};}
export function calculateRF(q:string):RFCalculation|null{
 if(!/\b(?:calculat\w*|how much|how many watts|power (?:lost|loss|output))\b/i.test(q)||!/\binsertion loss(?:es)?\b/i.test(q)||/\b(?:changed|instead|previously|not|negative gain)\b/i.test(q))return null;
 const powers=[...q.matchAll(/(?<![\d.\-−+±])\b(\d+(?:\.\d+)?)\s*(mW|W|watts?)\b/gi)];
 if(powers.length!==1||powers[0][2]==='MW'||/\d\s*(?:[-–—−]|to)\s*\d+(?:\.\d+)?\s*(?:mW|W|watts?|dB)\b/i.test(q)||/(?:[-−±]|\bminus\s+)\d+(?:\.\d+)?\s*(?:mW|W|watts?|dB)\b/i.test(q))return null;const inputW=Number(powers[0][1])*(powers[0][2].toLowerCase()==='mw'?.001:1);
 // Require input/transmitter context; do not treat a power-handling rating as input power.
 if(!/\b(?:input|transmitter|transmit power|fed with|incident power)\b/i.test(q)||/\b(?:power handling|maximum rating|dBm)\b/i.test(q))return null;
 const matches=[...q.matchAll(/(?<![\d.\-−+±])(\d+(?:\.\d+)?)\s*dB\b/gi)];if(!matches.length||matches.length>4||/\b(?:return loss|rejection|isolation|gain|attenuation target)\b/i.test(q))return null;
 if(/(?:-|−|±|\bbetween\b|\bup to\b|\bat least\b|\bbelow\b|\bless than\b)\s*\d+(?:\.\d+)?\s*dB\b/i.test(q))return null;
 try{return {kind:'insertion_loss',inputW,losses:matches.map(m=>insertionLossPower(inputW,Number(m[1]))),formula:'Pout = Pin × 10^(-IL/10); missing forward power = Pin − Pout',assumption:'Assumes the specified insertion losses apply at the operating point and matched reference conditions. Missing forward power is not necessarily all dissipated as heat; reflection and other paths must be accounted for.'};}catch{return null;}
}
const fmt=(n:number)=>Number(n.toPrecision(5)).toString();
export function renderRF(c:RFCalculation){return `Calculation from your supplied input power (${fmt(c.inputW)} W), not a published Dr. Bulja measurement:\n${c.formula}.\n${c.losses.map(x=>`- ${x.dB} dB: output ${fmt(x.outputW)} W; missing forward power ${fmt(x.missingW)} W.`).join('\n')}\n${c.assumption} Evaluate reflected power, duty cycle, thermal resistance and temperature rise before choosing a filter; these values alone do not establish thermal feasibility.`;}
