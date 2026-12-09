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

async function runRollbackPreflight(conn, dbName) {
    const issues = [];

    // 1. Check for consolidated reports BEFORE dropping triggers or modifying reports table
    const [colCheck] = await conn.query(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'reports' AND COLUMN_NAME = 'site_id'",
        [dbName]
    );

    if (colCheck.length > 0) {
        const [consolidated] = await conn.query(
            "SELECT report_id, site_id, report_type, file_name, file_path, version, generated_at FROM reports WHERE visit_id IS NULL OR report_type = 'consolidated'"
        );
        if (consolidated.length > 0) {
            issues.push({
                code: "CONSOLIDATED_REPORTS_PRESENT",
                message: `Found ${consolidated.length} consolidated report(s) in 'reports' with visit_id IS NULL. Rollback stopped before dropping triggers or altering any table.`,
                preservationSteps: [
                    "1. Run `node migrations/backup.js` to capture a full SQL dump and file backup.",
                    "2. Export the consolidated report rows below to JSON and copy their .docx files from generated_reports/ to backups/.",
                    "3. Only after archiving/exporting should consolidated rows be removed from reports before running 001_rollback.sql."
                ],
                rows: consolidated
            });
        }
    }

    return { ok: issues.length === 0, issues };
}

async function main() {
    const dbName = getTargetDatabase();
    const sqlPath = path.join(__dirname, "001_rollback.sql");
    const backupsDir = path.join(__dirname, "..", "backups");
    fs.mkdirSync(backupsDir, { recursive: true });

    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const logPath = path.join(backupsDir, `rollback_log_${dbName}_${ts}.json`);

    const log = {
        rollback: "001_rollback.sql",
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
        const preflight = await runRollbackPreflight(conn, dbName);
        log.preflight = preflight;

        if (!preflight.ok) {
            log.status = "preflight_blocked";
            log.completedAt = new Date().toISOString();
            fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
            console.error("Rollback STOPPED during preflight (no schema or trigger changes were made):");
            console.error(JSON.stringify(preflight.issues, null, 2));
            console.error("Rollback log saved to:", logPath);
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
                console.error(`Rollback FAILED at statement ${i + 1}/${statements.length}: ${err.message}`);
                console.error("Succeeded statements:", log.succeededStatements.map(s => `#${s.index}`));
                console.error("Rollback log saved to:", logPath);
                process.exit(1);
            }
        }

        log.status = "succeeded";
        log.completedAt = new Date().toISOString();
        fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
        console.log(`Rollback 001_rollback.sql completed on '${dbName}' (${statements.length} statements).`);
        console.log(`Rollback log saved to: ${logPath}`);
    } finally {
        await conn.end();
    }
}

main().catch(err => {
    console.error("Rollback runner error:", err.message);
    process.exit(1);
});
