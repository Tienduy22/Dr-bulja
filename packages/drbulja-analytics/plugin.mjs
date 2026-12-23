import { definePlugin } from 'emdash';

function getOnly(ctx) {
  if (ctx.request?.method && ctx.request.method !== 'GET') {
    throw new Response('Method not allowed', { status: 405 });
  }
}

async function dashboard(ctx) {
  getOnly(ctx);
  const [{ env }, { getDashboardReport }] = await Promise.all([
    import('cloudflare:workers'),
    import('../../src/analytics/service.ts'),
  ]);
  const url = new URL(ctx.request.url);
  return getDashboardReport(env, {
    from: url.searchParams.get('from') || undefined,
    to: url.searchParams.get('to') || undefined,
    host: url.searchParams.get('host') || undefined,
  });
}

export function createPlugin() {
  return definePlugin({
    id: 'drbulja-analytics',
    version: '0.5.0',
    admin: {
      entry: '@drbulja/analytics/admin',
      pages: [{ path: '/overview', label: 'Website Analytics', icon: 'chart-column' }],
    },
    routes: {
      dashboard: { permission: 'plugins:manage', handler: dashboard },
    },
  });
}

export default createPlugin;
