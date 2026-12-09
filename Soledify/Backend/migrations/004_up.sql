-- Migration 004: Add Technician Assignment tracking on Sites table
-- Non-destructive & additive: preserves all existing customers, sites, visits, answers, files, reports, and users.

ALTER TABLE sites
    ADD COLUMN assigned_technician_id INT NULL DEFAULT NULL AFTER system_capacity_kw,
    ADD COLUMN assigned_by INT NULL DEFAULT NULL AFTER assigned_technician_id,
    ADD COLUMN assigned_at DATETIME NULL DEFAULT NULL AFTER assigned_by,
    ADD KEY idx_sites_assigned_tech (assigned_technician_id),
    ADD CONSTRAINT fk_sites_assigned_tech FOREIGN KEY (assigned_technician_id) REFERENCES users (user_id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_sites_assigned_by FOREIGN KEY (assigned_by) REFERENCES users (user_id) ON DELETE SET NULL;
