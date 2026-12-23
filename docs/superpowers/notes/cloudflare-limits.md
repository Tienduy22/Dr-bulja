# Cloudflare APIs — checked 2026-11-12

- Cloudflare Workers AI text embedding model: `@cf/baai/bge-m3`, expected 1,024-dimensional dense vectors. The integration validates the actual output dimension and errors rather than storing the wrong shape.
- Generation: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, non-streamed responses, `max_tokens=600`, `temperature=0.2`. The current model documentation lists a 24,000-token context window.
- Vectorize Worker binding: `env.CHATBOT_VECTORS.upsert([{id,values,metadata}])`, `query(vector,{topK,returnMetadata})`, `getByIds(ids)`, `deleteByIds(ids)`. Deletions and upserts may take seconds to become visible.
- Operational choice: 1,024 dimensions, cosine distance, topK=12 (select max six chunks / three per page), ~280–420 words per chunk. Actual score threshold starts at 0.69 but is not a validated cutoff; use golden tests.
- Check live quotas, request limitations, account entitlement and pricing prior to deployment. No production Cloudflare account tools were available in this build session.

References:
- https://developers.cloudflare.com/ai/models/%40cf/baai/bge-m3/
- https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/
- https://developers.cloudflare.com/vectorize/reference/client-api/
