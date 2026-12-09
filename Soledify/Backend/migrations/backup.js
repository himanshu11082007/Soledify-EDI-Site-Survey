const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const backupDir = path.join(__dirname, "..", "backups");
if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
}

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outFile = path.join(backupDir, `soledify_db_${timestamp}.sql`);

const mysqldumpCandidates = [
    "mysqldump",
    "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe"
];

let dumped = false;
for (const bin of mysqldumpCandidates) {
    try {
        const dump = execFileSync(
            bin,
            [
                `--host=${process.env.DB_HOST}`,
                `--user=${process.env.DB_USER}`,
                `--password=${process.env.DB_PASSWORD}`,
                "--single-transaction",
                "--routines",
                "--triggers",
                "--databases",
                process.env.DB_NAME
            ],
            { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 }
        );
        fs.writeFileSync(outFile, dump, "utf8");
        console.log(`Database backup created: ${outFile}`);
        dumped = true;
        break;
    } catch (err) {
        if (err.code === "ENOENT") continue;
        console.error(`mysqldump error (${bin}):`, err.message);
    }
}

if (!dumped) {
    console.error("Failed to run mysqldump. Check MySQL credentials and path.");
    process.exit(1);
}

const uploadDir = path.join(__dirname, "..", "uploads");
if (fs.existsSync(uploadDir)) {
    const uploadBackupDir = path.join(backupDir, `uploads_${timestamp}`);
    fs.mkdirSync(uploadBackupDir, { recursive: true });
    const files = fs.readdirSync(uploadDir);
    for (const f of files) {
        const src = path.join(uploadDir, f);
        if (fs.statSync(src).isFile()) {
            fs.copyFileSync(src, path.join(uploadBackupDir, f));
        }
    }
    console.log(`Uploads backup created (${files.length} files): ${uploadBackupDir}`);
}
