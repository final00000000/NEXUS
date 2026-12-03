CREATE TABLE model_options (
    model_id TEXT PRIMARY KEY REFERENCES model_configs(id) ON DELETE CASCADE,
    max_output_tokens INTEGER NOT NULL DEFAULT 1024 CHECK(max_output_tokens BETWEEN 1 AND 32768),
    system_prompt TEXT NOT NULL DEFAULT '' CHECK(length(system_prompt) <= 8000),
    supports_system INTEGER NOT NULL DEFAULT 1 CHECK(supports_system IN (0,1)),
    updated_at TEXT NOT NULL
);
CREATE TABLE model_calls (
    id TEXT PRIMARY KEY,
    model_id TEXT NOT NULL REFERENCES model_configs(id) ON DELETE RESTRICT,
    kind TEXT NOT NULL CHECK(kind IN ('test','generate')),
    status TEXT NOT NULL CHECK(status IN ('running','success','failed','cancelled','interrupted')),
    input_tokens INTEGER CHECK(input_tokens >= 0),
    output_tokens INTEGER CHECK(output_tokens >= 0),
    duration_ms INTEGER CHECK(duration_ms >= 0),
    error_code TEXT,
    created_at TEXT NOT NULL,
    finished_at TEXT
);
CREATE INDEX idx_model_calls_time ON model_calls(created_at DESC);
ALTER TABLE token_usage ADD COLUMN usage_reported INTEGER NOT NULL DEFAULT 1 CHECK(usage_reported IN (0,1));
