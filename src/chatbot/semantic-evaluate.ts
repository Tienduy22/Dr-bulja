import type {Retrieval} from './retrieve.ts';
export type SemanticAnswer={documentGrounded?:{phase:string;facets:{id:string;need:string}[];documents:string[];uncovered:string[];rejected:string[];retrievalMode:string;usedLegacy:false;evidenceSources?:{n:string;title:string;url:string;score:number;text?:string}[];mappingCoverage?:{facet:string;claims:number;quotes:number;verified:boolean}[]};status?:string;answer?:string;sources?:{url:string;n:string}[];retrieval?:{generationFailure?:string;generationCalled?:boolean;primarySource?:string|null;supportingSources?:string[];evidenceStrategy?:string;citedSources?:string[];v2FallbackUsed?:boolean;evidenceFirst?:{phase:string;generatorCalls:number;verifierCalls:number;rejected:string[];uncovered:string[];generatorCharacters?:number[];verifierCharacters?:number[]}|null}};
/** Separate retrieval and citation checks from factual verification, which is manual. */
export function evaluateSemantic(sample:{expected_url:string|null},retrieval:Retrieval,answer:SemanticAnswer){
 const hasExpectedUrl=typeof sample.expected_url==='string'&&sample.expected_url.length>0;
 const selectedChunks=retrieval.evidence.filter(e=>e.kind==='chunk');
 const grounded=answer.documentGrounded;
 const expanded=grounded?.evidenceSources??[];
 const selectedForAnswer=grounded?expanded:selectedChunks;
 const expectedRetrieved=selectedForAnswer.some(e=>e.url===sample.expected_url);
 const expectedCited=Boolean(answer.status==='answered'&&answer.sources?.some(s=>s.url===sample.expected_url));
 const validSourceUrls=new Set(selectedForAnswer.map(e=>e.url));
 const allCitationsFromEvidence=Boolean(answer.sources?.length&&answer.sources.every(s=>validSourceUrls.has(s.url)));
 const noExactTitleBypass=grounded?true:retrieval.retrievalMode!=='exact_title';
 // When no canonical URL was supplied, report retrieval/citation hygiene
 // independently; do not silently call this a factual PASS.
 const retrievalPass=noExactTitleBypass&&(hasExpectedUrl?expectedRetrieved:selectedForAnswer.length>0);
 const citationPass=hasExpectedUrl?(expectedCited&&allCitationsFromEvidence):Boolean(answer.status==='answered'&&allCitationsFromEvidence);
 const automatedPass=hasExpectedUrl&&retrievalPass&&citationPass;
 const reason=!hasExpectedUrl?'manual_source_review_required':!noExactTitleBypass?'exact_title_bypass_detected':!expectedRetrieved?'expected_source_not_selected':answer.status!=='answered'?'no_grounded_answer':!expectedCited?'expected_source_not_cited':!allCitationsFromEvidence?'invalid_citation':'citation_check_passed_manual_review_required';
 const trace=retrieval.trace;
 // The V5 retrieval does not produce legacy hybrid/FTS traces. Benchmark
 // labels must reflect actual Vectorize candidates, not a missing old trace.
 const vectorResolution=(retrieval as Retrieval & {resolution?:{mode:string;reason:string;queries:number;vectorMatches:number;candidateDocuments:number;selected:string[]}}).resolution;
 const raw=trace?.rawTopK.find(c=>c.url===sample.expected_url);
 const vectorOnlySelected=vectorResolution?.mode==='vector_only'?expectedRetrieved:Boolean(trace?.vectorOnly.some(c=>c.url===sample.expected_url));
 const hybridSelected=vectorResolution?.mode==='vector_only'?false:Boolean(trace?.hybridFinal.some(c=>c.url===sample.expected_url));
 const expectedPipelineReason=vectorResolution?.mode==='vector_only'
  ?!hasExpectedUrl?'manual_source_review_required':expectedRetrieved?'selected_by_vectorize':vectorResolution.reason
  :!hasExpectedUrl?'manual_source_review_required':!trace?'trace_unavailable':!raw?'not_in_vector_top_k':raw.status==='unpublished_source'?'unpublished_source':raw.status==='missing_or_inactive_chunk'?'missing_or_inactive_chunk':hybridSelected?'selected_by_hybrid':vectorOnlySelected?'lost_after_hybrid_reranking':raw.score<retrieval.threshold?'below_vector_threshold_or_lexical_rejected':'excluded_at_chunk_selection';
 return {requires_manual_source_review:!hasExpectedUrl,scorable:hasExpectedUrl,expected_pipeline_reason:expectedPipelineReason,vector_only_expected_selected:vectorOnlySelected,hybrid_expected_selected:hybridSelected,retrieval_trace:trace,vector_resolution:vectorResolution??null,retrieval_pass:retrievalPass,citation_pass:citationPass,automated_pass:automatedPass,manual_review_required:true,reason,expected_url:sample.expected_url,retrieval_mode:grounded?.retrievalMode??retrieval.retrievalMode,document_grounded:grounded??null,top_score:retrieval.topScore,threshold:retrieval.threshold,matched_chunks:retrieval.matchedChunks,review_evidence:selectedForAnswer.map(e=>({n:e.n,title:e.title,url:e.url,text:e.text,score:e.score})),selected_sources:selectedForAnswer.map(e=>({title:e.title,url:e.url,score:e.score})),expected_rank:retrieval.topCandidates?.find(c=>c.url===sample.expected_url)?.rank??null,expected_score:retrieval.topCandidates?.find(c=>c.url===sample.expected_url)?.score??null,top_candidates:retrieval.topCandidates??[],answer_status:answer.status??'unknown',generation_failure:answer.retrieval?.generationFailure??'not_recorded',generation_called:answer.retrieval?.generationCalled??false,generation_debug:grounded?{primarySource:grounded.documents[0]??null,supportingSources:grounded.documents.slice(1),evidenceStrategy:'document_grounded',citedSources:answer.sources?.map(s=>s.url)??[],v2FallbackUsed:false,evidenceFirst:null,documentGrounded:grounded}:answer.retrieval?{primarySource:answer.retrieval.primarySource??null,supportingSources:answer.retrieval.supportingSources??[],evidenceStrategy:answer.retrieval.evidenceStrategy??'not_recorded',citedSources:answer.retrieval.citedSources??[],v2FallbackUsed:answer.retrieval.v2FallbackUsed??false,evidenceFirst:answer.retrieval.evidenceFirst??null}:null,answer:answer.answer??'',cited_sources:answer.sources??[]};
}
