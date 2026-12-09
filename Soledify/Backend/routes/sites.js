const express = require("express");
const { body } = require("express-validator");
const { requireAuth, requireRole } = require("../middleware/auth");
const { listSites, createSite, updateSite, assignSiteTechnician } = require("../controllers/customerSiteController");

const router = express.Router();

router.get("/", requireAuth, listSites);
router.post(
    "/",
    requireAuth,
    requireRole("coordinator", "admin"),
    [
        body("customer_id").isInt({ min: 1 }),
        body("project_name").isString().trim().notEmpty().isLength({ max: 150 }),
        body("site_address").isString().trim().notEmpty().isLength({ max: 1000 }),
        body("city").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
        body("state").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
        body("system_capacity_kw").optional({ values: "null" }).isFloat({ gt: 0 }),
        body("assigned_technician_id").optional({ values: "null" }).isInt({ min: 1 })
    ],
    createSite
);

router.patch(
    "/:id",
    requireAuth,
    requireRole("coordinator", "admin"),
    [
        body("customer_id").optional().isInt({ min: 1 }),
        body("project_name").optional().isString().trim().notEmpty().isLength({ max: 150 }),
        body("site_address").optional().isString().trim().notEmpty().isLength({ max: 1000 }),
        body("city").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
        body("state").optional({ values: "null" }).isString().trim().isLength({ max: 100 }),
        body("system_capacity_kw").optional({ values: "null" }).isFloat({ gt: 0 }),
        body("assigned_technician_id").optional({ values: "null" }).isInt({ min: 1 })
    ],
    updateSite
);

router.patch(
    "/:id/assign",
    requireAuth,
    requireRole("coordinator", "admin"),
    [
        body("technician_id").optional({ values: "null" }).isInt({ min: 1 })
    ],
    assignSiteTechnician
);

module.exports = router;
