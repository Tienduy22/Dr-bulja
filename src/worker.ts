import {prunePlatform} from "./chatbot/platform/store";
import { graphIndexTick } from './chatbot/graph-indexer';
import handler, { createScheduledHandler, PluginBridge } from "@emdash-cms/cloudflare/worker";
import { cronTick } from "./autopost/engine";
import { indexBatch, pruneLogs } from "./chatbot/indexer";
import { cleanupGuard } from './chatbot/abuse-guard';
import { cronBenchmarkTick } from "./chatbot/multi-model-benchmark";

export { PluginBridge };
const emdashScheduled = createScheduledHandler();
export default {
  ...handler,
  async scheduled(controller, env, ctx) {
    // Preserve EmDash scheduled publishing and run AutoPost independently.
    const emdash = emdashScheduled(controller, env, ctx);
    const autopost = cronTick(env as any, new Date(controller.scheduledTime || Date.now()))
      .catch(error => { console.error('[autopost] cron failure:', String(error)); });
    const chatbot = (async()=>{
      try{const db=(env as any).CHATBOT_DB;if(db)await prunePlatform(db)}catch(error){console.error("[chatbot-platform] retention failure",String(error))}
      try {await indexBatch(env as any,2);await pruneLogs(env as any);await cleanupGuard(env as any)}catch(error){console.error('[chatbot] cron failed:',String(error))}
      // A durable graph run continues after the Admin tab closes, even if a
      // separate vector-index or log-cleanup operation failed this invocation.
      try{await graphIndexTick(env as any)}catch(error){console.error('[chatbot][graph] index tick failed',String(error))}
    })();
    const benchmark = cronBenchmarkTick(env as any)
      .catch(error => { console.error('[chatbot][benchmark] cron failure:', String(error)); });
    await Promise.all([emdash, autopost, chatbot, benchmark]);
  },
} satisfies ExportedHandler;
