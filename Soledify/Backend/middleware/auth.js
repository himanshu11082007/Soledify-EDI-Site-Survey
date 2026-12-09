const pool = require("../config/db");
const { hashToken } = require("../utils/cryptoAuth");
const { handleDatabaseError } = require("../utils/dbErrors");

function extractBearerToken(req, allowQueryToken = false) {
    const header = req.headers.authorization;
    if (typeof header === "string" && header.startsWith("Bearer ")) {
        const token = header.slice(7).trim();
        if (token) return token;
    }
    if (allowQueryToken && typeof req.query.token === "string" && req.query.token.trim()) {
        return req.query.token.trim();
    }
    return null;
}

function createAuthMiddleware({ allowQueryToken = false } = {}) {
    return async function requireAuth(req, res, next) {
        const token = extractBearerToken(req, allowQueryToken);
        if (!token) {
            return res.status(401).json({
                success: false,
                code: "AUTH_REQUIRED",
                message: "Authentication required"
            });
        }

        try {
            const tokenHash = hashToken(token);
            const [rows] = await pool.execute(
                `SELECT
                    s.session_id,
                    s.expires_at,
                    u.user_id,
                    u.full_name,
                    u.email,
                    u.role,
                    u.is_active
                 FROM user_sessions s
                 INNER JOIN users u ON s.user_id = u.user_id
                 WHERE s.token_hash = ?
                 LIMIT 1`,
                [tokenHash]
            );

            if (rows.length === 0) {
                return res.status(401).json({
                    success: false,
                    code: "INVALID_SESSION",
                    message: "Invalid or logged-out session"
                });
            }

            const session = rows[0];
            if (new Date(session.expires_at).getTime() <= Date.now()) {
                await pool.execute("DELETE FROM user_sessions WHERE session_id = ?", [session.session_id]);
                return res.status(401).json({
                    success: false,
                    code: "SESSION_EXPIRED",
                    message: "Session has expired. Please log in again."
                });
            }

            if (!session.is_active) {
                return res.status(403).json({
                    success: false,
                    code: "USER_INACTIVE",
                    message: "User account is inactive"
                });
            }

            req.user = {
                user_id: session.user_id,
                full_name: session.full_name,
                email: session.email,
                role: session.role,
                is_active: Boolean(session.is_active)
            };
            req.sessionId = session.session_id;
            next();
        } catch (error) {
            return handleDatabaseError(res, error, "Authentication check failed");
        }
    };
}

const requireAuth = createAuthMiddleware({ allowQueryToken: false });
const requireAuthOrQueryToken = createAuthMiddleware({ allowQueryToken: true });

function requireRole(...allowedRoles) {
    return function roleGuard(req, res, next) {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                code: "AUTH_REQUIRED",
                message: "Authentication required"
            });
        }
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: `Role '${req.user.role}' is not authorized to perform this action`
            });
        }
        next();
    };
}

module.exports = {
    requireAuth,
    requireAuthOrQueryToken,
    requireRole
};
