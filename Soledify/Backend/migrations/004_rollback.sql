-- Rollback Migration 004: Remove site-level Technician assignment columns
ALTER TABLE sites
    DROP FOREIGN KEY fk_sites_assigned_tech,
    DROP FOREIGN KEY fk_sites_assigned_by,
    DROP INDEX idx_sites_assigned_tech,
    DROP COLUMN assigned_at,
    DROP COLUMN assigned_by,
    DROP COLUMN assigned_technician_id;
