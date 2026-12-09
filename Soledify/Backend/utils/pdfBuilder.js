const path = require("path");
const fs = require("fs");
const PDFDocument = require("pdfkit");
const { buildOrderedSectionsForVisit } = require("./surveySchema");

const GREEN = "#0F4C3A";
const LIGHT_GREEN = "#E3F1EC";
const BORDER = "#CBD5E1";
const TEXT = "#0F172A";
const MUTED = "#64748B";

const VISIT_TYPE_LABELS = {
    pre_installation: "Pre-Installation Survey",
    post_installation: "Post-Installation Handover",
    maintenance: "O&M Maintenance Survey"
};

function sanitizePdfText(val) {
    return String(val ?? "—")
        .replace(/Ω/g, "Ohm")
        .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, " ");
}

function fmtDate(val) {
    if (!val) return "—";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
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

function ensureSpace(doc, neededHeight = 90) {
    const bottom = doc.page.height - doc.page.margins.bottom - 24;
    if (doc.y + neededHeight > bottom) {
        doc.addPage();
    }
}

function drawHeading(doc, text, size = 13) {
    ensureSpace(doc, 46);
    doc.moveDown(0.6);
    doc.fillColor(GREEN).font("Helvetica-Bold").fontSize(size).text(sanitizePdfText(text));
    const y = doc.y + 2;
    doc.moveTo(doc.page.margins.left, y)
        .lineTo(doc.page.width - doc.page.margins.right, y)
        .strokeColor(GREEN)
        .lineWidth(0.8)
        .stroke();
    doc.moveDown(0.4);
    doc.fillColor(TEXT).font("Helvetica").fontSize(9.5);
}

function drawKeyValueTable(doc, rows) {
    const left = doc.page.margins.left;
    const totalW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const col1W = Math.round(totalW * 0.36);
    const col2W = totalW - col1W;

    for (const [rawK, rawV] of rows) {
        const k = sanitizePdfText(rawK);
        const v = sanitizePdfText(rawV);
        doc.font("Helvetica-Bold").fontSize(9);
        const h1 = doc.heightOfString(k, { width: col1W - 12 });
        doc.font("Helvetica").fontSize(9);
        const h2 = doc.heightOfString(v, { width: col2W - 12 });
        const rowH = Math.max(h1, h2) + 10;

        ensureSpace(doc, rowH + 6);
        const y = doc.y;

        doc.rect(left, y, col1W, rowH).fillAndStroke(LIGHT_GREEN, BORDER);
        doc.rect(left + col1W, y, col2W, rowH).fillAndStroke("#FFFFFF", BORDER);

        doc.fillColor(TEXT).font("Helvetica-Bold").fontSize(9)
            .text(k, left + 6, y + 5, { width: col1W - 12 });
        doc.fillColor(TEXT).font("Helvetica").fontSize(9)
            .text(v, left + col1W + 6, y + 5, { width: col2W - 12 });

        doc.y = y + rowH;
    }
    doc.moveDown(0.3);
}

function drawGridTable(doc, headers, rows, colRatios) {
    const left = doc.page.margins.left;
    const totalW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const widths = colRatios.map(r => Math.round(totalW * r));

    const drawRow = (cells, isHeader = false) => {
        doc.font(isHeader ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
        const heights = cells.map((c, idx) => doc.heightOfString(sanitizePdfText(c), { width: widths[idx] - 10 }));
        const rowH = Math.max(...heights) + 10;
        ensureSpace(doc, rowH + 4);
        const y = doc.y;
        let x = left;
        cells.forEach((cell, idx) => {
            doc.rect(x, y, widths[idx], rowH).fillAndStroke(isHeader ? LIGHT_GREEN : "#FFFFFF", BORDER);
            doc.fillColor(TEXT).font(isHeader ? "Helvetica-Bold" : "Helvetica").fontSize(8.5)
                .text(sanitizePdfText(cell), x + 5, y + 5, { width: widths[idx] - 10 });
            x += widths[idx];
        });
        doc.y = y + rowH;
    };

    drawRow(headers, true);
    rows.forEach(r => drawRow(r, false));
    doc.moveDown(0.4);
}

function formatAccuracySuffix(accuracy) {
    if (accuracy === null || accuracy === undefined || accuracy === "") return "";
    const accVal = Number(accuracy);
    if (!Number.isFinite(accVal)) return "";
    return ` ±${accVal}m${accVal > 100 ? " (Approximate — low GPS accuracy)" : ""}`;
}

function appendVisitSectionPdf(doc, visit, answers, files, evalHistory, { includeSiteHeader = true } = {}) {
    const checkinLoc = visit.checkin_latitude !== null && visit.checkin_longitude !== null
        ? `${visit.checkin_location_name || "Address unavailable"} (${Number(visit.checkin_latitude).toFixed(5)}, ${Number(visit.checkin_longitude).toFixed(5)})${formatAccuracySuffix(visit.checkin_gps_accuracy)}`
        : "Not captured";

    drawHeading(doc, `Visit Details — ${visit.visit_code || "VIS-" + visit.visit_id}`);
    const visitRows = [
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
    ];
    drawKeyValueTable(doc, visitRows);

    if (includeSiteHeader) {
        drawHeading(doc, "Customer & Site Details");
        drawKeyValueTable(doc, [
            ["Customer Code / Name", `${visit.customer_code || "—"} — ${visit.customer_name || "—"}`],
            ["Customer Phone", visit.customer_phone || "—"],
            ["Customer Email", visit.customer_email || "—"],
            ["Site Code / Project", `${visit.site_code || "—"} — ${visit.project_name || "—"}`],
            ["Site Address", `${visit.site_address || "—"}${visit.city ? ", " + visit.city : ""}${visit.state ? ", " + visit.state : ""}`],
            ["System Capacity", visit.system_capacity_kw ? `${visit.system_capacity_kw} kWp` : "—"]
        ]);
    }

    drawHeading(doc, "Internal Review & Approval Details");
    drawKeyValueTable(doc, [
        ["Reviewer", visit.reviewer_name || "Pending review"],
        ["Reviewed At", fmtDate(visit.reviewed_at)],
        ["Reviewer Comments", visit.reviewer_comments || "—"]
    ]);

    if (visit.visit_type === "pre_installation") {
        drawHeading(doc, "External Evaluation (Team 2) Status");
        drawKeyValueTable(doc, [
            ["Evaluation Status", visit.evaluation_status || "Not Sent"],
            ["Sent For Evaluation At", fmtDate(visit.evaluation_sent_at)],
            ["Evaluated At", fmtDate(visit.evaluated_at)],
            ["Evaluator Reference", visit.evaluator_ref || "—"],
            ["Evaluation Comments", visit.evaluation_comments || "—"],
            ["Rejection Reason", visit.rejection_reason || "—"],
            ["External Quotation Ref", visit.external_quotation_ref || "—"],
            ["External Quotation Link", visit.external_quotation_url || "—"]
        ]);

        if (evalHistory && evalHistory.length > 0) {
            drawGridTable(
                doc,
                ["Timestamp", "Event", "Status", "Adapter", "Details"],
                evalHistory.map(ev => [
                    fmtDate(ev.event_at),
                    ev.event_type,
                    ev.evaluation_status,
                    ev.adapter_mode,
                    ev.rejection_reason || ev.evaluation_comments || ev.error_message || ev.external_quotation_ref || "—"
                ]),
                [0.2, 0.18, 0.14, 0.12, 0.36]
            );
        }
    }

    drawHeading(doc, "Survey Sections, Questions & Answers");
    const orderedSections = buildOrderedSectionsForVisit(visit.visit_type, answers, files);
    for (const sec of orderedSections) {
        ensureSpace(doc, 40);
        doc.fillColor(GREEN).font("Helvetica-Bold").fontSize(10.5).text(sanitizePdfText(sec.sectionName));
        doc.moveDown(0.2);
        drawKeyValueTable(doc, sec.rows);
    }

    const photos = files.filter(f => f.file_type === "photo");
    const signatures = files.filter(f => f.file_type === "signature");
    const others = files.filter(f => f.file_type === "video" || f.file_type === "document");
    const uploadDir = path.resolve(__dirname, "..", "uploads");

    drawHeading(doc, "Uploaded Photographs & Location Evidence");
    if (!photos.length) {
        doc.fillColor(MUTED).font("Helvetica").fontSize(9.5).text("No photographs uploaded.");
    } else {
        for (const photo of photos) {
            ensureSpace(doc, 160);
            const lines = [
                `File: ${photo.original_name} (${photo.file_type})`,
                `Survey Field: ${photo.description || photo.field_key || "General attachment"}`,
                `Source: ${photo.location_source || "unknown"} | Photo GPS Origin: ${formatOriginLabel(photo)}`,
                `Captured At: ${fmtDate(photo.captured_at)} | Uploaded At: ${fmtDate(photo.uploaded_at)}`,
                photo.latitude !== null && photo.longitude !== null
                    ? `Photo Capture GPS: ${photo.location_name || "Place name unavailable"} (${Number(photo.latitude).toFixed(5)}, ${Number(photo.longitude).toFixed(5)})${formatAccuracySuffix(photo.gps_accuracy)}`
                    : "Photo Capture GPS: Unavailable"
            ];
            if (photo.upload_latitude !== null && photo.upload_longitude !== null) {
                lines.push(`Upload-time Device GPS: ${photo.upload_location_name || "Place name unavailable"} (${Number(photo.upload_latitude).toFixed(5)}, ${Number(photo.upload_longitude).toFixed(5)})${formatAccuracySuffix(photo.upload_gps_accuracy)}`);
            }

            doc.fillColor(TEXT).font("Helvetica").fontSize(9);
            lines.forEach(l => doc.text(sanitizePdfText(l)));
            doc.moveDown(0.2);

            const diskPath = path.resolve(uploadDir, photo.stored_name);
            if (diskPath.startsWith(uploadDir + path.sep) && fs.existsSync(diskPath) &&
                ["image/png", "image/jpeg"].includes(photo.mime_type)) {
                try {
                    const buf = fs.readFileSync(diskPath);
                    ensureSpace(doc, 180);
                    doc.image(buf, { fit: [340, 170] });
                    doc.moveDown(0.5);
                } catch {
                    doc.fillColor(MUTED).text(`[Image preview unavailable in PDF; stored on server: ${photo.original_name}]`);
                    doc.moveDown(0.3);
                }
            } else {
                doc.fillColor(MUTED).text(`[Image reference: ${photo.original_name}]`);
                doc.moveDown(0.3);
            }
        }
    }

    drawHeading(doc, "Customer Signature(s)");
    if (!signatures.length) {
        doc.fillColor(MUTED).font("Helvetica").fontSize(9.5).text("No signature file recorded.");
    } else {
        for (const sig of signatures) {
            ensureSpace(doc, 110);
            doc.fillColor(TEXT).font("Helvetica").fontSize(9.5)
                .text(sanitizePdfText(`${sig.description || sig.field_key || "Customer Signature"} — Captured ${fmtDate(sig.captured_at || sig.uploaded_at)}`));
            const diskPath = path.resolve(uploadDir, sig.stored_name);
            if (diskPath.startsWith(uploadDir + path.sep) && fs.existsSync(diskPath) &&
                ["image/png", "image/jpeg"].includes(sig.mime_type)) {
                try {
                    const buf = fs.readFileSync(diskPath);
                    doc.image(buf, { fit: [240, 85] });
                    doc.moveDown(0.4);
                } catch {
                    doc.fillColor(MUTED).text(`[Signature reference: ${sig.original_name}]`);
                }
            }
        }
    }

    drawHeading(doc, "Videos & Supporting Documents");
    if (!others.length) {
        doc.fillColor(MUTED).font("Helvetica").fontSize(9.5).text("No videos or PDF documents uploaded.");
    } else {
        drawGridTable(
            doc,
            ["File Name", "Type & Size", "Field / Section", "Location / Timestamp"],
            others.map(f => [
                f.original_name,
                `${f.file_type} (${Math.round((f.file_size || 0) / 1024)} KB)`,
                f.description || f.field_key || "—",
                f.location_name
                    ? `${f.location_name} (${fmtDate(f.captured_at || f.uploaded_at)})`
                    : `${formatOriginLabel(f)} (${fmtDate(f.captured_at || f.uploaded_at)})`
            ]),
            [0.28, 0.17, 0.25, 0.30]
        );
    }
}

function finalizePdfBuffer(title, subtitle, drawFn) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: "A4",
            margin: 42,
            bufferPages: true
        });
        const chunks = [];
        doc.on("data", c => chunks.push(c));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        // Header banner
        doc.rect(doc.page.margins.left, doc.page.margins.top, doc.page.width - doc.page.margins.left - doc.page.margins.right, 52)
            .fill(GREEN);
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15)
            .text(sanitizePdfText(title), doc.page.margins.left + 12, doc.page.margins.top + 10);
        doc.fillColor("#D5E8DF").font("Helvetica").fontSize(9.5)
            .text(sanitizePdfText(subtitle), doc.page.margins.left + 12, doc.page.margins.top + 31);

        doc.y = doc.page.margins.top + 64;
        drawFn(doc);

        const range = doc.bufferedPageRange();
        for (let i = 0; i < range.count; i++) {
            doc.switchToPage(i);
            doc.fillColor(MUTED).font("Helvetica").fontSize(8)
                .text(
                    `Soledify FieldOps — Site Survey Report  |  Page ${i + 1} of ${range.count}`,
                    doc.page.margins.left,
                    doc.page.height - doc.page.margins.bottom - 12,
                    { align: "center", width: doc.page.width - doc.page.margins.left - doc.page.margins.right }
                );
        }

        doc.end();
    });
}

async function buildVisitPdfBuffer(visit, answers, files, evalHistory) {
    const title = `Soledify ${VISIT_TYPE_LABELS[visit.visit_type] || "Site Visit"} Report`;
    const subtitle = `${visit.visit_code || "VIS-" + visit.visit_id} • Attempt #${visit.attempt_number || 1} • ${visit.project_name || "Solar Site"} • Generated ${fmtDate(new Date())}`;
    return finalizePdfBuffer(title, subtitle, doc => {
        appendVisitSectionPdf(doc, visit, answers, files, evalHistory, { includeSiteHeader: true });
    });
}

async function buildConsolidatedPdfBuffer(site, visitsWithDetails) {
    const title = `Consolidated Site Report — ${site.project_name || site.site_code || "Site " + site.site_id}`;
    const subtitle = `${site.site_code || "SITE-" + site.site_id} • ${site.customer_name} • Generated ${fmtDate(new Date())}`;
    return finalizePdfBuffer(title, subtitle, doc => {
        drawHeading(doc, "Site & Customer Overview");
        drawKeyValueTable(doc, [
            ["Site Code / Project Name", `${site.site_code || "SITE-" + site.site_id} — ${site.project_name || "—"}`],
            ["Site Address", `${site.site_address || "—"}${site.city ? ", " + site.city : ""}${site.state ? ", " + site.state : ""}`],
            ["System Capacity", site.system_capacity_kw ? `${site.system_capacity_kw} kWp` : "—"],
            ["Customer Code / Name", `${site.customer_code || "—"} — ${site.customer_name || "—"}`],
            ["Customer Phone / Email", `${site.customer_phone || "—"} / ${site.customer_email || "—"}`],
            ["Customer Address", site.customer_address || "—"],
            ["Total Visits / Attempts Recorded", String(visitsWithDetails.length)]
        ]);

        drawHeading(doc, "Consolidated Visit History Summary");
        if (!visitsWithDetails.length) {
            doc.fillColor(MUTED).text("No visits have been recorded for this site yet.");
        } else {
            drawGridTable(
                doc,
                ["Visit Code", "Type", "Attempt", "Internal Status", "Eval Status", "Technician"],
                visitsWithDetails.map(v => [
                    v.visit_code || `VIS-${v.visit_id}`,
                    VISIT_TYPE_LABELS[v.visit_type] || v.visit_type,
                    v.visit_type === "pre_installation" ? `#${v.attempt_number || 1}` : "—",
                    v.status,
                    v.visit_type === "pre_installation" ? (v.evaluation_status || "Not Sent") : "N/A",
                    v.technician_name || "—"
                ]),
                [0.16, 0.24, 0.10, 0.16, 0.16, 0.18]
            );

            for (const v of visitsWithDetails) {
                doc.addPage();
                drawHeading(doc, `${v.visit_code || "VIS-" + v.visit_id}: ${VISIT_TYPE_LABELS[v.visit_type] || v.visit_type} (Attempt #${v.attempt_number || 1})`, 14);
                appendVisitSectionPdf(doc, v, v.answers, v.files, v.evalHistory, { includeSiteHeader: false });
            }
        }
    });
}

module.exports = {
    buildVisitPdfBuffer,
    buildConsolidatedPdfBuffer
};
