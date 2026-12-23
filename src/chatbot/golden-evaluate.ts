import type {Retrieval} from './retrieve.ts';
export function evaluateGolden(sample:{type:string;expected_url?:string},retrieval:Retrieval){
 const expected=sample.expected_url??null;
 const observed=retrieval.evidence.filter(x=>x.kind==='chunk').map(x=>x.url);
 const expectedCandidate=retrieval.topCandidates?.find(c=>c.url===expected);
 const passed=sample.type==='out_of_scope'?retrieval.evidence.length===0:!!expected&&observed.includes(expected);
 let reason:string;
 if(sample.type==='out_of_scope')reason=passed?'correct_rejection':'unrelated_evidence_selected';
 else if(passed)reason=retrieval.retrievalMode==='exact_title'?'exact_title_match':'vector_retrieval_match';
 else if(expectedCandidate)reason=expectedCandidate.status;
 else if(retrieval.exactTitleAmbiguous)reason='ambiguous_exact_title';
 else if(retrieval.exactTitle&&!retrieval.evidence.some(x=>x.url===expected))reason='exact_title_not_indexed_or_unpublished';
 else reason=retrieval.retrievalMode==='vector'?'not_in_selected_vector_documents':'expected_page_not_in_top_8';
 return {passed,reason,expected_url:expected,observed_urls:retrieval.evidence.map(x=>x.url),expected_rank:expectedCandidate?.rank??null,expected_score:expectedCandidate?.score??null,top_score:retrieval.topScore,threshold:retrieval.threshold,matched_chunks:retrieval.matchedChunks,matched_catalog:retrieval.matchedCatalog,retrieval_mode:retrieval.retrievalMode,top_candidates:retrieval.topCandidates??[]};
}
