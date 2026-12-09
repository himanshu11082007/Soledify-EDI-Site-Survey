const pool = require("../config/db");
const { ensureVisitReportsExist, fetchVisitReportBundle } = require("../controllers/reportController");

function resolveBaseUrl(req) {
    if (process.env.PUBLIC_BASE_URL) {
        return process.env.PUBLIC_BASE_URL.replace(/\/+$/, "");
    }
    if (req && req.get) {
        return `${req.protocol}://${req.get("host")}`;
    }
    return `http://localhost:${process.env.PORT || 5000}`;
}

async function buildHandoffPayload(reqOrBaseUrl, visitId, reportsPair, adapterMode = "internal_queue") {
    const bundle = await fetchVisitReportBundle(visitId, null);
    if (bundle.errorStatus) {
        throw new Error(bundle.message);
    }
    const { visit, answers, files } = bundle;
    const base = typeof reqOrBaseUrl === "string"
        ? reqOrBaseUrl.replace(/\/+$/, "")
        : resolveBaseUrl(reqOrBaseUrl);

    const docxVer = reportsPair?.docx?.version || 1;
    const pdfVer = reportsPair?.pdf?.version || 1;
    const handoffId = `EVAL-${visit.visit_code || `VIS-${visit.visit_id}`}-ATT${visit.attempt_number || 1}-D${docxVer}P${pdfVer}`;

    return {
        handoff_id: handoffId,
        module: "site_survey",
        target_module: "quotation_evaluation",
        adapter_mode: adapterMode,
        sent_at: new Date().toISOString(),
        customer: {
            customer_id: visit.customer_id,
            customer_code: visit.customer_code,
            full_name: visit.customer_name,
            phone: visit.customer_phone,
            email: visit.customer_email,
            address: visit.customer_address
        },
        site: {
            site_id: visit.site_id,
            site_code: visit.site_code,
            project_name: visit.project_name,
            site_address: visit.site_address,
            city: visit.city,
            state: visit.state,
            system_capacity_kw: visit.system_capacity_kw !== null ? Number(visit.system_capacity_kw) : null
        },
        visit: {
            visit_id: visit.visit_id,
            visit_code: visit.visit_code,
            visit_type: visit.visit_type,
            attempt_number: visit.attempt_number || 1,
            previous_visit_id: visit.previous_visit_id || null,
            scheduled_date: visit.scheduled_date,
            started_at: visit.started_at,
            submitted_at: visit.submitted_at,
            technician: {
                user_id: visit.technician_id,
                full_name: visit.technician_name
            },
            internal_review: {
                status: visit.status,
                reviewer_id: visit.reviewer_id,
                reviewer_name: visit.reviewer_name,
                reviewed_at: visit.reviewed_at,
                reviewer_comments: visit.reviewer_comments
            },
            checkin_gps: {
                latitude: visit.checkin_latitude !== null ? Number(visit.checkin_latitude) : null,
                longitude: visit.checkin_longitude !== null ? Number(visit.checkin_longitude) : null,
                location_name: visit.checkin_location_name,
                gps_accuracy: visit.checkin_gps_accuracy !== null ? Number(visit.checkin_gps_accuracy) : null,
                captured_at: visit.checkin_captured_at
            }
        },
        reports: {
            docx: reportsPair?.docx ? {
                report_id: reportsPair.docx.report_id,
                version: reportsPair.docx.version,
                file_name: reportsPair.docx.file_name,
                download_url: `${base}/api/reports/${reportsPair.docx.report_id}/download`
            } : null,
            pdf: reportsPair?.pdf ? {
                report_id: reportsPair.pdf.report_id,
                version: reportsPair.pdf.version,
                file_name: reportsPair.pdf.file_name,
                download_url: `${base}/api/reports/${reportsPair.pdf.report_id}/download`
            } : null
        },
        survey_answers: answers.map(a => ({
            section_name: a.section_name,
            question_key: a.question_key,
            question_label: a.question_label,
            answer_value: a.answer_value,
            answer_type: a.answer_type
        })),
        attachments: files.map(f => ({
            file_id: f.file_id,
            file_type: f.file_type,
            field_key: f.field_key,
            description: f.description,
            original_name: f.original_name,
            mime_type: f.mime_type,
            file_size: f.file_size,
            download_url: `${base}/api/visits/files/${f.file_id}`,
            location_source: f.location_source,
            location_origin: f.location_origin,
            latitude: f.latitude !== null ? Number(f.latitude) : null,
            longitude: f.longitude !== null ? Number(f.longitude) : null,
            location_name: f.location_name,
            gps_accuracy: f.gps_accuracy !== null ? Number(f.gps_accuracy) : null,
            captured_at: f.captured_at,
            upload_latitude: f.upload_latitude !== null ? Number(f.upload_latitude) : null,
            upload_longitude: f.upload_longitude !== null ? Number(f.upload_longitude) : null,
            upload_location_name: f.upload_location_name,
            upload_gps_accuracy: f.upload_gps_accuracy !== null ? Number(f.upload_gps_accuracy) : null,
            uploaded_at: f.uploaded_at
        }))
    };
}

async function assignHandoffCode(execConn, handoffId) {
    const code = `HQ-${new Date().getFullYear()}-${String(handoffId).padStart(4, "0")}`;
    await execConn.execute(
        "UPDATE quotation_handoffs SET handoff_code = COALESCE(handoff_code, ?) WHERE handoff_id = ?",
        [code, handoffId]
    );
    return code;
}

async function recordTechnicianHandoffRequest(connection, { visitId, siteId, customerId, requestedByUserId }) {
    const [ansRows] = await connection.execute(
        "SELECT answer_value FROM survey_answers WHERE visit_id = ? AND question_key = 'status_1' LIMIT 1",
        [visitId]
    );
    const wantsHandoff = ansRows.length > 0 && String(ansRows[0].answer_value || "").trim().toLowerCase() === "yes";
    if (!wantsHandoff) {
        return null;
    }

    await connection.execute(
        `INSERT INTO quotation_handoffs
            (visit_id, site_id, customer_id, requested_by_user_id, requested_by_technician, handoff_status, delivery_mode, requested_at)
         VALUES (?, ?, ?, ?, 1, 'Pending Review', 'internal_queue', NOW())
         ON DUPLICATE KEY UPDATE
            requested_by_technician = 1,
            requested_by_user_id = COALESCE(VALUES(requested_by_user_id), requested_by_user_id),
            handoff_status = IF(handoff_status IN ('Pending Review', 'Delivery Failed'), 'Pending Review', handoff_status)`,
        [visitId, siteId, customerId, requestedByUserId || null]
    );

    const [[row]] = await connection.execute(
        "SELECT handoff_id, handoff_code, handoff_status FROM quotation_handoffs WHERE visit_id = ?",
        [visitId]
    );
    if (row && !row.handoff_code) {
        row.handoff_code = await assignHandoffCode(connection, row.handoff_id);
    }
    return row;
}

async function prepareHandoffPackage(visitId, actorUserId, reqOrBaseUrl, { force = false } = {}) {
    const [visitRows] = await pool.execute(
        `SELECT v.visit_id, v.site_id, v.visit_type, v.status, s.customer_id
         FROM visits v
         INNER JOIN sites s ON v.site_id = s.site_id
         WHERE v.visit_id = ?`,
        [visitId]
    );
    if (visitRows.length === 0) return null;
    const visit = visitRows[0];
    if (visit.visit_type !== "pre_installation" || visit.status !== "Approved") {
        return null;
    }

    const [[existing]] = await pool.execute(
        "SELECT handoff_id, handoff_status, requested_by_technician FROM quotation_handoffs WHERE visit_id = ?",
        [visitId]
    );
    const [ansRows] = await pool.execute(
        "SELECT answer_value FROM survey_answers WHERE visit_id = ? AND question_key = 'status_1' LIMIT 1",
        [visitId]
    );
    const wantsHandoff = ansRows.length > 0 && String(ansRows[0].answer_value || "").trim().toLowerCase() === "yes";

    if (!force && !existing && !wantsHandoff) {
        return null;
    }

    const reportsPair = await ensureVisitReportsExist(visitId, actorUserId);
    const payload = await buildHandoffPayload(reqOrBaseUrl, visitId, reportsPair, "internal_queue");

    await pool.execute(
        `INSERT INTO quotation_handoffs
            (visit_id, site_id, customer_id, requested_by_user_id, approved_by_user_id, requested_by_technician,
             handoff_status, delivery_mode, docx_report_id, pdf_report_id, package_json, approved_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Ready for Quotation', 'internal_queue', ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
            approved_by_user_id = COALESCE(VALUES(approved_by_user_id), approved_by_user_id),
            approved_at = COALESCE(approved_at, NOW()),
            docx_report_id = VALUES(docx_report_id),
            pdf_report_id = VALUES(pdf_report_id),
            package_json = VALUES(package_json),
            handoff_status = IF(handoff_status IN ('Pending Review', 'Delivery Failed', 'Ready for Quotation'), 'Ready for Quotation', handoff_status)`,
        [
            visitId,
            visit.site_id,
            visit.customer_id,
            existing ? null : actorUserId,
            actorUserId,
            wantsHandoff ? 1 : 0,
            reportsPair.docx.report_id,
            reportsPair.pdf.report_id,
            JSON.stringify(payload)
        ]
    );

    const [[saved]] = await pool.execute(
        "SELECT * FROM quotation_handoffs WHERE visit_id = ?",
        [visitId]
    );
    if (saved && !saved.handoff_code) {
        saved.handoff_code = await assignHandoffCode(pool, saved.handoff_id);
    }
    return { handoff: saved, reportsPair, payload };
}

module.exports = {
    resolveBaseUrl,
    buildHandoffPayload,
    recordTechnicianHandoffRequest,
    prepareHandoffPackage
};
