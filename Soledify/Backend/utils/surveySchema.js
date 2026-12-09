// Canonical survey section & question definitions matching Frontend SV.pre, SV.post, SV.om
const SURVEY_SCHEMA = {
    pre_installation: [
        {
            section: "Visit and customer",
            items: [
                { key: "visit_0", label: "Visit ID and scheduled date" },
                { key: "visit_1", label: "Technician name" },
                { key: "cust_0", label: "Customer name" },
                { key: "cust_1", label: "Contact number" },
                { key: "addr_0", label: "Site address" },
                { key: "gps_0", label: "GPS location (captured at check-in)" },
                { key: "siteType_0", label: "Site type" }
            ]
        },
        {
            section: "Roof",
            items: [
                { key: "roofType_0", label: "Roof type" },
                { key: "roofAngle_0", label: "Roof angle (degrees)" },
                { key: "space_0", label: "Available space for panels (m²)" },
                { key: "roofCond_0", label: "Roof assessment: condition" },
                { key: "roofCond_1", label: "Roof condition remarks", optional: true },
                { key: "facing_0", label: "Roof direction (facing)" },
                { key: "dims_0", label: "Roof dimensions (Length × width m)" },
                { key: "dims_1", label: "Roof sketch attachment", mediaKey: "dims_1" },
                { key: "shade_0", label: "Shading sources" },
                { key: "shade_1", label: "Shading photo", mediaKey: "shade_1", optional: true },
                { key: "access_0", label: "Roof access" }
            ]
        },
        {
            section: "Electrical",
            items: [
                { key: "supply_0", label: "Supply type and voltage" },
                { key: "load_0", label: "Sanctioned load / contract demand" },
                { key: "load_1", label: "Load unit" },
                { key: "meter_0", label: "Meter and main panel photo", mediaKey: "meter_0" },
                { key: "meter_1", label: "Meter and main panel location and condition" },
                { key: "bills_0", label: "Electrical bills (last 12 months)", mediaKey: "bills_0" },
                { key: "consume_0", label: "Average monthly consumption (kWh)" },
                { key: "earthing_0", label: "Existing earthing condition" },
                { key: "earthing_1", label: "Existing earthing photo", mediaKey: "earthing_1" }
            ]
        },
        {
            section: "Plant layout",
            items: [
                { key: "invLoc_0", label: "Proposed inverter location photo", mediaKey: "invLoc_0" },
                { key: "invLoc_1", label: "Proposed inverter location notes" },
                { key: "cable_0", label: "Proposed cable route and injection point sketch", mediaKey: "cable_0" }
            ]
        },
        {
            section: "Photos and videos",
            items: [
                { key: "photos_0.0", label: "Site photo: Front", mediaKey: "photos_0.0" },
                { key: "photos_0.1", label: "Site photo: Roof", mediaKey: "photos_0.1" },
                { key: "photos_0.2", label: "Site photo: Shade", mediaKey: "photos_0.2" },
                { key: "photos_0.3", label: "Site photo: Meter", mediaKey: "photos_0.3" },
                { key: "photos_0.4", label: "Site photo: Panel", mediaKey: "photos_0.4" },
                { key: "photos_0.5", label: "Site photo: Earthing", mediaKey: "photos_0.5" },
                { key: "videos_0", label: "Site videos (walkthrough)", mediaKey: "videos_0", optional: true }
            ]
        },
        {
            section: "Sign-off",
            items: [
                { key: "custReq_0", label: "Customer requirements" },
                { key: "custReq_1", label: "Customer signature", mediaKey: "custReq_1" },
                { key: "status_0", label: "Survey report status" },
                { key: "status_1", label: "Hand off findings to the quotation team?" }
            ]
        }
    ],
    post_installation: [
        {
            section: "Installation",
            items: [
                { key: "visit_0", label: "Visit ID and date" },
                { key: "visit_1", label: "Technician name" },
                { key: "plant_0", label: "Plant ID, customer and site" },
                { key: "gps_0", label: "GPS location (captured at check-in)" },
                { key: "instDate_0", label: "Installation completion date" },
                { key: "kwp_0", label: "Installed capacity (kWp)" },
                { key: "equip_0", label: "Panel make, model, serial" },
                { key: "equip_1", label: "Inverter make, model, serial" },
                { key: "layout_0", label: "Panels installed count" },
                { key: "layout_1", label: "Layout matches approved pre-survey?" }
            ]
        },
        {
            section: "Array and roof",
            items: [
                { key: "arrayArea_0", label: "Area covered by solar array (m²)" },
                { key: "spaceLeft_0", label: "Space available (remaining / expansion m²)" },
                { key: "spaceLeft_1", label: "Remaining space photo", mediaKey: "spaceLeft_1" },
                { key: "roofAfter_0", label: "Roof assessment after installation" },
                { key: "roofAfter_1", label: "Roof assessment photo", mediaKey: "roofAfter_1" },
                { key: "angle_0", label: "Panel angle as installed (degrees)" },
                { key: "panelCond_0", label: "Panel physical condition" },
                { key: "panelCond_1", label: "Panel condition photo", mediaKey: "panelCond_1" }
            ]
        },
        {
            section: "Electrical",
            items: [
                { key: "room_0", label: "Electrical space / room condition" },
                { key: "room_1", label: "Electrical room photo", mediaKey: "room_1" },
                { key: "wiring_0", label: "DC / AC wiring, cable route and junction box" },
                { key: "wiring_1", label: "Wiring photo", mediaKey: "wiring_1" },
                { key: "meterConn_0", label: "Meter and main panel connection photo", mediaKey: "meterConn_0" },
                { key: "meterConn_1", label: "Meter and main panel connection notes" },
                { key: "invInst_0", label: "Inverter installation photo", mediaKey: "invInst_0" },
                { key: "invInst_1", label: "Inverter installation notes" },
                { key: "inject_0", label: "Injection point details" },
                { key: "inject_1", label: "Injection point photo", mediaKey: "inject_1" },
                { key: "earthLoc_0", label: "Earthing location photo", mediaKey: "earthLoc_0" },
                { key: "earthLoc_1", label: "Earthing location notes" },
                { key: "earthR_0", label: "Earthing resistance reading (Ω)" }
            ]
        },
        {
            section: "Protection and commissioning",
            items: [
                { key: "prot_0.0", label: "Protection device: MCB" },
                { key: "prot_0.1", label: "Protection device: SPD" },
                { key: "prot_0.2", label: "Protection device: Fuse" },
                { key: "prot_0.3", label: "Protection device: Lightning arrester" },
                { key: "comm_0", label: "Commissioning: DC voltage (V)" },
                { key: "comm_1", label: "Commissioning: AC voltage (V)" },
                { key: "comm_2", label: "Commissioning: DC current (A)" },
                { key: "comm_3", label: "Commissioning: AC current (A)" },
                { key: "comm_4", label: "Commissioning: Initial generation (kWh)" },
                { key: "sched_0", label: "Maintenance frequency" },
                { key: "sched_1", label: "First maintenance due date" },
                { key: "reqMet_0", label: "Customer requirements met?" },
                { key: "reqMet_1", label: "Customer requirements remarks", optional: true }
            ]
        },
        {
            section: "Photos and videos",
            items: [
                { key: "photos_0.0", label: "As-built photo: Array", mediaKey: "photos_0.0" },
                { key: "photos_0.1", label: "As-built photo: Inverter", mediaKey: "photos_0.1" },
                { key: "photos_0.2", label: "As-built photo: Meter", mediaKey: "photos_0.2" },
                { key: "photos_0.3", label: "As-built photo: Earthing", mediaKey: "photos_0.3" },
                { key: "photos_0.4", label: "As-built photo: Injection point", mediaKey: "photos_0.4" },
                { key: "videos_0", label: "Videos (plant walkthrough)", mediaKey: "videos_0" }
            ]
        },
        {
            section: "Handover",
            items: [
                { key: "handoff_0", label: "Post-survey report status" },
                { key: "handoff_1", label: "Customer signature", mediaKey: "handoff_1" }
            ]
        }
    ],
    maintenance: [
        {
            section: "Visit",
            items: [
                { key: "visit_0", label: "Visit ID and date" },
                { key: "visit_1", label: "O&M technician / team" },
                { key: "plant_0", label: "Plant ID, customer and site" },
                { key: "vtype_0", label: "Visit type" },
                { key: "yearly_0", label: "Yearly re-check visit?", optional: true },
                { key: "sched_0", label: "Planned maintenance date" },
                { key: "sched_1", label: "Maintenance frequency" },
                { key: "nextDue_0", label: "Next maintenance due date" },
                { key: "checkio_0.in", label: "Check-in time and GPS location" },
                { key: "checkio_0.out", label: "Check-out time and GPS location" },
                { key: "cleanCnt_0", label: "Cleaning checks completed this year" }
            ]
        },
        {
            section: "Cleaning",
            items: [
                { key: "method_0", label: "Cleaning method" },
                { key: "qty_0", label: "Panels / area cleaned quantity" },
                { key: "qty_1", label: "Cleaned unit" },
                { key: "surface_0", label: "Panel surface condition" },
                { key: "surface_1", label: "Surface condition remarks", optional: true },
                { key: "before_0", label: "Before cleaning photos / videos", mediaKey: "before_0" },
                { key: "after_0", label: "After cleaning photos / videos", mediaKey: "after_0" }
            ]
        },
        {
            section: "Inspection",
            items: [
                { key: "damage_0", label: "Visible damage (cracks, broken glass, frame)?" },
                { key: "damage_1", label: "Visible damage photo", mediaKey: "damage_1", optional: true },
                { key: "mount_0", label: "Mounting structure and clamps condition" },
                { key: "mount_1", label: "Mounting structure remarks", optional: true },
                { key: "cable_0", label: "Cable and connector condition" },
                { key: "cable_1", label: "Cable and connector remarks", optional: true },
                { key: "inverter_0", label: "Inverter status" },
                { key: "inverter_1", label: "Inverter error code (if any)", optional: true },
                { key: "gen_0", label: "Generation reading on the day (kWh)" },
                { key: "prot_0.0", label: "Earthing & protection: MCB" },
                { key: "prot_0.1", label: "Earthing & protection: SPD" },
                { key: "prot_0.2", label: "Earthing & protection: Fuse" }
            ]
        },
        {
            section: "Yearly re-check",
            conditionKey: "yearly_0",
            conditionValue: "Yes",
            items: [
                { key: "yRecheck_0", label: "Yearly re-check area (m²)" },
                { key: "yRecheck_1", label: "Yearly re-check photo", mediaKey: "yRecheck_1" },
                { key: "yVideo_0", label: "Yearly videos of the plant", mediaKey: "yVideo_0" }
            ]
        },
        {
            section: "Work performed",
            items: [
                { key: "issues_0", label: "Issues found and parts replaced" },
                { key: "issues_1", label: "Issues / parts photo", mediaKey: "issues_1", optional: true },
                { key: "action_0", label: "Corrective action taken" },
                { key: "action_1", label: "Follow-up visit needed?" }
            ]
        },
        {
            section: "Sign-off and reports",
            items: [
                { key: "feedback_0", label: "Customer feedback" },
                { key: "feedback_1", label: "Customer signature", mediaKey: "feedback_1" },
                { key: "report_0", label: "Maintenance report status" },
                { key: "report_1", label: "Maintenance report date" },
                { key: "recip_0", label: "Reporting schedule and recipient" }
            ]
        }
    ]
};

function formatAnswerValue(ans) {
    if (!ans) return null;
    let val = ans.answer_value ?? "";
    if (ans.answer_type === "json") {
        try {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) val = parsed.join(", ");
            else if (parsed && typeof parsed === "object") {
                val = parsed.display || parsed.location_name || JSON.stringify(parsed);
            }
        } catch { /* keep raw */ }
    }
    return String(val);
}

function buildOrderedSectionsForVisit(visitType, answers, files) {
    const answerMap = new Map((answers || []).map(a => [a.question_key, a]));
    const filesByField = new Map();
    for (const f of files || []) {
        const fk = f.field_key || "__unmapped__";
        if (!filesByField.has(fk)) filesByField.set(fk, []);
        filesByField.get(fk).push(f);
    }

    const usedAnswerKeys = new Set();
    const sections = [];
    const defs = SURVEY_SCHEMA[visitType] || [];

    for (const secDef of defs) {
        if (secDef.conditionKey) {
            const condAns = answerMap.get(secDef.conditionKey);
            if (!condAns || condAns.answer_value !== secDef.conditionValue) {
                continue;
            }
        }

        const rows = [];
        for (const item of secDef.items) {
            if (item.mediaKey) {
                const matchedFiles = filesByField.get(item.mediaKey) || [];
                const ans = answerMap.get(item.key);
                if (ans) usedAnswerKeys.add(item.key);
                if (matchedFiles.length > 0) {
                    const summary = matchedFiles
                        .map(f => `${f.original_name}${f.location_name ? ` (${f.location_name})` : ""}`)
                        .join("; ");
                    rows.push([item.label, `${matchedFiles.length} file(s): ${summary}`]);
                } else if (ans && formatAnswerValue(ans)) {
                    rows.push([item.label, formatAnswerValue(ans)]);
                } else {
                    rows.push([item.label, item.optional ? "— (Optional, not provided)" : "— (Not provided)"]);
                }
            } else {
                const ans = answerMap.get(item.key);
                if (ans) {
                    usedAnswerKeys.add(item.key);
                    const formatted = formatAnswerValue(ans);
                    rows.push([item.label, formatted || "— (Not provided)"]);
                } else {
                    rows.push([item.label, item.optional ? "— (Optional, not provided)" : "— (Not provided)"]);
                }
            }
        }
        sections.push({ sectionName: secDef.section, rows });
    }

    // Preserve any legacy or custom survey_answers keys not in canonical schema
    const extraRows = [];
    for (const a of answers || []) {
        if (!usedAnswerKeys.has(a.question_key)) {
            extraRows.push([a.question_label || a.question_key, formatAnswerValue(a) || "—"]);
        }
    }
    if (extraRows.length > 0) {
        sections.push({ sectionName: "Additional Recorded Fields", rows: extraRows });
    }

    return sections;
}

module.exports = {
    SURVEY_SCHEMA,
    buildOrderedSectionsForVisit
};
