-- Rollback 002: Reverts Migration 002 schema additions safely without affecting Migration 001 or base tables.

DROP TABLE IF EXISTS evaluation_events;

ALTER TABLE visits
    DROP FOREIGN KEY fk_visits_eval_sender,
    DROP FOREIGN KEY fk_visits_prev_visit,
    DROP INDEX idx_visits_eval_status,
    DROP INDEX idx_visits_site_type_attempt,
    DROP COLUMN external_quotation_url,
    DROP COLUMN external_quotation_ref,
    DROP COLUMN rejection_reason,
    DROP COLUMN evaluation_comments,
    DROP COLUMN evaluator_ref,
    DROP COLUMN evaluated_at,
    DROP COLUMN evaluation_sent_by,
    DROP COLUMN evaluation_sent_at,
    DROP COLUMN evaluation_status,
    DROP COLUMN previous_visit_id,
    DROP COLUMN attempt_number;
