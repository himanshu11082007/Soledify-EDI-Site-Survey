const express = require("express");
const { body } = require("express-validator");
const { upload, validateFileCategoryLimits } = require("../middleware/upload");
const { requireAuth, requireAuthOrQueryToken, requireRole } = require("../middleware/auth");
const { createFullVisitWorkflow } = require("../controllers/customerSiteController");
const {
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
} = require("../controllers/visitController");

const router = express.Router();

// Static/named routes BEFORE parameterized /:id routes
router.get("/", requireAuth, getVisits);
router.get("/records", requireAuth, getVisitRecords);
router.get("/files/:fileId", requireAuthOrQueryToken, getUploadedFile);

router.post(
    "/create-full",
    requireAuth,
    requireRole("technician"),
    [
        body("visit.visit_type").isIn(ALLOWED_TYPES),
        body("visit.scheduled_date").optional({ values: "null" }).isISO8601()
    ],
    createFullVisitWorkflow
);

router.post(
    "/",
    requireAuth,
    requireRole("technician"),
    [
        body("site_id").isInt({ min: 1 }),
        body("technician_id").isInt({ min: 1 }),
        body("visit_type").isIn(ALLOWED_TYPES),
        body("scheduled_date").optional({ values: "null" }).isISO8601()
    ],
    createVisit
);

router.get("/:id", requireAuth, getVisitById);

router.patch(
    "/:id/status",
    requireAuth,
    requireRole("technician", "coordinator", "reviewer", "admin"),
    [
        body("status").isIn(ALLOWED_STATUSES),
        body("reviewer_comments").optional({ values: "null" }).isString().isLength({ max: 2000 })
    ],
    updateVisitStatus
);

router.patch(
    "/:id/review",
    requireAuth,
    requireRole("coordinator", "reviewer", "admin"),
    [
        body("action").isIn(["approve", "return"]),
        body("reviewer_comments").optional({ values: "null" }).isString().isLength({ max: 2000 })
    ],
    reviewVisit
);

router.patch(
    "/:id/checkin-gps",
    requireAuth,
    requireRole("technician"),
    updateVisitCheckinGps
);

router.post(
    "/:id/answers",
    requireAuth,
    requireRole("technician"),
    saveVisitAnswers
);

router.get("/:id/answers", requireAuth, getVisitAnswers);

router.post(
    "/:id/files",
    requireAuth,
    requireRole("technician"),
    (req, res, next) => {
        const visitId = Number(req.params.id);
        if (!Number.isSafeInteger(visitId) || visitId <= 0) {
            return res.status(400).json({ success: false, message: "Invalid visit ID" });
        }
        next();
    },
    upload.array("files", 5),
    validateFileCategoryLimits,
    uploadVisitFiles
);

router.get("/:id/files", requireAuth, getVisitFiles);
router.delete(
    "/:id/files/:fileId",
    requireAuth,
    requireRole("technician"),
    deleteVisitFile
);

module.exports = router;
