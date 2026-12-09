-- Migration 002: Survey Attempt Tracking & External Team 2 Evaluation History
-- Target Database: soledify_db (MySQL 8.0.46)
-- Non-destructive: Preserves all existing customers, sites, visits, survey_answers, visit_files, reports, and users.

-- 1. Extend visits with survey attempt tracking and external evaluation summary fields
ALTER TABLE visits
    ADD COLUMN attempt_number INT NOT NULL DEFAULT 1 AFTER visit_type,
    ADD COLUMN previous_visit_id INT NULL AFTER attempt_number,
    ADD COLUMN evaluation_status ENUM('Not Sent','Sent','In Progress','Accepted','Rejected') NOT NULL DEFAULT 'Not Sent' AFTER reviewer_comments,
    ADD COLUMN evaluation_sent_at DATETIME NULL AFTER evaluation_status,
    ADD COLUMN evaluation_sent_by INT NULL AFTER evaluation_sent_at,
    ADD COLUMN evaluated_at DATETIME NULL AFTER evaluation_sent_by,
    ADD COLUMN evaluator_ref VARCHAR(150) NULL AFTER evaluated_at,
    ADD COLUMN evaluation_comments TEXT NULL AFTER evaluator_ref,
    ADD COLUMN rejection_reason TEXT NULL AFTER evaluation_comments,
    ADD COLUMN external_quotation_ref VARCHAR(150) NULL AFTER rejection_reason,
    ADD COLUMN external_quotation_url VARCHAR(500) NULL AFTER external_quotation_ref,
    ADD INDEX idx_visits_site_type_attempt (site_id, visit_type, attempt_number),
    ADD INDEX idx_visits_eval_status (evaluation_status),
    ADD CONSTRAINT fk_visits_prev_visit FOREIGN KEY (previous_visit_id) REFERENCES visits (visit_id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_visits_eval_sender FOREIGN KEY (evaluation_sent_by) REFERENCES users (user_id) ON DELETE SET NULL;

-- 2. Immutable evaluation event history (never overwrites previous evaluation or handoff events)
CREATE TABLE IF NOT EXISTS evaluation_events (
    event_id INT NOT NULL AUTO_INCREMENT,
    visit_id INT NOT NULL,
    site_id INT NOT NULL,
    report_id INT NULL,
    attempt_number INT NOT NULL DEFAULT 1,
    event_type ENUM('sent_for_evaluation','status_update','send_failed') NOT NULL,
    evaluation_status ENUM('Sent','In Progress','Accepted','Rejected','Failed') NOT NULL,
    adapter_mode VARCHAR(50) NOT NULL DEFAULT 'mock',
    evaluator_ref VARCHAR(150) NULL,
    evaluation_comments TEXT NULL,
    rejection_reason TEXT NULL,
    external_quotation_ref VARCHAR(150) NULL,
    external_quotation_url VARCHAR(500) NULL,
    handoff_payload JSON NULL,
    response_payload JSON NULL,
    error_message TEXT NULL,
    recorded_by INT NULL,
    event_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (event_id),
    KEY idx_eval_events_visit (visit_id, event_at),
    KEY idx_eval_events_site (site_id, event_at),
    CONSTRAINT fk_eval_visit FOREIGN KEY (visit_id) REFERENCES visits (visit_id) ON DELETE CASCADE,
    CONSTRAINT fk_eval_site FOREIGN KEY (site_id) REFERENCES sites (site_id) ON DELETE CASCADE,
    CONSTRAINT fk_eval_report FOREIGN KEY (report_id) REFERENCES reports (report_id) ON DELETE SET NULL,
    CONSTRAINT fk_eval_user FOREIGN KEY (recorded_by) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
