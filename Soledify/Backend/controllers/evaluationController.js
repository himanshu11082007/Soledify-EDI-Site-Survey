const { validationResult } = require("express-validator");
const pool = require("../config/db");
const { handleDatabaseError, toLocalSqlDateTime } = require("../utils/dbErrors");
const { ensureVisitReportsExist } = require("./reportController");
const { buildHandoffPayload, prepareHandoffPackage } = require("../services/handoffService");
const team2Adapter = require("../services/team2Adapter");

function parsePositiveInt(val) {
    const n = Number(val);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

async function getEvaluationConfig(req, res) {
    return res.json({
        success: true,
        adapter: team2Adapter.getAdapterInfo(),
        contract_doc: "Soledify/Backend/docs/TEAM2_INTEGRATION_CONTRACT.md"
    });
}

async function sendVisitForEvaluation(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    try {
        const [visits] = await pool.execute(
            "SELECT * FROM visits WHERE visit_id = ?",
            [visitId]
        );
        if (visits.length === 0) {
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        const visit = visits[0];

        if (req.user.role === "technician" && visit.technician_id !== req.user.user_id) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only send their own assigned visits for evaluation"
            });
        }

        if (visit.visit_type !== "pre_installation") {
            return res.status(400).json({
                success: false,
                code: "INVALID_VISIT_TYPE",
                message: "Only Pre-Installation surveys can be sent for Team 2 evaluation"
            });
        }

        if (visit.status !== "Approved") {
            return res.status(409).json({
                success: false,
                code: "INTERNAL_APPROVAL_REQUIRED",
                message: `Pre-Installation survey must be internally Approved before sending for evaluation (current status: '${visit.status}')`
            });
        }

        if (visit.evaluation_status !== "Not Sent") {
            const msg = visit.evaluation_status === "Rejected"
                ? "This attempt was Rejected by Team 2. Start a new Pre-Installation Survey attempt instead of resending a rejected attempt."
                : `This survey attempt has already been sent for evaluation (current evaluation status: '${visit.evaluation_status}').`;
            return res.status(409).json({
                success: false,
                code: "ALREADY_SENT_FOR_EVALUATION",
                message: msg
            });
        }

        const reportsPair = await ensureVisitReportsExist(visitId, req.user.user_id, {
            docx: req.body?.docx_report_id,
            pdf: req.body?.pdf_report_id
        });

        const prepared = await prepareHandoffPackage(visitId, req.user.user_id, req, { force: true });
        const adapterInfo = team2Adapter.getAdapterInfo();
        const handoffPayload = await buildHandoffPayload(req, visitId, reportsPair, adapterInfo.mode);
        const sendResult = await team2Adapter.sendForEvaluation(handoffPayload);

        if (!sendResult.ok) {
            const isUnconfigured = sendResult.code === "TEAM2_NOT_CONFIGURED";
            if (prepared && prepared.handoff) {
                await pool.execute(
                    `UPDATE quotation_handoffs
                     SET handoff_status = ?,
                         error_message = ?,
                         dispatched_by_user_id = ?
                     WHERE handoff_id = ?`,
                    [
                        isUnconfigured ? "Ready for Quotation" : "Delivery Failed",
                        sendResult.error,
                        req.user.user_id,
                        prepared.handoff.handoff_id
                    ]
                );
            }

            const [failIns] = await pool.execute(
                `INSERT INTO evaluation_events
                    (visit_id, site_id, report_id, attempt_number, event_type, evaluation_status,
                     adapter_mode, handoff_payload, response_payload, error_message, recorded_by)
                 VALUES (?, ?, ?, ?, 'send_failed', 'Failed', ?, ?, ?, ?, ?)`,
                [
                    visitId,
                    visit.site_id,
                    reportsPair.pdf.report_id,
                    visit.attempt_number || 1,
                    sendResult.adapterMode,
                    JSON.stringify(handoffPayload),
                    sendResult.rawResponse ? JSON.stringify(sendResult.rawResponse) : null,
                    sendResult.error,
                    req.user.user_id
                ]
            );
            return res.status(sendResult.statusCode || 503).json({
                success: false,
                code: sendResult.code || "TEAM2_UNAVAILABLE",
                message: sendResult.error,
                internal_handoff_ready: Boolean(prepared && prepared.handoff),
                handoff_id: prepared?.handoff?.handoff_id || null,
                handoff_code: prepared?.handoff?.handoff_code || null,
                handoff_status: isUnconfigured ? "Ready for Quotation" : "Delivery Failed",
                event_id: failIns.insertId,
                adapter_mode: sendResult.adapterMode,
                reports: {
                    docx_report_id: reportsPair.docx.report_id,
                    docx_file_name: reportsPair.docx.file_name,
                    pdf_report_id: reportsPair.pdf.report_id,
                    pdf_file_name: reportsPair.pdf.file_name
                }
            });
        }

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            await connection.execute(
                `UPDATE visits
                 SET evaluation_status = 'Sent',
                     evaluation_sent_at = NOW(),
                     evaluation_sent_by = ?
                 WHERE visit_id = ?`,
                [req.user.user_id, visitId]
            );

            if (prepared && prepared.handoff) {
                await connection.execute(
                    `UPDATE quotation_handoffs
                     SET handoff_status = 'Delivered to Team 2',
                         delivery_mode = 'http',
                         dispatched_by_user_id = ?,
                         external_reference = ?,
                         error_message = NULL,
                         delivered_at = NOW()
                     WHERE handoff_id = ?`,
                    [
                        req.user.user_id,
                        sendResult.externalReference || null,
                        prepared.handoff.handoff_id
                    ]
                );
            }

            const [evIns] = await connection.execute(
                `INSERT INTO evaluation_events
                    (visit_id, site_id, report_id, attempt_number, event_type, evaluation_status,
                     adapter_mode, evaluator_ref, evaluation_comments, handoff_payload, response_payload, recorded_by)
                 VALUES (?, ?, ?, ?, 'sent_for_evaluation', 'Sent', ?, ?, ?, ?, ?, ?)`,
                [
                    visitId,
                    visit.site_id,
                    reportsPair.pdf.report_id,
                    visit.attempt_number || 1,
                    sendResult.adapterMode,
                    sendResult.externalReference || null,
                    req.body?.notes ? String(req.body.notes).trim() : null,
                    JSON.stringify(handoffPayload),
                    JSON.stringify(sendResult.rawResponse),
                    req.user.user_id
                ]
            );
            await connection.execute(
            `UPDATE quotation_handoffs
             SET handoff_status = ?,
                 external_reference = COALESCE(?, external_reference)
             WHERE visit_id = ?`,
            [evaluation_status, evaluator_ref ? String(evaluator_ref).trim().slice(0, 150) : null, visitId]
        );

        await connection.commit();

            return res.status(201).json({
                success: true,
                simulated: sendResult.simulated,
                adapter_mode: sendResult.adapterMode,
                message: sendResult.simulated
                    ? "Sent via explicit Mock Test Adapter"
                    : "Survey package delivered to external Team 2 endpoint for quotation evaluation",
                event_id: evIns.insertId,
                handoff_code: prepared?.handoff?.handoff_code || null,
                handoff_status: "Delivered to Team 2",
                evaluation_status: "Sent",
                reports: {
                    docx_report_id: reportsPair.docx.report_id,
                    docx_file_name: reportsPair.docx.file_name,
                    pdf_report_id: reportsPair.pdf.report_id,
                    pdf_file_name: reportsPair.pdf.file_name
                },
                handoff_payload: handoffPayload
            });
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to send survey for evaluation");
    }
}

async function receiveEvaluationResult(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    const {
        evaluation_status,
        evaluator_ref,
        evaluation_comments,
        rejection_reason,
        external_quotation_ref,
        external_quotation_url
    } = req.body;

    if (evaluation_status === "Rejected" && !String(rejection_reason || "").trim()) {
        return res.status(400).json({
            success: false,
            code: "REJECTION_REASON_REQUIRED",
            message: "Rejection reason is mandatory when evaluation_status is 'Rejected'"
        });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [visits] = await connection.execute(
            "SELECT * FROM visits WHERE visit_id = ? FOR UPDATE",
            [visitId]
        );
        if (visits.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        const visit = visits[0];

        if (visit.visit_type !== "pre_installation") {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "External evaluation applies only to Pre-Installation surveys" });
        }

        if (!["Sent", "In Progress"].includes(visit.evaluation_status)) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                code: "INVALID_EVALUATION_STATE",
                message: `Cannot record evaluation result while evaluation_status is '${visit.evaluation_status}'`
            });
        }

        const isFinal = evaluation_status === "Accepted" || evaluation_status === "Rejected";

        await connection.execute(
            `UPDATE visits
             SET evaluation_status = ?,
                 evaluated_at = CASE WHEN ? = 1 THEN NOW() ELSE evaluated_at END,
                 evaluator_ref = COALESCE(?, evaluator_ref),
                 evaluation_comments = COALESCE(?, evaluation_comments),
                 rejection_reason = CASE WHEN ? = 'Rejected' THEN ? ELSE rejection_reason END,
                 external_quotation_ref = COALESCE(?, external_quotation_ref),
                 external_quotation_url = COALESCE(?, external_quotation_url)
             WHERE visit_id = ?`,
            [
                evaluation_status,
                isFinal ? 1 : 0,
                evaluator_ref ? String(evaluator_ref).trim().slice(0, 150) : null,
                evaluation_comments ? String(evaluation_comments).trim() : null,
                evaluation_status,
                rejection_reason ? String(rejection_reason).trim() : null,
                external_quotation_ref ? String(external_quotation_ref).trim().slice(0, 150) : null,
                external_quotation_url ? String(external_quotation_url).trim().slice(0, 500) : null,
                visitId
            ]
        );

        const adapterMode = req.isExternalTeam2Webhook ? "http_webhook" : team2Adapter.getAdapterInfo().mode;
        const [evIns] = await connection.execute(
            `INSERT INTO evaluation_events
                (visit_id, site_id, attempt_number, event_type, evaluation_status, adapter_mode,
                 evaluator_ref, evaluation_comments, rejection_reason,
                 external_quotation_ref, external_quotation_url, response_payload, recorded_by)
             VALUES (?, ?, ?, 'status_update', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                visitId,
                visit.site_id,
                visit.attempt_number || 1,
                evaluation_status,
                adapterMode,
                evaluator_ref ? String(evaluator_ref).trim().slice(0, 150) : null,
                evaluation_comments ? String(evaluation_comments).trim() : null,
                rejection_reason ? String(rejection_reason).trim() : null,
                external_quotation_ref ? String(external_quotation_ref).trim().slice(0, 150) : null,
                external_quotation_url ? String(external_quotation_url).trim().slice(0, 500) : null,
                JSON.stringify(req.body),
                req.user ? req.user.user_id : null
            ]
        );

        await connection.execute(
            `UPDATE quotation_handoffs
             SET handoff_status = ?,
                 external_reference = COALESCE(?, external_reference)
             WHERE visit_id = ?`,
            [evaluation_status, evaluator_ref ? String(evaluator_ref).trim().slice(0, 150) : null, visitId]
        );

        await connection.commit();
        return res.json({
            success: true,
            simulated: !req.isExternalTeam2Webhook && adapterMode === "mock",
            message: `Evaluation status updated to '${evaluation_status}'`,
            event_id: evIns.insertId,
            visit_id: visitId,
            evaluation_status
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to record evaluation result");
    } finally {
        connection.release();
    }
}

async function createNewAttemptAfterRejection(req, res) {
    const siteId = parsePositiveInt(req.params.siteId);
    if (!siteId) {
        return res.status(400).json({ success: false, message: "Invalid site ID" });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [sites] = await connection.execute("SELECT * FROM sites WHERE site_id = ?", [siteId]);
        if (sites.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Site not found" });
        }

        const [attempts] = await connection.execute(
            `SELECT * FROM visits
             WHERE site_id = ? AND visit_type = 'pre_installation'
             ORDER BY attempt_number DESC, visit_id DESC`,
            [siteId]
        );

        if (attempts.length === 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "No previous Pre-Installation survey exists for this site."
            });
        }

        const latest = attempts[0];
        if (latest.evaluation_status !== "Rejected") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                code: "REATTEMPT_NOT_ALLOWED",
                message: `Cannot start a new attempt because the latest Pre-Installation visit (${latest.visit_code}, Attempt #${latest.attempt_number}) has evaluation status '${latest.evaluation_status}', not 'Rejected'.`
            });
        }

        const requestedTechId = req.body?.technician_id ? Number(req.body.technician_id) : latest.technician_id;
        if (req.user.role === "technician" && requestedTechId !== req.user.user_id) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only assign re-attempts to themselves"
            });
        }

        const [techRows] = await connection.execute(
            "SELECT user_id, full_name FROM users WHERE user_id = ? AND is_active = 1 AND role IN ('technician','coordinator','admin')",
            [requestedTechId]
        );
        if (techRows.length === 0) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "Assigned technician not found or inactive" });
        }

        let scheduledSql = null;
        if (req.body?.scheduled_date) {
            scheduledSql = toLocalSqlDateTime(req.body.scheduled_date);
            if (!scheduledSql) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Invalid scheduled_date" });
            }
        } else {
            scheduledSql = toLocalSqlDateTime(new Date(Date.now() + 3600 * 1000));
        }

        const nextAttempt = (latest.attempt_number || 1) + 1;
        const [ins] = await connection.execute(
            `INSERT INTO visits
                (site_id, technician_id, assigned_by, visit_type, attempt_number, previous_visit_id, scheduled_date, status, evaluation_status)
             VALUES (?, ?, ?, 'pre_installation', ?, ?, ?, 'Scheduled', 'Not Sent')`,
            [siteId, requestedTechId, req.user.user_id, nextAttempt, latest.visit_id, scheduledSql]
        );

        const newVisitId = ins.insertId;
        const visitCode = `VIS-${new Date().getFullYear()}-${String(newVisitId).padStart(4, "0")}`;
        await connection.execute("UPDATE visits SET visit_code = ? WHERE visit_id = ?", [visitCode, newVisitId]);

        await connection.commit();
        return res.status(201).json({
            success: true,
            message: `Created Pre-Installation Survey Attempt #${nextAttempt} while preserving rejected Attempt #${latest.attempt_number}`,
            data: {
                visit_id: newVisitId,
                visit_code: visitCode,
                site_id: siteId,
                visit_type: "pre_installation",
                attempt_number: nextAttempt,
                previous_visit_id: latest.visit_id,
                previous_visit_code: latest.visit_code,
                previous_rejection_reason: latest.rejection_reason,
                technician_id: requestedTechId,
                technician_name: techRows[0].full_name,
                scheduled_date: scheduledSql,
                status: "Scheduled",
                evaluation_status: "Not Sent"
            }
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to create new Pre-Installation attempt");
    } finally {
        connection.release();
    }
}

async function getVisitEvaluationHistory(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    try {
        const [visits] = await pool.execute("SELECT * FROM visits WHERE visit_id = ?", [visitId]);
        if (visits.length === 0) {
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        const visit = visits[0];
        if (req.user.role === "technician" && visit.technician_id !== req.user.user_id) {
            return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Access denied" });
        }

        const [events] = await pool.execute(
            `SELECT ev.*, u.full_name AS recorded_by_name, r.file_name AS report_file_name, r.version AS report_version
             FROM evaluation_events ev
             LEFT JOIN users u ON ev.recorded_by = u.user_id
             LEFT JOIN reports r ON ev.report_id = r.report_id
             WHERE ev.visit_id = ?
             ORDER BY ev.event_at DESC, ev.event_id DESC`,
            [visitId]
        );

        return res.json({
            success: true,
            visit: {
                visit_id: visit.visit_id,
                visit_code: visit.visit_code,
                site_id: visit.site_id,
                attempt_number: visit.attempt_number,
                previous_visit_id: visit.previous_visit_id,
                status: visit.status,
                evaluation_status: visit.evaluation_status,
                evaluation_sent_at: visit.evaluation_sent_at,
                evaluated_at: visit.evaluated_at,
                evaluator_ref: visit.evaluator_ref,
                evaluation_comments: visit.evaluation_comments,
                rejection_reason: visit.rejection_reason,
                external_quotation_ref: visit.external_quotation_ref,
                external_quotation_url: visit.external_quotation_url
            },
            events
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve evaluation history");
    }
}

async function getSiteAttemptHistory(req, res) {
    const siteId = parsePositiveInt(req.params.siteId);
    if (!siteId) {
        return res.status(400).json({ success: false, message: "Invalid site ID" });
    }

    try {
        const [attempts] = await pool.execute(
            `SELECT
                v.visit_id, v.visit_code, v.visit_type, v.attempt_number, v.previous_visit_id, v.technician_id,
                v.scheduled_date, v.submitted_at, v.reviewed_at, v.status, v.reviewer_comments,
                v.evaluation_status, v.evaluation_sent_at, v.evaluated_at, v.evaluator_ref,
                v.evaluation_comments, v.rejection_reason, v.external_quotation_ref, v.external_quotation_url,
                tech.full_name AS technician_name,
                rev.full_name AS reviewer_name,
                (SELECT COUNT(*) FROM survey_answers sa WHERE sa.visit_id = v.visit_id) AS answer_count,
                (SELECT COUNT(*) FROM visit_files vf WHERE vf.visit_id = v.visit_id) AS file_count,
                (SELECT COUNT(*) FROM reports rp WHERE rp.visit_id = v.visit_id) AS report_count
             FROM visits v
             INNER JOIN users tech ON v.technician_id = tech.user_id
             LEFT JOIN users rev ON v.reviewer_id = rev.user_id
             WHERE v.site_id = ? AND v.visit_type = 'pre_installation'
             ORDER BY v.attempt_number ASC, v.visit_id ASC`,
            [siteId]
        );

        if (req.user.role === "technician") {
            const [assigned] = await pool.execute(
                "SELECT 1 FROM visits WHERE site_id = ? AND technician_id = ? LIMIT 1",
                [siteId, req.user.user_id]
            );
            if (assigned.length === 0) {
                return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Access denied" });
            }
        }

        const [events] = await pool.execute(
            `SELECT ev.event_id, ev.visit_id, ev.attempt_number, ev.event_type, ev.evaluation_status,
                    ev.adapter_mode, ev.evaluator_ref, ev.evaluation_comments, ev.rejection_reason,
                    ev.external_quotation_ref, ev.external_quotation_url, ev.error_message, ev.event_at,
                    u.full_name AS recorded_by_name
             FROM evaluation_events ev
             LEFT JOIN users u ON ev.recorded_by = u.user_id
             WHERE ev.site_id = ?
             ORDER BY ev.event_at DESC, ev.event_id DESC`,
            [siteId]
        );

        return res.json({
            success: true,
            site_id: siteId,
            attempt_count: attempts.length,
            attempts,
            events
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve site attempt history");
    }
}

async function listQuotationHandoffs(req, res) {
    const requestedStatus = req.query.handoff_status || req.query.status;
    const { site_id } = req.query;
    const allowedHandoffStatuses = [
        "Pending Review",
        "Ready for Quotation",
        "Delivered to Team 2",
        "Delivery Failed",
        "In Progress",
        "Accepted",
        "Rejected"
    ];
    if (requestedStatus && !allowedHandoffStatuses.includes(requestedStatus)) {
        return res.status(400).json({ success: false, message: "Invalid handoff_status" });
    }

    try {
        let sql = `
            SELECT
                qh.handoff_id, qh.handoff_code, qh.visit_id, qh.site_id, qh.customer_id,
                qh.requested_by_technician, qh.handoff_status, qh.delivery_mode,
                qh.docx_report_id, qh.pdf_report_id, qh.external_reference, qh.error_message,
                qh.requested_at, qh.approved_at, qh.delivered_at, qh.updated_at,
                v.visit_code, v.attempt_number, v.status AS visit_status, v.evaluation_status,
                v.checkin_latitude, v.checkin_longitude, v.checkin_location_name, v.checkin_gps_accuracy, v.checkin_captured_at,
                s.site_code, s.project_name, s.site_address, s.city, s.state, s.system_capacity_kw,
                c.customer_code, c.full_name AS customer_name, c.phone AS customer_phone,
                tech.full_name AS technician_name,
                reqU.full_name AS requested_by_name,
                appU.full_name AS approved_by_name,
                dr.file_name AS docx_file_name,
                pr.file_name AS pdf_file_name
            FROM quotation_handoffs qh
            INNER JOIN visits v ON qh.visit_id = v.visit_id
            INNER JOIN sites s ON qh.site_id = s.site_id
            INNER JOIN customers c ON qh.customer_id = c.customer_id
            INNER JOIN users tech ON v.technician_id = tech.user_id
            LEFT JOIN users reqU ON qh.requested_by_user_id = reqU.user_id
            LEFT JOIN users appU ON qh.approved_by_user_id = appU.user_id
            LEFT JOIN reports dr ON qh.docx_report_id = dr.report_id
            LEFT JOIN reports pr ON qh.pdf_report_id = pr.report_id
            WHERE 1 = 1
        `;
        const params = [];
        if (req.user && req.user.role === "technician") {
            sql += " AND v.technician_id = ?";
            params.push(req.user.user_id);
        }
        if (requestedStatus) {
            sql += " AND qh.handoff_status = ?";
            params.push(requestedStatus);
        }
        if (site_id) {
            const sid = parsePositiveInt(site_id);
            if (!sid) return res.status(400).json({ success: false, message: "Invalid site_id" });
            sql += " AND qh.site_id = ?";
            params.push(sid);
        }
        sql += " ORDER BY qh.updated_at DESC, qh.handoff_id DESC LIMIT 100";

        const [rows] = await pool.execute(sql, params);
        return res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve quotation handoffs");
    }
}

async function getQuotationHandoffByVisit(req, res) {
    const visitId = parsePositiveInt(req.params.visitId);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    try {
        const [vRows] = await pool.execute(
            "SELECT visit_id, technician_id FROM visits WHERE visit_id = ?",
            [visitId]
        );
        if (vRows.length === 0) {
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        if (req.user && req.user.role === "technician" && vRows[0].technician_id !== req.user.user_id) {
            return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Access denied" });
        }

        const [rows] = await pool.execute(
            `SELECT qh.*, v.technician_id, v.visit_code, v.status AS visit_status, v.evaluation_status
             FROM quotation_handoffs qh
             INNER JOIN visits v ON qh.visit_id = v.visit_id
             WHERE qh.visit_id = ?`,
            [visitId]
        );
        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                code: "HANDOFF_NOT_FOUND",
                message: "No quotation handoff record exists yet for this visit"
            });
        }
        const row = rows[0];
        let parsedPkg = row.package_json;
        if (typeof parsedPkg === "string") {
            try { parsedPkg = JSON.parse(parsedPkg); } catch {}
        }
        return res.json({
            success: true,
            data: { ...row, package_json: parsedPkg }
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve quotation handoff");
    }
}

module.exports = {
    getEvaluationConfig,
    sendVisitForEvaluation,
    receiveEvaluationResult,
    createNewAttemptAfterRejection,
    getVisitEvaluationHistory,
    getSiteAttemptHistory,
    listQuotationHandoffs,
    getQuotationHandoffByVisit
};
