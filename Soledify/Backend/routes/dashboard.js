const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { getDashboardData } = require("../controllers/dashboardController");

const router = express.Router();

router.get("/", requireAuth, getDashboardData);

module.exports = router;
