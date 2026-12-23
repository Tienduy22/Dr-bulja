/** EmDash native plugin descriptor for scientific Portable Text editor. */
export default function drbuljaSciencePT() {
  return {
    id: 'drbulja-science-pt',
    version: '1.3.0',
    format: 'native',
    entrypoint: '@drbulja/science-pt/plugin',
    adminEntry: '@drbulja/science-pt/admin',
    options: {},
  };
}
