import type {Env} from './shared.ts';
import type {Evidence,Retrieval} from './retrieve.ts';
export type GraphMode='off'|'enrich'|'expand';
export type GraphEnv=Env & {CHATBOT_GRAPH_MODE?:string;CHATBOT_GRAPH_INDEX_ENABLED?:string;CHATBOT_GRAPH_INDEX_DAILY_CREDITS?:string;CHATBOT_GRAPH_CANARY_PERCENT?:string;CHATBOT_GRAPH_APPROVED?:string;CHATBOT_SPAM_GUARD_ENABLED?:string;TURNSTILE_ENABLED?:string;CHATBOT_RAG_ARCHITECTURE?:string};
export type GraphSeed={collection:string;entryId:string;chunkId:string};
export type VectorWithSeeds=Retrieval & {graphSeeds?:GraphSeed[]};
export type GraphProof={proof_id:string;edge_id:string;source_id:string;target_id:string;predicate:string;snapshot_id:string;document_id:string;collection:string;entry_id:string;content_hash:string;revision_id:string;chunk_id:string;quote:string;start_offset:number;title:string;url:string;text:string};
export type GraphResult={retrieval:Retrieval;proofs:GraphProof[];mode:GraphMode;reason:string;edges:number;added:number;elapsedMs:number};
export const GRAPH_LIMITS={hops:2,edges:30,fanout:8,docs:5,chunks:6,seeds:5,readMs:800,context:19000,graphContext:5700} as const;
export const documentId=(collection:string,id:string)=>`doc:${collection}:${id}`;
export const collections=['posts','pages','products','services'] as const;
export function allowedCollection(value:string):boolean{return (collections as readonly string[]).includes(value)}
export type GraphEvidence=Evidence & {graphOrigin?:true;graphProofIds?:string[];graphRank?:number;graphHops?:number};

export type GraphRetrieval=Retrieval&{graphProofs?:GraphProof[]};
