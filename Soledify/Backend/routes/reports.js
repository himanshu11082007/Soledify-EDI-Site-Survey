const express = require("express");
const { requireAuth, requireAuthOrQueryToken } = require("../middleware/auth");
const {
    generateVisitReportDocx,
    generateVisitReportPdf,
    generateSiteConsolidatedReportDocx,
    generateSiteConsolidatedReportPdf,
    listReports,
    downloadSavedReportById
} = require("../controllers/reportController");

const router = express.Router();

router.get("/", requireAuth, listReports);
router.get("/visit/:id/docx", requireAuthOrQueryToken, generateVisitReportDocx);
router.get("/visit/:id/pdf", requireAuthOrQueryToken, generateVisitReportPdf);
router.get("/site/:siteId/docx", requireAuthOrQueryToken, generateSiteConsolidatedReportDocx);
router.get("/site/:siteId/pdf", requireAuthOrQueryToken, generateSiteConsolidatedReportPdf);
router.get("/:reportId/download", requireAuthOrQueryToken, downloadSavedReportById);

module.exports = router;
