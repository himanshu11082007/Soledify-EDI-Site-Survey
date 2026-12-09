const pool = require("../config/db");
const { handleDatabaseError } = require("../utils/dbErrors");
const { ALLOWED_TYPES, ALLOWED_STATUSES } = require("./visitController");

const ALLOWED_EVAL_STATUSES = ["Not Sent", "Sent", "In Progress", "Accepted", "Rejected"];

async function getDashboardData(req, res) {
    try {
        const { visit_type, status, evaluation_status, from_date, to_date, q } = req.query;

        if (visit_type && visit_type !== "all" && !ALLOWED_TYPES.includes(visit_type)) {
            return res.status(400).json({ success: false, message: "Invalid visit_type" });
        }
        if (status && status !== "all" && !ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid status" });
        }
        if (evaluation_status && evaluation_status !== "all" && !ALLOWED_EVAL_STATUSES.includes(evaluation_status)) {
            return res.status(400).json({ success: false, message: "Invalid evaluation_status" });
        }
        if (from_date && !/^\d{4}-\d{2}-\d{2}$/.test(from_date)) {
            return res.status(400).json({ success: false, message: "from_date must use YYYY-MM-DD format" });
        }
        if (to_date && !/^\d{4}-\d{2}-\d{2}$/.test(to_date)) {
            return res.status(400).json({ success: false, message: "to_date must use YYYY-MM-DD format" });
        }

        let baseSql = `
            FROM visits v
            INNER JOIN sites s ON v.site_id = s.site_id
            INNER JOIN customers c ON s.customer_id = c.customer_id
            INNER JOIN users u ON v.technician_id = u.user_id
            LEFT JOIN users rev ON v.reviewer_id = rev.user_id
            LEFT JOIN quotation_handoffs qh ON v.visit_id = qh.visit_id
            WHERE 1 = 1
        `;
        const baseParams = [];

        if (req.user.role === "technician") {
            baseSql += " AND v.technician_id = ?";
            baseParams.push(req.user.user_id);
        }

        if (visit_type && visit_type !== "all") {
            baseSql += " AND v.visit_type = ?";
            baseParams.push(visit_type);
        }

        if (from_date) {
            baseSql += " AND v.scheduled_date >= ?";
            baseParams.push(from_date);
        }

        if (to_date) {
            baseSql += " AND v.scheduled_date < DATE_ADD(?, INTERVAL 1 DAY)";
            baseParams.push(to_date);
        }

        if (q && String(q).trim()) {
            const like = `%${String(q).trim()}%`;
            baseSql += ` AND (
                COALESCE(c.customer_code,'') LIKE ?
                OR c.full_name LIKE ?
                OR COALESCE(s.site_code,'') LIKE ?
                OR COALESCE(s.project_name,'') LIKE ?
                OR s.site_address LIKE ?
                OR COALESCE(s.city,'') LIKE ?
                OR COALESCE(v.visit_code,'') LIKE ?
                OR COALESCE(v.external_quotation_ref,'') LIKE ?
            )`;
            baseParams.push(like, like, like, like, like, like, like, like);
        }

        const [allMatchingVisits] = await pool.execute(
            `SELECT DISTINCT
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
                rev.full_name AS reviewer_name,
                qh.handoff_id,
                qh.handoff_code,
                qh.handoff_status,
                (SELECT COUNT(*) FROM visits vx WHERE vx.site_id = v.site_id AND vx.visit_type = 'pre_installation') AS site_attempt_count,
                (SELECT MAX(vx.attempt_number) FROM visits vx WHERE vx.site_id = v.site_id AND vx.visit_type = 'pre_installation') AS latest_pre_attempt
             ${baseSql}
             ORDER BY v.scheduled_date DESC, v.visit_id DESC`,
            baseParams
        );

        const nowEndOfToday = new Date();
        nowEndOfToday.setHours(23, 59, 59, 999);

        const statusCounts = {
            Scheduled: 0,
            "In Progress": 0,
            Returned: 0,
            Submitted: 0,
            Approved: 0,
            Closed: 0
        };

        const evaluationSummary = {
            awaiting_evaluation: 0,
            evaluation_sent: 0,
            evaluation_in_progress: 0,
            evaluation_accepted: 0,
            evaluation_rejected: 0,
            sites_needing_reattempt: 0
        };

        const rejectedSiteIds = new Set();
        let maintenanceDue = 0;

        for (const v of allMatchingVisits) {
            v.is_latest_pre_attempt = v.visit_type === "pre_installation"
                ? (v.attempt_number === v.latest_pre_attempt)
                : false;

            if (Object.prototype.hasOwnProperty.call(statusCounts, v.status)) {
                statusCounts[v.status] += 1;
            }
            if (
                v.visit_type === "maintenance" &&
                ["Scheduled", "In Progress", "Returned"].includes(v.status) &&
                v.scheduled_date
            ) {
                const schedDate = new Date(v.scheduled_date);
                if (!Number.isNaN(schedDate.getTime()) && schedDate <= nowEndOfToday) {
                    maintenanceDue += 1;
                }
            }
            if (v.visit_type === "pre_installation") {
                if (v.status === "Approved" && v.evaluation_status === "Not Sent") {
                    evaluationSummary.awaiting_evaluation += 1;
                }
                if (v.evaluation_status === "Sent") evaluationSummary.evaluation_sent += 1;
                if (v.evaluation_status === "In Progress") evaluationSummary.evaluation_in_progress += 1;
                if (v.evaluation_status === "Accepted") evaluationSummary.evaluation_accepted += 1;
                if (v.evaluation_status === "Rejected") {
                    evaluationSummary.evaluation_rejected += 1;
                    if (v.is_latest_pre_attempt) rejectedSiteIds.add(v.site_id);
                }
            }
        }
        evaluationSummary.sites_needing_reattempt = rejectedSiteIds.size;

        let filteredList = allMatchingVisits;
        if (status && status !== "all") {
            filteredList = filteredList.filter(v => v.status === status);
        }
        if (evaluation_status && evaluation_status !== "all") {
            filteredList = filteredList.filter(v => v.visit_type === "pre_installation" && v.evaluation_status === evaluation_status);
        }

        return res.json({
            success: true,
            kpis: {
                total_visits: allMatchingVisits.length,
                in_progress: statusCounts["In Progress"],
                pending_review: statusCounts.Submitted,
                maintenance_due: maintenanceDue
            },
            evaluation_summary: evaluationSummary,
            status_counts: statusCounts,
            count: filteredList.length,
            visits: filteredList
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to load dashboard data");
    }
}

module.exports = { getDashboardData };
