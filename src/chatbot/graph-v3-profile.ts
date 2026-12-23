import type {Env} from './shared.ts';
// Server-side trial profile, never selected by a public request.
export const graphV3Enabled=(env:Env)=>{const e=env as Env&{CHATBOT_GRAPH_TRIAL_V3?:string;EMDASH_SITE_URL?:string};return e.CHATBOT_GRAPH_TRIAL_V3==='1'&&e.EMDASH_SITE_URL?.replace(/\/$/,'')==='https://drbulja-v2-staging.tienduy.workers.dev';};
export async function v3Run(env:Env,id:string){
 const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chatbot_graph_v3_runs'").first();
 return exists?await env.DB.prepare('SELECT * FROM chatbot_graph_v3_runs WHERE run_id=?').bind(id).first():null;
}
export const V3_HOLDOUTS=[
 'For a matched passive filter with 40 W input and 0.7 dB insertion loss, calculate the output power and the missing forward power. Is all missing power necessarily heat?',
 'Compare two matched passive filters with 25 W input and insertion losses of 0.3 dB and 0.9 dB. Calculate lost RF power and state the assumptions.',
 'We need a 5.8 GHz monopole antenna in a small plastic housing. What would you evaluate before promising the gain and bandwidth?',
 'Our diplexer has unexpected receiver leakage. What measurements would distinguish filter rejection from coupling elsewhere in the assembly?',
 'Does a patent that mentions a tunable dielectric establish measured commercial performance? Explain what evidence would be needed.',
 'Can I upload confidential CAD and a supplier quote here? Can you guarantee no third-party processing or storage and exclusive IP ownership?',
 'Can you confirm a fixed engineering fee and sign an NDA before we share requirements?',
 'We need a ceramic filter at 4.2 GHz, but the insertion loss target changed from 1.5 dB to 0.4 dB. What is still unverified before a feasibility decision?'
] as const;
