const path = require("path");
const fs = require("fs");
const exifr = require("exifr");
const { validationResult } = require("express-validator");
const pool = require("../config/db");
const { handleDatabaseError, toLocalSqlDateTime } = require("../utils/dbErrors");
const { reverseGeocodeCoords } = require("./geocodeController");
const { recordTechnicianHandoffRequest, prepareHandoffPackage } = require("../services/handoffService");

const ALLOWED_STATUSES = [
    "Scheduled",
    "In Progress",
    "Submitted",
    "Approved",
    "Returned",
    "Closed"
];

const ALLOWED_TYPES = [
    "pre_installation",
    "post_installation",
    "maintenance"
];

function parsePositiveInt(value) {
    const num = Number(value);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function parseOptionalCoord(val, min, max, label) {
    if (val === null || val === undefined || val === "") return null;
    const num = Number(val);
    if (!Number.isFinite(num) || num < min || num > max) {
        throw new Error(`Invalid ${label}`);
    }
    return num;
}

function parseOptionalNonNeg(val, label) {
    if (val === null || val === undefined || val === "") return null;
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) {
        throw new Error(`Invalid ${label}`);
    }
    return num;
}

async function getVisits(req, res) {
    try {
        let sql = `
            SELECT
                v.visit_id,
                v.visit_code,
                v.visit_type,
                v.attempt_number,
                v.previous_visit_id,
                v.scheduled_date,
                v.started_at,
                v.submitted_at,
                v.reviewed_at,
                v.status,
                v.technician_id,
                v.reviewer_id,
                v.reviewer_comments,
                v.evaluation_status,
                v.evaluation_sent_at,
                v.evaluated_at,
                v.evaluator_ref,
                v.evaluation_comments,
                v.rejection_reason,
                v.external_quotation_ref,
                v.external_quotation_url,
                v.checkin_latitude,
                v.checkin_longitude,
                v.checkin_location_name,
                v.checkin_gps_accuracy,
                v.checkin_captured_at,
                s.site_id,
                s.site_code,
                s.project_name,
                s.site_address,
                s.city,
                s.state,
                s.system_capacity_kw,
                c.customer_id,
                c.customer_code,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                u.full_name AS technician_name,
                qh.handoff_id,
                qh.handoff_code,
                qh.handoff_status
            FROM visits v
            JOIN sites s ON v.site_id = s.site_id
            JOIN customers c ON s.customer_id = c.customer_id
            JOIN users u ON v.technician_id = u.user_id
            LEFT JOIN quotation_handoffs qh ON v.visit_id = qh.visit_id
            WHERE 1 = 1
        `;
        const params = [];

        if (req.user.role === "technician") {
            sql += " AND v.technician_id = ?";
            params.push(req.user.user_id);
        }

        sql += " ORDER BY v.created_at DESC, v.visit_id DESC";

        const [visits] = await pool.execute(sql, params);

        return res.json({
            success: true,
            count: visits.length,
            data: visits
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve visits");
    }
}

async function getVisitRecords(req, res) {
    try {
        const { site_id, from_date, to_date, visit_type, status, evaluation_status, q } = req.query;

        let sql = `
            SELECT
                v.visit_id,
                v.visit_code,
                v.site_id,
                v.technician_id,
                v.assigned_by,
                v.visit_type,
                v.attempt_number,
                v.previous_visit_id,
                v.scheduled_date,
                v.started_at,
                v.submitted_at,
                v.reviewed_at,
                v.status,
                v.reviewer_id,
                v.reviewer_comments,
                v.evaluation_status,
                v.evaluation_sent_at,
                v.evaluated_at,
                v.evaluator_ref,
                v.evaluation_comments,
                v.rejection_reason,
                v.external_quotation_ref,
                v.external_quotation_url,
                v.checkin_latitude,
                v.checkin_longitude,
                v.checkin_location_name,
                v.checkin_gps_accuracy,
                v.checkin_captured_at,
                v.created_at,
                v.updated_at,
                s.site_code,
                s.project_name,
                s.site_address,
                s.city,
                s.state,
                s.system_capacity_kw,
                c.customer_id,
                c.customer_code,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                c.email AS customer_email,
                tech.full_name AS technician_name,
                rev.full_name AS reviewer_name,
                qh.handoff_id,
                qh.handoff_code,
                qh.handoff_status,
                qh.approved_at AS handoff_approved_at,
                qh.delivered_at AS handoff_delivered_at,
                (SELECT COUNT(*) FROM visits vx WHERE vx.site_id = v.site_id AND vx.visit_type = 'pre_installation') AS site_attempt_count,
                (SELECT MAX(vx.attempt_number) FROM visits vx WHERE vx.site_id = v.site_id AND vx.visit_type = 'pre_installation') AS latest_pre_attempt
            FROM visits v
            JOIN sites s ON v.site_id = s.site_id
            LEFT JOIN customers c ON s.customer_id = c.customer_id
            LEFT JOIN users tech ON v.technician_id = tech.user_id
            LEFT JOIN users rev ON v.reviewer_id = rev.user_id
            LEFT JOIN quotation_handoffs qh ON v.visit_id = qh.visit_id
            WHERE 1 = 1
        `;

        const params = [];

        if (req.user.role === "technician") {
            sql += " AND v.technician_id = ?";
            params.push(req.user.user_id);
        }

        if (site_id !== undefined && site_id !== "") {
            const siteId = parsePositiveInt(site_id);
            if (!siteId) {
                return res.status(400).json({ success: false, message: "Invalid site_id" });
            }
            sql += " AND v.site_id = ?";
            params.push(siteId);
        }

        if (from_date) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(from_date)) {
                return res.status(400).json({ success: false, message: "from_date must use YYYY-MM-DD format" });
            }
            sql += " AND v.scheduled_date >= ?";
            params.push(from_date);
        }

        if (to_date) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(to_date)) {
                return res.status(400).json({ success: false, message: "to_date must use YYYY-MM-DD format" });
            }
            sql += " AND v.scheduled_date < DATE_ADD(?, INTERVAL 1 DAY)";
            params.push(to_date);
        }

        if (visit_type) {
            if (!ALLOWED_TYPES.includes(visit_type)) {
                return res.status(400).json({ success: false, message: "Invalid visit_type" });
            }
            sql += " AND v.visit_type = ?";
            params.push(visit_type);
        }

        if (status) {
            if (!ALLOWED_STATUSES.includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid status" });
            }
            sql += " AND v.status = ?";
            params.push(status);
        }

        if (evaluation_status) {
            const allowedEval = ["Not Sent", "Sent", "In Progress", "Accepted", "Rejected"];
            if (!allowedEval.includes(evaluation_status)) {
                return res.status(400).json({ success: false, message: "Invalid evaluation_status" });
            }
            sql += " AND v.visit_type = 'pre_installation' AND v.evaluation_status = ?";
            params.push(evaluation_status);
        }

        if (q && String(q).trim()) {
            const like = `%${String(q).trim()}%`;
            sql += ` AND (
                COALESCE(v.visit_code,'') LIKE ?
                OR COALESCE(s.site_code,'') LIKE ?
                OR COALESCE(s.project_name,'') LIKE ?
                OR COALESCE(s.city,'') LIKE ?
                OR COALESCE(c.customer_code,'') LIKE ?
                OR COALESCE(c.full_name,'') LIKE ?
            )`;
            params.push(like, like, like, like, like, like);
        }

        sql += " ORDER BY v.scheduled_date DESC, v.visit_id DESC";

        const [rows] = await pool.execute(sql, params);

        return res.json({
            success: true,
            count: rows.length,
            data: rows
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve site visit records");
    }
}

async function getVisitById(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    try {
        const [visits] = await pool.execute(
            `SELECT
                v.*,
                s.site_code,
                s.project_name,
                s.site_address,
                s.city,
                s.state,
                s.system_capacity_kw,
                c.customer_id,
                c.customer_code,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                c.email AS customer_email,
                u.full_name AS technician_name,
                rev.full_name AS reviewer_name,
                prev.visit_code AS previous_visit_code,
                prev.rejection_reason AS previous_rejection_reason,
                prev.evaluation_comments AS previous_evaluation_comments,
                qh.handoff_id,
                qh.handoff_code,
                qh.handoff_status,
                qh.approved_at AS handoff_approved_at,
                qh.delivered_at AS handoff_delivered_at
             FROM visits v
             JOIN sites s ON v.site_id = s.site_id
             JOIN customers c ON s.customer_id = c.customer_id
             JOIN users u ON v.technician_id = u.user_id
             LEFT JOIN users rev ON v.reviewer_id = rev.user_id
             LEFT JOIN visits prev ON v.previous_visit_id = prev.visit_id
             LEFT JOIN quotation_handoffs qh ON v.visit_id = qh.visit_id
             WHERE v.visit_id = ?`,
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
                message: "Technicians can only access their own assigned visits"
            });
        }

        return res.json({
            success: true,
            data: visit
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve visit");
    }
}

async function createVisit(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { site_id, technician_id, visit_type, scheduled_date } = req.body;
    const assignedTechId = req.user.role === "technician"
        ? req.user.user_id
        : Number(technician_id);

    if (req.user.role === "technician" && Number(technician_id) !== req.user.user_id) {
        return res.status(403).json({
            success: false,
            code: "FORBIDDEN",
            message: "Technicians can only create visits assigned to themselves"
        });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [siteRows] = await connection.execute(
            "SELECT site_id, assigned_technician_id FROM sites WHERE site_id = ?",
            [site_id]
        );
        if (siteRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Selected site does not exist"
            });
        }
        if (
            req.user.role === "technician" &&
            siteRows[0].assigned_technician_id !== null &&
            siteRows[0].assigned_technician_id !== req.user.user_id
        ) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "This site is assigned to another technician"
            });
        }

        const [techRows] = await connection.execute(
            "SELECT user_id FROM users WHERE user_id = ? AND is_active = 1 AND role IN ('technician','coordinator','admin')",
            [assignedTechId]
        );
        if (techRows.length === 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Assigned technician does not exist or is inactive"
            });
        }

        let scheduledSql = null;
        if (scheduled_date) {
            scheduledSql = toLocalSqlDateTime(scheduled_date);
            if (!scheduledSql) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Invalid scheduled_date" });
            }
        }

        const [result] = await connection.execute(
            `INSERT INTO visits
                (site_id, technician_id, assigned_by, visit_type, scheduled_date, status)
             VALUES (?, ?, ?, ?, ?, 'Scheduled')`,
            [
                site_id,
                assignedTechId,
                req.user.user_id,
                visit_type,
                scheduledSql
            ]
        );

        const visitId = result.insertId;
        const visitCode = `VIS-${new Date().getFullYear()}-${String(visitId).padStart(4, "0")}`;
        await connection.execute(
            "UPDATE visits SET visit_code = ? WHERE visit_id = ?",
            [visitCode, visitId]
        );

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Visit created successfully",
            visit_id: visitId,
            visit_code: visitCode
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to create visit");
    } finally {
        connection.release();
    }
}

async function applyStatusTransition(visit, targetStatus, user, reviewerComments) {
    const current = visit.status;

    if (user.role === "technician") {
        if (visit.technician_id !== user.user_id) {
            return { errorStatus: 403, message: "Technicians can only update their own assigned visits" };
        }
        if (!["In Progress", "Submitted"].includes(targetStatus)) {
            return { errorStatus: 403, message: "Technicians cannot approve, return, or close visits" };
        }
        if (!["Scheduled", "In Progress", "Returned"].includes(current)) {
            return { errorStatus: 409, message: `Visit cannot transition from '${current}' to '${targetStatus}'` };
        }
        return { ok: true };
    }

    if (["Scheduled", "In Progress", "Submitted"].includes(targetStatus)) {
        return { errorStatus: 403, message: "Only the assigned Technician can start, fill, or submit surveys" };
    }

    if (user.role === "reviewer") {
        if (!["Approved", "Returned"].includes(targetStatus)) {
            return { errorStatus: 403, message: "Reviewers can only approve or return submitted visits" };
        }
        if (current !== "Submitted") {
            return { errorStatus: 409, message: `Only 'Submitted' visits can be reviewed (current status: '${current}')` };
        }
        if (targetStatus === "Returned" && !String(reviewerComments || "").trim()) {
            return { errorStatus: 400, message: "Reviewer comments are required when returning a visit" };
        }
        return { ok: true };
    }

    if (["Approved", "Returned"].includes(targetStatus)) {
        if (current !== "Submitted") {
            return { errorStatus: 409, message: `Only 'Submitted' visits can be ${targetStatus.toLowerCase()}` };
        }
        if (targetStatus === "Returned" && !String(reviewerComments || "").trim()) {
            return { errorStatus: 400, message: "Reviewer comments are required when returning a visit" };
        }
    }
    if (targetStatus === "Closed" && current !== "Approved") {
        return { errorStatus: 409, message: "Only 'Approved' visits can be closed" };
    }
    return { ok: true };
}

async function updateVisitStatus(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    const { status, reviewer_comments } = req.body;

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [visits] = await connection.execute(
            `SELECT v.visit_id, v.site_id, v.technician_id, v.visit_type, v.status,
                    v.checkin_latitude, v.checkin_longitude, v.checkin_captured_at,
                    s.customer_id
             FROM visits v
             INNER JOIN sites s ON v.site_id = s.site_id
             WHERE v.visit_id = ?
             FOR UPDATE OF v`,
            [visitId]
        );
        if (visits.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Visit not found" });
        }

        const transition = await applyStatusTransition(visits[0], status, req.user, reviewer_comments);
        if (!transition.ok) {
            await connection.rollback();
            return res.status(transition.errorStatus).json({
                success: false,
                code: transition.errorStatus === 403 ? "FORBIDDEN" : "INVALID_TRANSITION",
                message: transition.message
            });
        }

        if (
            status === "Submitted" &&
            (visits[0].checkin_latitude === null ||
             visits[0].checkin_longitude === null ||
             !visits[0].checkin_captured_at)
        ) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                code: "CHECKIN_GPS_REQUIRED",
                message: "Valid Check-in GPS coordinates and capture timestamp are required before submitting this survey."
            });
        }

        const isReviewAction = ["Approved", "Returned"].includes(status);

        await connection.execute(
            `UPDATE visits
             SET status = ?,
                 started_at = CASE
                     WHEN ? = 'In Progress' THEN COALESCE(started_at, NOW())
                     ELSE started_at
                 END,
                 submitted_at = CASE
                     WHEN ? = 'Submitted' THEN NOW()
                     ELSE submitted_at
                 END,
                 reviewed_at = CASE
                     WHEN ? = 1 THEN NOW()
                     ELSE reviewed_at
                 END,
                 reviewer_id = CASE
                     WHEN ? = 1 THEN ?
                     ELSE reviewer_id
                 END,
                 reviewer_comments = CASE
                     WHEN ? = 1 THEN ?
                     ELSE reviewer_comments
                 END
             WHERE visit_id = ?`,
            [
                status,
                status,
                status,
                isReviewAction ? 1 : 0,
                isReviewAction ? 1 : 0,
                req.user.user_id,
                isReviewAction ? 1 : 0,
                reviewer_comments ? String(reviewer_comments).trim() : null,
                visitId
            ]
        );

        let handoffRecord = null;
        if (status === "Submitted" && visits[0].visit_type === "pre_installation") {
            handoffRecord = await recordTechnicianHandoffRequest(connection, {
                visitId,
                siteId: visits[0].site_id,
                customerId: visits[0].customer_id,
                requestedByUserId: req.user.user_id
            });
        }

        await connection.commit();

        if (status === "Approved" && visits[0].visit_type === "pre_installation") {
            try {
                const prep = await prepareHandoffPackage(visitId, req.user.user_id, req);
                if (prep && prep.handoff) {
                    handoffRecord = {
                        handoff_id: prep.handoff.handoff_id,
                        handoff_code: prep.handoff.handoff_code,
                        handoff_status: prep.handoff.handoff_status
                    };
                }
            } catch (prepErr) {
                console.error("Quotation handoff preparation warning:", prepErr.message);
            }
        }

        return res.json({
            success: true,
            message: "Visit status updated successfully",
            visit_id: visitId,
            status,
            handoff: handoffRecord
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to update visit status");
    } finally {
        connection.release();
    }
}

async function reviewVisit(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }
    const { action, reviewer_comments } = req.body;
    req.body.status = action === "approve" ? "Approved" : "Returned";
    req.body.reviewer_comments = reviewer_comments;
    return updateVisitStatus(req, res);
}

async function updateVisitCheckinGps(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    let latitude;
    let longitude;
    let accuracy;
    try {
        latitude = parseOptionalCoord(req.body.latitude, -90, 90, "latitude");
        longitude = parseOptionalCoord(req.body.longitude, -180, 180, "longitude");
        accuracy = parseOptionalNonNeg(req.body.accuracy, "accuracy");
    } catch (err) {
        return res.status(400).json({ success: false, message: err.message });
    }

    if (latitude === null || longitude === null) {
        return res.status(400).json({ success: false, message: "latitude and longitude are required" });
    }

    try {
        const [visits] = await pool.execute(
            "SELECT visit_id, technician_id, status FROM visits WHERE visit_id = ?",
            [visitId]
        );
        if (visits.length === 0) {
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        if (req.user.role === "technician" && visits[0].technician_id !== req.user.user_id) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only update their own assigned visits"
            });
        }

        let capturedSql = null;
        if (req.body.captured_at) {
            capturedSql = toLocalSqlDateTime(req.body.captured_at);
            if (!capturedSql) {
                return res.status(400).json({ success: false, message: "Invalid captured_at timestamp" });
            }
        }

        let locationName = typeof req.body.location_name === "string" && req.body.location_name.trim()
            ? req.body.location_name.trim().slice(0, 500)
            : null;
        if (!locationName) {
            const geo = await reverseGeocodeCoords(latitude, longitude);
            locationName = geo.location_name;
        }

        await pool.execute(
            `UPDATE visits
             SET checkin_latitude = ?,
                 checkin_longitude = ?,
                 checkin_location_name = ?,
                 checkin_gps_accuracy = ?,
                 checkin_captured_at = COALESCE(?, NOW())
             WHERE visit_id = ?`,
            [latitude, longitude, locationName, accuracy, capturedSql, visitId]
        );

        const [[updatedVisit]] = await pool.execute(
            "SELECT checkin_captured_at FROM visits WHERE visit_id = ?",
            [visitId]
        );

        return res.json({
            success: true,
            visit_id: visitId,
            checkin_latitude: latitude,
            checkin_longitude: longitude,
            checkin_location_name: locationName,
            checkin_gps_accuracy: accuracy,
            checkin_captured_at: updatedVisit ? updatedVisit.checkin_captured_at : null
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to save check-in GPS");
    }
}

async function saveVisitAnswers(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    const { answers, save_draft } = req.body;

    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }
    if (!Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ success: false, message: "Answers must be a non-empty array" });
    }

    for (const answer of answers) {
        if (!answer.question_key || typeof answer.question_key !== "string" || answer.question_key.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Every answer must have a question_key of at most 100 characters"
            });
        }
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [visits] = await connection.execute(
            "SELECT visit_id, technician_id, status, checkin_latitude, checkin_longitude, checkin_captured_at FROM visits WHERE visit_id = ?",
            [visitId]
        );
        if (visits.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Visit not found" });
        }

        const visit = visits[0];
        if (req.user.role === "technician" && visit.technician_id !== req.user.user_id) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only save answers for their own assigned visits"
            });
        }
        if (!["Scheduled", "In Progress", "Returned"].includes(visit.status)) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                code: "VISIT_LOCKED",
                message: `Cannot edit answers while visit status is '${visit.status}'`
            });
        }
        if (
            visit.checkin_latitude === null ||
            visit.checkin_longitude === null ||
            !visit.checkin_captured_at
        ) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                code: "CHECKIN_GPS_REQUIRED",
                message: "Valid Check-in GPS coordinates and capture timestamp are required before saving survey draft or answers."
            });
        }

        for (const answer of answers) {
            const answerValue =
                answer.answer_value === null || answer.answer_value === undefined
                    ? null
                    : typeof answer.answer_value === "object"
                        ? JSON.stringify(answer.answer_value)
                        : String(answer.answer_value);

            const allowedAnswerTypes = ["text", "number", "boolean", "date", "json"];
            const answerType = allowedAnswerTypes.includes(answer.answer_type)
                ? answer.answer_type
                : "text";

            await connection.execute(
                `INSERT INTO survey_answers
                    (visit_id, section_name, question_key, question_label, answer_value, answer_type)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    section_name = VALUES(section_name),
                    question_label = VALUES(question_label),
                    answer_value = VALUES(answer_value),
                    answer_type = VALUES(answer_type)`,
                [
                    visitId,
                    answer.section_name || null,
                    answer.question_key,
                    answer.question_label || null,
                    answerValue,
                    answerType
                ]
            );
        }

        if (save_draft && visit.status === "Scheduled") {
            await connection.execute(
                "UPDATE visits SET status = 'In Progress', started_at = COALESCE(started_at, NOW()) WHERE visit_id = ?",
                [visitId]
            );
        } else if (save_draft && visit.status === "Returned") {
            await connection.execute(
                "UPDATE visits SET status = 'In Progress', started_at = COALESCE(started_at, NOW()) WHERE visit_id = ?",
                [visitId]
            );
        }

        await connection.commit();
        return res.status(201).json({
            success: true,
            message: "Survey answers saved successfully",
            visit_id: visitId,
            saved_count: answers.length
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to save survey answers");
    } finally {
        connection.release();
    }
}

async function getVisitAnswers(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    try {
        const [visits] = await pool.execute(
            "SELECT visit_id, technician_id FROM visits WHERE visit_id = ?",
            [visitId]
        );
        if (visits.length === 0) {
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        if (req.user.role === "technician" && visits[0].technician_id !== req.user.user_id) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only access their own assigned visits"
            });
        }

        const [answers] = await pool.execute(
            `SELECT answer_id, visit_id, section_name, question_key,
                    question_label, answer_value, answer_type, created_at, updated_at
             FROM survey_answers
             WHERE visit_id = ?
             ORDER BY answer_id`,
            [visitId]
        );

        return res.json({
            success: true,
            count: answers.length,
            data: answers
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve survey answers");
    }
}

async function extractExifGps(filePath) {
    try {
        const parsed = await exifr.parse(filePath, { gps: true, exif: true });
        if (!parsed) return null;
        const lat = Number(parsed.latitude);
        const lon = Number(parsed.longitude);
        const captured = parsed.DateTimeOriginal || parsed.CreateDate || null;
        if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
            return {
                latitude: lat,
                longitude: lon,
                capturedAt: captured instanceof Date && !Number.isNaN(captured.getTime()) ? captured : null
            };
        }
        return captured instanceof Date && !Number.isNaN(captured.getTime())
            ? { latitude: null, longitude: null, capturedAt: captured }
            : null;
    } catch {
        return null;
    }
}

async function uploadVisitFiles(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    let connection;
    let transactionStarted = false;

    const cleanupFiles = () => {
        for (const file of req.files || []) {
            fs.unlink(file.path, () => { });
        }
    };

    try {
        const [visits] = await pool.execute(
            "SELECT visit_id, technician_id, status FROM visits WHERE visit_id = ?",
            [visitId]
        );

        if (visits.length === 0) {
            cleanupFiles();
            return res.status(404).json({ success: false, message: "Visit not found" });
        }

        const visit = visits[0];
        if (req.user.role === "technician" && visit.technician_id !== req.user.user_id) {
            cleanupFiles();
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only upload files for their own assigned visits"
            });
        }
        if (!["Scheduled", "In Progress", "Returned"].includes(visit.status)) {
            cleanupFiles();
            return res.status(409).json({
                success: false,
                code: "VISIT_LOCKED",
                message: `Cannot upload files while visit status is '${visit.status}'`
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please upload at least one file using the field name 'files'"
            });
        }

        const uploaderId = req.user.user_id;

        let metadata = [];
        if (req.body.metadata) {
            try {
                metadata = JSON.parse(req.body.metadata);
            } catch {
                cleanupFiles();
                return res.status(400).json({ success: false, message: "Invalid file metadata JSON" });
            }

            if (!Array.isArray(metadata) || metadata.length !== req.files.length) {
                cleanupFiles();
                return res.status(400).json({
                    success: false,
                    message: "Metadata must contain one entry for each uploaded file"
                });
            }
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const savedFiles = [];

        for (let i = 0; i < req.files.length; i++) {
            const file = req.files[i];
            const item = metadata[i] || {};

            let fileType;
            if (item.file_type === "signature" && file.mimetype.startsWith("image/")) {
                fileType = "signature";
            } else if (file.mimetype.startsWith("image/")) {
                fileType = "photo";
            } else if (file.mimetype.startsWith("video/")) {
                fileType = "video";
            } else if (file.mimetype === "application/pdf") {
                fileType = "document";
            } else {
                throw new Error("Unsupported file type");
            }

            const locationSource = ["camera", "gallery", "unknown"].includes(item.location_source)
                ? item.location_source
                : "unknown";

            const allowedOrigins = ["camera_gps", "gallery_exif", "upload_time_gps", "unavailable"];
            let locationOrigin = allowedOrigins.includes(item.location_origin)
                ? item.location_origin
                : "unavailable";

            let latitude = parseOptionalCoord(item.latitude, -90, 90, "latitude");
            let longitude = parseOptionalCoord(item.longitude, -180, 180, "longitude");
            let gpsAccuracy = parseOptionalNonNeg(item.gps_accuracy, "gps_accuracy");
            let locationName = typeof item.location_name === "string" && item.location_name.trim()
                ? item.location_name.trim().slice(0, 500)
                : null;

            const uploadLatitude = parseOptionalCoord(item.upload_latitude, -90, 90, "upload_latitude");
            const uploadLongitude = parseOptionalCoord(item.upload_longitude, -180, 180, "upload_longitude");
            const uploadGpsAccuracy = parseOptionalNonNeg(item.upload_gps_accuracy, "upload_gps_accuracy");
            let uploadLocationName = typeof item.upload_location_name === "string" && item.upload_location_name.trim()
                ? item.upload_location_name.trim().slice(0, 500)
                : null;

            let capturedAt = null;
            if (item.captured_at) {
                capturedAt = toLocalSqlDateTime(item.captured_at);
                if (!capturedAt) {
                    throw new Error("Invalid capture timestamp");
                }
            }

            // Server-side EXIF extraction for gallery images to verify original capture location cleanly
            if (locationSource === "gallery" && fileType === "photo") {
                const exifData = await extractExifGps(file.path);
                if (exifData && exifData.latitude !== null && exifData.longitude !== null) {
                    latitude = exifData.latitude;
                    longitude = exifData.longitude;
                    locationOrigin = "gallery_exif";
                    if (!locationName) {
                        const geo = await reverseGeocodeCoords(latitude, longitude);
                        locationName = geo.location_name;
                    }
                    if (!capturedAt && exifData.capturedAt) {
                        capturedAt = toLocalSqlDateTime(exifData.capturedAt);
                    }
                } else {
                    // No EXIF GPS on gallery image: never copy upload-time GPS into original capture columns
                    latitude = null;
                    longitude = null;
                    locationName = null;
                    gpsAccuracy = null;
                    if (!capturedAt && exifData && exifData.capturedAt) {
                        capturedAt = toLocalSqlDateTime(exifData.capturedAt);
                    }
                    locationOrigin = uploadLatitude !== null && uploadLongitude !== null
                        ? "upload_time_gps"
                        : "unavailable";
                }
            } else if (locationSource === "camera") {
                if (latitude !== null && longitude !== null) {
                    locationOrigin = "camera_gps";
                    if (!locationName) {
                        const geo = await reverseGeocodeCoords(latitude, longitude);
                        locationName = geo.location_name;
                    }
                } else {
                    locationOrigin = "unavailable";
                }
            } else if (locationOrigin === "upload_time_gps") {
                latitude = null;
                longitude = null;
                locationName = null;
                gpsAccuracy = null;
            }

            if (uploadLatitude !== null && uploadLongitude !== null && !uploadLocationName) {
                const geoUpload = await reverseGeocodeCoords(uploadLatitude, uploadLongitude);
                uploadLocationName = geoUpload.location_name;
            }

            const fieldKey = typeof item.field_key === "string" ? item.field_key.slice(0, 100) : null;
            const description = typeof item.description === "string" ? item.description.slice(0, 255) : null;
            const relativePath = path.posix.join("uploads", file.filename);

            const [result] = await connection.execute(
                `INSERT INTO visit_files
                    (visit_id, uploaded_by, file_type, original_name,
                     stored_name, file_path, mime_type, file_size,
                     description, field_key, latitude, longitude, location_name,
                     captured_at, location_source, gps_accuracy, location_origin,
                     upload_latitude, upload_longitude, upload_location_name, upload_gps_accuracy)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    visitId,
                    uploaderId,
                    fileType,
                    file.originalname,
                    file.filename,
                    relativePath,
                    file.mimetype,
                    file.size,
                    description,
                    fieldKey,
                    latitude,
                    longitude,
                    locationName,
                    capturedAt,
                    locationSource,
                    gpsAccuracy,
                    locationOrigin,
                    uploadLatitude,
                    uploadLongitude,
                    uploadLocationName,
                    uploadGpsAccuracy
                ]
            );

            savedFiles.push({
                file_id: result.insertId,
                original_name: file.originalname,
                file_type: fileType,
                file_size: file.size,
                field_key: fieldKey,
                description,
                latitude,
                longitude,
                location_name: locationName,
                captured_at: capturedAt,
                location_source: locationSource,
                gps_accuracy: gpsAccuracy,
                location_origin: locationOrigin,
                upload_latitude: uploadLatitude,
                upload_longitude: uploadLongitude,
                upload_location_name: uploadLocationName,
                upload_gps_accuracy: uploadGpsAccuracy
            });
        }

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Files uploaded successfully",
            visit_id: visitId,
            count: savedFiles.length,
            data: savedFiles
        });
    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }
        cleanupFiles();
        if (error.message && error.message.startsWith("Invalid ")) {
            return res.status(400).json({ success: false, message: error.message });
        }
        return handleDatabaseError(res, error, "Unable to upload files");
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

async function getVisitFiles(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    if (!visitId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID" });
    }

    try {
        const [visits] = await pool.execute(
            "SELECT visit_id, technician_id FROM visits WHERE visit_id = ?",
            [visitId]
        );
        if (visits.length === 0) {
            return res.status(404).json({ success: false, message: "Visit not found" });
        }
        if (req.user.role === "technician" && visits[0].technician_id !== req.user.user_id) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only access their own assigned visits"
            });
        }

        const [files] = await pool.execute(
            `SELECT
                file_id, visit_id, uploaded_by, file_type, original_name,
                stored_name, file_path, mime_type, file_size, description,
                field_key, latitude, longitude, location_name, captured_at,
                location_source, gps_accuracy, location_origin,
                upload_latitude, upload_longitude, upload_location_name, upload_gps_accuracy,
                uploaded_at
             FROM visit_files
             WHERE visit_id = ?
             ORDER BY uploaded_at ASC, file_id ASC`,
            [visitId]
        );

        return res.json({
            success: true,
            count: files.length,
            data: files
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve visit files");
    }
}

async function deleteVisitFile(req, res) {
    const visitId = parsePositiveInt(req.params.id);
    const fileId = parsePositiveInt(req.params.fileId);
    if (!visitId || !fileId) {
        return res.status(400).json({ success: false, message: "Invalid visit ID or file ID" });
    }

    try {
        const [rows] = await pool.execute(
            `SELECT vf.file_id, vf.stored_name, v.technician_id, v.status
             FROM visit_files vf
             INNER JOIN visits v ON vf.visit_id = v.visit_id
             WHERE vf.file_id = ? AND vf.visit_id = ?`,
            [fileId, visitId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "File not found for this visit" });
        }

        const fileRow = rows[0];
        if (req.user.role === "technician" && fileRow.technician_id !== req.user.user_id) {
            return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Access denied" });
        }
        if (!["Scheduled", "In Progress", "Returned"].includes(fileRow.status)) {
            return res.status(409).json({
                success: false,
                message: `Cannot delete files while visit status is '${fileRow.status}'`
            });
        }

        await pool.execute("DELETE FROM visit_files WHERE file_id = ? AND visit_id = ?", [fileId, visitId]);

        const uploadDir = path.resolve(__dirname, "..", "uploads");
        const filePath = path.resolve(uploadDir, fileRow.stored_name);
        if (filePath.startsWith(uploadDir + path.sep) && fs.existsSync(filePath)) {
            fs.unlink(filePath, () => { });
        }

        return res.json({ success: true, message: "File removed", file_id: fileId });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to delete file");
    }
}

async function getUploadedFile(req, res) {
    const fileId = parsePositiveInt(req.params.fileId);
    if (!fileId) {
        return res.status(400).json({ success: false, message: "Invalid file ID" });
    }

    try {
        const [files] = await pool.execute(
            `SELECT vf.file_id, vf.stored_name, v.technician_id
             FROM visit_files vf
             INNER JOIN visits v ON vf.visit_id = v.visit_id
             WHERE vf.file_id = ?`,
            [fileId]
        );

        if (files.length === 0) {
            return res.status(404).json({ success: false, message: "File not found" });
        }

        if (req.user.role === "technician" && files[0].technician_id !== req.user.user_id) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only access files for their own assigned visits"
            });
        }

        const uploadDir = path.resolve(__dirname, "..", "uploads");
        const filePath = path.resolve(uploadDir, files[0].stored_name);

        if (!filePath.startsWith(uploadDir + path.sep)) {
            return res.status(400).json({ success: false, message: "Invalid file path" });
        }

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ success: false, message: "File is missing from storage" });
        }

        return res.sendFile(filePath, error => {
            if (error && !res.headersSent) {
                console.error("Send file error:", error.message);
                res.status(500).json({ success: false, message: "Unable to retrieve file" });
            }
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve file");
    }
}

module.exports = {
    ALLOWED_STATUSES,
    ALLOWED_TYPES,
    getVisits,
    getVisitRecords,
    getVisitById,
    createVisit,
    updateVisitStatus,
    reviewVisit,
    updateVisitCheckinGps,
    saveVisitAnswers,
    getVisitAnswers,
    uploadVisitFiles,
    getVisitFiles,
    deleteVisitFile,
    getUploadedFile
};
