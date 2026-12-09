const crypto = require("crypto");
const path = require("path");
const mysql = require("../node_modules/mysql2/promise");
require("../node_modules/dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { hashPassword } = require("../utils/cryptoAuth");

function generateTempPassword() {
    // 14-character URL-safe random password generated at runtime; never stored in source code or logs.
    return crypto.randomBytes(10).toString("base64url");
}

async function main() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    });

    const accounts = [
        {
            email: "technician.demo@soledify.local",
            full_name: "Demo Technician",
            role: "technician"
        },
        {
            email: "coordinator.demo@soledify.local",
            full_name: "Demo Coordinator",
            role: "coordinator"
        },
        {
            email: "reviewer.demo@soledify.local",
            full_name: "Demo Reviewer",
            role: "reviewer"
        }
    ];

    const issuedCredentials = [];

    try {
        await conn.beginTransaction();

        for (const acc of accounts) {
            const tempPassword = generateTempPassword();
            const passwordHash = hashPassword(tempPassword);

            const [existing] = await conn.execute(
                "SELECT user_id, role FROM users WHERE email = ? LIMIT 1",
                [acc.email]
            );

            if (existing.length > 0) {
                await conn.execute(
                    "UPDATE users SET password_hash = ?, is_active = 1 WHERE user_id = ?",
                    [passwordHash, existing[0].user_id]
                );
                issuedCredentials.push({
                    user_id: existing[0].user_id,
                    full_name: acc.full_name,
                    email: acc.email,
                    role: existing[0].role,
                    action: "updated_password_hash",
                    temporary_password: tempPassword
                });
            } else {
                const [ins] = await conn.execute(
                    `INSERT INTO users (full_name, email, password_hash, role, is_active)
                     VALUES (?, ?, ?, ?, 1)`,
                    [acc.full_name, acc.email, passwordHash, acc.role]
                );
                issuedCredentials.push({
                    user_id: ins.insertId,
                    full_name: acc.full_name,
                    email: acc.email,
                    role: acc.role,
                    action: "created_user",
                    temporary_password: tempPassword
                });
            }
        }

        // Clear any old sessions for demo accounts when resetting temporary credentials
        await conn.execute("DELETE FROM user_sessions WHERE user_id IN (1, 2, 3)");

        await conn.commit();
        console.log("Temporary development credentials generated (scrypt hashes saved in DB):");
        console.log(JSON.stringify(issuedCredentials, null, 2));
    } catch (error) {
        await conn.rollback();
        console.error("Failed to set up demo auth:", error.message);
        process.exit(1);
    } finally {
        await conn.end();
    }
}

main();
