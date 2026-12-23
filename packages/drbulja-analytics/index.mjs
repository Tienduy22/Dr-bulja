export default function analyticsDescriptor() {
  return {
    id: 'drbulja-analytics',
    version: '0.5.0',
    format: 'native',
    entrypoint: '@drbulja/analytics/plugin',
    adminEntry: '@drbulja/analytics/admin',
    adminPages: [{ path: '/overview', label: 'Website Analytics', icon: 'chart-column' }],
    options: {},
  };
}
