const fs = require("fs");
const path = require("path");
const mysql = require("../node_modules/mysql2/promise");
require("../node_modules/dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { parseSqlStatements } = require("./sqlParser");

function getTargetDatabase() {
    const idx = process.argv.indexOf("--database");
    if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
    return process.env.DB_NAME;
}

const isRollback = process.argv.includes("--rollback");

async function runPreflight(conn, dbName) {
    const issues = [];
    const [tables] = await conn.query(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
        [dbName]
    );
    const tableSet = new Set(tables.map(r => r.TABLE_NAME));

    const [cols] = await conn.query(
        "SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?",
        [dbName]
    );
    const colSet = new Set(cols.map(r => `${r.TABLE_NAME}.${r.COLUMN_NAME}`));

    if (isRollback) {
        if (!colSet.has("visits.attempt_number") && !tableSet.has("evaluation_events")) {
            issues.push("Migration 002 is not currently applied.");
        }
        if (tableSet.has("evaluation_events") && !process.argv.includes("--force")) {
            const [[{ cnt }]] = await conn.query(`SELECT COUNT(*) AS cnt FROM \`${dbName}\`.evaluation_events`);
            if (cnt > 0) {
                issues.push(`evaluation_events contains ${cnt} row(s). Export them before rolling back with --force.`);
            }
        }
    } else {
        if (!colSet.has("visits.visit_code") || !tableSet.has("user_sessions")) {
            issues.push("Migration 001 must be applied before Migration 002.");
        }
        if (colSet.has("visits.attempt_number") || colSet.has("visits.evaluation_status")) {
            issues.push("Migration 002 columns already exist on visits.");
        }
        if (tableSet.has("evaluation_events")) {
            issues.push("Table evaluation_events already exists.");
        }
    }
    return { ok: issues.length === 0, issues };
}

async function main() {
    const dbName = getTargetDatabase();
    const sqlFile = isRollback ? "002_rollback.sql" : "002_up.sql";
    const sqlPath = path.join(__dirname, sqlFile);
    const backupsDir = path.join(__dirname, "..", "backups");
    fs.mkdirSync(backupsDir, { recursive: true });

    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const logPath = path.join(backupsDir, `${isRollback ? "rollback002" : "migration002"}_log_${dbName}_${ts}.json`);

    const log = {
        migration: sqlFile,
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
            console.error("Preflight failed:", preflight.issues);
            process.exit(1);
        }

        const statements = parseSqlStatements(fs.readFileSync(sqlPath, "utf8"));
        log.totalStatements = statements.length;

        for (let i = 0; i < statements.length; i++) {
            const stmt = statements[i];
            const preview = stmt.replace(/\s+/g, " ").slice(0, 140);
            try {
                await conn.query(stmt);
                log.succeededStatements.push({ index: i + 1, preview, executedAt: new Date().toISOString() });
            } catch (err) {
                log.failedStatement = { index: i + 1, preview, sql: stmt, errorCode: err.code || null, errorMessage: err.message };
                log.status = "partial_failure";
                log.completedAt = new Date().toISOString();
                fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
                console.error(`FAILED at statement ${i + 1}/${statements.length}: ${err.message}`);
                process.exit(1);
            }
        }

        log.status = "succeeded";
        log.completedAt = new Date().toISOString();
        fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
        console.log(`${sqlFile} completed on '${dbName}' (${statements.length} statements). Log: ${logPath}`);
    } finally {
        await conn.end();
    }
}

main().catch(err => {
    console.error("Migration 002 runner error:", err.message);
    process.exit(1);
});
