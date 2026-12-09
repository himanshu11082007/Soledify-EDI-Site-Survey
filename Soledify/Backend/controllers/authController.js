const crypto = require("crypto");
const { validationResult } = require("express-validator");
const pool = require("../config/db");
const { hashPassword, verifyPassword, generateSessionToken, hashToken } = require("../utils/cryptoAuth");
const { handleDatabaseError, toLocalSqlDateTime } = require("../utils/dbErrors");

const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 12);
const DEFAULT_SIGNUP_ROLE = "technician";

/**
 * Validates password strength requirements for newly registered users.
 * @param {string} password
 * @returns {string|null} Descriptive error message or null when valid.
 */
function validatePasswordStrength(password) {
    if (typeof password !== "string" || password.length < 8) {
        return "Password must be at least 8 characters long";
    }
    if (password.length > 128) {
        return "Password cannot exceed 128 characters";
    }
    if (!/[A-Z]/.test(password)) {
        return "Password must include at least one uppercase letter";
    }
    if (!/[a-z]/.test(password)) {
        return "Password must include at least one lowercase letter";
    }
    if (!/[0-9]/.test(password)) {
        return "Password must include at least one number";
    }
    if (!/[^A-Za-z0-9\s]/.test(password)) {
        return "Password must include at least one special character (e.g. !@#$%)";
    }
    return null;
}

/**
 * Issues a new stateful session token in user_sessions and stamps last_login_at.
 * Shared across register and login so session mechanics remain identical.
 */
async function createUserSession(connection, userId) {
    const token = generateSessionToken();
    const tokenHash = hashToken(token);
    const sessionId = crypto.randomUUID();
    const ttlHours = Number.isFinite(SESSION_TTL_HOURS) && SESSION_TTL_HOURS > 0 ? SESSION_TTL_HOURS : 12;
    const expiresAtDate = new Date(Date.now() + ttlHours * 3600 * 1000);
    const expiresAtSql = toLocalSqlDateTime(expiresAtDate);

    await connection.execute(
        `INSERT INTO user_sessions (session_id, user_id, token_hash, expires_at)
         VALUES (?, ?, ?, ?)`,
        [sessionId, userId, tokenHash, expiresAtSql]
    );
    await connection.execute(
        "UPDATE users SET last_login_at = NOW() WHERE user_id = ?",
        [userId]
    );

    return {
        token,
        expiresAt: expiresAtDate.toISOString()
    };
}

async function register(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const list = errors.array();
        return res.status(400).json({
            success: false,
            code: "VALIDATION_ERROR",
            message: list[0].msg,
            errors: list
        });
    }

    // Enforce least-privilege self-registration: public signup may never claim admin/coordinator/reviewer roles
    const suppliedRole = req.body.role;
    if (
        suppliedRole !== undefined &&
        suppliedRole !== null &&
        String(suppliedRole).trim() !== "" &&
        String(suppliedRole).trim().toLowerCase() !== DEFAULT_SIGNUP_ROLE
    ) {
        return res.status(403).json({
            success: false,
            code: "FORBIDDEN_ROLE_ASSIGNMENT",
            message: "Public registration only assigns the Technician role. Privileged roles must be assigned by an administrator."
        });
    }

    const fullName = String(req.body.full_name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const confirmPassword = String(req.body.confirm_password || "");

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
        return res.status(400).json({
            success: false,
            code: "WEAK_PASSWORD",
            message: strengthError
        });
    }

    if (password !== confirmPassword) {
        return res.status(400).json({
            success: false,
            code: "PASSWORD_MISMATCH",
            message: "Password and confirmation password do not match"
        });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const created = await insertUserAccount(connection, {
            fullName,
            email,
            password,
            role: DEFAULT_SIGNUP_ROLE,
            isActive: 1
        });
        if (!created.ok) {
            await connection.rollback();
            return res.status(created.status).json(created.body);
        }

        const session = await createUserSession(connection, created.user.user_id);
        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Account created successfully. You are now signed in as a Technician.",
            emailVerificationRequired: false,
            token: session.token,
            expiresAt: session.expiresAt,
            user: created.user
        });
    } catch (error) {
        try { await connection.rollback(); } catch {}
        return handleDatabaseError(res, error, "Registration failed");
    } finally {
        connection.release();
    }
}

const ALLOWED_ROLES = ["admin", "coordinator", "technician", "reviewer"];

/**
 * Shared helper for inserting a user row with duplicate-email protection and scrypt hashing.
 */
async function insertUserAccount(connection, { fullName, email, password, role, isActive = 1 }) {
    const [existing] = await connection.execute(
        "SELECT user_id FROM users WHERE LOWER(email) = ? LIMIT 1",
        [email]
    );
    if (existing.length > 0) {
        return {
            ok: false,
            status: 409,
            body: {
                success: false,
                code: "EMAIL_EXISTS",
                message: "An account with this email address already exists."
            }
        };
    }

    const passwordHash = hashPassword(password);
    try {
        const [ins] = await connection.execute(
            `INSERT INTO users (full_name, email, password_hash, role, is_active)
             VALUES (?, ?, ?, ?, ?)`,
            [fullName, email, passwordHash, role, isActive ? 1 : 0]
        );
        return {
            ok: true,
            user: {
                user_id: ins.insertId,
                full_name: fullName,
                email,
                role
            }
        };
    } catch (err) {
        if (err && err.code === "ER_DUP_ENTRY") {
            return {
                ok: false,
                status: 409,
                body: {
                    success: false,
                    code: "EMAIL_EXISTS",
                    message: "An account with this email address already exists."
                }
            };
        }
        throw err;
    }
}

async function login(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array()[0].msg,
            errors: errors.array()
        });
    }

    const email = String(req.body.email).trim().toLowerCase();
    const password = String(req.body.password);

    try {
        const [users] = await pool.execute(
            `SELECT user_id, full_name, email, password_hash, role, is_active
             FROM users
             WHERE LOWER(email) = ?
             LIMIT 1`,
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                code: "INVALID_CREDENTIALS",
                message: "Invalid email or password"
            });
        }

        const user = users[0];

        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                code: "USER_INACTIVE",
                message: "Account is inactive. Contact an administrator."
            });
        }

        if (!verifyPassword(password, user.password_hash)) {
            return res.status(401).json({
                success: false,
                code: "INVALID_CREDENTIALS",
                message: "Invalid email or password"
            });
        }

        const connection = await pool.getConnection();
        let session;
        try {
            await connection.beginTransaction();
            session = await createUserSession(connection, user.user_id);
            await connection.commit();
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }

        return res.json({
            success: true,
            token: session.token,
            expiresAt: session.expiresAt,
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Login failed");
    }
}

async function logout(req, res) {
    try {
        await pool.execute(
            "DELETE FROM user_sessions WHERE session_id = ?",
            [req.sessionId]
        );
        return res.json({
            success: true,
            message: "Logged out successfully"
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Logout failed");
    }
}

function getMe(req, res) {
    return res.json({
        success: true,
        user: req.user
    });
}

async function listUsers(req, res) {
    const { role, include_inactive } = req.query;

    if (role && !ALLOWED_ROLES.includes(role)) {
        return res.status(400).json({
            success: false,
            message: "Invalid role filter"
        });
    }

    const wantsInactive = include_inactive === "1" || include_inactive === "true";
    if (wantsInactive && req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            code: "FORBIDDEN",
            message: "Only administrators can list inactive accounts"
        });
    }

    try {
        let sql = `
            SELECT user_id, full_name, email, role, is_active, last_login_at, created_at
            FROM users
            WHERE 1 = 1
        `;
        const params = [];
        if (!wantsInactive) {
            sql += " AND is_active = 1";
        }
        if (role) {
            sql += " AND role = ?";
            params.push(role);
        }
        sql += " ORDER BY full_name ASC";

        const [rows] = await pool.execute(sql, params);
        return res.json({
            success: true,
            count: rows.length,
            data: rows
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to list users");
    }
}

async function createUserByAdmin(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const list = errors.array();
        return res.status(400).json({
            success: false,
            code: "VALIDATION_ERROR",
            message: list[0].msg,
            errors: list
        });
    }

    const fullName = String(req.body.full_name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const role = String(req.body.role || "").trim().toLowerCase();
    const isActive = req.body.is_active === undefined ? 1 : (req.body.is_active === false || req.body.is_active === 0 || req.body.is_active === "0" ? 0 : 1);

    if (!ALLOWED_ROLES.includes(role)) {
        return res.status(400).json({
            success: false,
            code: "INVALID_ROLE",
            message: "Role must be one of technician, coordinator, reviewer, or admin"
        });
    }

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
        return res.status(400).json({
            success: false,
            code: "WEAK_PASSWORD",
            message: strengthError
        });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const created = await insertUserAccount(connection, {
            fullName,
            email,
            password,
            role,
            isActive
        });
        if (!created.ok) {
            await connection.rollback();
            return res.status(created.status).json(created.body);
        }
        await connection.commit();

        return res.status(201).json({
            success: true,
            message: `User created with role '${role}'`,
            data: { ...created.user, is_active: isActive }
        });
    } catch (error) {
        try { await connection.rollback(); } catch {}
        return handleDatabaseError(res, error, "Unable to create user");
    } finally {
        connection.release();
    }
}

async function updateUserByAdmin(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const list = errors.array();
        return res.status(400).json({
            success: false,
            code: "VALIDATION_ERROR",
            message: list[0].msg,
            errors: list
        });
    }

    const targetUserId = Number(req.params.id);
    if (!Number.isSafeInteger(targetUserId) || targetUserId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const hasRole = req.body.role !== undefined;
    const hasActive = req.body.is_active !== undefined;
    if (!hasRole && !hasActive) {
        return res.status(400).json({
            success: false,
            code: "VALIDATION_ERROR",
            message: "Provide at least role or is_active to update"
        });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute(
            "SELECT user_id, full_name, email, role, is_active FROM users WHERE user_id = ? FOR UPDATE",
            [targetUserId]
        );
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const current = rows[0];
        const nextRole = hasRole ? String(req.body.role).trim().toLowerCase() : current.role;
        const nextActive = hasActive
            ? (req.body.is_active === false || req.body.is_active === 0 || req.body.is_active === "0" ? 0 : 1)
            : Number(current.is_active);

        if (!ALLOWED_ROLES.includes(nextRole)) {
            await connection.rollback();
            return res.status(400).json({ success: false, code: "INVALID_ROLE", message: "Invalid role specified" });
        }

        if (current.user_id === req.user.user_id && nextActive === 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                code: "CANNOT_DISABLE_SELF",
                message: "Administrators cannot deactivate their own active account"
            });
        }

        // Preserve at least one active administrator so admin lockout is impossible
        if (current.role === "admin" && Number(current.is_active) === 1 && (nextRole !== "admin" || nextActive === 0)) {
            const [[otherAdmins]] = await connection.execute(
                "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = 1 AND user_id <> ? FOR UPDATE",
                [targetUserId]
            );
            if (otherAdmins.cnt === 0) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    code: "LAST_ADMIN_REQUIRED",
                    message: "Cannot remove or deactivate the last active Administrator account"
                });
            }
        }

        await connection.execute(
            "UPDATE users SET role = ?, is_active = ? WHERE user_id = ?",
            [nextRole, nextActive, targetUserId]
        );

        // Revoke active sessions immediately when an account is deactivated
        if (nextActive === 0) {
            await connection.execute("DELETE FROM user_sessions WHERE user_id = ?", [targetUserId]);
        }

        const [updatedRows] = await connection.execute(
            "SELECT user_id, full_name, email, role, is_active, last_login_at, created_at FROM users WHERE user_id = ?",
            [targetUserId]
        );
        await connection.commit();

        return res.json({
            success: true,
            message: "User account updated",
            data: updatedRows[0]
        });
    } catch (error) {
        try { await connection.rollback(); } catch {}
        return handleDatabaseError(res, error, "Unable to update user account");
    } finally {
        connection.release();
    }
}

module.exports = {
    register,
    login,
    logout,
    getMe,
    listUsers,
    createUserByAdmin,
    updateUserByAdmin,
    validatePasswordStrength
};
