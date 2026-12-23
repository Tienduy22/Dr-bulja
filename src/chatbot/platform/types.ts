import type { Db } from '../shared.ts';
export type PlatformEnv = { CHATBOT_DB?: Db; CHATBOT_PLATFORM_ENABLED?: string; CHATBOT_PLATFORM_HYBRID?: string };
export const TENANT='drbulja'; // server-owned; never accept tenant from public input
export const POLICY='2026-12-v1';
export const RETENTION_DAYS=30;
export type Channel='website'|'messenger'|'zalo'|'whatsapp';
/** Trusted adapter contract. All non-website identities must be authenticated by their adapter. */
export type InboundMessage={tenantId:string;channel:Channel;accountId:string;externalUserId:string;externalConversationId:string;externalMessageId:string;content:string;locale:string;consentPolicy:string;media?:import('./v3-channel-media.ts').ChannelMedia};
export type Usage={model:string;inputTokens:number|null;outputTokens:number|null;cachedTokens:number|null;reasoningTokens:number|null;responseId:string|null;latencyMs:number};
export type Source={n?:string;title:string;url:string};
export type Answer={answer:string;sources:Source[];status:string;topScore:number};
export type HistoryMessage={role:'user'|'assistant';content:string};
export type DialogueState={intent?:string;slots?:Record<string,string[]>;fallbackCount?:number;lastProducts?:string[];activeIntents?:string[];summary?:string;turnCount?:number;missingSlots?:string[]};
export const platformEnabled=(e:PlatformEnv)=>e.CHATBOT_PLATFORM_ENABLED==='1';
export function platformDb(e:PlatformEnv){if(!e.CHATBOT_DB)throw Error('CHATBOT_DB binding required');return e.CHATBOT_DB;}
