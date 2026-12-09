const express = require("express");
const cors = require("cors");
const multer = require("multer");
require("dotenv").config();

const pool = require("./config/db");
const { verifyDatabaseSchema } = require("./utils/dbErrors");
const authRoutes = require("./routes/auth");
const customerRoutes = require("./routes/customers");
const siteRoutes = require("./routes/sites");
const dashboardRoutes = require("./routes/dashboard");
const geocodeRoutes = require("./routes/geocode");
const reportRoutes = require("./routes/reports");
const evaluationRoutes = require("./routes/evaluations");
const visitRoutes = require("./routes/visits");

const app = express();

// Preserve Live Server and local browser workflows via CORS, exposing Content-Disposition for DOCX filenames
app.use(cors({
    exposedHeaders: ["Content-Disposition"]
}));
app.use(express.json({ limit: "2mb" }));

app.use("/api/auth", authRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/sites", siteRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/geocode", geocodeRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/evaluations", evaluationRoutes);
app.use("/api/visits", visitRoutes);

app.get("/", (req, res) => {
    res.json({
        message: "Soledify Backend API is running!"
    });
});

app.get("/api/health", async (req, res) => {
    try {
        const [rows] = await pool.query("SELECT DATABASE() AS databaseName");
        const schema = await verifyDatabaseSchema();

        if (!schema.ready) {
            return res.status(503).json({
                success: false,
                code: "MIGRATION_REQUIRED",
                message: "MySQL connected, but required schema migration is incomplete",
                database: rows[0].databaseName,
                missingTables: schema.missingTables,
                missingColumns: schema.missingColumns
            });
        }

        return res.json({
            success: true,
            message: "MySQL connected and schema verified",
            database: rows[0].databaseName,
            schemaReady: true
        });
    } catch (error) {
        console.error("Database connection error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// Centralized Multer, JSON parse, and API error handler
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        const messages = {
            LIMIT_FILE_SIZE: "Uploaded file exceeds the maximum allowed size (100 MB)",
            LIMIT_FILE_COUNT: "Maximum 5 files can be uploaded per request",
            LIMIT_UNEXPECTED_FILE: "Unexpected upload field name. Use field name 'files'."
        };
        return res.status(400).json({
            success: false,
            code: err.code,
            message: messages[err.code] || err.message
        });
    }

    if (err && err.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            code: "INVALID_JSON",
            message: "Malformed JSON request body"
        });
    }

    if (err && err.statusCode) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message
        });
    }

    console.error("Unhandled server error:", err ? err.message : "unknown");
    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Soledify server running at http://localhost:${PORT}`);
});
