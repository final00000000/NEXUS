CREATE TABLE task_runs(
 id TEXT PRIMARY KEY,
 task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
 agent_id TEXT REFERENCES agents(id) ON DELETE SET NULL,
 title TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('shell','command','codex','gemini')),
 cwd TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('running','success','failed','cancelled','interrupted')),
 pid INTEGER,
 exit_code INTEGER,
 error TEXT,
 created_at TEXT NOT NULL,
 finished_at TEXT,
 duration_ms INTEGER CHECK(duration_ms>=0)
);
CREATE INDEX idx_runs_created ON task_runs(created_at DESC);
CREATE INDEX idx_runs_agent ON task_runs(agent_id,status);
CREATE TABLE run_logs(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 run_id TEXT NOT NULL REFERENCES task_runs(id) ON DELETE CASCADE,
 content TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX idx_run_logs ON run_logs(run_id,seq);
