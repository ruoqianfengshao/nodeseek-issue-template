CREATE INDEX IF NOT EXISTS idx_machine_configs_created_at
  ON machine_configs (created_at DESC, id DESC);
