const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    HeadingLevel,
    AlignmentType,
    BorderStyle,
    ImageRun,
    ShadingType,
    Header,
    Footer,
    PageNumber,
    PageBreak
} = require("docx");
const pool = require("../config/db");
const { handleDatabaseError } = require("../utils/dbErrors");
const { buildOrderedSectionsForVisit } = require("../utils/surveySchema");
const { buildVisitPdfBuffer, buildConsolidatedPdfBuffer } = require("../utils/pdfBuilder");

const reportsDir = path.join(__dirname, "..", "generated_reports");
if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
}

const GREEN = "0F4C3A";
const LIGHT_GREEN = "E3F1EC";
const BORDER_GRAY = "CBD5E1";

const VISIT_TYPE_LABELS = {
    pre_installation: "Pre-Installation Survey",
    post_installation: "Post-Installation Handover",
    maintenance: "O&M Maintenance Survey"
};

function fmtDate(val) {
    if (!val) return "—";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function makeCell(text, { bold = false, shaded = false, widthPct = null } = {}) {
    const opts = {
        children: [
            new Paragraph({
                children: [
                    new TextRun({
                        text: String(text ?? "—"),
                        bold,
                        size: 20,
                        font: "Calibri"
                    })
                ]
            })
        ],
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        borders: {
            top: { style: BorderStyle.SINGLE, size: 1, color: BORDER_GRAY },
            bottom: { style: BorderStyle.SINGLE, size: 1, color: BORDER_GRAY },
            left: { style: BorderStyle.SINGLE, size: 1, color: BORDER_GRAY },
            right: { style: BorderStyle.SINGLE, size: 1, color: BORDER_GRAY }
        }
    };
    if (shaded) {
        opts.shading = { type: ShadingType.CLEAR, fill: LIGHT_GREEN };
    }
    if (widthPct) {
        opts.width = { size: widthPct, type: WidthType.PERCENTAGE };
    }
    return new TableCell(opts);
}

function makeKeyValueTable(rows) {
    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: rows.map(([k, v]) =>
            new TableRow({
                children: [
                    makeCell(k, { bold: true, shaded: true, widthPct: 36 }),
                    makeCell(v ?? "—", { widthPct: 64 })
                ]
            })
        )
    });
}

function heading(text, level = HeadingLevel.HEADING_2) {
    return new Paragraph({
        heading: level,
        spacing: { before: 240, after: 100 },
        children: [
            new TextRun({
                text,
                bold: true,
                color: GREEN,
                font: "Calibri"
            })
        ]
    });
}

function formatOriginLabel(file) {
    const map = {
        camera_gps: "Camera Capture GPS",
        gallery_exif: "Gallery EXIF Metadata",
        upload_time_gps: "Upload-time Device GPS (Original photo capture GPS unavailable)",
        unavailable: "Location Unavailable"
    };
    return map[file.location_origin] || "Location Unavailable";
}

function formatGpsCoordLine(label, lat, lon, locationName, accuracy) {
    if (lat === null || lat === undefined || lon === null || lon === undefined) {
        return `${label}: Unavailable`;
    }
    const accVal = accuracy !== null && accuracy !== undefined && accuracy !== "" ? Number(accuracy) : null;
    const accNote = accVal !== null && Number.isFinite(accVal)
        ? ` ±${accVal}m${accVal > 100 ? " (Approximate — low GPS accuracy)" : ""}`
        : "";
    return `${label}: ${locationName || "Place name unavailable"} (${Number(lat).toFixed(5)}, ${Number(lon).toFixed(5)})${accNote}`;
}

function buildFileMetaLines(file) {
    const lines = [
        `File: ${file.original_name} (${file.file_type})`,
        `Survey Field: ${file.description || file.field_key || "General attachment"}`,
        `Source: ${file.location_source || "unknown"} | Photo GPS Origin: ${formatOriginLabel(file)}`,
        `Captured At: ${fmtDate(file.captured_at)} | Uploaded At: ${fmtDate(file.uploaded_at)}`,
        formatGpsCoordLine("Photo Capture GPS", file.latitude, file.longitude, file.location_name, file.gps_accuracy)
    ];

    if (file.upload_latitude !== null && file.upload_longitude !== null) {
        lines.push(
            formatGpsCoordLine("Upload-time Device GPS", file.upload_latitude, file.upload_longitude, file.upload_location_name, file.upload_gps_accuracy)
        );
    }

    return lines;
}

function getDocxImageType(mimeType, storedName) {
    const lower = String(storedName || "").toLowerCase();
    if (mimeType === "image/png" || lower.endsWith(".png")) return "png";
    if (mimeType === "image/jpeg" || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpg";
    if (mimeType === "image/gif" || lower.endsWith(".gif")) return "gif";
    if (mimeType === "image/bmp" || lower.endsWith(".bmp")) return "bmp";
    return null;
}

function getScaledDimensions(buf, imgType, maxWidth, fallbackHeight) {
    try {
        if (imgType === "png" && buf.length >= 24 && buf.readUInt32BE(0) === 0x89504E47) {
            const w = buf.readUInt32BE(16);
            const h = buf.readUInt32BE(20);
            if (w > 0 && h > 0) {
                const width = Math.min(w, maxWidth);
                return { width, height: Math.max(20, Math.round((h / w) * width)) };
            }
        }
        if (imgType === "jpg" && buf.length >= 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
            let offset = 2;
            while (offset + 9 < buf.length) {
                if (buf[offset] !== 0xFF) break;
                const marker = buf[offset + 1];
                const len = buf.readUInt16BE(offset + 2);
                if (marker >= 0xC0 && marker <= 0xC3) {
                    const h = buf.readUInt16BE(offset + 5);
                    const w = buf.readUInt16BE(offset + 7);
                    if (w > 0 && h > 0) {
                        const width = Math.min(w, maxWidth);
                        return { width, height: Math.max(20, Math.round((h / w) * width)) };
                    }
                    break;
                }
                if (len < 2) break;
                offset += 2 + len;
            }
        }
    } catch { /* fall back to default dimensions */ }
    return { width: maxWidth, height: fallbackHeight };
}

function buildVisitSectionChildren(visit, answers, files, evalHistory, { includeSiteHeader = true } = {}) {
    const children = [];

    const checkinLoc = visit.checkin_latitude !== null && visit.checkin_longitude !== null
        ? (() => {
            const accVal = visit.checkin_gps_accuracy !== null && visit.checkin_gps_accuracy !== undefined ? Number(visit.checkin_gps_accuracy) : null;
            const accStr = accVal !== null && Number.isFinite(accVal)
                ? ` ±${accVal}m${accVal > 100 ? " (Approximate — low GPS accuracy)" : ""}`
                : "";
            return `${visit.checkin_location_name || "Address unavailable"} (${Number(visit.checkin_latitude).toFixed(5)}, ${Number(visit.checkin_longitude).toFixed(5)})${accStr}`;
        })()
        : "Not captured";

    children.push(heading(`Visit Details — ${visit.visit_code || "VIS-" + visit.visit_id}`));
    children.push(
        makeKeyValueTable([
            ["Visit Code / ID", `${visit.visit_code || "—"} (ID: ${visit.visit_id})`],
            ["Visit Type", VISIT_TYPE_LABELS[visit.visit_type] || visit.visit_type],
            ["Survey Attempt #", `${visit.attempt_number || 1}${visit.previous_visit_id ? ` (Follow-up to Visit ID ${visit.previous_visit_id})` : ""}`],
            ["Current Internal Status", visit.status],
            ["Assigned Technician", visit.technician_name || "—"],
            ["Scheduled Date", fmtDate(visit.scheduled_date)],
            ["Started At", fmtDate(visit.started_at)],
            ["Submitted At", fmtDate(visit.submitted_at)],
            ["Visit Check-in GPS", checkinLoc],
            ["Check-in Timestamp", fmtDate(visit.checkin_captured_at)]
        ])
    );

    if (includeSiteHeader) {
        children.push(heading("Customer & Site Details"));
        children.push(
            makeKeyValueTable([
                ["Customer Code / Name", `${visit.customer_code || "—"} — ${visit.customer_name || "—"}`],
                ["Customer Phone", visit.customer_phone || "—"],
                ["Customer Email", visit.customer_email || "—"],
                ["Customer Address", visit.customer_address || "—"],
                ["Site Code / Project", `${visit.site_code || "—"} — ${visit.project_name || "—"}`],
                ["Site Address", `${visit.site_address || "—"}${visit.city ? ", " + visit.city : ""}${visit.state ? ", " + visit.state : ""}`],
                ["System Capacity", visit.system_capacity_kw ? `${visit.system_capacity_kw} kWp` : "—"]
            ])
        );
    }

    children.push(heading("Internal Review & Approval Details"));
    children.push(
        makeKeyValueTable([
            ["Reviewer", visit.reviewer_name || "Pending review"],
            ["Reviewed At", fmtDate(visit.reviewed_at)],
            ["Reviewer Comments", visit.reviewer_comments || "—"]
        ])
    );

    if (visit.visit_type === "pre_installation") {
        children.push(heading("External Evaluation (Team 2) Status"));
        children.push(
            makeKeyValueTable([
                ["Evaluation Status", visit.evaluation_status || "Not Sent"],
                ["Sent For Evaluation At", fmtDate(visit.evaluation_sent_at)],
                ["Evaluated At", fmtDate(visit.evaluated_at)],
                ["Evaluator Reference", visit.evaluator_ref || "—"],
                ["Evaluation Comments", visit.evaluation_comments || "—"],
                ["Rejection Reason", visit.rejection_reason || "—"],
                ["External Quotation Ref", visit.external_quotation_ref || "—"],
                ["External Quotation Link", visit.external_quotation_url || "—"]
            ])
        );

        if (evalHistory && evalHistory.length > 0) {
            children.push(
                new Paragraph({
                    spacing: { before: 120, after: 60 },
                    children: [new TextRun({ text: "Evaluation Event History", bold: true, size: 20, color: GREEN })]
                })
            );
            children.push(
                new Table({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    rows: [
                        new TableRow({
                            children: [
                                makeCell("Timestamp", { bold: true, shaded: true, widthPct: 22 }),
                                makeCell("Event", { bold: true, shaded: true, widthPct: 18 }),
                                makeCell("Status", { bold: true, shaded: true, widthPct: 14 }),
                                makeCell("Adapter", { bold: true, shaded: true, widthPct: 12 }),
                                makeCell("Details", { bold: true, shaded: true, widthPct: 34 })
                            ]
                        }),
                        ...evalHistory.map(ev =>
                            new TableRow({
                                children: [
                                    makeCell(fmtDate(ev.event_at)),
                                    makeCell(ev.event_type),
                                    makeCell(ev.evaluation_status),
                                    makeCell(ev.adapter_mode),
                                    makeCell(ev.rejection_reason || ev.evaluation_comments || ev.error_message || ev.external_quotation_ref || "—")
                                ]
                            })
                        )
                    ]
                })
            );
        }
    }

    // Survey Answers grouped in canonical section & question order
    children.push(heading("Survey Sections, Questions & Answers"));
    const orderedSections = buildOrderedSectionsForVisit(visit.visit_type, answers, files);
    for (const sec of orderedSections) {
        children.push(
            new Paragraph({
                spacing: { before: 160, after: 60 },
                children: [new TextRun({ text: sec.sectionName, bold: true, size: 22, color: GREEN })]
            })
        );
        children.push(makeKeyValueTable(sec.rows));
    }

    // Photos, Signatures, Videos/Documents
    const photos = files.filter(f => f.file_type === "photo");
    const signatures = files.filter(f => f.file_type === "signature");
    const others = files.filter(f => f.file_type === "video" || f.file_type === "document");

    children.push(heading("Uploaded Photographs & Location Evidence"));
    if (!photos.length) {
        children.push(new Paragraph({ text: "No photographs uploaded." }));
    } else {
        const uploadDir = path.resolve(__dirname, "..", "uploads");
        for (const photo of photos) {
            const metaLines = buildFileMetaLines(photo);
            metaLines.forEach(line => {
                children.push(
                    new Paragraph({
                        spacing: { before: 40, after: 20 },
                        children: [new TextRun({ text: line, size: 19 })]
                    })
                );
            });

            const diskPath = path.resolve(uploadDir, photo.stored_name);
            const imgType = getDocxImageType(photo.mime_type, photo.stored_name);
            if (diskPath.startsWith(uploadDir + path.sep) && fs.existsSync(diskPath) && imgType) {
                try {
                    const buf = fs.readFileSync(diskPath);
                    const dims = getScaledDimensions(buf, imgType, 380, 260);
                    children.push(
                        new Paragraph({
                            spacing: { before: 60, after: 140 },
                            children: [
                                new ImageRun({
                                    data: buf,
                                    type: imgType,
                                    transformation: dims
                                })
                            ]
                        })
                    );
                } catch {
                    children.push(new Paragraph({ text: "[Image could not be embedded; stored on server]" }));
                }
            } else {
                children.push(new Paragraph({ text: `[Image reference: ${photo.original_name}]` }));
            }
        }
    }

    children.push(heading("Customer Signature(s)"));
    if (!signatures.length) {
        children.push(new Paragraph({ text: "No signature file recorded." }));
    } else {
        const uploadDir = path.resolve(__dirname, "..", "uploads");
        for (const sig of signatures) {
            const diskPath = path.resolve(uploadDir, sig.stored_name);
            const imgType = getDocxImageType(sig.mime_type, sig.stored_name);
            children.push(new Paragraph({ text: `${sig.description || sig.field_key || "Customer Signature"} — Captured ${fmtDate(sig.captured_at || sig.uploaded_at)}` }));
            if (diskPath.startsWith(uploadDir + path.sep) && fs.existsSync(diskPath) && imgType) {
                try {
                    const buf = fs.readFileSync(diskPath);
                    const dims = getScaledDimensions(buf, imgType, 260, 95);
                    children.push(
                        new Paragraph({
                            spacing: { before: 40, after: 120 },
                            children: [
                                new ImageRun({
                                    data: buf,
                                    type: imgType,
                                    transformation: dims
                                })
                            ]
                        })
                    );
                } catch {
                    children.push(new Paragraph({ text: `[Signature file: ${sig.original_name}]` }));
                }
            }
        }
    }

    children.push(heading("Videos & Supporting Documents"));
    if (!others.length) {
        children.push(new Paragraph({ text: "No videos or PDF documents uploaded." }));
    } else {
        children.push(
            new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: [
                    new TableRow({
                        children: [
                            makeCell("File Name", { bold: true, shaded: true, widthPct: 30 }),
                            makeCell("Type", { bold: true, shaded: true, widthPct: 15 }),
                            makeCell("Field / Section", { bold: true, shaded: true, widthPct: 25 }),
                            makeCell("Location / Captured", { bold: true, shaded: true, widthPct: 30 })
                        ]
                    }),
                    ...others.map(f =>
                        new TableRow({
                            children: [
                                makeCell(f.original_name),
                                makeCell(`${f.file_type} (${Math.round((f.file_size || 0) / 1024)} KB)`),
                                makeCell(f.description || f.field_key || "—"),
                                makeCell(
                                    f.location_name
                                        ? `${f.location_name} (${fmtDate(f.captured_at || f.uploaded_at)})`
                                        : `${formatOriginLabel(f)} (${fmtDate(f.captured_at || f.uploaded_at)})`
                                )
                            ]
                        })
                    )
                ]
            })
        );
    }

    return children;
}

function buildDocxDocument(title, subtitle, bodyChildren) {
    return new Document({
        sections: [
            {
                headers: {
                    default: new Header({
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.RIGHT,
                                children: [
                                    new TextRun({
                                        text: "Soledify FieldOps — Site Visit Management Report",
                                        color: "64748B",
                                        size: 18
                                    })
                                ]
                            })
                        ]
                    })
                },
                footers: {
                    default: new Footer({
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [
                                    new TextRun({ text: "Soledify Solar FieldOps  |  Page ", size: 18, color: "64748B" }),
                                    new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "64748B" })
                                ]
                            })
                        ]
                    })
                },
                children: [
                    new Paragraph({
                        heading: HeadingLevel.HEADING_1,
                        spacing: { after: 60 },
                        children: [new TextRun({ text: title, bold: true, color: GREEN, size: 34 })]
                    }),
                    new Paragraph({
                        spacing: { after: 200 },
                        children: [new TextRun({ text: subtitle, color: "475569", size: 22 })]
                    }),
                    ...bodyChildren
                ]
            }
        ]
    });
}

async function fetchVisitReportBundle(visitId, reqUser) {
    const [visits] = await pool.execute(
        `SELECT
            v.*,
            s.site_code, s.project_name, s.site_address, s.city, s.state, s.system_capacity_kw,
            c.customer_code, c.full_name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, c.address AS customer_address,
            tech.full_name AS technician_name,
            rev.full_name AS reviewer_name
         FROM visits v
         INNER JOIN sites s ON v.site_id = s.site_id
         INNER JOIN customers c ON s.customer_id = c.customer_id
         INNER JOIN users tech ON v.technician_id = tech.user_id
         LEFT JOIN users rev ON v.reviewer_id = rev.user_id
         WHERE v.visit_id = ?`,
        [visitId]
    );

    if (visits.length === 0) {
        return { errorStatus: 404, message: "Visit not found" };
    }
    const visit = visits[0];

    if (reqUser && reqUser.role === "technician" && visit.technician_id !== reqUser.user_id) {
        return { errorStatus: 403, message: "Technicians can only generate reports for their own assigned visits" };
    }

    const [answers] = await pool.execute(
        "SELECT * FROM survey_answers WHERE visit_id = ? ORDER BY answer_id ASC",
        [visitId]
    );
    const [files] = await pool.execute(
        "SELECT * FROM visit_files WHERE visit_id = ? ORDER BY file_id ASC",
        [visitId]
    );
    const [evalHistory] = await pool.execute(
        "SELECT event_id, event_type, evaluation_status, adapter_mode, evaluator_ref, evaluation_comments, rejection_reason, external_quotation_ref, external_quotation_url, error_message, event_at FROM evaluation_events WHERE visit_id = ? ORDER BY event_at ASC, event_id ASC",
        [visitId]
    );

    return { visit, answers, files, evalHistory };
}

async function saveReportFileTransactional({ visitId, siteId, generatedBy, reportType, format, codePrefix, buffer }) {
    if (!siteId || (!visitId && reportType !== "consolidated")) {
        throw new Error("Report persistence requires valid site_id and visit_id");
    }

    const connection = await pool.getConnection();
    let diskPath = null;
    try {
        await connection.beginTransaction();

        const versionQuery = visitId
            ? "SELECT COALESCE(MAX(version), 0) + 1 AS nextVer FROM reports WHERE visit_id = ? AND report_type = ? AND report_format = ? FOR UPDATE"
            : "SELECT COALESCE(MAX(version), 0) + 1 AS nextVer FROM reports WHERE site_id = ? AND report_type = 'consolidated' AND report_format = ? FOR UPDATE";
        const versionParams = visitId ? [visitId, reportType, format] : [siteId, format];

        const [[{ nextVer }]] = await connection.execute(versionQuery, versionParams);

        const safeCode = String(codePrefix).replace(/[^A-Za-z0-9_-]/g, "_");
        const suffix = visitId ? reportType : "consolidated";
        const fileName = `${safeCode}_${suffix}_v${nextVer}.${format}`;
        const diskName = `${crypto.randomUUID()}_${fileName}`;
        diskPath = path.join(reportsDir, diskName);
        const relPath = path.posix.join("generated_reports", diskName);

        fs.writeFileSync(diskPath, buffer);

        const [ins] = await connection.execute(
            `INSERT INTO reports (visit_id, site_id, generated_by, report_type, report_format, file_name, file_path, version)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [visitId || null, siteId, generatedBy, reportType, format, fileName, relPath, nextVer]
        );

        await connection.commit();
        return {
            report_id: ins.insertId,
            visit_id: visitId || null,
            site_id: siteId,
            report_type: reportType,
            report_format: format,
            file_name: fileName,
            file_path: relPath,
            version: nextVer,
            buffer
        };
    } catch (err) {
        await connection.rollback();
        if (diskPath && fs.existsSync(diskPath)) {
            try { fs.unlinkSync(diskPath); } catch {}
        }
        throw err;
    } finally {
        connection.release();
    }
}

async function persistVisitReport(visitId, generatedBy, format, visit, answers, files, evalHistory) {
    let buffer;
    if (format === "pdf") {
        buffer = await buildVisitPdfBuffer(visit, answers, files, evalHistory);
    } else {
        const bodyChildren = buildVisitSectionChildren(visit, answers, files, evalHistory, { includeSiteHeader: true });
        const doc = buildDocxDocument(
            `Soledify ${VISIT_TYPE_LABELS[visit.visit_type] || "Site Visit"} Report`,
            `${visit.visit_code || "VIS-" + visit.visit_id} • Attempt #${visit.attempt_number || 1} • ${visit.project_name || "Solar Site"} • Generated ${fmtDate(new Date())}`,
            bodyChildren
        );
        buffer = await Packer.toBuffer(doc);
    }

    return await saveReportFileTransactional({
        visitId,
        siteId: visit.site_id,
        generatedBy,
        reportType: visit.visit_type,
        format,
        codePrefix: visit.visit_code || `VIS-${visitId}`,
        buffer
    });
}

async function ensureVisitReportsExist(visitId, userId, requestedReportIds = {}) {
    const bundle = await fetchVisitReportBundle(visitId, null);
    if (bundle.errorStatus) {
        throw new Error(bundle.message);
    }
    const { visit, answers, files, evalHistory } = bundle;

    const resolveOrCreate = async format => {
        const requestedId = requestedReportIds[format] ? Number(requestedReportIds[format]) : null;
        if (requestedId) {
            const [rows] = await pool.execute(
                "SELECT * FROM reports WHERE report_id = ? AND visit_id = ? AND report_format = ? LIMIT 1",
                [requestedId, visitId, format]
            );
            if (rows.length > 0) return rows[0];
        }
        const [latest] = await pool.execute(
            "SELECT * FROM reports WHERE visit_id = ? AND report_type = ? AND report_format = ? ORDER BY version DESC, report_id DESC LIMIT 1",
            [visitId, visit.visit_type, format]
        );
        if (latest.length > 0 && fs.existsSync(path.join(__dirname, "..", latest[0].file_path))) {
            return latest[0];
        }
        const created = await persistVisitReport(visitId, userId, format, visit, answers, files, evalHistory);
        return {
            report_id: created.report_id,
            visit_id: visitId,
            report_type: created.report_type,
            report_format: created.report_format,
            file_name: created.file_name,
            file_path: created.file_path,
            version: created.version
        };
    };

    const docx = await resolveOrCreate("docx");
    const pdf = await resolveOrCreate("pdf");
    return { docx, pdf };
}

function createVisitReportHandler(format) {
    return async function handleVisitReport(req, res) {
        const visitId = Number(req.params.id);
        if (!Number.isSafeInteger(visitId) || visitId <= 0) {
            return res.status(400).json({ success: false, message: "Invalid visit ID" });
        }

        try {
            const bundle = await fetchVisitReportBundle(visitId, req.user);
            if (bundle.errorStatus) {
                return res.status(bundle.errorStatus).json({ success: false, message: bundle.message });
            }

            const result = await persistVisitReport(
                visitId,
                req.user.user_id,
                format,
                bundle.visit,
                bundle.answers,
                bundle.files,
                bundle.evalHistory
            );

            res.setHeader(
                "Content-Type",
                format === "pdf"
                    ? "application/pdf"
                    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            );
            res.setHeader("Content-Disposition", `attachment; filename="${result.file_name}"`);
            return res.send(result.buffer);
        } catch (error) {
            return handleDatabaseError(res, error, `Unable to generate visit ${format.toUpperCase()} report`);
        }
    };
}

function createSiteConsolidatedHandler(format) {
    return async function handleSiteReport(req, res) {
        const siteId = Number(req.params.siteId);
        if (!Number.isSafeInteger(siteId) || siteId <= 0) {
            return res.status(400).json({ success: false, message: "Invalid site ID" });
        }

        try {
            const [sites] = await pool.execute(
                `SELECT s.*, c.customer_code, c.full_name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, c.address AS customer_address
                 FROM sites s
                 INNER JOIN customers c ON s.customer_id = c.customer_id
                 WHERE s.site_id = ?`,
                [siteId]
            );
            if (sites.length === 0) {
                return res.status(404).json({ success: false, message: "Site not found" });
            }
            const site = sites[0];

            const [visits] = await pool.execute(
                `SELECT v.*,
                    s.site_code, s.project_name, s.site_address, s.city, s.state, s.system_capacity_kw,
                    c.customer_code, c.full_name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, c.address AS customer_address,
                    tech.full_name AS technician_name,
                    rev.full_name AS reviewer_name
                 FROM visits v
                 INNER JOIN sites s ON v.site_id = s.site_id
                 INNER JOIN customers c ON s.customer_id = c.customer_id
                 INNER JOIN users tech ON v.technician_id = tech.user_id
                 LEFT JOIN users rev ON v.reviewer_id = rev.user_id
                 WHERE v.site_id = ?
                 ORDER BY COALESCE(v.scheduled_date, v.created_at) ASC, v.visit_id ASC`,
                [siteId]
            );

            if (req.user.role === "technician" && !visits.some(v => v.technician_id === req.user.user_id)) {
                return res.status(403).json({
                    success: false,
                    code: "FORBIDDEN",
                    message: "Technicians can only generate reports for sites with their assigned visits"
                });
            }

            const visitsWithDetails = [];
            for (const v of visits) {
                const [answers] = await pool.execute("SELECT * FROM survey_answers WHERE visit_id = ? ORDER BY answer_id ASC", [v.visit_id]);
                const [files] = await pool.execute("SELECT * FROM visit_files WHERE visit_id = ? ORDER BY file_id ASC", [v.visit_id]);
                const [evalHistory] = await pool.execute(
                    "SELECT event_id, event_type, evaluation_status, adapter_mode, evaluator_ref, evaluation_comments, rejection_reason, external_quotation_ref, external_quotation_url, error_message, event_at FROM evaluation_events WHERE visit_id = ? ORDER BY event_at ASC, event_id ASC",
                    [v.visit_id]
                );
                visitsWithDetails.push({ ...v, answers, files, evalHistory });
            }

            let buffer;
            if (format === "pdf") {
                buffer = await buildConsolidatedPdfBuffer(site, visitsWithDetails);
            } else {
                const children = [];
                children.push(heading("Site & Customer Overview"));
                children.push(
                    makeKeyValueTable([
                        ["Site Code / Project Name", `${site.site_code || "SITE-" + site.site_id} — ${site.project_name || "—"}`],
                        ["Site Address", `${site.site_address || "—"}${site.city ? ", " + site.city : ""}${site.state ? ", " + site.state : ""}`],
                        ["System Capacity", site.system_capacity_kw ? `${site.system_capacity_kw} kWp` : "—"],
                        ["Customer Code / Name", `${site.customer_code || "—"} — ${site.customer_name || "—"}`],
                        ["Customer Phone / Email", `${site.customer_phone || "—"} / ${site.customer_email || "—"}`],
                        ["Customer Address", site.customer_address || "—"],
                        ["Total Visits / Attempts Recorded", String(visitsWithDetails.length)]
                    ])
                );

                children.push(heading("Consolidated Visit History Summary"));
                if (!visitsWithDetails.length) {
                    children.push(new Paragraph({ text: "No visits have been recorded for this site yet." }));
                } else {
                    children.push(
                        new Table({
                            width: { size: 100, type: WidthType.PERCENTAGE },
                            rows: [
                                new TableRow({
                                    children: [
                                        makeCell("Visit Code", { bold: true, shaded: true, widthPct: 16 }),
                                        makeCell("Type", { bold: true, shaded: true, widthPct: 22 }),
                                        makeCell("Attempt", { bold: true, shaded: true, widthPct: 10 }),
                                        makeCell("Internal Status", { bold: true, shaded: true, widthPct: 16 }),
                                        makeCell("Eval Status", { bold: true, shaded: true, widthPct: 16 }),
                                        makeCell("Technician", { bold: true, shaded: true, widthPct: 20 })
                                    ]
                                }),
                                ...visitsWithDetails.map(v =>
                                    new TableRow({
                                        children: [
                                            makeCell(v.visit_code || `VIS-${v.visit_id}`),
                                            makeCell(VISIT_TYPE_LABELS[v.visit_type] || v.visit_type),
                                            makeCell(v.visit_type === "pre_installation" ? `#${v.attempt_number || 1}` : "—"),
                                            makeCell(v.status),
                                            makeCell(v.visit_type === "pre_installation" ? (v.evaluation_status || "Not Sent") : "N/A"),
                                            makeCell(v.technician_name || "—")
                                        ]
                                    })
                                )
                            ]
                        })
                    );

                    for (const v of visitsWithDetails) {
                        children.push(new Paragraph({ children: [new PageBreak()] }));
                        children.push(
                            heading(`${v.visit_code || "VIS-" + v.visit_id}: ${VISIT_TYPE_LABELS[v.visit_type] || v.visit_type} (Attempt #${v.attempt_number || 1})`, HeadingLevel.HEADING_1)
                        );
                        children.push(...buildVisitSectionChildren(v, v.answers, v.files, v.evalHistory, { includeSiteHeader: false }));
                    }
                }

                const doc = buildDocxDocument(
                    `Consolidated Site Report — ${site.project_name || site.site_code || "Site " + siteId}`,
                    `${site.site_code || "SITE-" + siteId} • ${site.customer_name} • Generated ${fmtDate(new Date())}`,
                    children
                );
                buffer = await Packer.toBuffer(doc);
            }

            const saved = await saveReportFileTransactional({
                visitId: null,
                siteId,
                generatedBy: req.user.user_id,
                reportType: "consolidated",
                format,
                codePrefix: site.site_code || `SITE-${siteId}`,
                buffer
            });

            res.setHeader(
                "Content-Type",
                format === "pdf"
                    ? "application/pdf"
                    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            );
            res.setHeader("Content-Disposition", `attachment; filename="${saved.file_name}"`);
            return res.send(saved.buffer);
        } catch (error) {
            return handleDatabaseError(res, error, `Unable to generate consolidated site ${format.toUpperCase()} report`);
        }
    };
}

async function listReports(req, res) {
    const { visit_id, site_id, report_format } = req.query;
    try {
        let sql = `
            SELECT r.*, u.full_name AS generated_by_name
            FROM reports r
            LEFT JOIN users u ON r.generated_by = u.user_id
            LEFT JOIN visits v ON r.visit_id = v.visit_id
            WHERE 1 = 1
        `;
        const params = [];
        if (req.user.role === "technician") {
            sql += " AND (v.technician_id = ? OR EXISTS (SELECT 1 FROM visits vs WHERE vs.site_id = r.site_id AND vs.technician_id = ?))";
            params.push(req.user.user_id, req.user.user_id);
        }
        if (visit_id) {
            sql += " AND r.visit_id = ?";
            params.push(Number(visit_id));
        }
        if (site_id) {
            sql += " AND r.site_id = ?";
            params.push(Number(site_id));
        }
        if (report_format && ["docx", "pdf"].includes(report_format)) {
            sql += " AND r.report_format = ?";
            params.push(report_format);
        }
        sql += " ORDER BY r.generated_at DESC, r.report_id DESC LIMIT 100";
        const [rows] = await pool.execute(sql, params);
        return res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to list reports");
    }
}

async function downloadSavedReportById(req, res) {
    const reportId = Number(req.params.reportId);
    if (!Number.isSafeInteger(reportId) || reportId <= 0) {
        return res.status(400).json({ success: false, message: "Invalid report ID" });
    }

    try {
        const [rows] = await pool.execute(
            `SELECT r.*, v.technician_id
             FROM reports r
             LEFT JOIN visits v ON r.visit_id = v.visit_id
             WHERE r.report_id = ?`,
            [reportId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Report not found" });
        }
        const rep = rows[0];
        if (req.user.role === "technician") {
            if (rep.visit_id && rep.technician_id !== req.user.user_id) {
                return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Access denied" });
            }
            if (!rep.visit_id && rep.site_id) {
                const [sv] = await pool.execute(
                    "SELECT 1 FROM visits WHERE site_id = ? AND technician_id = ? LIMIT 1",
                    [rep.site_id, req.user.user_id]
                );
                if (sv.length === 0) {
                    return res.status(403).json({ success: false, code: "FORBIDDEN", message: "Access denied" });
                }
            }
        }

        const baseDir = path.resolve(reportsDir);
        const fullPath = path.resolve(__dirname, "..", rep.file_path);
        if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
            return res.status(404).json({ success: false, message: "Report file missing from storage" });
        }

        res.setHeader(
            "Content-Type",
            rep.report_format === "pdf"
                ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        );
        res.setHeader("Content-Disposition", `attachment; filename="${rep.file_name}"`);
        return res.sendFile(fullPath);
    } catch (error) {
        return handleDatabaseError(res, error, "Unable to download report");
    }
}

module.exports = {
    generateVisitReportDocx: createVisitReportHandler("docx"),
    generateVisitReportPdf: createVisitReportHandler("pdf"),
    generateSiteConsolidatedReportDocx: createSiteConsolidatedHandler("docx"),
    generateSiteConsolidatedReportPdf: createSiteConsolidatedHandler("pdf"),
    listReports,
    downloadSavedReportById,
    ensureVisitReportsExist,
    fetchVisitReportBundle
};
