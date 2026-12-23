/** Read-only figure-reference resolver shared by the Scientific Editor and tests. */
const mediaPath = '/_emdash/api/media/file/';
export const safeImageUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  const url = value.trim();
  if (url.startsWith(mediaPath) && !url.includes('..') && !/[\s<>"']/.test(url)) return url;
  if (/^https:\/\//i.test(url)) return url;
  if (/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//i.test(url)) return url;
  return '';
};
export function imageUrlOf(input) {
  if (typeof input === 'string') return safeImageUrl(input) || (!/[/:?#]/.test(input) ? mediaPath + encodeURIComponent(input) : '');
  if (!input || typeof input !== 'object') return '';
  const image = input.$media && typeof input.$media === 'object' ? input.$media : input;
  for (const item of [image.src, image.publicUrl, image.url, image.asset?.url]) {
    const url = safeImageUrl(item); if(url) return url;
  }
  const key = image.meta?.storageKey || image.storageKey || image.id;
  if (typeof key === 'string' && key && !key.includes('..')) return mediaPath + key.split('/').map(encodeURIComponent).join('/');
  return '';
}
/** Narrowly resolve original figure keys against scientific_figures within the current entry only. */
export function figureImageFromEntry(entry, key) {
  if (!key || !entry || typeof entry !== 'object') return '';
  const candidates = [entry.data?.scientific_figures,entry.scientific_figures,entry.entry?.data?.scientific_figures,entry.entry?.scientific_figures,entry.content?.data?.scientific_figures,entry.data?.entry?.data?.scientific_figures];
  for (const figures of candidates) {
    if (!Array.isArray(figures)) continue;
    const figure=figures.find(f=>f?.key===key);
    if (figure) return imageUrlOf(figure.image);
  }
  return '';
}
/** Handles the usual {data:{...}} response wrapper, without walking unrelated data. */
export function figureImageFromResponse(json, key) {
  // Be tolerant of EmDash response wrappers, but only inspect a bounded number
  // of objects and ignore Portable Text / HTML payloads.
  const queue = [{ value: json, depth: 0 }];
  const seen = new Set();
  while (queue.length && seen.size < 32) {
    const { value, depth } = queue.shift();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    const url = figureImageFromEntry(value, key);
    if (url) return url;
    if (depth >= 4) continue;
    for (const childKey of ['data','entry','result','content','fields','values','attributes']) {
      const child=value[childKey];
      if (child && typeof child === 'object' && !Array.isArray(child)) queue.push({value:child,depth:depth+1});
    }
  }
  return '';
}
