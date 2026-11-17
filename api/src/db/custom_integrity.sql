-- =============================================================================
-- MeetPilot — Custom Integrity SQL
-- =============================================================================
-- Apply AFTER Drizzle migrations have been applied.
-- Run via psql using DATABASE_URL_DIRECT, or paste into Neon SQL Editor.
-- Safe to re-run: all functions use CREATE OR REPLACE; triggers use DROP IF EXISTS.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. updated_at auto-maintenance
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_workspaces_updated_at ON workspaces;
CREATE TRIGGER trg_workspaces_updated_at
  BEFORE UPDATE ON workspaces
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_meetings_updated_at ON meetings;
CREATE TRIGGER trg_meetings_updated_at
  BEFORE UPDATE ON meetings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_action_items_updated_at ON action_items;
CREATE TRIGGER trg_action_items_updated_at
  BEFORE UPDATE ON action_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_jobs_updated_at ON ai_jobs;
CREATE TRIGGER trg_ai_jobs_updated_at
  BEFORE UPDATE ON ai_jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. meetings.completed_at — set automatically when status transitions to 'completed'
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_meeting_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.processing_status = 'completed' AND OLD.processing_status <> 'completed' THEN
    NEW.completed_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_meetings_completed_at ON meetings;
CREATE TRIGGER trg_meetings_completed_at
  BEFORE UPDATE ON meetings
  FOR EACH ROW EXECUTE FUNCTION set_meeting_completed_at();

-- ---------------------------------------------------------------------------
-- 3. Meetings cannot be deleted (D7, §4.1 — unconditional, no bypass)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_meeting_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Meetings cannot be deleted (D7)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_meeting_delete ON meetings;
CREATE TRIGGER trg_prevent_meeting_delete
  BEFORE DELETE ON meetings
  FOR EACH ROW EXECUTE FUNCTION prevent_meeting_delete();

-- ---------------------------------------------------------------------------
-- 4. meeting_transcripts are immutable — no UPDATE allowed (D7, §4.2)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_transcript_update()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Meeting transcripts are immutable and cannot be updated';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_transcript_update ON meeting_transcripts;
CREATE TRIGGER trg_prevent_transcript_update
  BEFORE UPDATE ON meeting_transcripts
  FOR EACH ROW EXECUTE FUNCTION prevent_transcript_update();

-- ---------------------------------------------------------------------------
-- 5. meeting_analyses are immutable — no UPDATE allowed (D7, §4.2)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_analysis_update()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Meeting analyses are immutable and cannot be updated';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_analysis_update ON meeting_analyses;
CREATE TRIGGER trg_prevent_analysis_update
  BEFORE UPDATE ON meeting_analyses
  FOR EACH ROW EXECUTE FUNCTION prevent_analysis_update();
