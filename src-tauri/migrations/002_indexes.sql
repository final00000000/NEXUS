CREATE INDEX idx_tasks_status_created ON tasks(status,created_at DESC);
CREATE INDEX idx_tasks_agent ON tasks(agent_id);
CREATE INDEX idx_agents_model ON agents(model_id);
CREATE INDEX idx_task_logs_task_created ON task_logs(task_id,created_at);
CREATE INDEX idx_conversations_agent ON conversations(agent_id);
CREATE INDEX idx_messages_conversation_created ON messages(conversation_id,created_at);
CREATE INDEX idx_usage_created ON token_usage(created_at);
CREATE INDEX idx_usage_model_created ON token_usage(model_id,created_at);
CREATE INDEX idx_usage_task ON token_usage(task_id);
