import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {approvedUi,approvedUiScriptDictionary} from '../src/site/config/approved-ui-copy.ts';
import {chatCopy,chatWidgetDictionary} from '../src/site/config/chat-widget-copy.ts';
import {servicesParagraph} from '../src/site/config/approved-services-copy.ts';
const root=resolve(fileURLToPath(new URL('..', import.meta.url)));
const read=(path)=>readFileSync(resolve(root,path),'utf8');
const locales=JSON.parse(read('src/site/config/locale-registry.json')).locales;
const pages=['Researches','Patents','Workshops','Tutorials','Solutions','Products','Services'];
const missing=[];let uiUses=0,chatUses=0;
for (const page of pages){
 const path=`src/site/compositions/Approved${page}.astro`;
 const source=read(path);
 assert.match(source,/data-ui-copy=\{JSON\.stringify\(approvedUiScriptDictionary\(locale\)\)\}/,`${page}: scripts use locale dictionary`);
 assert.match(source,/title=\{locale === "en" \? t\(/,`${page}: localized title binding`);
 assert.match(source,/description=\{t\("/,`${page}: translated approved hero description`);
 const matches=[...source.matchAll(/\bt\(["']((?:\\.|[^"'])+)["']\)/g)];
 for(const match of matches){for(const locale of locales){
  try{assert.ok(approvedUi(locale,match[1]),`${locale}/${match[1]}`)}catch(e){missing.push(`${page}/${locale}: ${match[1]} ${e.message}`)}
 }uiUses++}
 const js=read(`public/drb-approved/assets/pages/${page.toLowerCase()}/site.js`);
 assert.match(js,/const drbUi=/,`${page}: public interaction localized`);
 const dictionary=approvedUiScriptDictionary('ja');
 for(const match of js.matchAll(/drbUi\("([^"]+)"\)/g)){
  if(!Object.hasOwn(dictionary,match[1]))missing.push(`${page}/js: missing ${match[1]}`);
 }
}
const chat=read('src/site/shell/ChatWidget.astro');
assert.match(chat,/data-chat-copy=\{JSON\.stringify\(dictionary\)\}/);
assert.match(chat,/pageLocale:document\.documentElement\.lang/);
for(const match of chat.matchAll(/(?:\bt|\bs)\(["']((?:\\.|[^"'])+)["']\)/g)){
 for(const locale of locales){try{assert.ok(chatCopy(locale,match[1]))}catch(e){missing.push(`chat/${locale}: ${match[1]} ${e.message}`)}}chatUses++;
}
for(const path of ["src/site/compositions/PostDetail.astro","src/site/compositions/PageDetail.astro","src/site/compositions/ProductDetail.astro","src/site/compositions/AboutLanding.astro","src/site/shell/ApprovedGlobalFooter.astro","src/site/shell/SiteHeader.astro","src/site/shell/SiteFooter.astro"]){
 for(const match of read(path).matchAll(/\bt\(["']((?:\\.|[^"'])+)["']\)/g)){for(const locale of locales) assert.ok(approvedUi(locale,match[1]));uiUses++;}
}
for(const locale of locales){
 for(const key of ["Application","Grant","Undated"]) assert.ok(approvedUi(locale,key));
 const dict=chatWidgetDictionary(locale);
 assert.ok(Object.keys(dict).length>=49,`${locale}: complete chatbot UI keys`);
 assert.equal(Object.values(approvedUiScriptDictionary(locale)).length,33,`${locale}: JS dictionary includes 33 keys`);
 for(let i=0;i<6;i++)assert.ok(servicesParagraph(locale,i)?.length>15,`${locale}: Services paragraph ${i}`);
}
assert.match(read('src/pages/[section].astro'),/props=\{title:pageData\.title,summary:pageData\.excerpt/);
assert.match(read('src/pages/products/index.astro'),/title=\{pageData\.title\}/);
assert.match(read('src/pages/[section].astro'),/aboutV5Html=\{pageData\.about_v5_html\}/,'Localized approved About HTML must be rendered');
for (const page of pages){assert.match(read(`src/site/compositions/Approved${page}.astro`), /\\p\{L\}/,'Unicode-safe archive group identifiers');}

assert.deepEqual(missing,[],missing.join('\n'));
console.log(`PASS: ${locales.length} locales, ${pages.length} archive compositions, ${uiUses} UI usages, ${chatUses} chatbot usages, 6 Services paragraphs per locale, route/hero bindings and JS copy`);
