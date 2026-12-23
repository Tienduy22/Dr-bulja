import {querySlots} from '../entity-slots.ts';
import {routeQuestion} from '../question-router.ts';
import {businessBoundary} from '../consultation-v3.ts';
import {calculateRF} from '../rf-calculator.ts';
import type {DialogueState} from './types.ts';
export const normalizeFaq=(q:string)=>q.normalize('NFKC').toLowerCase().trim().replace(/[?!.]+$/u,'').replace(/\s+/g,' ');
export const intents=['greeting','company_information','contact_information','service_inquiry','product_lookup','product_comparison','technical_question','technical_calculation','research_inquiry','historical_inquiry','custom_design_request','commercial_inquiry','privacy_inquiry','human_handoff','fallback'] as const;
export type Intent=typeof intents[number];
export function analyze(q:string):{intent:Intent;slots:Record<string,string[]>;followup:boolean;exactFaq:boolean} {
 const text=q.normalize('NFKC'); const normalized=normalizeFaq(text);
 const entity=querySlots(text);
 const slots:Record<string,string[]>={};
 const add=(key:string,values:string[])=>{if(values.length)slots[key]=[...new Set(values)].slice(0,8);};
 add('frequency',entity.frequencies);add('device',entity.deviceTerms);add('material',entity.chemicalFormulas);
 add('product',[...text.matchAll(/\bA\d{2}SNV\d+\b/gi)].map(m=>m[0].toUpperCase()));
 const numeric=(re:RegExp)=>[...text.matchAll(re)].map(m=>m[0].trim());
 add('power',numeric(/[-+]?\d+(?:[.,]\d+)?\s*(?:dBm|[mµμ]?W)\b/gi));
 add('temperature',numeric(/[-+−]?\d+(?:[.,]\d+)?\s*°\s*C\b/gi));
 add('loss',numeric(/(?:below|less than|under|at most|<)?\s*\d+(?:[.,]\d+)?\s*dB\b/gi));
 add('dimensions',numeric(/\d+(?:\.\d+)?\s*[×x]\s*\d+(?:\.\d+)?(?:\s*[×x]\s*\d+(?:\.\d+)?)?\s*mm\b/gi));
 const followup=/\b(?:changed|change(?:d)? to|now|previous answer|same product|other requirements remain|still use|instead of|what about it|what about that|its power|its frequency|this product|that product|what about the|how about the|and the power|and the frequency)\b/i.test(text);
 const exactFaq=!followup&&Object.keys(slots).length===0&&normalized.length<120;
 const boundary=businessBoundary(text); const route=routeQuestion(text);
 let intent:Intent='technical_question';
 if(/^\s*(?:hi|hello|hey)[!.?\s]*$/i.test(text))intent='greeting';
 else if(!/\b(?:not|never|don['’]t|do not)\b/i.test(text)&&(/\b(?:talk|speak|connect|transfer)\s+(?:me\s+)?(?:to|with)\s+(?:(?:a|an)\s+)?(?:human|agent|person|engineer|staff)\b/i.test(text)||/^(?:human agent|human support|request human support)[!.?\s]*$/i.test(text)))intent='human_handoff';
 else if(boundary?.kind==='privacy')intent='privacy_inquiry';
 else if(boundary?.kind==='commercial')intent='commercial_inquiry';
 else if(/\b(?:contact|email|phone|reach|get in touch)\b/i.test(text)&&!entity.deviceTerms.length)intent='contact_information';
 else if(calculateRF(text)||/\b(?:calculate|compute|convert)\b/i.test(text)&&/\b(?:dBm|mW|GHz|MHz|dB|W)\b/i.test(text))intent='technical_calculation';
 else if(/\b(?:custom|redesign|design|develop|prototype)\b/i.test(text)&&entity.deviceTerms.length&&/\b(?:we|our|need|require|us|my)\b/i.test(text))intent='custom_design_request';
 else if(/\b(?:compare|versus|difference|vs)\b/i.test(text))intent='product_comparison';
 else if(/\b(?:as of|in the year|history of|timeline|when was)\b/i.test(text))intent='historical_inquiry';
 else if(route.kind==='about_lookup')intent='company_information';
 else if(/\b(?:research|publications?|papers?|patents?)\b/i.test(text))intent='research_inquiry';
 else if(slots.product||/\b(?:product|catalogue|catalog)\b/i.test(text))intent='product_lookup';
 else if(/\bservices?\b/i.test(text))intent='service_inquiry';
 else if(!entity.deviceTerms.length&&!entity.frequencies.length&&!/\b(?:rf|wireless|microwave|bulja|filter|antenna|GHz|dB|telecom)\b/i.test(text))intent='fallback';
 return {intent,slots,followup,exactFaq};
}
export function nextState(prior:DialogueState,a:ReturnType<typeof analyze>):DialogueState {
 const intent=a.followup&&a.intent==='fallback'?prior.intent??a.intent:a.intent;
 // Only carry slots on explicit follow-ups, not unrelated topic switches.
 return {intent,slots:a.followup?{...prior.slots,...a.slots}:a.slots,fallbackCount:prior.fallbackCount??0,lastProducts:a.followup?prior.lastProducts:[]};
}
export function contextualQuestion(q:string,a:ReturnType<typeof analyze>,state:DialogueState,locale:string){
 if(!a.followup)return q;
 const retained=Object.entries(state.slots??{}).filter(([k])=>!a.slots[k]).map(([k,v])=>`${k}: ${v.join(', ')}`);
 const products=state.lastProducts?.length?` Previous product references (not a verified recommendation): ${state.lastProducts.join(', ')}.`:'';
 return retained.length||products?`${q}\nConversation context (customer-provided requirements, not published specifications): ${retained.join('; ')}.${products}`:q;
}
// Block obvious credentials/secret attachments; this is NOT a complete DLP detector.
export const suspectedSecret=(q:string)=>/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16})\b|\b(?:password|api[_ -]?key|secret[_ -]?key|access[_ -]?token)\s*[:=]\s*\S{5,}/i.test(q);

const localized:Record<string,{hello:RegExp;contact:RegExp;human:RegExp;follow:RegExp;service:RegExp;commercial:RegExp;privacy:RegExp;research:RegExp;compare:RegExp}>= {
 fr:{hello:/^(bonjour|salut|bonsoir)[!.? ]*$/i,contact:/contact|courriel|e-mail|téléphone/i,human:/parler (?:à|avec) (?:un|une) (?:humain|agent|conseiller)/i,follow:/maintenant|précédent|reste inchangé/i,service:/services|prestations/i,commercial:/devis|prix|contrat/i,privacy:/confidentialité|accord de confidentialité/i,research:/recherche|publication|brevet/i,compare:/compar|différence/i},
 de:{hello:/^(hallo|guten tag|guten morgen)[!.? ]*$/i,contact:/kontakt|e-mail|telefon/i,human:/mit (?:einem|einer) (?:menschen|mitarbeiter|berater) sprechen/i,follow:/jetzt|vorherig|unverändert/i,service:/dienstleistung|service/i,commercial:/angebot|preis|vertrag/i,privacy:/datenschutz|vertraulich/i,research:/forschung|publikation|patent/i,compare:/vergleich|unterschied/i},
 es:{hello:/^(hola|buenos días|buenas tardes)[!.? ]*$/i,contact:/contacto|correo|teléfono/i,human:/hablar con (?:un|una) (?:humano|agente|persona)/i,follow:/ahora|anterior|sin cambios/i,service:/servicios/i,commercial:/presupuesto|precio|contrato/i,privacy:/privacidad|confidencial/i,research:/investigación|publicación|patente/i,compare:/compar|diferencia/i},
 ja:{hello:/^(こんにちは|こんばんは|おはようございます)[！!。 ]*$/,contact:/連絡先|メール|電話/,human:/担当者と話|人間の担当者/,follow:/変更|前回|そのまま|今度/,service:/サービス/,commercial:/見積|価格|契約/,privacy:/機密|プライバシー/,research:/研究|論文|特許/,compare:/比較|違い/},
 ko:{hello:/^(안녕|안녕하세요|안녕하십니까)[!?. ]*$/,contact:/연락처|이메일|전화/,human:/상담원과 연결|직원과 상담/,follow:/변경|이전|그대로|이제/,service:/서비스/,commercial:/견적|가격|계약/,privacy:/기밀|개인정보/,research:/연구|논문|특허/,compare:/비교|차이/},
 'zh-cn':{hello:/^(你好|您好)[！!。 ]*$/,contact:/联系|邮箱|电话/,human:/转人工|人工客服/,follow:/更改|改为|之前|保持不变|现在/,service:/服务/,commercial:/报价|价格|合同/,privacy:/隐私|保密/,research:/研究|论文|专利/,compare:/比较|区别/}
};
const localeDomain:Record<string,{company:RegExp;product:RegExp;technical:RegExp;calc:RegExp;historical:RegExp;custom:RegExp;research:RegExp;privacy:RegExp}>= {
 fr:{company:/qui est|parcours professionnel|biographie/i,product:/catalogue|produits?/i,technical:/filtre|antenne|résonateur/i,calc:/calcul|convert/i,historical:/\b(?:au|en)\s+(?:19|20)\d{2}/i,custom:/sur mesure|concevoir|prototyp/i,research:/publications?|recherche|brevets?/i,privacy:/confidentiell?es?|confidentialité|vie privée/i},
 de:{company:/wer ist|werdegang|biografie/i,product:/produktkatalog|produkte/i,technical:/filter|antenne|resonator/i,calc:/berechn|rechnen|umrechn/i,historical:/im jahr|stand vom/i,custom:/kundenspezifisch|entwickeln|entwerfen/i,research:/publikation|forschung|patent/i,privacy:/datenschutz|vertraulich/i},
 es:{company:/quién es|trayectoria profesional|biografía/i,product:/catálogo|productos?/i,technical:/filtro|antena|resonador/i,calc:/calcul|conviert|convert/i,historical:/\ben (?:19|20)\d{2}/i,custom:/a medida|diseñar|personalizad/i,research:/publicacion|publicación|investigación|patente/i,privacy:/privacidad|confidencial/i},
 ja:{company:/誰ですか|経歴|プロフィール/,product:/製品|カタログ/,technical:/フィルタ|アンテナ|共振器/,calc:/計算|変換/,historical:/時点|年当時/,custom:/カスタム|設計して|試作/,research:/研究|論文|特許/,privacy:/プライバシー|機密/},
 ko:{company:/누구인가|경력|프로필/,product:/제품|카탈로그/,technical:/필터|안테나|공진기/,calc:/계산|변환/,historical:/기준|년 당시/,custom:/맞춤형|설계를 의뢰|시제품/,research:/연구|논문|특허/,privacy:/개인정보|기밀/},
 'zh-cn':{company:/是谁|职业经历|简介/,product:/产品|目录/,technical:/滤波器|天线|谐振器/,calc:/计算|转换/,historical:/截至|(?:19|20)\d{2}年/,custom:/定制|为我们设计|原型/,research:/研究|论文|专利/,privacy:/隐私|保密/}
};
export function analyzeLocale(q:string,locale='en'){
 const a=analyze(q),l=localized[locale.toLowerCase()];if(!l)return a;
 const matches=(key:keyof typeof l)=>l[key].test(q);
 const d=localeDomain[locale.toLowerCase()];const intent:Intent=matches('hello')?'greeting':matches('human')&&!/不|不要|ない|않|\b(?:ne pas|nicht|no)\b/i.test(q)?'human_handoff':(matches('privacy')||d.privacy.test(q))?'privacy_inquiry':matches('commercial')?'commercial_inquiry':matches('compare')?'product_comparison':d.historical.test(q)?'historical_inquiry':d.company.test(q)&&/bulja/i.test(q)?'company_information':d.calc.test(q)&&/dBm|mW|GHz|MHz|dB|\bW\b/i.test(q)?'technical_calculation':d.custom.test(q)&&d.technical.test(q)?'custom_design_request':(matches('research')||d.research.test(q))?'research_inquiry':matches('contact')?'contact_information':matches('service')?'service_inquiry':d.product.test(q)?'product_lookup':d.technical.test(q)?'technical_question':a.intent;
 return {...a,intent,followup:a.followup||matches('follow'),exactFaq:a.exactFaq&&!matches('follow')};
}
