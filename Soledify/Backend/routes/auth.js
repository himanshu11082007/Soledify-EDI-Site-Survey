const express = require("express");
const { body } = require("express-validator");
const { register, login, logout, getMe, listUsers, createUserByAdmin, updateUserByAdmin } = require("../controllers/authController");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

router.post(
    "/register",
    [
        body("full_name")
            .isString()
            .trim()
            .isLength({ min: 2, max: 100 })
            .withMessage("Full Name must be between 2 and 100 characters"),
        body("email")
            .isString()
            .trim()
            .isEmail()
            .withMessage("A valid email address is required")
            .isLength({ max: 150 })
            .withMessage("Email address cannot exceed 150 characters"),
        body("password")
            .isString()
            .notEmpty()
            .withMessage("Password is required"),
        body("confirm_password")
            .isString()
            .notEmpty()
            .withMessage("Confirm Password is required")
    ],
    register
);

router.post(
    "/login",
    [
        body("email").isEmail().withMessage("Valid email is required"),
        body("password").isString().notEmpty().withMessage("Password is required")
    ],
    login
);

router.post("/logout", requireAuth, logout);
router.get("/me", requireAuth, getMe);
router.get("/users", requireAuth, listUsers);

router.post(
    "/users",
    requireAuth,
    requireRole("admin"),
    [
        body("full_name")
            .isString()
            .trim()
            .isLength({ min: 2, max: 100 })
            .withMessage("Full Name must be between 2 and 100 characters"),
        body("email")
            .isString()
            .trim()
            .isEmail()
            .withMessage("A valid email address is required")
            .isLength({ max: 150 })
            .withMessage("Email address cannot exceed 150 characters"),
        body("password")
            .isString()
            .notEmpty()
            .withMessage("Password is required"),
        body("role")
            .isIn(["technician", "coordinator", "reviewer", "admin"])
            .withMessage("Role must be technician, coordinator, reviewer, or admin"),
        body("is_active")
            .optional()
            .isBoolean()
            .withMessage("is_active must be a boolean")
    ],
    createUserByAdmin
);

router.patch(
    "/users/:id",
    requireAuth,
    requireRole("admin"),
    [
        body("role")
            .optional()
            .isIn(["technician", "coordinator", "reviewer", "admin"])
            .withMessage("Role must be technician, coordinator, reviewer, or admin"),
        body("is_active")
            .optional()
            .isBoolean()
            .withMessage("is_active must be a boolean")
    ],
    updateUserByAdmin
);

module.exports = router;
