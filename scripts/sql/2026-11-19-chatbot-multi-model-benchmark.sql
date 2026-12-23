-- Admin-only Multi-Model Benchmark. This D1 schema is isolated from the
-- public chatbot quality gate and does not alter existing CMS/index tables.
-- Tables are also initialized idempotently at first Admin benchmark request.
CREATE TABLE IF NOT EXISTS chatbot_benchmark_runs (
 id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'running',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 completed_at TEXT, question_count INTEGER NOT NULL DEFAULT 20,
 model_count INTEGER NOT NULL DEFAULT 3
);
CREATE TABLE IF NOT EXISTS chatbot_benchmark_cases (
 run_id TEXT NOT NULL, case_id INTEGER NOT NULL, question TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', locked_at TEXT,
 attempts INTEGER NOT NULL DEFAULT 0, evidence_json TEXT,
 top_score REAL, retrieval_reason TEXT, error TEXT,
 PRIMARY KEY(run_id,case_id)
);
CREATE TABLE IF NOT EXISTS chatbot_benchmark_answers (
 run_id TEXT NOT NULL, case_id INTEGER NOT NULL, model TEXT NOT NULL,
 model_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
 answer TEXT NOT NULL DEFAULT '', citations_json TEXT NOT NULL DEFAULT '[]',
 citation_valid INTEGER NOT NULL DEFAULT 0, input_tokens INTEGER,
 output_tokens INTEGER, latency_ms INTEGER, error TEXT,
 finished_at TEXT,
 PRIMARY KEY(run_id,case_id,model)
);
CREATE INDEX IF NOT EXISTS idx_chatbot_benchmark_cases_queue ON chatbot_benchmark_cases(run_id,status,case_id);
CREATE INDEX IF NOT EXISTS idx_chatbot_benchmark_runs_latest ON chatbot_benchmark_runs(created_at DESC);
