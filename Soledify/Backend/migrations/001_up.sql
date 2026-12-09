-- Migration 001: Additive enhancements for Soledify Site Visit Management Module
-- Target Database: soledify_db (MySQL 8.0.46)
-- Non-destructive: Preserves all existing records in customers, sites, visits, survey_answers, visit_files, users, and reports.

-- 1. Customers: human-readable unique customer_code + lookup indexes for duplicate confirmation
ALTER TABLE customers
    ADD COLUMN customer_code VARCHAR(30) NULL AFTER customer_id,
    ADD UNIQUE INDEX uq_customers_code (customer_code),
    ADD INDEX idx_customers_phone (phone),
    ADD INDEX idx_customers_email (email);

UPDATE customers
SET customer_code = CONCAT('CUST-', YEAR(COALESCE(created_at, NOW())), '-', LPAD(customer_id, 4, '0'))
WHERE customer_code IS NULL;

-- 2. Sites: human-readable unique site_code
ALTER TABLE sites
    ADD COLUMN site_code VARCHAR(30) NULL AFTER site_id,
    ADD UNIQUE INDEX uq_sites_code (site_code);

UPDATE sites
SET site_code = CONCAT('SITE-', YEAR(COALESCE(created_at, NOW())), '-', LPAD(site_id, 4, '0'))
WHERE site_code IS NULL;

-- 3. Visits: unique visit_code, check-in GPS fields, and dashboard KPI composite index
ALTER TABLE visits
    ADD COLUMN visit_code VARCHAR(30) NULL AFTER visit_id,
    ADD COLUMN checkin_latitude DECIMAL(10,7) NULL AFTER reviewer_comments,
    ADD COLUMN checkin_longitude DECIMAL(10,7) NULL AFTER checkin_latitude,
    ADD COLUMN checkin_location_name VARCHAR(500) NULL AFTER checkin_longitude,
    ADD COLUMN checkin_gps_accuracy DECIMAL(10,2) NULL AFTER checkin_location_name,
    ADD COLUMN checkin_captured_at DATETIME NULL AFTER checkin_gps_accuracy,
    ADD UNIQUE INDEX uq_visits_code (visit_code),
    ADD INDEX idx_visits_status_type_sched (status, visit_type, scheduled_date);

UPDATE visits
SET visit_code = CONCAT('VIS-', YEAR(COALESCE(created_at, NOW())), '-', LPAD(visit_id, 4, '0'))
WHERE visit_code IS NULL;

-- 4. Visit Files: survey field slot key + strict separation of original capture/EXIF GPS vs upload-time device GPS
-- Preserves existing location_source ENUM('camera','gallery','unknown') for backward compatibility.
ALTER TABLE visit_files
    ADD COLUMN field_key VARCHAR(100) NULL AFTER description,
    ADD COLUMN gps_accuracy DECIMAL(10,2) NULL AFTER location_source,
    ADD COLUMN location_origin ENUM('camera_gps','gallery_exif','upload_time_gps','unavailable') NOT NULL DEFAULT 'unavailable' AFTER gps_accuracy,
    ADD COLUMN upload_latitude DECIMAL(10,7) NULL AFTER location_origin,
    ADD COLUMN upload_longitude DECIMAL(10,7) NULL AFTER upload_latitude,
    ADD COLUMN upload_location_name VARCHAR(500) NULL AFTER upload_longitude,
    ADD COLUMN upload_gps_accuracy DECIMAL(10,2) NULL AFTER upload_location_name,
    ADD INDEX idx_visit_files_visit_field (visit_id, field_key);

-- 5. Reports: allow consolidated site-wise .docx reports alongside individual visit reports.
-- Note: MySQL 8.0 forbids CHECK constraints on columns referenced in ON DELETE CASCADE foreign keys (Error 3823),
-- so BEFORE INSERT / BEFORE UPDATE triggers enforce that every report belongs to a visit or a site.
ALTER TABLE reports
    MODIFY COLUMN visit_id INT NULL,
    ADD COLUMN site_id INT NULL AFTER visit_id,
    MODIFY COLUMN report_type ENUM('pre_installation','post_installation','maintenance','consolidated') NOT NULL,
    ADD INDEX idx_reports_site (site_id),
    ADD CONSTRAINT fk_reports_site FOREIGN KEY (site_id) REFERENCES sites (site_id) ON DELETE CASCADE;

DROP TRIGGER IF EXISTS trg_reports_target_bi;
DROP TRIGGER IF EXISTS trg_reports_target_bu;

DELIMITER $$

CREATE TRIGGER trg_reports_target_bi
BEFORE INSERT ON reports
FOR EACH ROW
BEGIN
    IF NEW.report_type = 'consolidated' THEN
        IF NEW.site_id IS NULL OR NEW.visit_id IS NOT NULL THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Consolidated reports must set site_id and leave visit_id NULL';
        END IF;
    ELSE
        IF NEW.visit_id IS NULL THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Individual visit reports must set visit_id';
        END IF;
    END IF;
END$$

CREATE TRIGGER trg_reports_target_bu
BEFORE UPDATE ON reports
FOR EACH ROW
BEGIN
    IF NEW.report_type = 'consolidated' THEN
        IF NEW.site_id IS NULL OR NEW.visit_id IS NOT NULL THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Consolidated reports must set site_id and leave visit_id NULL';
        END IF;
    ELSE
        IF NEW.visit_id IS NULL THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Individual visit reports must set visit_id';
        END IF;
    END IF;
END$$

DELIMITER ;

-- 6. Users: password_hash (varchar(255) NOT NULL), role (enum('admin','coordinator','technician','reviewer') NOT NULL),
-- and is_active (tinyint(1)) already exist in users. Normalize is_active NOT NULL and add last_login_at.
-- Does NOT overwrite existing password_hash values or alter existing user rows/roles.
UPDATE users SET is_active = 1 WHERE is_active IS NULL;

ALTER TABLE users
    MODIFY COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1,
    ADD COLUMN last_login_at DATETIME NULL AFTER created_at;

-- 7. User Sessions: server-side authentication tokens tied to users.user_id, users.role, and users.is_active
CREATE TABLE IF NOT EXISTS user_sessions (
    session_id VARCHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_user_sessions_user (user_id),
    KEY idx_user_sessions_expires (expires_at),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 8. Geocode Cache: avoids redundant reverse-geocoding API calls across sessions/restarts
CREATE TABLE IF NOT EXISTS geocode_cache (
    coord_key VARCHAR(32) PRIMARY KEY,
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    location_name VARCHAR(500) NOT NULL,
    provider VARCHAR(50) NOT NULL DEFAULT 'nominatim',
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
