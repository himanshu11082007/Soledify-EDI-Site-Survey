const pool = require("../config/db");

const REQUIRED_TABLES = [
    "customers",
    "sites",
    "visits",
    "survey_answers",
    "visit_files",
    "reports",
    "users",
    "user_sessions",
    "geocode_cache",
    "evaluation_events",
    "quotation_handoffs"
];

const REQUIRED_MIGRATED_COLUMNS = [
    ["customers", "customer_code"],
    ["sites", "site_code"],
    ["sites", "assigned_technician_id"],
    ["visits", "visit_code"],
    ["visits", "attempt_number"],
    ["visits", "evaluation_status"],
    ["visit_files", "field_key"],
    ["visit_files", "location_origin"],
    ["reports", "site_id"],
    ["users", "last_login_at"]
];

async function verifyDatabaseSchema() {
    const dbName = process.env.DB_NAME;
    const [tables] = await pool.query(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
        [dbName]
    );
    const tableSet = new Set(tables.map(r => r.TABLE_NAME));
    const missingTables = REQUIRED_TABLES.filter(t => !tableSet.has(t));

    const [cols] = await pool.query(
        "SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?",
        [dbName]
    );
    const colSet = new Set(cols.map(r => `${r.TABLE_NAME}.${r.COLUMN_NAME}`));
    const missingColumns = REQUIRED_MIGRATED_COLUMNS
        .filter(([t, c]) => !colSet.has(`${t}.${c}`))
        .map(([t, c]) => `${t}.${c}`);

    return {
        ready: missingTables.length === 0 && missingColumns.length === 0,
        missingTables,
        missingColumns
    };
}

function handleDatabaseError(res, error, fallbackMessage = "Database request failed") {
    console.error("Database error:", error.code || error.sqlState || "", error.message);

    if (error.code === "ER_NO_SUCH_TABLE" || error.code === "ER_BAD_FIELD_ERROR") {
        return res.status(503).json({
            success: false,
            code: "MIGRATION_REQUIRED",
            message: "Database schema is out of date. Run pending migrations before retrying."
        });
    }

    if (error.code === "ER_NO_REFERENCED_ROW_2") {
        return res.status(400).json({
            success: false,
            code: "INVALID_REFERENCE",
            message: "Referenced record does not exist"
        });
    }

    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            success: false,
            code: "DUPLICATE_RECORD",
            message: "A record with the same unique key already exists"
        });
    }

    if (error.sqlState === "45000") {
        return res.status(400).json({
            success: false,
            code: "CONSTRAINT_VIOLATION",
            message: error.message
        });
    }

    return res.status(500).json({
        success: false,
        message: fallbackMessage
    });
}

function toLocalSqlDateTime(val) {
    const dt = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(dt.getTime())) return null;
    const pad = n => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
}

module.exports = {
    verifyDatabaseSchema,
    handleDatabaseError,
    toLocalSqlDateTime
};
