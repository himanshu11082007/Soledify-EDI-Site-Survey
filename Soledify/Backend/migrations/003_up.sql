-- Migration 003: Real Quotation Handoff Tracking Table
-- Target Database: soledify_db
-- Non-destructive & additive: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS quotation_handoffs (
    handoff_id INT NOT NULL AUTO_INCREMENT,
    handoff_code VARCHAR(32) NULL,
    visit_id INT NOT NULL,
    site_id INT NOT NULL,
    customer_id INT NOT NULL,
    requested_by_user_id INT NULL,
    approved_by_user_id INT NULL,
    dispatched_by_user_id INT NULL,
    requested_by_technician TINYINT(1) NOT NULL DEFAULT 1,
    handoff_status ENUM(
        'Pending Review',
        'Ready for Quotation',
        'Delivered to Team 2',
        'Delivery Failed',
        'In Progress',
        'Accepted',
        'Rejected'
    ) NOT NULL DEFAULT 'Pending Review',
    delivery_mode ENUM('internal_queue','http') NOT NULL DEFAULT 'internal_queue',
    docx_report_id INT NULL,
    pdf_report_id INT NULL,
    package_json JSON NULL,
    external_reference VARCHAR(150) NULL,
    error_message TEXT NULL,
    requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_at DATETIME NULL,
    delivered_at DATETIME NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (handoff_id),
    UNIQUE KEY uk_qh_visit (visit_id),
    UNIQUE KEY uk_qh_code (handoff_code),
    KEY idx_qh_status (handoff_status),
    KEY idx_qh_site (site_id),
    CONSTRAINT fk_qh_visit FOREIGN KEY (visit_id) REFERENCES visits (visit_id) ON DELETE CASCADE,
    CONSTRAINT fk_qh_site FOREIGN KEY (site_id) REFERENCES sites (site_id) ON DELETE CASCADE,
    CONSTRAINT fk_qh_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id) ON DELETE CASCADE,
    CONSTRAINT fk_qh_req_user FOREIGN KEY (requested_by_user_id) REFERENCES users (user_id) ON DELETE SET NULL,
    CONSTRAINT fk_qh_app_user FOREIGN KEY (approved_by_user_id) REFERENCES users (user_id) ON DELETE SET NULL,
    CONSTRAINT fk_qh_disp_user FOREIGN KEY (dispatched_by_user_id) REFERENCES users (user_id) ON DELETE SET NULL,
    CONSTRAINT fk_qh_docx FOREIGN KEY (docx_report_id) REFERENCES reports (report_id) ON DELETE SET NULL,
    CONSTRAINT fk_qh_pdf FOREIGN KEY (pdf_report_id) REFERENCES reports (report_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
