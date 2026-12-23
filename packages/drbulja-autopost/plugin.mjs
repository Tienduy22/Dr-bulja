import { definePlugin } from 'emdash';
import { z } from 'astro/zod';

// Resolve Worker-only modules inside authenticated route handlers, not while
// Astro config is evaluated in Node.js during build.
async function runtime() {
  const [{env}, engine] = await Promise.all([
    import('cloudflare:workers'),
    import('../../src/autopost/engine.ts'),
  ]);
  return {env,engine};
}
function inputOf(ctx) {return ctx.input || ctx.routeCtx?.input || {};}
function method(ctx, verb) {
  if(ctx.request?.method && ctx.request.method !== verb)throw new Response('Method not allowed',{status:405});
}
export function createPlugin() {
 return definePlugin({
  id:'drbulja-autopost',version:'0.1.0',
  admin:{entry:'@drbulja/autopost/admin',pages:[{path:'/history',label:'AI AutoPost',icon:'calendar'}]},
  routes:{
   state:{permission:'plugins:manage',handler:async(ctx)=>{method(ctx,'GET');const {env,engine}=await runtime();return engine.state(env);}},
   settings:{permission:'plugins:manage',input:z.object({
     enabled:z.boolean(),linkedin_enabled:z.boolean(),facebook_enabled:z.boolean(),require_approval:z.boolean(),
     linkedin_day1:z.number().int().min(1).max(7),linkedin_day2:z.number().int().min(1).max(7),
     facebook_day1:z.number().int().min(1).max(7),facebook_day2:z.number().int().min(1).max(7),
     publish_hour:z.number().int().min(7).max(22),
   }),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();return engine.updateSettings(env,inputOf(ctx));}},
   approve:{permission:'plugins:manage',input:z.object({id:z.string().min(1),content:z.string().max(2800).optional()}),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();const b=inputOf(ctx);return engine.approve(env,b.id,b.content);}},
   cancel:{permission:'plugins:manage',input:z.object({id:z.string().min(1)}),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();return engine.cancelPost(env,inputOf(ctx).id);}},
   select:{permission:'plugins:manage',handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();return engine.selectWeek(env,undefined,true);}},
   testToday:{permission:'plugins:manage',handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();return engine.testToday(env);}},
   approveFacebookTest:{permission:'plugins:manage',input:z.object({id:z.string().min(1),content:z.string().min(1).max(2800)}),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();const b=inputOf(ctx);return engine.approveFacebookTest(env,b.id,b.content);}},
   publishFacebookTest:{permission:'plugins:manage',input:z.object({id:z.string().min(1),confirmation:z.literal('PUBLISH_FACEBOOK_TEST')}),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();const b=inputOf(ctx);return engine.publishFacebookTest(env,b.id,b.confirmation);}},
   approveLinkedInTest:{permission:'plugins:manage',input:z.object({id:z.string().min(1),content:z.string().min(1).max(2800)}),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();const b=inputOf(ctx);return engine.approveLinkedInTest(env,b.id,b.content);}},
   publishLinkedInTest:{permission:'plugins:manage',input:z.object({id:z.string().min(1),confirmation:z.literal('PUBLISH_LINKEDIN_TEST')}),handler:async(ctx)=>{method(ctx,'POST');const {env,engine}=await runtime();const b=inputOf(ctx);return engine.publishLinkedInTest(env,b.id,b.confirmation);}},
   diagnostics:{permission:'plugins:manage',handler:async(ctx)=>{method(ctx,'GET');const {env}=await runtime();const [{diagnoseAnalytics},{bangkokDay,todayRange}]=await Promise.all([import('../../src/autopost/analytics.ts'),import('../../src/autopost/rules.mjs')]);const {start,end}=todayRange(bangkokDay());return diagnoseAnalytics(env,start,end,30,{liveToday:true});}},
  },
 });
}

export default createPlugin;
