const express = require("express");
const { body } = require("express-validator");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
    getEvaluationConfig,
    sendVisitForEvaluation,
    receiveEvaluationResult,
    createNewAttemptAfterRejection,
    getVisitEvaluationHistory,
    getSiteAttemptHistory,
    listQuotationHandoffs,
    getQuotationHandoffByVisit
} = require("../controllers/evaluationController");

const router = express.Router();

// Allow either authenticated coordinator/reviewer/admin OR valid external Team 2 API webhook key
function allowTeam2WebhookOrReviewer(req, res, next) {
    const webhookKey = process.env.TEAM2_WEBHOOK_KEY;
    const provided = req.headers["x-team2-api-key"];
    if (webhookKey && typeof provided === "string" && provided === webhookKey) {
        req.isExternalTeam2Webhook = true;
        return next();
    }
    return requireAuth(req, res, () => requireRole("coordinator", "reviewer", "admin")(req, res, next));
}

function allowTeam2OrAuthenticated(req, res, next) {
    const webhookKey = process.env.TEAM2_WEBHOOK_KEY;
    const provided = req.headers["x-team2-api-key"];
    if (webhookKey && typeof provided === "string" && provided === webhookKey) {
        req.isExternalTeam2Webhook = true;
        return next();
    }
    return requireAuth(req, res, next);
}

router.get("/config", requireAuth, getEvaluationConfig);
router.get("/handoffs", allowTeam2OrAuthenticated, listQuotationHandoffs);
router.get("/handoffs/:visitId", allowTeam2OrAuthenticated, getQuotationHandoffByVisit);
router.get("/visits/:id/history", requireAuth, getVisitEvaluationHistory);
router.get("/sites/:siteId/attempts", requireAuth, getSiteAttemptHistory);

router.post(
    "/visits/:id/send",
    requireAuth,
    requireRole("technician", "coordinator", "admin"),
    sendVisitForEvaluation
);

router.post(
    "/visits/:id/result",
    allowTeam2WebhookOrReviewer,
    [
        body("evaluation_status").isIn(["In Progress", "Accepted", "Rejected"]),
        body("evaluator_ref").optional({ values: "null" }).isString().isLength({ max: 150 }),
        body("evaluation_comments").optional({ values: "null" }).isString().isLength({ max: 2000 }),
        body("rejection_reason").optional({ values: "null" }).isString().isLength({ max: 2000 }),
        body("external_quotation_ref").optional({ values: "null" }).isString().isLength({ max: 150 }),
        body("external_quotation_url").optional({ values: "null" }).isString().isLength({ max: 500 })
    ],
    receiveEvaluationResult
);

router.post(
    "/sites/:siteId/new-attempt",
    requireAuth,
    requireRole("technician", "coordinator", "admin"),
    createNewAttemptAfterRejection
);

module.exports = router;
