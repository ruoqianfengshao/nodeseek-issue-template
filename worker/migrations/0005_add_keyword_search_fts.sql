CREATE VIRTUAL TABLE IF NOT EXISTS machine_configs_fts USING fts5(
  normalized_vendor,
  normalized_model,
  content='machine_configs',
  content_rowid='id',
  tokenize='trigram'
);

INSERT INTO machine_configs_fts(rowid, normalized_vendor, normalized_model)
SELECT id, normalized_vendor, normalized_model FROM machine_configs;

CREATE INDEX IF NOT EXISTS idx_machine_configs_model_created
  ON machine_configs (normalized_model, created_at DESC, id DESC);

CREATE TRIGGER IF NOT EXISTS machine_configs_fts_ai AFTER INSERT ON machine_configs BEGIN
  INSERT INTO machine_configs_fts(rowid, normalized_vendor, normalized_model)
  VALUES (new.id, new.normalized_vendor, new.normalized_model);
END;

CREATE TRIGGER IF NOT EXISTS machine_configs_fts_ad AFTER DELETE ON machine_configs BEGIN
  INSERT INTO machine_configs_fts(machine_configs_fts, rowid, normalized_vendor, normalized_model)
  VALUES ('delete', old.id, old.normalized_vendor, old.normalized_model);
END;

CREATE TRIGGER IF NOT EXISTS machine_configs_fts_au AFTER UPDATE OF normalized_vendor, normalized_model ON machine_configs BEGIN
  INSERT INTO machine_configs_fts(machine_configs_fts, rowid, normalized_vendor, normalized_model)
  VALUES ('delete', old.id, old.normalized_vendor, old.normalized_model);
  INSERT INTO machine_configs_fts(rowid, normalized_vendor, normalized_model)
  VALUES (new.id, new.normalized_vendor, new.normalized_model);
END;
