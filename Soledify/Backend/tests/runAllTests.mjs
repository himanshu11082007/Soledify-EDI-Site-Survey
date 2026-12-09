import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const BACKEND_DIR = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(BACKEND_DIR, "package.json"));
const mysql = require("mysql2/promise");
const { buildOrderedSectionsForVisit } = require(path.join(BACKEND_DIR, "utils", "surveySchema.js"));
require("dotenv").config({ path: path.join(BACKEND_DIR, ".env") });

function extractDocxXmlText(zipBuf) {
    // Locate local file header for word/document.xml (PK\x03\x04) and decompress it
    let pos = 0;
    while (pos + 30 < zipBuf.length) {
        if (zipBuf.readUInt32LE(pos) !== 0x04034b50) break;
        const method = zipBuf.readUInt16LE(pos + 8);
        const compSize = zipBuf.readUInt32LE(pos + 18);
        const nameLen = zipBuf.readUInt16LE(pos + 26);
        const extraLen = zipBuf.readUInt16LE(pos + 28);
        const name = zipBuf.subarray(pos + 30, pos + 30 + nameLen).toString("utf8");
        const dataStart = pos + 30 + nameLen + extraLen;
        if (name === "word/document.xml") {
            const compressed = zipBuf.subarray(dataStart, dataStart + compSize);
            const raw = method === 8 ? zlib.inflateRawSync(compressed) : compressed;
            return raw.toString("utf8").replace(/<[^>]+>/g, " ");
        }
        pos = dataStart + compSize;
    }
    return "";
}

const BASE = `http://localhost:${process.env.PORT || 5000}`;

const created = {
    visitIds: new Set(),
    siteIds: new Set(),
    customerIds: new Set(),
    reportIds: new Set(),
    userIds: new Set(),
    diskPaths: new Set(),
    sessionTokens: []
};

async function api(method, urlPath, { token = null, body = null, headers = {} } = {}) {
    const hdrs = { ...headers };
    if (token) hdrs.Authorization = `Bearer ${token}`;
    let payload = body;
    if (body && !(body instanceof FormData) && typeof body === "object") {
        hdrs["Content-Type"] = "application/json";
        payload = JSON.stringify(body);
    }
    const res = await fetch(`${BASE}${urlPath}`, { method, headers: hdrs, body: payload });
    const ct = res.headers.get("content-type") || "";
    const data = ct.includes("application/json")
        ? await res.json().catch(() => ({}))
        : Buffer.from(await res.arrayBuffer());
    return { status: res.status, ok: res.ok, headers: res.headers, data };
}

async function login(email, password) {
    const res = await api("POST", "/api/auth/login", { body: { email, password } });
    assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
    assert.equal(res.data.success, true);
    created.sessionTokens.push(res.data.token);
    return res.data;
}

const PNG_1X1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64"
);

const db = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "soledify_db"
});

try {
    // Capture baseline immutable counts before running test suite
    const [[baseCounts]] = await db.query(
        "SELECT (SELECT COUNT(*) FROM customers) customers, (SELECT COUNT(*) FROM sites) sites, (SELECT COUNT(*) FROM visits) visits, (SELECT COUNT(*) FROM survey_answers) answers, (SELECT COUNT(*) FROM visit_files) files, (SELECT COUNT(*) FROM reports) reports, (SELECT COUNT(*) FROM quotation_handoffs) handoffs, (SELECT COUNT(*) FROM users) users"
    );

    // 1. Health & Schema check
    const health = await api("GET", "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.schemaReady, true);
    console.log("PASS 1: Health & Schema Ready");

    // 2. Auth & Security
    const unauth = await api("GET", "/api/visits");
    assert.equal(unauth.status, 401);
    const badLogin = await api("POST", "/api/auth/login", {
        body: { email: "technician.demo@soledify.local", password: "wrong-password" }
    });
    assert.equal(badLogin.status, 401);

    const tech = await login("technician.demo@soledify.local", "akaNEKsCAsLDaA");
    const coord = await login("coordinator.demo@soledify.local", "3CYXQD8o0JDJ6Q");
    const rev = await login("reviewer.demo@soledify.local", "F7zt_pCBbMd_Dw");
    console.log("PASS 2: Authentication (Technician, Coordinator, Reviewer)");

    // 2B. User Self-Registration (Sign Up), Input Validation, Privilege Escalation Block, Duplicate Email & Login Verification
    const badRegEmail = await api("POST", "/api/auth/register", {
        body: { full_name: "Bad Email User", email: "not-valid-email", password: "Str0ng!Pass#2026", confirm_password: "Str0ng!Pass#2026" }
    });
    assert.equal(badRegEmail.status, 400);

    const weakRegPw = await api("POST", "/api/auth/register", {
        body: { full_name: "Weak Pw User", email: `weak.${Date.now()}@soledify.local`, password: "password123", confirm_password: "password123" }
    });
    assert.equal(weakRegPw.status, 400);
    assert.equal(weakRegPw.data.code, "WEAK_PASSWORD");

    const mismatchRegPw = await api("POST", "/api/auth/register", {
        body: { full_name: "Mismatch Pw User", email: `mismatch.${Date.now()}@soledify.local`, password: "Str0ng!Pass#2026", confirm_password: "Str0ng!Pass#2027" }
    });
    assert.equal(mismatchRegPw.status, 400);
    assert.equal(mismatchRegPw.data.code, "PASSWORD_MISMATCH");

    for (const privRole of ["admin", "coordinator", "reviewer"]) {
        const privRes = await api("POST", "/api/auth/register", {
            body: { full_name: "Privilege Test", email: `priv.${privRole}.${Date.now()}@soledify.local`, password: "Str0ng!Pass#2026", confirm_password: "Str0ng!Pass#2026", role: privRole }
        });
        assert.equal(privRes.status, 403, `Expected 403 blocking self-assigned role '${privRole}'`);
        assert.equal(privRes.data.code, "FORBIDDEN_ROLE_ASSIGNMENT");
    }

    const dupExistingEmail = await api("POST", "/api/auth/register", {
        body: { full_name: "Dup Demo", email: "TECHNICIAN.DEMO@soledify.local", password: "Str0ng!Pass#2026", confirm_password: "Str0ng!Pass#2026" }
    });
    assert.equal(dupExistingEmail.status, 409);
    assert.equal(dupExistingEmail.data.code, "EMAIL_EXISTS");

    const uniqueRegEmail = `Autotest.Signup.${Date.now()}@soledify.local`;
    const regPassword = "Str0ng!Pass#2026";
    const regOk = await api("POST", "/api/auth/register", {
        body: { full_name: "AutoReg Technician", email: uniqueRegEmail, password: regPassword, confirm_password: regPassword }
    });
    assert.equal(regOk.status, 201, `Registration failed: ${JSON.stringify(regOk.data)}`);
    assert.equal(regOk.data.success, true);
    assert.equal(regOk.data.user.role, "technician");
    assert.equal(regOk.data.emailVerificationRequired, false);
    assert.equal(regOk.data.user.email, uniqueRegEmail.toLowerCase());
    assert.ok(regOk.data.token);
    created.userIds.add(regOk.data.user.user_id);
    created.sessionTokens.push(regOk.data.token);

    // Verify scrypt hash in MySQL (never plaintext) + case-insensitive duplicate prevention
    const [[regRow]] = await db.execute("SELECT user_id, email, password_hash, role, is_active FROM users WHERE user_id = ?", [regOk.data.user.user_id]);
    assert.equal(regRow.role, "technician");
    assert.equal(regRow.is_active, 1);
    assert.ok(regRow.password_hash.startsWith("scrypt$"), "Password must be hashed with scrypt");
    assert.ok(!regRow.password_hash.includes(regPassword), "Password hash must never contain plaintext password");

    const dupNewEmail = await api("POST", "/api/auth/register", {
        body: { full_name: "AutoReg Duplicate", email: uniqueRegEmail.toUpperCase(), password: regPassword, confirm_password: regPassword }
    });
    assert.equal(dupNewEmail.status, 409);
    assert.equal(dupNewEmail.data.code, "EMAIL_EXISTS");

    // Verify logout revokes signup session and login works with newly registered credentials + RBAC isolation
    const regMe = await api("GET", "/api/auth/me", { token: regOk.data.token });
    assert.equal(regMe.status, 200);
    const regLogout = await api("POST", "/api/auth/logout", { token: regOk.data.token });
    assert.equal(regLogout.status, 200);
    const afterLogoutMe = await api("GET", "/api/auth/me", { token: regOk.data.token });
    assert.equal(afterLogoutMe.status, 401);

    const regLogin = await login(uniqueRegEmail, regPassword);
    assert.equal(regLogin.user.user_id, regOk.data.user.user_id);
    assert.equal(regLogin.user.role, "technician");
    const regUnownedVisit = await api("GET", "/api/visits/1", { token: regLogin.token });
    assert.equal(regUnownedVisit.status, 403, "Newly signed-up technician must not access other technicians' visits");
    console.log("PASS 2B: Self-Registration, validation, privilege block, duplicate check & new-account login/RBAC");

    // 2C. Initial Admin Bootstrap CLI + Admin Login + Admin User/Role/Status Management
    const [[existingAdminCheck]] = await db.query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'");
    const runtimeAdminPw = `Adm!${crypto.randomBytes(8).toString("base64url")}9`;
    const runtimeAdminEmail = `autotest.admin.${Date.now()}@soledify.local`;
    let testAdminRow;

    if (existingAdminCheck.cnt === 0) {
        const bootInput = `Autotest Admin\n${runtimeAdminEmail}\n${runtimeAdminPw}\n${runtimeAdminPw}\n`;
        const bootRun1 = spawnSync(process.execPath, [path.join(BACKEND_DIR, "scripts", "bootstrap-admin.js")], {
            cwd: BACKEND_DIR,
            input: bootInput,
            encoding: "utf8"
        });
        assert.equal(bootRun1.status, 0, `Admin bootstrap CLI failed: ${bootRun1.stderr || bootRun1.stdout}`);
        assert.ok(!bootRun1.stdout.includes(runtimeAdminPw), "Bootstrap CLI output must never echo plaintext password");

        const [[row]] = await db.execute("SELECT user_id, email, password_hash, role, is_active FROM users WHERE email = ?", [runtimeAdminEmail]);
        assert.ok(row && row.role === "admin" && row.is_active === 1);
        assert.ok(row.password_hash.startsWith("scrypt$"));
        testAdminRow = row;
    } else {
        const { hashPassword } = require(path.join(BACKEND_DIR, "utils", "cryptoAuth.js"));
        await db.execute(
            "INSERT INTO users (full_name, email, password_hash, role, is_active) VALUES (?, ?, ?, 'admin', 1)",
            ["Autotest Ephemeral Admin", runtimeAdminEmail, hashPassword(runtimeAdminPw)]
        );
        const [[row]] = await db.execute("SELECT user_id, email, password_hash, role, is_active FROM users WHERE email = ?", [runtimeAdminEmail]);
        testAdminRow = row;
    }
    created.userIds.add(testAdminRow.user_id);

    // One-time guard: bootstrap CLI must always refuse when an admin already exists
    const bootRun2 = spawnSync(process.execPath, [path.join(BACKEND_DIR, "scripts", "bootstrap-admin.js")], {
        cwd: BACKEND_DIR,
        input: `Second Admin\nsecond.${Date.now()}@soledify.local\n${runtimeAdminPw}\n${runtimeAdminPw}\n`,
        encoding: "utf8"
    });
    assert.notEqual(bootRun2.status, 0, "One-time Admin bootstrap must reject invocation when an admin already exists");
    assert.ok((bootRun2.stderr || "").includes("already exists"));

    // Verify Admin login
    const adminAuth = await login(runtimeAdminEmail, runtimeAdminPw);
    assert.equal(adminAuth.user.role, "admin");

    // Non-admin roles must be blocked from Admin user management & inactive listing
    for (const nonAdminTok of [tech.token, coord.token, rev.token]) {
        const cDeny = await api("POST", "/api/auth/users", {
            token: nonAdminTok,
            body: { full_name: "Denied", email: `deny.${Date.now()}@soledify.local`, password: runtimeAdminPw, role: "coordinator" }
        });
        assert.equal(cDeny.status, 403);
        const lDeny = await api("GET", "/api/auth/users?include_inactive=1", { token: nonAdminTok });
        assert.equal(lDeny.status, 403);
    }

    // Admin creates Technician, Coordinator, and Reviewer accounts and verifies logins
    const managedPw = `Usr!${crypto.randomBytes(8).toString("base64url")}8`;
    const managedIds = {};
    for (const roleName of ["technician", "coordinator", "reviewer"]) {
        const mEmail = `managed.${roleName}.${Date.now()}@soledify.local`;
        const cRes = await api("POST", "/api/auth/users", {
            token: adminAuth.token,
            body: { full_name: `Managed ${roleName}`, email: mEmail, password: managedPw, role: roleName }
        });
        assert.equal(cRes.status, 201, `Admin create ${roleName} failed: ${JSON.stringify(cRes.data)}`);
        assert.equal(cRes.data.data.role, roleName);
        assert.equal(cRes.data.data.is_active, 1);
        created.userIds.add(cRes.data.data.user_id);
        managedIds[roleName] = { user_id: cRes.data.data.user_id, email: mEmail };

        const mLogin = await login(mEmail, managedPw);
        assert.equal(mLogin.user.role, roleName);
        managedIds[roleName].token = mLogin.token;
    }

    // Deactivate managed reviewer -> revokes active session immediately & blocks login; listUsers respects include_inactive=1
    const deactRes = await api("PATCH", `/api/auth/users/${managedIds.reviewer.user_id}`, {
        token: adminAuth.token,
        body: { is_active: false }
    });
    assert.equal(deactRes.status, 200);
    assert.equal(deactRes.data.data.is_active, 0);

    const revokedMe = await api("GET", "/api/auth/me", { token: managedIds.reviewer.token });
    assert.equal(revokedMe.status, 401, "Deactivating a user must revoke active session tokens immediately");

    const inactiveLogin = await api("POST", "/api/auth/login", {
        body: { email: managedIds.reviewer.email, password: managedPw }
    });
    assert.equal(inactiveLogin.status, 403);
    assert.equal(inactiveLogin.data.code, "USER_INACTIVE");

    const activeOnlyList = await api("GET", "/api/auth/users", { token: adminAuth.token });
    assert.ok(!activeOnlyList.data.data.some(u => u.user_id === managedIds.reviewer.user_id));
    const allUsersList = await api("GET", "/api/auth/users?include_inactive=1", { token: adminAuth.token });
    assert.ok(allUsersList.data.data.some(u => u.user_id === managedIds.reviewer.user_id && u.is_active === 0));

    // Reactivate & change role (reviewer -> coordinator) -> verify login picks up updated role
    const reactRes = await api("PATCH", `/api/auth/users/${managedIds.reviewer.user_id}`, {
        token: adminAuth.token,
        body: { is_active: true, role: "coordinator" }
    });
    assert.equal(reactRes.status, 200);
    assert.equal(reactRes.data.data.is_active, 1);
    assert.equal(reactRes.data.data.role, "coordinator");
    const updatedRoleLogin = await login(managedIds.reviewer.email, managedPw);
    assert.equal(updatedRoleLogin.user.role, "coordinator");

    // Self-deactivation protection (and last-admin guard when only 1 admin exists)
    const selfDisable = await api("PATCH", `/api/auth/users/${testAdminRow.user_id}`, {
        token: adminAuth.token,
        body: { is_active: false }
    });
    assert.equal(selfDisable.status, 400);
    assert.equal(selfDisable.data.code, "CANNOT_DISABLE_SELF");

    if (existingAdminCheck.cnt === 0) {
        const lastAdminDemote = await api("PATCH", `/api/auth/users/${testAdminRow.user_id}`, {
            token: adminAuth.token,
            body: { role: "technician" }
        });
        assert.equal(lastAdminDemote.status, 409);
        assert.equal(lastAdminDemote.data.code, "LAST_ADMIN_REQUIRED");
    }
    console.log("PASS 2C: One-time Admin bootstrap lock, Admin login & full user/role/active management");

    // 3. Create Customer + Site + Pre-Installation Visit 1 (test invalid email rejected)
    const badEmailRes = await api("POST", "/api/visits/create-full", {
        token: tech.token,
        body: {
            customer: { full_name: "Test Bad Email", phone: "+919800001122", email: "not-an-email" },
            site: { project_name: "Test", site_address: "Addr", city: "Pune", state: "MH", system_capacity_kw: 5 },
            visit: { visit_type: "pre_installation", scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(badEmailRes.status, 400, "Expected 400 for malformed email");

    const pre1 = await api("POST", "/api/visits/create-full", {
        token: tech.token,
        body: {
            customer: { full_name: "AutoTest Customer Alpha", phone: "+919800007701", email: "alpha@autotest.local" },
            site: { project_name: "AutoTest Solar Alpha", site_address: "Plot 101 Baner", city: "Pune", state: "Maharashtra", system_capacity_kw: 10 },
            visit: { visit_type: "pre_installation", scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(pre1.status, 201, `Pre1 create failed: ${JSON.stringify(pre1.data)}`);
    created.customerIds.add(pre1.data.data.customer_id);
    created.siteIds.add(pre1.data.data.site_id);
    created.visitIds.add(pre1.data.data.visit_id);

    // Verify duplicate candidate 409 when same customer phone submitted without confirm
    const dupCheck = await api("POST", "/api/visits/create-full", {
        token: tech.token,
        body: {
            customer: { full_name: "AutoTest Customer Alpha", phone: "+919800007701", email: "alpha@autotest.local" },
            site: { project_name: "Dup Test", site_address: "Addr", city: "Pune", state: "MH", system_capacity_kw: 5 },
            visit: { visit_type: "pre_installation", scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(dupCheck.status, 409);
    assert.equal(dupCheck.data.code, "DUPLICATE_CANDIDATES");

    // 4. Create 2nd independent Pre-Installation visit for SAME customer/site (both via POST /api/visits with ISO date)
    const pre2 = await api("POST", "/api/visits", {
        token: tech.token,
        body: {
            site_id: pre1.data.data.site_id,
            technician_id: tech.user.user_id,
            visit_type: "pre_installation",
            scheduled_date: new Date().toISOString()
        }
    });
    assert.equal(pre2.status, 201, `Pre2 create failed: ${JSON.stringify(pre2.data)}`);
    assert.notEqual(pre2.data.visit_id, pre1.data.data.visit_id);
    created.visitIds.add(pre2.data.visit_id);

    // Create Post-Installation and Maintenance visits on the same site
    const post1 = await api("POST", "/api/visits/create-full", {
        token: tech.token,
        body: {
            existing_customer_id: pre1.data.data.customer_id,
            existing_site_id: pre1.data.data.site_id,
            visit: { visit_type: "post_installation", scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(post1.status, 201);
    created.visitIds.add(post1.data.data.visit_id);

    const om1 = await api("POST", "/api/visits/create-full", {
        token: tech.token,
        body: {
            existing_customer_id: pre1.data.data.customer_id,
            existing_site_id: pre1.data.data.site_id,
            visit: { visit_type: "maintenance", scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(om1.status, 201);
    created.visitIds.add(om1.data.data.visit_id);
    console.log("PASS 3 & 4: Customer deduplication + Multiple independent visits (Pre x2, Post, Maintenance)");

    // 5. Mandatory Check-in GPS verification (must block Save Draft & Submit before GPS, then succeed after GPS across all 3 visit types)
    for (const [vid, tag] of [
        [pre1.data.data.visit_id, "PRE1"],
        [pre2.data.visit_id, "PRE2"],
        [post1.data.data.visit_id, "POST1"],
        [om1.data.data.visit_id, "OM1"]
    ]) {
        const answersPayload = [
            { question_key: "visit_1", question_label: "Technician", section_name: "Visit", answer_value: `Tech-${tag}`, answer_type: "text" },
            { question_key: "custReq_0", question_label: "Notes", section_name: "Sign-off", answer_value: `Unique note ${tag}`, answer_type: "text" }
        ];
        if (tag === "PRE1") {
            answersPayload.push({
                question_key: "status_1",
                question_label: "Forward for quotation preparation?",
                section_name: "Sign-off",
                answer_value: "Yes",
                answer_type: "radio"
            });
        }
        if (tag === "POST1") {
            answersPayload.push({
                question_key: "gps_0",
                question_label: "GPS location (captured at check-in)",
                section_name: "Installation",
                answer_value: `Checkin Road, Pune (${tag}) (18.52041, 73.85672 ±237m (approx))`,
                answer_type: "text"
            });
        }

        // Must block Save Draft and Submit without check-in GPS
        const draftBlocked = await api("POST", `/api/visits/${vid}/answers`, {
            token: tech.token,
            body: { answers: answersPayload, save_draft: true }
        });
        assert.equal(draftBlocked.status, 400, `Expected 400 CHECKIN_GPS_REQUIRED on Save Draft for ${tag}`);
        assert.equal(draftBlocked.data.code, "CHECKIN_GPS_REQUIRED");

        const submitBlocked = await api("PATCH", `/api/visits/${vid}/status`, {
            token: tech.token,
            body: { status: "Submitted" }
        });
        assert.equal(submitBlocked.status, 400, `Expected 400 CHECKIN_GPS_REQUIRED on Submit for ${tag}`);
        assert.equal(submitBlocked.data.code, "CHECKIN_GPS_REQUIRED");

        // Reject invalid check-in GPS payload (bad captured_at or missing coords)
        const nowIso = new Date().toISOString();
        const badTs = await api("PATCH", `/api/visits/${vid}/checkin-gps`, {
            token: tech.token,
            body: { latitude: 18.52, longitude: 73.85, captured_at: "not-a-timestamp" }
        });
        assert.equal(badTs.status, 400);

        // Save Visit Check-in GPS with explicit captured_at and accuracy (verify local TZ + visit-level storage)
        const chkGps = await api("PATCH", `/api/visits/${vid}/checkin-gps`, {
            token: tech.token,
            body: {
                latitude: 18.52041,
                longitude: 73.85672,
                accuracy: 237,
                location_name: `Checkin Road, Pune (${tag})`,
                captured_at: nowIso
            }
        });
        assert.equal(chkGps.status, 200);
        assert.ok(chkGps.data.checkin_captured_at, "checkin_captured_at missing from response");

        const ans = await api("POST", `/api/visits/${vid}/answers`, {
            token: tech.token,
            body: {
                answers: answersPayload,
                save_draft: true
            }
        });
        assert.equal(ans.status, 201);

        const [chkRows] = await db.execute("SELECT checkin_latitude, checkin_longitude, checkin_location_name, checkin_gps_accuracy, checkin_captured_at FROM visits WHERE visit_id = ?", [vid]);
        assert.equal(Number(chkRows[0].checkin_gps_accuracy), 237);
        assert.ok(chkRows[0].checkin_captured_at instanceof Date);

        // Upload 2 photos (camera GPS + upload-time fallback without fake capture GPS)
        const fd = new FormData();
        fd.append("files", new Blob([PNG_1X1], { type: "image/png" }), `cam_${tag}.png`);
        fd.append("files", new Blob([PNG_1X1], { type: "image/png" }), `gal_${tag}.png`);
        fd.append("metadata", JSON.stringify([
            {
                field_key: "photos_0.0",
                location_source: "camera",
                location_origin: "camera_gps",
                latitude: 18.5204,
                longitude: 73.8567,
                gps_accuracy: 185,
                location_name: `Camera Site ${tag}`,
                captured_at: nowIso
            },
            {
                field_key: "photos_0.1",
                location_source: "gallery",
                location_origin: "upload_time_gps",
                upload_latitude: 18.5209,
                upload_longitude: 73.857,
                upload_gps_accuracy: 237,
                upload_location_name: `Upload Device ${tag}`
            }
        ]));
        const up = await api("POST", `/api/visits/${vid}/files`, { token: tech.token, body: fd });
        assert.equal(up.status, 201, `Upload failed for ${vid}: ${JSON.stringify(up.data)}`);
        assert.equal(up.data.count, 2);

        const [fileRows] = await db.execute("SELECT * FROM visit_files WHERE visit_id = ? ORDER BY file_id ASC", [vid]);
        assert.equal(fileRows.length, 2);
        assert.equal(fileRows[0].location_origin, "camera_gps");
        assert.equal(fileRows[1].location_origin, "upload_time_gps");
        assert.equal(fileRows[1].latitude, null, "Gallery image without EXIF must never copy upload GPS into capture latitude");
        const tzDeltaMs = Math.abs(new Date(fileRows[0].captured_at).getTime() - new Date(fileRows[0].uploaded_at).getTime());
        assert.ok(tzDeltaMs < 120000, `captured_at vs uploaded_at timezone drift detected: ${tzDeltaMs}ms`);
        for (const r of fileRows) created.diskPaths.add(path.join(BACKEND_DIR, r.file_path));

        // Verify media retrieval returns valid image bytes
        const dlImg = await api("GET", `/api/visits/files/${fileRows[0].file_id}`, { token: tech.token });
        assert.equal(dlImg.status, 200);
        assert.equal(dlImg.data.subarray(0, 4).readUInt32BE(0), 0x89504E47);
    }

    // Reject disallowed MIME type on upload
    const badFd = new FormData();
    badFd.append("files", new Blob(["bad script"], { type: "application/x-msdownload" }), "bad.exe");
    const badUp = await api("POST", `/api/visits/${pre1.data.data.visit_id}/files`, { token: tech.token, body: badFd });
    assert.equal(badUp.status, 400);
    console.log("PASS 5: Survey answers isolation, multi-photo uploads, EXIF/camera GPS separation & file validation");

    // 6. Status submission, technician ownership check, and reviewer authorization
    for (const vid of [pre1.data.data.visit_id, pre2.data.visit_id, post1.data.data.visit_id, om1.data.data.visit_id]) {
        const sub = await api("PATCH", `/api/visits/${vid}/status`, {
            token: tech.token,
            body: { status: "Submitted" }
        });
        assert.equal(sub.status, 200);
    }

    // Submitting PRE1 with status_1="Yes" must persist a real quotation_handoffs row ('Pending Review')
    const [preSubHandoffs] = await db.execute("SELECT * FROM quotation_handoffs WHERE visit_id = ?", [pre1.data.data.visit_id]);
    assert.equal(preSubHandoffs.length, 1, "Expected quotation_handoffs row on Submitted Pre-Installation with status_1=Yes");
    assert.equal(preSubHandoffs[0].handoff_status, "Pending Review");
    assert.equal(preSubHandoffs[0].requested_by_technician, 1);

    // Technician cannot approve
    const techApprove = await api("PATCH", `/api/visits/${pre1.data.data.visit_id}/review`, {
        token: tech.token,
        body: { action: "approve" }
    });
    assert.equal(techApprove.status, 403);

    // Returning requires comments
    const retNoComments = await api("PATCH", `/api/visits/${pre2.data.visit_id}/review`, {
        token: rev.token,
        body: { action: "return", reviewer_comments: "  " }
    });
    assert.equal(retNoComments.status, 400);

    const revApprove = await api("PATCH", `/api/visits/${pre1.data.data.visit_id}/review`, {
        token: rev.token,
        body: { action: "approve", reviewer_comments: "Verified in automated test" }
    });
    assert.equal(revApprove.status, 200);
    assert.ok(revApprove.data.handoff, "Approval response must include prepared quotation handoff metadata");
    assert.equal(revApprove.data.handoff.handoff_status, "Ready for Quotation");

    // Verify quotation_handoffs record transitioned to 'Ready for Quotation' with v1 DOCX/PDF reports + package_json
    const [preAppHandoffs] = await db.execute("SELECT * FROM quotation_handoffs WHERE visit_id = ?", [pre1.data.data.visit_id]);
    assert.equal(preAppHandoffs.length, 1);
    assert.equal(preAppHandoffs[0].handoff_status, "Ready for Quotation");
    assert.ok(preAppHandoffs[0].docx_report_id && preAppHandoffs[0].pdf_report_id, "Handoff must reference generated DOCX and PDF report IDs");
    const [handoffReps] = await db.execute("SELECT report_id, file_path FROM reports WHERE report_id IN (?, ?)", [preAppHandoffs[0].docx_report_id, preAppHandoffs[0].pdf_report_id]);
    assert.equal(handoffReps.length, 2);
    for (const hr of handoffReps) {
        created.reportIds.add(hr.report_id);
        created.diskPaths.add(path.join(BACKEND_DIR, hr.file_path));
        assert.equal(fs.existsSync(path.join(BACKEND_DIR, hr.file_path)), true, `Handoff report missing on disk: ${hr.file_path}`);
    }
    const pkg = typeof preAppHandoffs[0].package_json === "string" ? JSON.parse(preAppHandoffs[0].package_json) : preAppHandoffs[0].package_json;
    assert.equal(pkg.visit.visit_id, pre1.data.data.visit_id);
    assert.equal(pkg.reports.docx.report_id, preAppHandoffs[0].docx_report_id);
    assert.equal(pkg.reports.pdf.report_id, preAppHandoffs[0].pdf_report_id);

    // Verify handoff queue endpoints + honest unconfigured Team 2 behavior (never fake 'Sent')
    const handoffListRes = await api("GET", `/api/evaluations/handoffs?status=${encodeURIComponent("Ready for Quotation")}`, { token: rev.token });
    assert.equal(handoffListRes.status, 200);
    assert.ok(handoffListRes.data.data.some(h => h.visit_id === pre1.data.data.visit_id));
    const handoffOneRes = await api("GET", `/api/evaluations/handoffs/${pre1.data.data.visit_id}`, { token: tech.token });
    assert.equal(handoffOneRes.status, 200);
    assert.equal(handoffOneRes.data.data.handoff_status, "Ready for Quotation");

    if (!process.env.TEAM2_BASE_URL) {
        const sendUnconf = await api("POST", `/api/evaluations/visits/${pre1.data.data.visit_id}/send`, { token: coord.token });
        assert.equal(sendUnconf.status, 503, `Expected 503 TEAM2_NOT_CONFIGURED without TEAM2_BASE_URL, got ${sendUnconf.status}`);
        assert.equal(sendUnconf.data.code, "TEAM2_NOT_CONFIGURED");
        assert.equal(sendUnconf.data.internal_handoff_ready, true);
        const [[preAfterSend]] = await db.execute("SELECT evaluation_status FROM visits WHERE visit_id = ?", [pre1.data.data.visit_id]);
        assert.equal(preAfterSend.evaluation_status, "Not Sent", "evaluation_status must not be faked as Sent when TEAM2_BASE_URL is unset");
    }

    // Cross-user isolation & Technician-only survey create/fill/submit enforcement
    for (const nonTechTok of [coord.token, rev.token, adminAuth.token]) {
        const denyCreateFull = await api("POST", "/api/visits/create-full", {
            token: nonTechTok,
            body: {
                customer: { full_name: "Denied Cust", phone: "+919800009988" },
                site: { project_name: "Denied Site", site_address: "Pune", city: "Pune", state: "MH", system_capacity_kw: 5 },
                visit: { visit_type: "pre_installation", scheduled_date: new Date().toISOString() }
            }
        });
        assert.equal(denyCreateFull.status, 403, "Only Technician may create surveys via /create-full");

        const denyCreate = await api("POST", "/api/visits", {
            token: nonTechTok,
            body: { site_id: pre1.data.data.site_id, technician_id: tech.user.user_id, visit_type: "pre_installation" }
        });
        assert.equal(denyCreate.status, 403, "Only Technician may create surveys via POST /api/visits");

        const denyGps = await api("PATCH", `/api/visits/${pre2.data.visit_id}/checkin-gps`, {
            token: nonTechTok,
            body: { latitude: 18.52, longitude: 73.85, captured_at: new Date().toISOString() }
        });
        assert.equal(denyGps.status, 403);

        const denyAns = await api("POST", `/api/visits/${pre2.data.visit_id}/answers`, {
            token: nonTechTok,
            body: { answers: [{ question_key: "visit_1", answer_value: "Blocked" }], save_draft: true }
        });
        assert.equal(denyAns.status, 403);

        const denySub = await api("PATCH", `/api/visits/${pre2.data.visit_id}/status`, {
            token: nonTechTok,
            body: { status: "Submitted" }
        });
        assert.equal(denySub.status, 403);
    }

    const tech2OwnVisit = await api("POST", "/api/visits/create-full", {
        token: regLogin.token,
        body: {
            customer: { full_name: "Private Tech2 Cust", phone: "+919800009988" },
            site: { project_name: "Private Tech2 Site", site_address: "Pune", city: "Pune", state: "MH", system_capacity_kw: 8 },
            visit: { visit_type: "pre_installation", technician_id: regLogin.user.user_id, scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(tech2OwnVisit.status, 201);
    created.customerIds.add(tech2OwnVisit.data.data.customer_id);
    created.siteIds.add(tech2OwnVisit.data.data.site_id);
    created.visitIds.add(tech2OwnVisit.data.data.visit_id);

    const unownedVisitRes = await api("GET", `/api/visits/${tech2OwnVisit.data.data.visit_id}`, { token: tech.token });
    assert.equal(unownedVisitRes.status, 403);
    const unownedAttemptRes = await api("GET", `/api/evaluations/sites/${tech2OwnVisit.data.data.site_id}/attempts`, { token: tech.token });
    assert.equal(unownedAttemptRes.status, 403, "Technician must receive 403 on site attempt history for another technician's site");
    const unownedHandoffRes = await api("GET", `/api/evaluations/handoffs/${tech2OwnVisit.data.data.visit_id}`, { token: tech.token });
    assert.equal(unownedHandoffRes.status, 403);
    const unownedReportRes = await api("GET", `/api/reports/visit/${tech2OwnVisit.data.data.visit_id}/pdf`, { token: tech.token });
    assert.equal(unownedReportRes.status, 403);
    console.log("PASS 6: RBAC, approval workflow, Technician-only survey enforcement & cross-technician isolation");

    // 6B. Coordinator & Admin Customer/Site CRUD + Multi-Site Assignment/Reassignment + Technician Site Isolation
    for (const denyTok of [tech.token, rev.token]) {
        const dCust = await api("POST", "/api/customers", {
            token: denyTok,
            body: { full_name: "Denied Direct Customer", phone: "+919811112233" }
        });
        assert.equal(dCust.status, 403, "Only Coordinator and Admin may manage customers");
        const dSite = await api("POST", "/api/sites", {
            token: denyTok,
            body: { customer_id: pre1.data.data.customer_id, project_name: "Denied Site", site_address: "Pune" }
        });
        assert.equal(dSite.status, 403, "Only Coordinator and Admin may manage sites");
        const dAssign = await api("PATCH", `/api/sites/${pre1.data.data.site_id}/assign`, {
            token: denyTok,
            body: { technician_id: tech.user.user_id }
        });
        assert.equal(dAssign.status, 403, "Only Coordinator and Admin may assign sites");
    }

    const cmCustRes = await api("POST", "/api/customers", {
        token: coord.token,
        body: { full_name: "Coord Managed Solar Corp", phone: "+919833004455", email: `coord.cust.${Date.now()}@autotest.local`, address: "Kothrud, Pune", confirm_new: true }
    });
    assert.equal(cmCustRes.status, 201);
    const cmCustId = cmCustRes.data.data.customer_id;
    created.customerIds.add(cmCustId);

    const cmCustUpd = await api("PATCH", `/api/customers/${cmCustId}`, {
        token: coord.token,
        body: { full_name: "Coord Managed Solar Corp Pvt Ltd", city: "Pune", address: "Kothrud Phase 2, Pune" }
    });
    assert.equal(cmCustUpd.status, 200);
    assert.equal(cmCustUpd.data.data.full_name, "Coord Managed Solar Corp Pvt Ltd");

    const siteA = await api("POST", "/api/sites", {
        token: coord.token,
        body: {
            customer_id: cmCustId,
            project_name: "Plant Unit Alpha",
            site_address: "Plot A1, Chakan MIDC",
            city: "Pune",
            state: "Maharashtra",
            system_capacity_kw: 25,
            assigned_technician_id: tech.user.user_id
        }
    });
    assert.equal(siteA.status, 201);
    const siteAId = siteA.data.data.site_id;
    created.siteIds.add(siteAId);
    assert.equal(siteA.data.data.assigned_technician_id, tech.user.user_id);

    const siteB = await api("POST", "/api/sites", {
        token: coord.token,
        body: {
            customer_id: cmCustId,
            project_name: "Plant Unit Beta",
            site_address: "Plot B2, Ranjangaon MIDC",
            city: "Pune",
            state: "Maharashtra",
            system_capacity_kw: 40,
            assigned_technician_id: regLogin.user.user_id
        }
    });
    assert.equal(siteB.status, 201);
    const siteBId = siteB.data.data.site_id;
    created.siteIds.add(siteBId);
    assert.equal(siteB.data.data.assigned_technician_id, regLogin.user.user_id);

    // Reject assigning non-technician
    const badAssign = await api("PATCH", `/api/sites/${siteAId}/assign`, {
        token: coord.token,
        body: { technician_id: coord.user.user_id }
    });
    assert.equal(badAssign.status, 400);

    // Verify strict Technician site isolation: Tech 1 sees Site A (not Site B); Tech 2 sees Site B (not Site A)
    const techASites = await api("GET", `/api/sites?customer_id=${cmCustId}`, { token: tech.token });
    assert.equal(techASites.status, 200);
    assert.deepEqual(techASites.data.data.map(s => s.site_id), [siteAId]);

    const techBSites = await api("GET", `/api/sites?customer_id=${cmCustId}`, { token: regLogin.token });
    assert.equal(techBSites.status, 200);
    assert.deepEqual(techBSites.data.data.map(s => s.site_id), [siteBId]);

    // Tech 2 cannot create visit on Site A while assigned to Tech 1
    const unownedSiteVisit = await api("POST", "/api/visits", {
        token: regLogin.token,
        body: { site_id: siteAId, technician_id: regLogin.user.user_id, visit_type: "pre_installation" }
    });
    assert.equal(unownedSiteVisit.status, 403);

    // Reassign Site A -> Tech 2 via Coordinator -> visibility switches cleanly!
    const reassignA = await api("PATCH", `/api/sites/${siteAId}/assign`, {
        token: coord.token,
        body: { technician_id: regLogin.user.user_id }
    });
    assert.equal(reassignA.status, 200);
    assert.equal(reassignA.data.data.assigned_technician_id, regLogin.user.user_id);

    const techASitesAfter = await api("GET", `/api/sites?customer_id=${cmCustId}`, { token: tech.token });
    assert.equal(techASitesAfter.data.data.length, 0);
    const techBSitesAfter = await api("GET", `/api/sites?customer_id=${cmCustId}`, { token: regLogin.token });
    assert.equal(techBSitesAfter.data.data.length, 2);

    // Update site metadata via Coordinator
    const updSite = await api("PATCH", `/api/sites/${siteAId}`, {
        token: adminAuth.token,
        body: { project_name: "Plant Unit Alpha Expanded", system_capacity_kw: 30 }
    });
    assert.equal(updSite.status, 200);
    assert.equal(updSite.data.data.project_name, "Plant Unit Alpha Expanded");
    console.log("PASS 6B: Coordinator/Admin Customer & Multi-Site CRUD, Assignment/Reassignment & Technician Isolation");

    // 7. Report Generation (All 3 visit types + consolidated, PDF + DOCX, verify visit_id, site_id, version, disk file)
    // Note: pre1 v1 DOCX & PDF were automatically generated during Reviewer Approval handoff preparation above, so manual downloads create v2/v3
    const testSiteId = pre1.data.data.site_id;
    const reportChecks = [
        ["pre1_docx", `/api/reports/visit/${pre1.data.data.visit_id}/docx`, pre1.data.data.visit_id, testSiteId, "pre_installation", "docx", 2],
        ["pre1_pdf", `/api/reports/visit/${pre1.data.data.visit_id}/pdf`, pre1.data.data.visit_id, testSiteId, "pre_installation", "pdf", 2],
        ["pre1_pdf_v3", `/api/reports/visit/${pre1.data.data.visit_id}/pdf`, pre1.data.data.visit_id, testSiteId, "pre_installation", "pdf", 3],
        ["post1_docx", `/api/reports/visit/${post1.data.data.visit_id}/docx`, post1.data.data.visit_id, testSiteId, "post_installation", "docx", 1],
        ["post1_pdf", `/api/reports/visit/${post1.data.data.visit_id}/pdf`, post1.data.data.visit_id, testSiteId, "post_installation", "pdf", 1],
        ["om1_docx", `/api/reports/visit/${om1.data.data.visit_id}/docx`, om1.data.data.visit_id, testSiteId, "maintenance", "docx", 1],
        ["om1_pdf", `/api/reports/visit/${om1.data.data.visit_id}/pdf`, om1.data.data.visit_id, testSiteId, "maintenance", "pdf", 1],
        ["site_consol_docx", `/api/reports/site/${testSiteId}/docx`, null, testSiteId, "consolidated", "docx", 1],
        ["site_consol_pdf", `/api/reports/site/${testSiteId}/pdf`, null, testSiteId, "consolidated", "pdf", 1]
    ];

    for (const [label, url, expVisitId, expSiteId, expType, expFmt, expVer] of reportChecks) {
        const res = await api("GET", url, { token: tech.token });
        assert.equal(res.status, 200, `${label} HTTP ${res.status}`);
        if (expFmt === "docx") {
            assert.equal(res.data.subarray(0, 2).toString("utf8"), "PK", `${label} missing ZIP header`);
        } else {
            assert.equal(res.data.subarray(0, 5).toString("utf8"), "%PDF-", `${label} missing PDF header`);
        }

        const [rows] = await db.execute(
            expVisitId
                ? "SELECT * FROM reports WHERE visit_id = ? AND report_type = ? AND report_format = ? AND version = ?"
                : "SELECT * FROM reports WHERE visit_id IS NULL AND site_id = ? AND report_type = ? AND report_format = ? AND version = ?",
            expVisitId ? [expVisitId, expType, expFmt, expVer] : [expSiteId, expType, expFmt, expVer]
        );
        assert.equal(rows.length, 1, `${label} missing DB record`);
        const r = rows[0];
        assert.equal(r.site_id, expSiteId, `${label} report.site_id must be ${expSiteId}, got ${r.site_id}`);
        assert.equal(r.visit_id, expVisitId);
        const absFile = path.join(BACKEND_DIR, r.file_path);
        assert.equal(fs.existsSync(absFile), true, `${label} physical file missing: ${absFile}`);
        created.reportIds.add(r.report_id);
        created.diskPaths.add(absFile);

        // Verify download by reportId endpoint
        const dl = await api("GET", `/api/reports/${r.report_id}/download`, { token: tech.token });
        assert.equal(dl.status, 200);
        assert.equal(dl.data.length, res.data.length);

        if (label === "post1_docx") {
            const docxText = extractDocxXmlText(res.data);
            assert.ok(docxText.includes("Visit Check-in GPS"), "Post-Installation DOCX missing Visit Check-in GPS label");
            assert.ok(docxText.includes("Checkin Road, Pune (POST1)"), "Post-Installation DOCX missing check-in GPS location name");
            assert.ok(docxText.includes("237m"), "Post-Installation DOCX missing check-in GPS accuracy");
            assert.ok(docxText.includes("GPS location (captured at check-in)"), "Post-Installation DOCX missing gps_0 schema label in Installation section");
        }
    }

    // Verify mandatory Post-Installation GPS in canonical schema and API block without GPS
    const optSchemaWith = buildOrderedSectionsForVisit("post_installation", [
        { question_key: "gps_0", answer_value: "Test Road (18.52041, 73.85672)", answer_type: "text" }
    ], []);
    const optSchemaWithout = buildOrderedSectionsForVisit("post_installation", [], []);
    const instWith = optSchemaWith.find(s => s.sectionName === "Installation");
    const instWithout = optSchemaWithout.find(s => s.sectionName === "Installation");
    assert.ok(instWith.rows.some(([lbl, val]) => lbl === "GPS location (captured at check-in)" && val === "Test Road (18.52041, 73.85672)"));
    assert.ok(instWithout.rows.some(([lbl, val]) => lbl === "GPS location (captured at check-in)" && val === "— (Not provided)"));

    const postNoGps = await api("POST", "/api/visits/create-full", {
        token: tech.token,
        body: {
            existing_customer_id: pre1.data.data.customer_id,
            existing_site_id: pre1.data.data.site_id,
            visit: { visit_type: "post_installation", scheduled_date: new Date().toISOString() }
        }
    });
    assert.equal(postNoGps.status, 201);
    created.visitIds.add(postNoGps.data.data.visit_id);
    const postNoGpsAns = await api("POST", `/api/visits/${postNoGps.data.data.visit_id}/answers`, {
        token: tech.token,
        body: { answers: [{ question_key: "instDate_0", section_name: "Installation", answer_value: "2026-12-05", answer_type: "text" }], save_draft: true }
    });
    assert.equal(postNoGpsAns.status, 400);
    assert.equal(postNoGpsAns.data.code, "CHECKIN_GPS_REQUIRED");
    const postNoGpsSub = await api("PATCH", `/api/visits/${postNoGps.data.data.visit_id}/status`, {
        token: tech.token,
        body: { status: "Submitted" }
    });
    assert.equal(postNoGpsSub.status, 400);
    assert.equal(postNoGpsSub.data.code, "CHECKIN_GPS_REQUIRED");
    console.log("PASS 7 & 8: Mandatory Check-in GPS enforced across Pre, Post & Maintenance + all DOCX/PDF reports verified");

    // Verify cleanup will restore exact pre-test counts after finally block
    console.log("PRE_TEST_BASELINE:", baseCounts);
    console.log("ALL_BACKEND_TESTS_PASSED");
} finally {
    // Logout temporary sessions & delete ONLY test-created rows and disk files
    for (const tok of created.sessionTokens) {
        try { await api("POST", "/api/auth/logout", { token: tok }); } catch {}
    }

    const rids = [...created.reportIds];
    const vids = [...created.visitIds];
    const sids = [...created.siteIds];
    const cids = [...created.customerIds];

    if (rids.length) {
        await db.execute(`DELETE FROM reports WHERE report_id IN (${rids.map(() => "?").join(",")})`, rids);
    }
    if (vids.length) {
        const ph = vids.map(() => "?").join(",");
        await db.execute(`DELETE FROM quotation_handoffs WHERE visit_id IN (${ph})`, vids);
        await db.execute(`DELETE FROM evaluation_events WHERE visit_id IN (${ph})`, vids);
        await db.execute(`DELETE FROM reports WHERE visit_id IN (${ph})`, vids);
        await db.execute(`DELETE FROM visit_files WHERE visit_id IN (${ph})`, vids);
        await db.execute(`DELETE FROM survey_answers WHERE visit_id IN (${ph})`, vids);
        await db.execute(`DELETE FROM visits WHERE visit_id IN (${ph})`, vids);
    }
    if (sids.length) {
        const ph = sids.map(() => "?").join(",");
        await db.execute(`DELETE FROM reports WHERE site_id IN (${ph})`, sids);
        await db.execute(`DELETE FROM sites WHERE site_id IN (${ph})`, sids);
    }
    if (cids.length) {
        await db.execute(`DELETE FROM customers WHERE customer_id IN (${cids.map(() => "?").join(",")})`, cids);
    }

    const uids = [...created.userIds];
    if (uids.length) {
        const uph = uids.map(() => "?").join(",");
        await db.execute(`DELETE FROM user_sessions WHERE user_id IN (${uph})`, uids);
        await db.execute(`DELETE FROM users WHERE user_id IN (${uph})`, uids);
    }

    for (const p of created.diskPaths) {
        if (p && fs.existsSync(p)) {
            try { fs.unlinkSync(p); } catch {}
        }
    }

    const [[afterCounts]] = await db.query(
        "SELECT (SELECT COUNT(*) FROM customers) customers, (SELECT COUNT(*) FROM sites) sites, (SELECT COUNT(*) FROM visits) visits, (SELECT COUNT(*) FROM survey_answers) answers, (SELECT COUNT(*) FROM visit_files) files, (SELECT COUNT(*) FROM reports) reports, (SELECT COUNT(*) FROM quotation_handoffs) handoffs, (SELECT COUNT(*) FROM users) users"
    );
    console.log("POST_TEST_CLEAN_COUNTS:", afterCounts);
    await db.end();
}
