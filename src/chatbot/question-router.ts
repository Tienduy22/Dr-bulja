/** Deterministic intent routing; this function never decides factual answers. */
export type CmsCollection='products'|'services'|'posts';
export type CmsSubject={collection:CmsCollection;taxonomy?:'category'|'line'|'type';term?:'researches'|'tutorials'|'patents'|'workshops'|'solutions'|'antenna-design'|'rf-filters'|'rf-power-dividers';label:string;archive:string};
export type QuestionRoute=
 | {kind:'rag';reason:string}
 | {kind:'about_lookup';reason:string;entity:string}
 | {kind:'cms_count'|'cms_list';reason:string;subject:CmsSubject};

export const SUBJECTS={
 products:{collection:'products',label:'products',archive:'/products/'},
 services:{collection:'services',label:'services',archive:'/services/'},
 posts:{collection:'posts',label:'posts',archive:'/posts/'},
 researches:{collection:'posts',taxonomy:'category',term:'researches',label:'research posts',archive:'/researches/'},
 tutorials:{collection:'posts',taxonomy:'category',term:'tutorials',label:'tutorials',archive:'/tutorials/'},
 patents:{collection:'posts',taxonomy:'category',term:'patents',label:'patent posts',archive:'/patents/'},
 workshops:{collection:'posts',taxonomy:'category',term:'workshops',label:'workshop posts',archive:'/workshops/'},
 solutions:{collection:'posts',taxonomy:'category',term:'solutions',label:'solution posts',archive:'/solutions/'},
 filters:{collection:'products',taxonomy:'type',term:'rf-filters',label:'RF filter products',archive:'/type/rf-filters/'},
 dividers:{collection:'products',taxonomy:'type',term:'rf-power-dividers',label:'RF power divider products',archive:'/type/rf-power-dividers/'},
 antenna:{collection:'services',taxonomy:'line',term:'antenna-design',label:'antenna design services',archive:'/services/?line=antenna-design'}
} as const satisfies Record<string,CmsSubject>;

function subjectFor(q:string):CmsSubject|null{
 if(/\btutorials?\b/.test(q))return SUBJECTS.tutorials;
 if(/\bpatents?\b/.test(q))return SUBJECTS.patents;
 if(/\bworkshops?\b/.test(q))return SUBJECTS.workshops;
 if(/\bsolutions?\b/.test(q))return SUBJECTS.solutions;
 if(/\b(?:rf|microwave)\s+filters?\b/.test(q)&&/\b(?:products?|models?|devices?|catalog(?:ue)?)\b/.test(q))return SUBJECTS.filters;
 if(/\b(?:power dividers?|power splitters?)\b/.test(q)&&/\b(?:products?|models?|devices?|catalog(?:ue)?)\b/.test(q))return SUBJECTS.dividers;
 if(/\b(research(?:es)?|research posts?|research publications?|scientific papers?)\b/.test(q))return SUBJECTS.researches;
 if(/\bantenna\b.{0,55}\bservices?\b|\bservices?\b.{0,55}\bantenna\b/.test(q))return SUBJECTS.antenna;
 if(/\bproducts?\b/.test(q))return SUBJECTS.products;
 if(/\bservices?\b/.test(q))return SUBJECTS.services;
 if(/\bposts?\b|\barticles?\b/.test(q))return SUBJECTS.posts;
 return null;
}
export function routeQuestion(question:string):QuestionRoute{
 const q=question.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
 const subject=subjectFor(q);
 // A single CMS subject cannot safely answer a request about several
 // different collections/taxonomies. Never silently return only the first.
 const crossSubject=/(?:products?\s+(?:and|&)\s+(?:tutorials?|research(?:es)?|posts?|services?)|(?:tutorials?|research(?:es)?|posts?|services?)\s+(?:and|&)\s+products?|tutorials?\s+(?:and|&)\s+research(?:es)?|research(?:es)?\s+(?:and|&)\s+tutorials?)/.test(q);
 if(crossSubject)return {kind:'rag',reason:'multi_subject_query_needs_explicit_aggregation'};
 const count=/\bhow many\b|\b(?:total number|number|count) of\b|\b(?:total|count)\b.{0,30}\b(?:products?|posts?|tutorials?|services?)\b/.test(q);
 if(count&&subject)return {kind:'cms_count',reason:'exact_published_count',subject};
 const list=/\b(?:list|show|enumerate|browse|name)\b.{0,70}\b(?:tutorials?|products?|services?|research(?:es)?|patents?|workshops?|solutions?|posts?|articles?)\b|\bwhich\b.{0,75}\b(?:services?|tutorials?|products?)\b|\bwhat\s+(?:types|kinds)\s+of\b.{0,55}\bservices?\b|\b(?:all|available|published)\b.{0,50}\b(?:tutorials?|products?|services?)\b|\bwhat\s+(?:products?|services?|tutorials?)\b|\bwhat\s+(?:does|do)\s+dr\.?\s*bulja\s+(?:offer|provide)\b/.test(q);
 if(list&&subject)return {kind:'cms_list',reason:'published_catalog_list',subject};
 const namedOrganization=/\b(?:nokia(?: bell labs?| bell laboratories)?|tyndall|university of essex|arqkos)\b/.test(q);
 const biographical=/\b(?:who|what|where|when|role|responsibilit|career|background|profile|work|worked|study|studied|ph\.?d|thesis|education|professional|about|experience)\b/.test(q);
 // Language normalization can render "Giới thiệu về ông Bulja" as
 // "Introduce Mr. Bulja" or "Tell me about Bulja". Neither wording should
 // fall through to generic Vector RAG when the published About page exists.
 // Keep the biography-intent requirement so a technical question mentioning
 // the surname is not incorrectly routed to the About page.
 const person=/(?:\bsenad\s+bulja\b|\b(?:dr|doctor|mr|prof(?:essor)?)\.?\s+bulja\b|\bbulja\b)/.test(q);
 const biographyIntent=/\b(?:who\s+is|introduce|introduction|tell\s+(?:me|us)\s+about|describe|overview|biograph\w*|background|profile|career|professional|academic|education|employment|thesis|ph\.?d)\b/.test(q);
 const biographicalPerson=person&&biographyIntent;
 if((namedOrganization&&biographical)||biographicalPerson){
  const entity=/arqkos/.test(q)?'ArqKos':/nokia/.test(q)?'Nokia Bell Laboratories':/tyndall/.test(q)?'Tyndall National Institute':/essex/.test(q)?'University of Essex':'Dr. Senad Bulja';
  return {kind:'about_lookup',reason:'named_profile_entity',entity};
 }
 return {kind:'rag',reason:'scientific_or_general'};
}
