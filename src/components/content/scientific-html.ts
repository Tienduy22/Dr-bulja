/**
 * Sanitise the legacy HTML field *read from EmDash at request time*.
 * Preserve paragraphs, headings, lists and tables. Inline external science
 * images are only output if backed by an EmDash Media ID. Seeded HTML uses
 * stable data-emdash-figure-key attributes; each key resolves to a CMS-managed
 * image field (not a static URL). Legacy local Media URLs remain supported.
 */
export interface ScientificFigureItem { key?: string; image?: unknown; }

const safeTags = new Set([
 "p","div","span","strong","b","em","i","u","s","sup","sub","small","br","hr",
 "h2","h3","h4","h5","h6","ul","ol","li","blockquote","pre","code","details","summary",
 "figure","figcaption","table","caption","thead","tbody","tfoot","tr","td","th","dl","dt","dd","a","img"
]);
const voidTags=new Set(["img","br","hr"]);
// Preserve only audited science-conversion classes; never forward arbitrary CMS classes.
const scienceClasses: Record<string, Set<string>> = {
 figure: new Set(["converted-science"]),
 // Preserve only the two audited Services layouts needed for interactive navigation and Resources grid.
 // Everything else remains restricted to the existing science allowlist.
 div: new Set(["drbulja-scientific-equation", "service-navigation", "resources", "main-features"]),
 table: new Set(["drbulja-scientific-table"]),
 details: new Set(["source-image-fallback"]),
};
function scienceClass(name:string, attrs:string):string {
 const allowed=scienceClasses[name];
 const actual=(attr(attrs,"class")??"").split(/\s+/).filter(item=>allowed?.has(item));
 return actual.length ? ` class="${actual.join(" ")}"` : "";
}
function escapeAttr(value:string){return value.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
function attr(attrs:string,name:string){
 const m=attrs.match(new RegExp("(?:^|\\s)"+name+"\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))","i"));
 return m?(m[1]??m[2]??m[3]??"").replace(/&amp;/g,"&"):null;
}
function safeLink(url:string){
 const value=url.trim();
 if(value.startsWith("/")&&!value.startsWith("//")) return value;
 if(value.startsWith("#"))return value;
 try{const u=new URL(value);return ["http:","https:","mailto:"].includes(u.protocol)?value:null}catch{return null}
}
export function safeScientificHtml(source:string, figures: Readonly<Record<string,string>> = {}):string{
 if(!source)return "";
 let input=source
  .replace(/\r\n/g,"\n")
  .replace(/(?:^|\n)\s*(?:&nbsp;|\u00a0)\s*(?=\n|$)/g,"\n")
  .replace(/\n{3,}/g,"\n\n")
  .replace(/<!--[\s\S]*?-->/g,"")
  .replace(/<(script|style|iframe|object|embed|form|button|input|textarea|select|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"")
  .replace(/<(script|style|iframe|object|embed|form|button|input|textarea|select|svg)\b[^>]*\/?\s*>/gi,"");
 const cleaned = input.replace(/<\/?[a-z][^>]*>/gi,tag=>{
  const m=tag.match(/^<\s*(\/?)\s*([a-z][a-z0-9-]*)\b([^>]*)>/i);
  if(!m)return "";
  const closing=!!m[1],name=m[2].toLowerCase(),attrs=m[3];
  if(!safeTags.has(name))return "";
  if(closing)return voidTags.has(name)?"":`</${name}>`;
  if(name==="img"){
   const figureKey=attr(attrs,"data-emdash-figure-key");
   // For keyed figures the CMS is the sole owner. Never fall back to a source URL.
   const src=figureKey ? (Object.prototype.hasOwnProperty.call(figures,figureKey) ? figures[figureKey] : "") : (attr(attrs,"src")??"");
   if(!/^\/_emdash\/api\/media\/file\/[a-zA-Z0-9_./%-]+$/.test(src))return "";
   return `<img src="${escapeAttr(src)}" alt="${escapeAttr(attr(attrs,"alt")??"")}" loading="lazy" decoding="async">`;
  }
  if(name==="a"){
   const url=safeLink(attr(attrs,"href")??"");
   return url?`<a href="${escapeAttr(url)}" rel="noopener noreferrer">`:"<a>";
  }
  if(name==="td"||name==="th"){
   const span=Number(attr(attrs,"colspan"));
   const colSpan=span>1&&span<=24?` colspan="${span}"`:"";
   const rows=Number(attr(attrs,"rowspan"));
   const rowSpan=rows>1&&rows<=100?` rowspan="${rows}"`:"";
   const scope=attr(attrs,"scope");
   const safeScope=name==="th" && (scope==="row" || scope==="col" || scope==="rowgroup" || scope==="colgroup")
     ?` scope="${scope}"`:"";
   return `<${name}${colSpan}${rowSpan}${safeScope}>`;
  }
  const id=attr(attrs,"id");
  const safeId=id&&/^[a-zA-Z][a-zA-Z0-9_-]{0,72}$/.test(id)?` id="${id}"`:"";
  // In particular, preserve <details>/<summary> nesting; otherwise HTML
  // sanitisation accidentally makes the source-image disclosure permanently visible.
  return `<${name}${safeId}${scienceClass(name,attrs)}>`;
 });
 // WordPress exported some paragraphs as unwrapped text separated by blank
 // lines. Keep those boundaries without preserving arbitrary source newlines.
 return cleaned.replace(/>([^<>]+)</g, (whole, segment: string) =>
  /\S/.test(segment)
   ? `>${segment.replace(/\n[ \t]*\n+/g, "<br><br>")}<`
   : whole
 );
}
