const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { reverseGeocodeHandler } = require("../controllers/geocodeController");

const router = express.Router();

router.get("/reverse", requireAuth, reverseGeocodeHandler);

module.exports = router;
