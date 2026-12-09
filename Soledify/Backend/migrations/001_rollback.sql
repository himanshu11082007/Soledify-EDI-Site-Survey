-- Rollback 001: Reverts Migration 001 schema changes safely without silently deleting data.
-- Target Database: soledify_db (MySQL 8.0.46)
-- IMPORTANT: Run backups/backup.js and export any consolidated reports / new column values BEFORE executing this rollback.
-- This script NEVER deletes rows from reports. If consolidated rows (visit_id IS NULL) exist, MySQL will reject
-- MODIFY COLUMN visit_id INT NOT NULL with an error rather than silently destroying report records.

-- 1. Drop helper tables created by Migration 001
DROP TABLE IF EXISTS geocode_cache;
DROP TABLE IF EXISTS user_sessions;

-- 2. Revert users additions (preserves existing users, password_hash, role, and is_active)
ALTER TABLE users
    DROP COLUMN last_login_at,
    MODIFY COLUMN is_active TINYINT(1) DEFAULT '1';

-- 3. Revert reports additions and triggers
-- Safety guard: fails cleanly if consolidated reports (visit_id IS NULL) still exist without prior export/archiving.
DROP TRIGGER IF EXISTS trg_reports_target_bu;
DROP TRIGGER IF EXISTS trg_reports_target_bi;

ALTER TABLE reports
    DROP FOREIGN KEY fk_reports_visit,
    DROP FOREIGN KEY fk_reports_site,
    DROP INDEX idx_reports_site,
    DROP COLUMN site_id,
    MODIFY COLUMN report_type ENUM('pre_installation','post_installation','maintenance') NOT NULL;

ALTER TABLE reports
    MODIFY COLUMN visit_id INT NOT NULL,
    ADD CONSTRAINT fk_reports_visit FOREIGN KEY (visit_id) REFERENCES visits (visit_id) ON DELETE CASCADE;

-- 4. Revert visit_files additions (preserves all existing files and original location_source/lat/lng/location_name/captured_at)
ALTER TABLE visit_files
    DROP INDEX idx_visit_files_visit_field,
    DROP COLUMN upload_gps_accuracy,
    DROP COLUMN upload_location_name,
    DROP COLUMN upload_longitude,
    DROP COLUMN upload_latitude,
    DROP COLUMN location_origin,
    DROP COLUMN gps_accuracy,
    DROP COLUMN field_key;

-- 5. Revert visits additions (preserves all visits, statuses, and reviewer columns)
ALTER TABLE visits
    DROP INDEX idx_visits_status_type_sched,
    DROP INDEX uq_visits_code,
    DROP COLUMN checkin_captured_at,
    DROP COLUMN checkin_gps_accuracy,
    DROP COLUMN checkin_location_name,
    DROP COLUMN checkin_longitude,
    DROP COLUMN checkin_latitude,
    DROP COLUMN visit_code;

-- 6. Revert sites additions
ALTER TABLE sites
    DROP INDEX uq_sites_code,
    DROP COLUMN site_code;

-- 7. Revert customers additions
ALTER TABLE customers
    DROP INDEX idx_customers_email,
    DROP INDEX idx_customers_phone,
    DROP INDEX uq_customers_code,
    DROP COLUMN customer_code;
