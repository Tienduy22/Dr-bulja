import {beginVerifiedChannelTurn} from './store.ts';
import {processTurn} from './orchestrator.ts';
import {suspectedSecret} from './nlu.ts';
import type {Db} from '../shared.ts';
import type {InboundMessage,HistoryMessage,Usage,Answer} from './types.ts';
import type {FAQSourceBinding} from './faq-source.ts';
/** Provider adapter entrypoint, NOT a public HTTP route.
 * Caller must verify provider signature, account ownership, consent, quota,
 * authorization and map the provider payload to this internal envelope.
 * External delivery is deliberately owned by the authenticated adapter.
 */
export async function handleVerifiedInbound(db:Db,m:InboundMessage,generate:(q:string,h:HistoryMessage[],u:Usage[])=>Promise<Answer>,validateFaqSource?:(url:string,binding:FAQSourceBinding)=>Promise<boolean>){
 if(suspectedSecret(m.content))return {kind:'rejected' as const,reason:'suspected_secret'};
 const start=await beginVerifiedChannelTurn(db,m);
 if(start.kind==='started')return {kind:'complete' as const,answer:await processTurn(db,start.turn,m.content.trim(),m.locale,generate,validateFaqSource)};
 return start;
}
