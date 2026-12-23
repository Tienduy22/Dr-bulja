/** Post-sanitisation improvements for legacy scientific HTML from EmDash.
 * Only run on output from safeScientificHtml; never run on untrusted raw HTML.
 */
const escapeText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Strip WordPress math activation markers and safely normalise supported blocks. */
export function normalizeScientificMath(html: string): string {
  let output = html.replace(/\[latexpage\]/gi, '');
  // The old WordPress export sometimes leaves a broken \\(, and\\ sequence inside
  // an equation environment. That is prose between the two mathematical terms.
  const environmentPattern = /\\begin\{(equation\*?|align\*?|gather\*?|multline\*?|alignat\*?)\}([\s\S]*?)\\end\{\1\}/g;
  output = output.replace(environmentPattern, (_whole, env: string, content: string) => {
    let body = content.replace(/\\label\{[^}]*\}/g, '');
    body = body.replace(/\\\(\s*,\s*and\\\s+/gi, String.raw`\text{, and }`);
    body = body.replace(/\\\(\s*and\\\s+/gi, String.raw`\text{and }`);
    // Do not rewrite equations containing HTML tags: they need content-level review
    // rather than silently changing the source's scientific meaning.
    if (/<[^>]*>/.test(body)) return `\\begin{${env}}${content}\\end{${env}}`;
    const latex = env === 'equation' || env === 'equation*' ? body.trim() : `\\begin{${env}}${body}\\end{${env}}`;
    return `<div class="drbulja-scientific-equation">\\[${escapeText(latex)}\\]</div>`;
  });
  return output;
}

/**
 * WordPress frequently exports an entire numbered bibliography as ONE <p> with
 * newline-separated entries. HTML collapses those newlines into spaces.
 * Split only paragraphs whose items all start with a numbered reference label;
 * leave prose, inline citations and existing structured lists untouched.
 */
export function formatScientificReferenceEntries(html: string): string {
  return html.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (whole, _attrs: string, inner: string) => {
    const parts = inner.split(/\s*(?:\r?\n|<br\s*\/?>)\s*(?=\[\d{1,3}\](?:\s|&nbsp;))/gi)
      .map(part => part.trim()).filter(Boolean);
    if (parts.length < 2 || !parts.every(part => /^\[\d{1,3}\](?:\s|&nbsp;)/.test(part))) return whole;
    const numbers = parts.map(part => Number(part.match(/^\[(\d{1,3})\]/)?.[1]));
    if (new Set(numbers).size !== numbers.length) return whole;
    return `<div class="drbulja-reference-list">${parts.map(part => `<p class="drbulja-reference-entry">${part}</p>`).join('')}</div>`;
  });
}

/** Anchor citation labels only when the document actually has a matching entry. */
export function linkScientificReferences(html: string): string {
  // Supports both plain 'References:' from WordPress and semantic headings.
  const marker = /<h[2-6](?:\s[^>]*)?>(?:\s*<(?:strong|em)>)*\s*(?:References|Bibliography)\s*:?(?:<\/(?:strong|em)>)*\s*<\/h[2-6]>|(?:^|>|\n)\s*(?:References|Bibliography)\s*:/gi;
  let lastEnd = -1;
  for (const found of html.matchAll(marker)) lastEnd = (found.index ?? 0) + found[0].length;
  if (lastEnd < 0) return html;
  const before = html.slice(0, lastEnd);
  const references = formatScientificReferenceEntries(html.slice(lastEnd));
  const ids = new Set<number>();
  // Only a numbered citation at the start of a line/HTML text block is an entry.
  const refsWithAnchors = references.split(/(<[^>]+>)/g).map(segment => {
    if (segment.startsWith('<')) return segment;
    return segment.replace(/(^|\n\s*)\[(\d{1,3})\](?=\s|$)/g, (_match, lead: string, index: string) => {
      const id = Number(index);
      if (ids.has(id)) return `${lead}[${index}]`;
      ids.add(id);
      return `${lead}<span id="drbulja-ref-${id}" class="drbulja-reference-target">[${index}]</span>`;
    });
  }).join('');
  if (!ids.size) return html;
  // Citation groups may include single sources [3], lists [1, 3], or ranges
  // [3-5], [3–5], and [3—5]. Link every number only when all represented
  // references exist. Preserve the source's compact formatting and punctuation.
  const linkedBody = before.split(/(<[^>]+>)/g).map(segment => {
    if (segment.startsWith('<')) return segment;
    return segment.replace(/\[(\d{1,3}(?:\s*(?:,|[-–—])\s*\d{1,3})*)\]/g, (whole, group: string) => {
      const parts = group.split(/(\s*(?:,|[-–—])\s*)/);
      const numbers = parts.filter((_part, i) => i % 2 === 0).map(Number);
      const separators = parts.filter((_part, i) => i % 2 === 1);
      if (!numbers.length) return whole;

      const referenced = new Set<number>(numbers);
      for (let i = 0; i < separators.length; i++) {
        if (!/[-–—]/.test(separators[i])) continue;
        const start = numbers[i];
        const end = numbers[i + 1];
        // Limit expansion of malformed/unreasonably large ranges.
        if (end <= start || end - start > 100) return whole;
        for (let ref = start; ref <= end; ref++) referenced.add(ref);
      }
      if (![...referenced].every(ref => ids.has(ref))) return whole;

      // Keep [3-5] readable as a compact range. Clicking anywhere in the
      // range jumps to its first reference; each entry below remains distinct.
      let rendered = '';
      for (let i = 0; i < numbers.length; i++) {
        const ref = numbers[i];
        const separator = separators[i];
        if (separator && /[-–—]/.test(separator)) {
          const end = numbers[i + 1];
          const original = `${ref}${separator}${end}`;
          rendered += `<a class="drbulja-citation" href="#drbulja-ref-${ref}" aria-label="Go to references ${ref} through ${end}">${original}</a>`;
          i++;
          if (i < separators.length) rendered += separators[i];
        } else {
          rendered += `<a class="drbulja-citation" href="#drbulja-ref-${ref}" aria-label="Go to reference ${ref}">${ref}</a>`;
          if (separator) rendered += separator;
        }
      }
      return `[${rendered}]`;
    });
  }).join('');
  return linkedBody + refsWithAnchors;
}

/**
 * WordPress patent exports frequently place header fields on newline-separated
 * lines without HTML block tags. HTML collapses these newlines into spaces.
 * Only format a consecutive, labelled metadata block at the VERY START of the
 * article; do not split Abstract or normal scientific paragraphs.
 * Runs after safeScientificHtml(), so the HTML below is already sanitised.
 */
const PATENT_FIELDS = /^(?:Patent number|Publication number|Patent Publication Number|Patent Grant number|Type|Filed|Date of Patent|Publication Date|Application Number|Applicant|Assignee|Assignees|Inventors|Primary Examiner|Assistant Examiner)$/i;
const PATENT_LINE = /^\s*<strong>([^<]+)<\/strong>([\s\S]*)$/i;

export function formatPatentMetadata(html: string): string {
  // Only metadata at the document start. A few WordPress entries surround
  // the entire metadata group with one <b> ... </b> tag.
  const normalized = html.replace(/^\s*<b>\s*(?=<strong>)/i, '');
  const hadBoldWrapper = normalized !== html;
  const lines = normalized.split(/\r?\n/);
  const fields: string[] = [];
  let index = 0;
  for (; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) break;
    const parsed = line.match(PATENT_LINE);
    if (!parsed || !PATENT_FIELDS.test(parsed[1].replace(/(?:\s|&nbsp;|&#160;|\u00a0|:)+$/gi, '').trim())) break;
    // A single b wrapper can close at the last field; don't lose the last value.
    const value = hadBoldWrapper ? line.replace(/<\/b>\s*$/i, '') : line;
    fields.push(`<div class="drbulja-patent-meta-row">${value}</div>`);
  }
  // Require multiple adjacent known fields to avoid touching ordinary prose.
  if (fields.length < 2) return html;
  return `<div class="drbulja-patent-meta" aria-label="Patent information">${fields.join('')}</div>` + lines.slice(index).join('\n');
}


/**
 * Recover a legacy WordPress bibliography with 52 independent sources. In the
 * WordPress export all sources were labelled [1], and its last three _edn
 * links restarted at 1/1/2. The 50..52 alignment is positional, not a claim
 * that the broken Word IDs uniquely identify a particular bibliography item.
 *
 * This compatibility path is needed for entries already stored in EmDash:
 * changing seed.json alone does not update an existing database.
 */
export function repairLegacyEndnotes(html: string): string {
  const heading = /<h[2-6][^>]*>\s*(?:<strong>)?\s*References\s*(?:<\/strong>)?\s*<\/h[2-6]>/i.exec(html);
  if (!heading || heading.index === undefined) return html;
  const headEnd = heading.index + heading[0].length;
  let body = html.slice(0, heading.index);
  let bibliography = html.slice(headEnd);
  const repeated = [...bibliography.matchAll(/(?:^|<br\s*\/?>\s*<br\s*\/?>|\n)[ \t]*\[1\][ \t]+/gm)];
  const oldLinks = [...body.matchAll(/<a\b[^>]*href="#_edn(\d+)"[^>]*>[\s\S]*?<\/a>/gi)];
  const signature = repeated.length === 52 && oldLinks.length === 52 &&
    oldLinks.slice(0, 49).every((m, i) => Number(m[1]) === i + 1) &&
    oldLinks.slice(49).map(m => Number(m[1])).join(',') === '1,1,2';
  if (signature) {
    // The sanitizer retains these text lines, but may insert <br> between
    // paragraphs. Preserve the original bibliography text (including links).
    const parts = repeated.map((m, i) => {
      const begin = (m.index ?? 0) + m[0].length;
      const end = i + 1 < repeated.length ? (repeated[i + 1].index ?? bibliography.length) : bibliography.length;
      const value = bibliography.slice(begin, end).trim().replace(/^(?:<br\s*\/?\s*>\s*)+/gi, '').replace(/(?:<br\s*\/?\s*>\s*)+$/gi, '');
      return `<p class="drbulja-reference-entry">[${i + 1}] ${value}</p>`;
    });
    bibliography = `<div class="drbulja-reference-list">${parts.join('')}</div>`;
    for (let index = oldLinks.length - 1; index >= 0; index--) {
      const m = oldLinks[index];
      const number = index + 1;
      let replacement = m[0].replace(/href="#_edn\d+"/i, `href="#drbulja-ref-${number}"`);
      if (number >= 50) {
        const roman = ['l', 'li', 'lii'][number - 50];
        replacement = replacement.replace(/\[(?:i|ii)\]/i, `[${roman}]`);
      }
      const start = m.index ?? 0;
      body = body.slice(0, start) + replacement + body.slice(start + m[0].length);
    }
  }
  // Roman links become first-class clickable citations, including content
  // already normalized in seed.json. Preserve their visible Roman numerals.
  body = body.replace(/<a\b([^>]*\bhref="#drbulja-ref-\d+"[^>]*)>([\s\S]*?)<\/a>/gi,
    (whole, attrs: string, inner: string) =>
      /\[[ivxlcdm]+\]/i.test(inner)
        ? `<a${attrs.replace(/\sclass="[^"]*"/gi, '')} class="drbulja-citation">${inner}</a>`
        : whole);
  return body + html.slice(heading.index, headEnd) + bibliography;
}

export function enhanceScientificHtml(sanitisedHtml: string): string {
  return linkScientificReferences(repairLegacyEndnotes(normalizeScientificMath(formatPatentMetadata(sanitisedHtml))));
}
