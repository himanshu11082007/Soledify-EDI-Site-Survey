const express = require("express");
const { body } = require("express-validator");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
    listCustomers,
    getCustomerById,
    matchCustomers,
    createCustomer,
    updateCustomer
} = require("../controllers/customerSiteController");

const router = express.Router();

router.get("/", requireAuth, listCustomers);
router.get("/matches", requireAuth, matchCustomers);
router.get("/:id", requireAuth, getCustomerById);
router.post(
    "/",
    requireAuth,
    requireRole("coordinator", "admin"),
    [
        body("full_name").isString().trim().isLength({ min: 2, max: 100 }).withMessage("Full Name must be between 2 and 100 characters"),
        body("phone").optional({ values: "null" }).isString().trim().isLength({ max: 15 }),
        body("email").optional({ values: "falsy" }).isEmail().isLength({ max: 150 }).withMessage("Valid email format required"),
        body("address").optional({ values: "null" }).isString().isLength({ max: 1000 })
    ],
    createCustomer
);

router.patch(
    "/:id",
    requireAuth,
    requireRole("coordinator", "admin"),
    [
        body("full_name").optional().isString().trim().isLength({ min: 2, max: 100 }).withMessage("Full Name must be between 2 and 100 characters"),
        body("phone").optional({ values: "null" }).isString().trim().isLength({ max: 15 }),
        body("email").optional({ values: "falsy" }).isEmail().isLength({ max: 150 }).withMessage("Valid email format required"),
        body("address").optional({ values: "null" }).isString().isLength({ max: 1000 })
    ],
    updateCustomer
);

module.exports = router;
