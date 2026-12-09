const path = require("path");
const readline = require("readline");
const mysql = require("../node_modules/mysql2/promise");
require("../node_modules/dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { hashPassword } = require("../utils/cryptoAuth");
const { validatePasswordStrength } = require("../controllers/authController");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Prompts a line of input. When running in an interactive TTY with secret=true,
 * raw mode masks characters so passwords are never echoed to the terminal.
 */
function createPrompter() {
    if (process.stdin.isTTY) {
        return {
            isInteractive: true,
            async ask(label, { secret = false } = {}) {
                if (!secret) {
                    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
                    return await new Promise(resolve => {
                        rl.question(label, ans => {
                            rl.close();
                            resolve(ans);
                        });
                    });
                }

                process.stdout.write(label);
                return await new Promise((resolve, reject) => {
                    const stdin = process.stdin;
                    const wasRaw = stdin.isRaw;
                    let value = "";
                    stdin.resume();
                    stdin.setRawMode(true);
                    stdin.setEncoding("utf8");

                    function cleanup() {
                        stdin.removeListener("data", onData);
                        stdin.setRawMode(Boolean(wasRaw));
                        stdin.pause();
                    }

                    function onData(chunk) {
                        for (const ch of chunk) {
                            if (ch === "\u0003") {
                                process.stdout.write("\n");
                                cleanup();
                                reject(new Error("Bootstrap aborted by user."));
                                return;
                            }
                            if (ch === "\r" || ch === "\n") {
                                process.stdout.write("\n");
                                cleanup();
                                resolve(value);
                                return;
                            }
                            if (ch === "\u007f" || ch === "\b") {
                                if (value.length > 0) {
                                    value = value.slice(0, -1);
                                    process.stdout.write("\b \b");
                                }
                                continue;
                            }
                            value += ch;
                            process.stdout.write("*");
                        }
                    }

                    stdin.on("data", onData);
                });
            },
            close() {}
        };
    }

    // Non-TTY fallback (e.g. scripted / automated CLI tests reading piped stdin)
    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    const iter = rl[Symbol.asyncIterator]();
    return {
        isInteractive: false,
        async ask(label) {
            process.stdout.write(label + "\n");
            const next = await iter.next();
            if (next.done) {
                throw new Error("Unexpected end of input.");
            }
            return next.value;
        },
        close() {
            rl.close();
        }
    };
}

async function promptValidated(prompter, label, validator, { secret = false } = {}) {
    while (true) {
        const raw = await prompter.ask(label, { secret });
        const err = await validator(raw);
        if (!err) return secret ? raw : String(raw).trim();
        console.error(`Validation error: ${err}`);
        if (!prompter.isInteractive) {
            throw new Error(err);
        }
    }
}

async function main() {
    let conn;
    const prompter = createPrompter();

    try {
        conn = await mysql.createConnection({
            host: process.env.DB_HOST || "localhost",
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME || "soledify_db"
        });

        const [[adminRow]] = await conn.query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'");
        if (adminRow.cnt > 0) {
            console.error("Bootstrap blocked: an Administrator account already exists. One-time bootstrap is already locked.");
            process.exitCode = 1;
            return;
        }

        console.log("Soledify EDI — One-Time Initial Administrator Bootstrap");
        console.log("Enter details for the first Administrator account (no credentials are hardcoded or echoed).");

        const fullName = await promptValidated(prompter, "Admin Full Name: ", val => {
            const trimmed = String(val || "").trim();
            if (trimmed.length < 2 || trimmed.length > 100) {
                return "Full Name must be between 2 and 100 characters.";
            }
            return null;
        });

        const email = (await promptValidated(prompter, "Admin Email: ", async val => {
            const normalized = String(val || "").trim().toLowerCase();
            if (!EMAIL_REGEX.test(normalized) || normalized.length > 150) {
                return "Enter a valid email address (max 150 characters).";
            }
            const [dup] = await conn.execute("SELECT user_id FROM users WHERE LOWER(email) = ? LIMIT 1", [normalized]);
            if (dup.length > 0) {
                return "An account with that email already exists.";
            }
            return null;
        })).toLowerCase();

        const password = await promptValidated(
            prompter,
            "Admin Password (8+ chars, upper, lower, number, symbol): ",
            val => validatePasswordStrength(String(val || "")),
            { secret: true }
        );

        await promptValidated(
            prompter,
            "Confirm Admin Password: ",
            val => (String(val || "") === password ? null : "Passwords do not match."),
            { secret: true }
        );

        const passwordHash = hashPassword(password);

        await conn.beginTransaction();
        const [[lockedCount]] = await conn.query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' FOR UPDATE");
        if (lockedCount.cnt > 0) {
            await conn.rollback();
            console.error("Bootstrap blocked: an Administrator account was created concurrently.");
            process.exitCode = 1;
            return;
        }

        const [ins] = await conn.execute(
            `INSERT INTO users (full_name, email, password_hash, role, is_active)
             VALUES (?, ?, ?, 'admin', 1)`,
            [fullName, email, passwordHash]
        );
        await conn.commit();

        console.log(JSON.stringify({
            success: true,
            message: "Initial Administrator account created securely with scrypt password hashing.",
            user: {
                user_id: ins.insertId,
                full_name: fullName,
                email,
                role: "admin",
                is_active: 1
            }
        }, null, 2));
    } catch (error) {
        if (conn) {
            try { await conn.rollback(); } catch {}
        }
        console.error("Admin bootstrap failed:", error.message);
        process.exitCode = 1;
    } finally {
        prompter.close();
        if (conn) {
            try { await conn.end(); } catch {}
        }
    }
}

main();
