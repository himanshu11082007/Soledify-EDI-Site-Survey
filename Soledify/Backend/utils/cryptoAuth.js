const crypto = require("crypto");

function hashPassword(password) {
    if (typeof password !== "string" || password.length < 8) {
        throw new Error("Password must be at least 8 characters");
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
    if (typeof password !== "string" || typeof storedHash !== "string") {
        return false;
    }
    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
        return false;
    }
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) {
        return false;
    }
    try {
        const expectedBuf = Buffer.from(expectedHex, "hex");
        const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
        return crypto.timingSafeEqual(derivedBuf, expectedBuf);
    } catch {
        return false;
    }
}

function generateSessionToken() {
    return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
    return crypto.createHash("sha256").update(String(token)).digest("hex");
}

module.exports = {
    hashPassword,
    verifyPassword,
    generateSessionToken,
    hashToken
};
