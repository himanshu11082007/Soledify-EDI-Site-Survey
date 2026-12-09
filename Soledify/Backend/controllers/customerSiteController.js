const { validationResult } = require("express-validator");
const pool = require("../config/db");
const { handleDatabaseError, toLocalSqlDateTime } = require("../utils/dbErrors");

function normalizePhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

async function findCustomerCandidates(conn, { phone, email, full_name }) {
    const conditions = [];
    const params = [];

    const normPhone = normalizePhone(phone);
    if (normPhone && normPhone.length >= 7) {
        conditions.push("REPLACE(REPLACE(REPLACE(COALESCE(c.phone,''), ' ', ''), '-', ''), '+', '') LIKE ?");
        params.push(`%${normPhone}`);
    }

    const normEmail = String(email || "").trim().toLowerCase();
    if (normEmail) {
        conditions.push("LOWER(c.email) = ?");
        params.push(normEmail);
    }

    const normName = String(full_name || "").trim();
    if (normName.length >= 3) {
        conditions.push("LOWER(c.full_name) LIKE ?");
        params.push(`%${normName.toLowerCase()}%`);
    }

    if (conditions.length === 0) return [];

    const [rows] = await conn.execute(
        `SELECT
            c.customer_id,
            c.customer_code,
            c.full_name,
            c.phone,
            c.email,
            c.address,
            c.created_at,
            COUNT(s.site_id) AS site_count
         FROM customers c
         LEFT JOIN sites s ON s.customer_id = c.customer_id
         WHERE ${conditions.join(" OR ")}
         GROUP BY c.customer_id
         ORDER BY c.customer_id DESC
         LIMIT 10`,
        params
    );
    return rows;
}

function siteAccessClauseForTechnician(techUserId) {
    return `(s2.assigned_technician_id = ? OR (s2.assigned_technician_id IS NULL AND EXISTS (SELECT 1 FROM visits v2 WHERE v2.site_id = s2.site_id AND v2.technician_id = ?)))`;
}

async function resolveActiveTechnician(connection, techIdRaw) {
    if (techIdRaw === null || techIdRaw === undefined || techIdRaw === "") {
        return { ok: true, technician: null };
    }
    const techId = Number(techIdRaw);
    if (!Number.isSafeInteger(techId) || techId <= 0) {
        return { ok: false, status: 400, message: "Invalid assigned_technician_id" };
    }
    const [rows] = await connection.execute(
        "SELECT user_id, full_name, email FROM users WHERE user_id = ? AND is_active = 1 AND role = 'technician' LIMIT 1",
        [techId]
    );
    if (rows.length === 0) {
        return { ok: false, status: 400, message: "Selected technician account does not exist, is inactive, or is not a Technician" };
    }
    return { ok: true, technician: rows[0] };
}

async function listCustomers(req, res) {
    const q = String(req.query.q || "").trim();
    const isTech = req.user.role === "technician";
    try {
        let sql = `
            SELECT
                c.customer_id,
                c.customer_code,
                c.full_name,
                c.phone,
                c.email,
                c.address,
                c.created_at,
                COUNT(DISTINCT s.site_id) AS site_count
            FROM customers c
            LEFT JOIN sites s ON s.customer_id = c.customer_id
        `;
        const params = [];
        if (isTech) {
            sql += ` AND (s.assigned_technician_id = ? OR (s.assigned_technician_id IS NULL AND EXISTS (SELECT 1 FROM visits v2 WHERE v2.site_id = s.site_id AND v2.technician_id = ?)))`;
            params.push(req.user.user_id, req.user.user_id);
        }
        sql += " WHERE 1 = 1";
        if (isTech) {
            sql += ` AND EXISTS (SELECT 1 FROM sites s2 WHERE s2.customer_id = c.customer_id AND ${siteAccessClauseForTechnician(req.user.user_id)})`;
            params.push(req.user.user_id, req.user.user_id);
        }
        if (q) {
            sql += ` AND (c.customer_code LIKE ? OR c.full_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)`;
            const like = `%${q}%`;
            params.push(like, like, like, like);
        }
        sql += " GROUP BY c.customer_id ORDER BY c.customer_id DESC LIMIT 100";

        const [rows] = await pool.execute(sql, params);
        return res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to list customers");
    }
}

async function getCustomerById(req, res) {
    const customerId = Number(req.params.id);
    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid customer ID" });
    }

    try {
        const [cRows] = await pool.execute(
            "SELECT customer_id, customer_code, full_name, phone, email, address, created_at FROM customers WHERE customer_id = ?",
            [customerId]
        );
        if (cRows.length === 0) {
            return res.status(404).json({ success: false, message: "Customer not found" });
        }

        const isTech = req.user.role === "technician";
        let siteSql = `
            SELECT
                s.site_id, s.site_code, s.customer_id, s.project_name, s.site_address,
                s.city, s.state, s.system_capacity_kw, s.assigned_technician_id,
                s.assigned_by, s.assigned_at, s.created_at,
                tech.full_name AS assigned_technician_name
            FROM sites s
            LEFT JOIN users tech ON s.assigned_technician_id = tech.user_id
            WHERE s.customer_id = ?
        `;
        const params = [customerId];
        if (isTech) {
            siteSql += ` AND (s.assigned_technician_id = ? OR (s.assigned_technician_id IS NULL AND EXISTS (SELECT 1 FROM visits v2 WHERE v2.site_id = s.site_id AND v2.technician_id = ?)))`;
            params.push(req.user.user_id, req.user.user_id);
        }
        siteSql += " ORDER BY s.site_id DESC";
        const [sites] = await pool.execute(siteSql, params);

        if (isTech && sites.length === 0) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Access denied: no sites under this customer are assigned to you"
            });
        }

        return res.json({
            success: true,
            data: { ...cRows[0], sites }
        });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to retrieve customer");
    }
}

async function matchCustomers(req, res) {
    const { phone, email, name } = req.query;
    try {
        let matches = await findCustomerCandidates(pool, {
            phone,
            email,
            full_name: name
        });
        if (req.user.role === "technician" && matches.length > 0) {
            const ids = matches.map(m => m.customer_id);
            const [allowed] = await pool.execute(
                `SELECT DISTINCT s2.customer_id
                 FROM sites s2
                 WHERE s2.customer_id IN (${ids.map(() => "?").join(",")})
                   AND ${siteAccessClauseForTechnician(req.user.user_id)}`,
                [...ids, req.user.user_id, req.user.user_id]
            );
            const allowedSet = new Set(allowed.map(r => r.customer_id));
            matches = matches.filter(m => allowedSet.has(m.customer_id));
        }
        return res.json({ success: true, count: matches.length, data: matches });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to search matching customers");
    }
}

async function updateCustomer(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array()[0].msg, errors: errors.array() });
    }

    const customerId = Number(req.params.id);
    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid customer ID" });
    }

    const { full_name, phone, email, address } = req.body;
    if (full_name === undefined && phone === undefined && email === undefined && address === undefined) {
        return res.status(400).json({ success: false, message: "Provide at least one customer field to update" });
    }

    try {
        const [rows] = await pool.execute("SELECT * FROM customers WHERE customer_id = ?", [customerId]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Customer not found" });
        }

        const cur = rows[0];
        const nextName = full_name !== undefined ? String(full_name).trim() : cur.full_name;
        const nextPhone = phone !== undefined ? (phone ? String(phone).trim() : null) : cur.phone;
        const nextEmail = email !== undefined ? (email ? String(email).trim() : null) : cur.email;
        const nextAddr = address !== undefined ? (address ? String(address).trim() : null) : cur.address;

        await pool.execute(
            `UPDATE customers SET full_name = ?, phone = ?, email = ?, address = ? WHERE customer_id = ?`,
            [nextName, nextPhone, nextEmail, nextAddr, customerId]
        );
        const [[updated]] = await pool.execute(
            `SELECT c.*, COUNT(s.site_id) AS site_count
             FROM customers c
             LEFT JOIN sites s ON s.customer_id = c.customer_id
             WHERE c.customer_id = ?
             GROUP BY c.customer_id`,
            [customerId]
        );

        return res.json({ success: true, message: "Customer updated successfully", data: updated });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to update customer");
    }
}

async function createCustomer(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { full_name, phone, email, address, confirm_new } = req.body;
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const matches = await findCustomerCandidates(connection, { full_name, phone, email });
        if (matches.length > 0 && !confirm_new) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                code: "DUPLICATE_CANDIDATES",
                message: "Possible matching customer(s) found. Select an existing customer or confirm creating a new record.",
                matches
            });
        }

        const [ins] = await connection.execute(
            `INSERT INTO customers (full_name, phone, email, address)
             VALUES (?, ?, ?, ?)`,
            [
                String(full_name).trim(),
                phone ? String(phone).trim() : null,
                email ? String(email).trim() : null,
                address ? String(address).trim() : null
            ]
        );
        const customerId = ins.insertId;
        const customerCode = `CUST-${new Date().getFullYear()}-${String(customerId).padStart(4, "0")}`;
        await connection.execute(
            "UPDATE customers SET customer_code = ? WHERE customer_id = ?",
            [customerCode, customerId]
        );

        await connection.commit();
        return res.status(201).json({
            success: true,
            message: "Customer created successfully",
            data: {
                customer_id: customerId,
                customer_code: customerCode,
                full_name: String(full_name).trim(),
                phone: phone ? String(phone).trim() : null,
                email: email ? String(email).trim() : null,
                address: address ? String(address).trim() : null
            }
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to create customer");
    } finally {
        connection.release();
    }
}

async function listSites(req, res) {
    const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
    const assignedFilter = req.query.assigned_technician_id ? String(req.query.assigned_technician_id).trim() : null;
    const q = String(req.query.q || "").trim();

    if (req.query.customer_id && (!Number.isSafeInteger(customerId) || customerId <= 0)) {
        return res.status(400).json({ success: false, message: "Invalid customer_id" });
    }

    const isTech = req.user.role === "technician";
    if (assignedFilter && assignedFilter !== "unassigned") {
        const tid = Number(assignedFilter);
        if (!Number.isSafeInteger(tid) || tid <= 0) {
            return res.status(400).json({ success: false, message: "Invalid assigned_technician_id filter" });
        }
        if (isTech && tid !== req.user.user_id) {
            return res.status(403).json({
                success: false,
                code: "FORBIDDEN",
                message: "Technicians can only view their own assigned sites"
            });
        }
    }

    try {
        let sql = `
            SELECT
                s.site_id,
                s.site_code,
                s.customer_id,
                s.project_name,
                s.site_address,
                s.city,
                s.state,
                s.system_capacity_kw,
                s.assigned_technician_id,
                s.assigned_by,
                s.assigned_at,
                s.created_at,
                c.customer_code,
                c.full_name AS customer_name,
                c.phone AS customer_phone,
                c.email AS customer_email,
                tech.full_name AS assigned_technician_name,
                tech.email AS assigned_technician_email,
                ab.full_name AS assigned_by_name,
                (SELECT COUNT(*) FROM visits v WHERE v.site_id = s.site_id) AS visit_count
            FROM sites s
            INNER JOIN customers c ON s.customer_id = c.customer_id
            LEFT JOIN users tech ON s.assigned_technician_id = tech.user_id
            LEFT JOIN users ab ON s.assigned_by = ab.user_id
            WHERE 1 = 1
        `;
        const params = [];

        if (isTech) {
            sql += ` AND (s.assigned_technician_id = ? OR (s.assigned_technician_id IS NULL AND EXISTS (SELECT 1 FROM visits v2 WHERE v2.site_id = s.site_id AND v2.technician_id = ?)))`;
            params.push(req.user.user_id, req.user.user_id);
        }
        if (customerId) {
            sql += " AND s.customer_id = ?";
            params.push(customerId);
        }
        if (assignedFilter === "unassigned") {
            sql += " AND s.assigned_technician_id IS NULL";
        } else if (assignedFilter) {
            sql += " AND s.assigned_technician_id = ?";
            params.push(Number(assignedFilter));
        }
        if (q) {
            sql += " AND (s.site_code LIKE ? OR s.project_name LIKE ? OR s.site_address LIKE ? OR COALESCE(s.city,'') LIKE ? OR c.full_name LIKE ? OR COALESCE(tech.full_name,'') LIKE ?)";
            const like = `%${q}%`;
            params.push(like, like, like, like, like, like);
        }

        sql += " ORDER BY s.site_id DESC LIMIT 100";

        const [rows] = await pool.execute(sql, params);
        return res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to list sites");
    }
}

async function fetchSiteJoined(connection, siteId) {
    const [rows] = await connection.execute(
        `SELECT
            s.*, c.customer_code, c.full_name AS customer_name, c.phone AS customer_phone,
            tech.full_name AS assigned_technician_name, tech.email AS assigned_technician_email,
            ab.full_name AS assigned_by_name,
            (SELECT COUNT(*) FROM visits v WHERE v.site_id = s.site_id) AS visit_count
         FROM sites s
         INNER JOIN customers c ON s.customer_id = c.customer_id
         LEFT JOIN users tech ON s.assigned_technician_id = tech.user_id
         LEFT JOIN users ab ON s.assigned_by = ab.user_id
         WHERE s.site_id = ?`,
        [siteId]
    );
    return rows[0] || null;
}

async function createSite(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array()[0].msg, errors: errors.array() });
    }

    const { customer_id, project_name, site_address, city, state, system_capacity_kw, assigned_technician_id } = req.body;
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [cust] = await connection.execute(
            "SELECT customer_id FROM customers WHERE customer_id = ?",
            [customer_id]
        );
        if (cust.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Customer not found" });
        }

        const techRes = await resolveActiveTechnician(connection, assigned_technician_id);
        if (!techRes.ok) {
            await connection.rollback();
            return res.status(techRes.status).json({ success: false, message: techRes.message });
        }

        const cap = system_capacity_kw !== undefined && system_capacity_kw !== null && system_capacity_kw !== ""
            ? Number(system_capacity_kw)
            : null;
        const assignedTechId = techRes.technician ? techRes.technician.user_id : null;
        const assignedBy = assignedTechId ? req.user.user_id : null;

        const [ins] = await connection.execute(
            `INSERT INTO sites
                (customer_id, project_name, site_address, city, state, system_capacity_kw, assigned_technician_id, assigned_by, assigned_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${assignedTechId ? "NOW()" : "NULL"})`,
            [
                customer_id,
                String(project_name).trim(),
                String(site_address).trim(),
                city ? String(city).trim() : null,
                state ? String(state).trim() : null,
                cap,
                assignedTechId,
                assignedBy
            ]
        );
        const siteId = ins.insertId;
        const siteCode = `SITE-${new Date().getFullYear()}-${String(siteId).padStart(4, "0")}`;
        await connection.execute(
            "UPDATE sites SET site_code = ? WHERE site_id = ?",
            [siteCode, siteId]
        );

        const joined = await fetchSiteJoined(connection, siteId);
        await connection.commit();
        return res.status(201).json({
            success: true,
            message: "Site created successfully",
            data: joined
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to create site");
    } finally {
        connection.release();
    }
}

async function updateSite(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array()[0].msg, errors: errors.array() });
    }

    const siteId = Number(req.params.id);
    if (!Number.isSafeInteger(siteId) || siteId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid site ID" });
    }

    const { customer_id, project_name, site_address, city, state, system_capacity_kw, assigned_technician_id } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute("SELECT * FROM sites WHERE site_id = ? FOR UPDATE", [siteId]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Site not found" });
        }
        const cur = rows[0];

        let nextCustomerId = cur.customer_id;
        if (customer_id !== undefined) {
            const [cRows] = await connection.execute("SELECT customer_id FROM customers WHERE customer_id = ?", [customer_id]);
            if (cRows.length === 0) {
                await connection.rollback();
                return res.status(404).json({ success: false, message: "Selected customer not found" });
            }
            nextCustomerId = Number(customer_id);
        }

        let nextTechId = cur.assigned_technician_id;
        let nextAssignedBy = cur.assigned_by;
        let nextAssignedAtSql = "assigned_at";
        if (assigned_technician_id !== undefined) {
            const techRes = await resolveActiveTechnician(connection, assigned_technician_id);
            if (!techRes.ok) {
                await connection.rollback();
                return res.status(techRes.status).json({ success: false, message: techRes.message });
            }
            nextTechId = techRes.technician ? techRes.technician.user_id : null;
            nextAssignedBy = nextTechId ? req.user.user_id : null;
            nextAssignedAtSql = nextTechId ? "NOW()" : "NULL";
        }

        const nextCap = system_capacity_kw !== undefined
            ? (system_capacity_kw === null || system_capacity_kw === "" ? null : Number(system_capacity_kw))
            : cur.system_capacity_kw;

        await connection.execute(
            `UPDATE sites
             SET customer_id = ?,
                 project_name = ?,
                 site_address = ?,
                 city = ?,
                 state = ?,
                 system_capacity_kw = ?,
                 assigned_technician_id = ?,
                 assigned_by = ?,
                 assigned_at = ${nextAssignedAtSql}
             WHERE site_id = ?`,
            [
                nextCustomerId,
                project_name !== undefined ? String(project_name).trim() : cur.project_name,
                site_address !== undefined ? String(site_address).trim() : cur.site_address,
                city !== undefined ? (city ? String(city).trim() : null) : cur.city,
                state !== undefined ? (state ? String(state).trim() : null) : cur.state,
                nextCap,
                nextTechId,
                nextAssignedBy,
                siteId
            ]
        );

        const joined = await fetchSiteJoined(connection, siteId);
        await connection.commit();
        return res.json({ success: true, message: "Site updated successfully", data: joined });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to update site");
    } finally {
        connection.release();
    }
}

async function assignSiteTechnician(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array()[0].msg, errors: errors.array() });
    }

    const siteId = Number(req.params.id);
    if (!Number.isSafeInteger(siteId) || siteId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid site ID" });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute("SELECT site_id FROM sites WHERE site_id = ? FOR UPDATE", [siteId]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Site not found" });
        }

        const techRes = await resolveActiveTechnician(connection, req.body.technician_id);
        if (!techRes.ok) {
            await connection.rollback();
            return res.status(techRes.status).json({ success: false, message: techRes.message });
        }

        const nextTechId = techRes.technician ? techRes.technician.user_id : null;
        await connection.execute(
            `UPDATE sites
             SET assigned_technician_id = ?,
                 assigned_by = ?,
                 assigned_at = ${nextTechId ? "NOW()" : "NULL"}
             WHERE site_id = ?`,
            [nextTechId, nextTechId ? req.user.user_id : null, siteId]
        );

        const joined = await fetchSiteJoined(connection, siteId);
        await connection.commit();
        return res.json({
            success: true,
            message: nextTechId
                ? `Site assigned to ${techRes.technician.full_name}`
                : "Site technician assignment cleared",
            data: joined
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to assign technician to site");
    } finally {
        connection.release();
    }
}

async function createFullVisitWorkflow(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
        existing_customer_id,
        customer,
        confirm_new_customer,
        existing_site_id,
        site,
        visit
    } = req.body;

    if (!existing_customer_id && !customer) {
        return res.status(400).json({
            success: false,
            message: "Provide existing_customer_id or customer details"
        });
    }
    if (!existing_site_id && !site) {
        return res.status(400).json({
            success: false,
            message: "Provide existing_site_id or site details"
        });
    }
    if (!visit || !visit.visit_type) {
        return res.status(400).json({
            success: false,
            message: "Visit details including visit_type are required"
        });
    }

    const requestedTechId = visit.technician_id ? Number(visit.technician_id) : req.user.user_id;
    if (req.user.role === "technician" && requestedTechId !== req.user.user_id) {
        return res.status(403).json({
            success: false,
            code: "FORBIDDEN",
            message: "Technicians can only create visits assigned to themselves"
        });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // 1. Resolve or create customer
        let customerId;
        let customerCode;
        let customerName;
        let customerPhone;
        let customerEmail;

        if (existing_customer_id) {
            const [cRows] = await connection.execute(
                "SELECT customer_id, customer_code, full_name, phone, email FROM customers WHERE customer_id = ?",
                [existing_customer_id]
            );
            if (cRows.length === 0) {
                await connection.rollback();
                return res.status(404).json({ success: false, message: "Selected customer does not exist" });
            }
            customerId = cRows[0].customer_id;
            customerCode = cRows[0].customer_code;
            customerName = cRows[0].full_name;
            customerPhone = cRows[0].phone;
            customerEmail = cRows[0].email;
        } else {
            if (!customer.full_name || !String(customer.full_name).trim()) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Customer full name is required" });
            }
            if (!customer.phone || !/^\+?[\d\s-]{10,15}$/.test(String(customer.phone).trim())) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Valid customer phone number (10-15 digits) is required" });
            }
            if (customer.email && String(customer.email).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(customer.email).trim())) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Valid customer email format is required" });
            }

            const matches = await findCustomerCandidates(connection, {
                full_name: customer.full_name,
                phone: customer.phone,
                email: customer.email
            });

            if (matches.length > 0 && !confirm_new_customer) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    code: "DUPLICATE_CANDIDATES",
                    message: "Possible matching customer(s) already exist. Select an existing customer or confirm creating a new customer record.",
                    matches
                });
            }

            const [cIns] = await connection.execute(
                `INSERT INTO customers (full_name, phone, email, address)
                 VALUES (?, ?, ?, ?)`,
                [
                    String(customer.full_name).trim(),
                    String(customer.phone).trim(),
                    customer.email ? String(customer.email).trim() : null,
                    customer.address ? String(customer.address).trim() : null
                ]
            );
            customerId = cIns.insertId;
            customerCode = `CUST-${new Date().getFullYear()}-${String(customerId).padStart(4, "0")}`;
            await connection.execute(
                "UPDATE customers SET customer_code = ? WHERE customer_id = ?",
                [customerCode, customerId]
            );
            customerName = String(customer.full_name).trim();
            customerPhone = String(customer.phone).trim();
            customerEmail = customer.email ? String(customer.email).trim() : null;
        }

        // 2. Resolve or create site
        let siteId;
        let siteCode;
        let projectName;
        let siteAddress;
        let city;
        let state;
        let capacityKw;

        if (existing_site_id) {
            const [sRows] = await connection.execute(
                `SELECT site_id, site_code, customer_id, project_name, site_address, city, state, system_capacity_kw, assigned_technician_id
                 FROM sites WHERE site_id = ?`,
                [existing_site_id]
            );
            if (sRows.length === 0) {
                await connection.rollback();
                return res.status(404).json({ success: false, message: "Selected site does not exist" });
            }
            if (sRows[0].customer_id !== customerId) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Selected site belongs to a different customer"
                });
            }
            if (
                req.user.role === "technician" &&
                sRows[0].assigned_technician_id !== null &&
                sRows[0].assigned_technician_id !== req.user.user_id
            ) {
                await connection.rollback();
                return res.status(403).json({
                    success: false,
                    code: "FORBIDDEN",
                    message: "Selected site is assigned to another technician"
                });
            }
            siteId = sRows[0].site_id;
            siteCode = sRows[0].site_code;
            projectName = sRows[0].project_name;
            siteAddress = sRows[0].site_address;
            city = sRows[0].city;
            state = sRows[0].state;
            capacityKw = sRows[0].system_capacity_kw;
        } else {
            if (!site.project_name || !String(site.project_name).trim()) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Site / project name is required" });
            }
            if (!site.site_address || !String(site.site_address).trim()) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Site address is required" });
            }
            if (!site.city || !String(site.city).trim() || !site.state || !String(site.state).trim()) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "City and state are required" });
            }

            const cap = site.system_capacity_kw !== undefined && site.system_capacity_kw !== null && site.system_capacity_kw !== ""
                ? Number(site.system_capacity_kw)
                : null;
            if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "System capacity must be greater than 0" });
            }

            const [sIns] = await connection.execute(
                `INSERT INTO sites
                    (customer_id, project_name, site_address, city, state, system_capacity_kw, assigned_technician_id, assigned_by, assigned_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
                [
                    customerId,
                    String(site.project_name).trim(),
                    String(site.site_address).trim(),
                    String(site.city).trim(),
                    String(site.state).trim(),
                    cap,
                    requestedTechId,
                    req.user.user_id
                ]
            );
            siteId = sIns.insertId;
            siteCode = `SITE-${new Date().getFullYear()}-${String(siteId).padStart(4, "0")}`;
            await connection.execute(
                "UPDATE sites SET site_code = ? WHERE site_id = ?",
                [siteCode, siteId]
            );
            projectName = String(site.project_name).trim();
            siteAddress = String(site.site_address).trim();
            city = String(site.city).trim();
            state = String(site.state).trim();
            capacityKw = cap;
        }

        // 3. Validate technician & create visit
        const [techRows] = await connection.execute(
            "SELECT user_id, full_name FROM users WHERE user_id = ? AND is_active = 1 AND role IN ('technician','coordinator','admin')",
            [requestedTechId]
        );
        if (techRows.length === 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Assigned technician does not exist or is inactive"
            });
        }

        let scheduledSql = null;
        if (visit.scheduled_date) {
            scheduledSql = toLocalSqlDateTime(visit.scheduled_date);
            if (!scheduledSql) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Invalid scheduled_date" });
            }
        }

        const [vIns] = await connection.execute(
            `INSERT INTO visits
                (site_id, technician_id, assigned_by, visit_type, scheduled_date, status)
             VALUES (?, ?, ?, ?, ?, 'Scheduled')`,
            [siteId, requestedTechId, req.user.user_id, visit.visit_type, scheduledSql]
        );
        const visitId = vIns.insertId;
        const visitCode = `VIS-${new Date().getFullYear()}-${String(visitId).padStart(4, "0")}`;
        await connection.execute(
            "UPDATE visits SET visit_code = ? WHERE visit_id = ?",
            [visitCode, visitId]
        );

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Customer, site, and visit created successfully",
            data: {
                visit_id: visitId,
                visit_code: visitCode,
                visit_type: visit.visit_type,
                scheduled_date: scheduledSql,
                status: "Scheduled",
                technician_id: requestedTechId,
                technician_name: techRows[0].full_name,
                site_id: siteId,
                site_code: siteCode,
                project_name: projectName,
                site_address: siteAddress,
                city,
                state,
                system_capacity_kw: capacityKw,
                customer_id: customerId,
                customer_code: customerCode,
                customer_name: customerName,
                customer_phone: customerPhone,
                customer_email: customerEmail
            }
        });
    } catch (error) {
        await connection.rollback();
        return handleDatabaseError(res, error, "Unable to complete Create New workflow");
    } finally {
        connection.release();
    }
}

module.exports = {
    listCustomers,
    getCustomerById,
    matchCustomers,
    createCustomer,
    updateCustomer,
    listSites,
    createSite,
    updateSite,
    assignSiteTechnician,
    createFullVisitWorkflow
};
