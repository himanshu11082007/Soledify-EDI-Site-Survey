const fs = require("fs");
const path = require("path");
const mysql = require("../node_modules/mysql2/promise");
require("../node_modules/dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { parseSqlStatements } = require("./sqlParser");

function getTargetDatabase() {
    const idx = process.argv.indexOf("--database");
    if (idx !== -1 && process.argv[idx + 1]) {
        return process.argv[idx + 1];
    }
    return process.env.DB_NAME;
}

async function runPreflight(conn, dbName) {
    const issues = [];

    const requiredTables = [
        "customers",
        "sites",
        "visits",
        "survey_answers",
        "visit_files",
        "users",
        "reports"
    ];

    const [tableRows] = await conn.query(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
        [dbName]
    );
    const existingTables = new Set(tableRows.map(r => r.TABLE_NAME));

    for (const tbl of requiredTables) {
        if (!existingTables.has(tbl)) {
            issues.push(`Missing required base table: ${tbl}`);
        }
    }

    const expectedNewColumns = [
        ["customers", "customer_code"],
        ["sites", "site_code"],
        ["visits", "visit_code"],
        ["visit_files", "field_key"],
        ["visit_files", "location_origin"],
        ["reports", "site_id"],
        ["users", "last_login_at"]
    ];

    const [colRows] = await conn.query(
        "SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?",
        [dbName]
    );
    const colMap = new Map(colRows.map(r => [`${r.TABLE_NAME}.${r.COLUMN_NAME}`, r.COLUMN_TYPE]));

    for (const [tbl, col] of expectedNewColumns) {
        if (colMap.has(`${tbl}.${col}`)) {
            issues.push(`Column ${tbl}.${col} already exists (migration already applied or partial state).`);
        }
    }

    for (const tbl of ["user_sessions", "geocode_cache"]) {
        if (existingTables.has(tbl)) {
            issues.push(`Table ${tbl} already exists (migration already applied or partial state).`);
        }
    }

    const roleType = colMap.get("users.role") || "";
    for (const r of ["admin", "coordinator", "technician", "reviewer"]) {
        if (!roleType.includes(`'${r}'`)) {
            issues.push(`users.role missing expected enum value '${r}' (found: ${roleType})`);
        }
    }

    if (!colMap.has("users.password_hash") || !colMap.has("users.is_active")) {
        issues.push("users table missing password_hash or is_active column");
    }

    return { ok: issues.length === 0, issues };
}

async function main() {
    const dbName = getTargetDatabase();
    const sqlPath = path.join(__dirname, "001_up.sql");
    const backupsDir = path.join(__dirname, "..", "backups");
    fs.mkdirSync(backupsDir, { recursive: true });

    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const logPath = path.join(backupsDir, `migration_log_${dbName}_${ts}.json`);

    const log = {
        migration: "001_up.sql",
        database: dbName,
        startedAt: new Date().toISOString(),
        preflight: null,
        totalStatements: 0,
        succeededStatements: [],
        failedStatement: null,
        completedAt: null,
        status: "pending"
    };

    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: dbName
    });

    try {
        const preflight = await runPreflight(conn, dbName);
        log.preflight = preflight;

        if (!preflight.ok) {
            log.status = "preflight_failed";
            log.completedAt = new Date().toISOString();
            fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
            console.error("Preflight validation failed:", preflight.issues);
            console.error("Execution log saved to:", logPath);
            process.exit(1);
        }

        const sqlText = fs.readFileSync(sqlPath, "utf8");
        const statements = parseSqlStatements(sqlText);
        log.totalStatements = statements.length;

        for (let i = 0; i < statements.length; i++) {
            const stmt = statements[i];
            const preview = stmt.replace(/\s+/g, " ").slice(0, 140);
            try {
                await conn.query(stmt);
                log.succeededStatements.push({
                    index: i + 1,
                    preview,
                    executedAt: new Date().toISOString()
                });
            } catch (err) {
                log.failedStatement = {
                    index: i + 1,
                    preview,
                    sql: stmt,
                    errorCode: err.code || null,
                    errorMessage: err.message
                };
                log.status = "partial_failure";
                log.completedAt = new Date().toISOString();
                fs.writeFileSync(logPath, JSON.stringify(log, null, 2));

                console.error(`\nMigration FAILED at statement ${i + 1}/${statements.length}: ${err.message}`);
                console.error("Succeeded statements:", log.succeededStatements.map(s => `#${s.index} (${s.preview})`));
                console.error("Failed statement:", preview);
                console.error("Recovery procedure:");
                console.error(`  1. Inspect execution log: ${logPath}`);
                console.error("  2. Do NOT re-run 001_up.sql directly until partial DDL is reverted or restored.");
                console.error("  3. Restore from pre-migration backup SQL in Soledify/Backend/backups/ or revert only the succeeded statements listed above.");
                process.exit(1);
            }
        }

        log.status = "succeeded";
        log.completedAt = new Date().toISOString();
        fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
        console.log(`Migration 001_up.sql completed on '${dbName}' (${statements.length} statements).`);
        console.log(`Execution log saved to: ${logPath}`);
    } finally {
        await conn.end();
    }
}

main().catch(err => {
    console.error("Migration runner error:", err.message);
    process.exit(1);
});
