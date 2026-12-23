-- Manually configure verified rate cards for actual provider model IDs.
-- No invented prices: estimate remains NULL until a valid rate is configured.
CREATE TABLE model_rates (
 model TEXT NOT NULL, effective_from TEXT NOT NULL,
 input_usd_per_million REAL NOT NULL CHECK(input_usd_per_million>=0),
 cached_input_usd_per_million REAL NOT NULL CHECK(cached_input_usd_per_million>=0),
 output_usd_per_million REAL NOT NULL CHECK(output_usd_per_million>=0),
 source_url TEXT NOT NULL,
 PRIMARY KEY(model,effective_from)
);
CREATE VIEW ai_usage_estimates AS
SELECT u.*,
 CASE WHEN r.model IS NULL OR u.input_tokens IS NULL OR u.output_tokens IS NULL
 OR (u.cached_tokens IS NULL AND r.cached_input_usd_per_million<>r.input_usd_per_million)
 OR COALESCE(u.cached_tokens,0)>u.input_tokens THEN NULL
 ELSE ((u.input_tokens-COALESCE(u.cached_tokens,0))*r.input_usd_per_million + COALESCE(u.cached_tokens,0)*r.cached_input_usd_per_million + u.output_tokens*r.output_usd_per_million)/1000000.0 END AS estimated_cost_usd
 FROM ai_usage u LEFT JOIN model_rates r ON r.model=u.model AND r.effective_from=(SELECT MAX(x.effective_from) FROM model_rates x WHERE x.model=u.model AND x.effective_from<=u.created_at);
