# Team 2 Integration Contract — Site Survey → Quotation Evaluation

> **Module Boundary:** Module 1 (**Site Survey**) owns customer/site registration, surveys, media/GPS evidence, internal Coordinator/Reviewer approval, DOCX/PDF reports, evaluation handoff, and survey attempt history. Module 2 (**Quotation Generation**, owned by Team 2) owns quotation evaluation, pricing, and quotation document generation.

---

## 1. Environment Configuration (`Soledify/Backend/.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `TEAM2_ADAPTER_MODE` | `mock` | `'mock'` uses the local test/mock adapter (for independent testing). `'http'` sends live HTTP POST requests to Team 2. |
| `TEAM2_BASE_URL` | *(unset)* | Team 2's evaluation intake endpoint URL (required when `TEAM2_ADAPTER_MODE=http`). |
| `TEAM2_API_KEY` | *(unset)* | Outbound Bearer token sent to Team 2 when `TEAM2_ADAPTER_MODE=http`. |
| `TEAM2_WEBHOOK_KEY` | *(unset)* | Shared key validated via `X-Team2-Api-Key` header on inbound callbacks to `POST /api/evaluations/visits/:id/result`. |
| `TEAM2_TIMEOUT_MS` | `8000` | Request timeout before retrying/failing safely. |
| `TEAM2_MAX_RETRIES` | `2` | Retries on transient network/`5xx` errors (`4xx` errors are not retried). |
| `PUBLIC_BASE_URL` | Request host | Base URL used to build `download_url` references in the handoff payload. |

---

## 2. Outbound Handoff Payload (Module 1 → Team 2)

Triggered via `POST /api/evaluations/visits/:id/send` **only after** a `pre_installation` visit has reached internal `status = 'Approved'` and has `evaluation_status = 'Not Sent'`.

- **Headers sent (in `http` mode):**
  - `Content-Type: application/json`
  - `X-Idempotency-Key: <handoff_id>` (prevents duplicate processing on retries)
  - `Authorization: Bearer <TEAM2_API_KEY>` (when configured)

- **Proposed JSON Body:**
```json
{
  "handoff_id": "EVAL-VIS-2026-0010-ATT1-D1P1",
  "module": "site_survey",
  "target_module": "quotation_evaluation",
  "adapter_mode": "mock | http",
  "sent_at": "2026-12-04T06:20:00.000Z",
  "customer": {
    "customer_id": 1,
    "customer_code": "CUST-2026-0001",
    "full_name": "Customer Name",
    "phone": "9811223344",
    "email": "client@example.com",
    "address": "Customer Address"
  },
  "site": {
    "site_id": 1,
    "site_code": "SITE-2026-0001",
    "project_name": "Site Name",
    "site_address": "Site Address",
    "city": "Pune",
    "state": "Maharashtra",
    "system_capacity_kw": 12.5
  },
  "visit": {
    "visit_id": 10,
    "visit_code": "VIS-2026-0010",
    "visit_type": "pre_installation",
    "attempt_number": 1,
    "previous_visit_id": null,
    "scheduled_date": "2026-12-04T05:30:00.000Z",
    "started_at": "2026-12-04T05:35:00.000Z",
    "submitted_at": "2026-12-04T05:45:00.000Z",
    "technician": { "user_id": 1, "full_name": "Demo Technician" },
    "internal_review": {
      "status": "Approved",
      "reviewer_id": 3,
      "reviewer_name": "Demo Reviewer",
      "reviewed_at": "2026-12-04T05:50:00.000Z",
      "reviewer_comments": "Internally verified"
    },
    "checkin_gps": {
      "latitude": 18.5913,
      "longitude": 73.7389,
      "location_name": "Hinjawadi Phase 1, Pune",
      "gps_accuracy": 15,
      "captured_at": "2026-12-04T05:36:00.000Z"
    }
  },
  "reports": {
    "docx": { "report_id": 5, "version": 1, "file_name": "VIS-2026-0010_pre_installation_v1.docx", "download_url": "http://.../api/reports/5/download" },
    "pdf":  { "report_id": 6, "version": 1, "file_name": "VIS-2026-0010_pre_installation_v1.pdf",  "download_url": "http://.../api/reports/6/download" }
  },
  "survey_answers": [
    { "section_name": "Roof", "question_key": "roofType_0", "question_label": "Roof type", "answer_value": "RCC", "answer_type": "text" }
  ],
  "attachments": [
    {
      "file_id": 14,
      "file_type": "photo",
      "field_key": "photos_0.0",
      "description": "Site photo: Front",
      "original_name": "front.jpg",
      "mime_type": "image/jpeg",
      "file_size": 24510,
      "download_url": "http://.../api/visits/files/14",
      "location_source": "camera",
      "location_origin": "camera_gps",
      "latitude": 18.5913,
      "longitude": 73.7389,
      "location_name": "Hinjawadi Phase 1, Pune",
      "gps_accuracy": 12,
      "captured_at": "2026-12-04T05:40:00.000Z"
    }
  ]
}
```

---

## 3. Inbound Evaluation Result Callback (Team 2 → Module 1)

- **Endpoint:** `POST /api/evaluations/visits/:visitId/result`
- **Authentication:** `X-Team2-Api-Key: <TEAM2_WEBHOOK_KEY>` (or authenticated Coordinator/Reviewer/Admin during mock testing)
- **Request Body:**
```json
{
  "evaluation_status": "In Progress | Accepted | Rejected",
  "evaluator_ref": "Team 2 Engineer / ID (optional)",
  "evaluation_comments": "Notes (optional)",
  "rejection_reason": "Mandatory when evaluation_status = 'Rejected'",
  "external_quotation_ref": "QTN-2026-0041 (optional, when Accepted)",
  "external_quotation_url": "https://... (optional, when Accepted)"
}
```
- **Guarantees:**
  - Every status change appends an immutable row to `evaluation_events` without overwriting previous events.
  - When `Rejected`, the visit and its answers/files/reports remain permanently preserved; a fresh attempt (`attempt_number + 1`, `previous_visit_id = rejected_visit_id`) can be created via `POST /api/evaluations/sites/:siteId/new-attempt`.

---

## 4. Pending Team 2 Specifications

Before switching `TEAM2_ADAPTER_MODE=http` in production, Team 2 must confirm:
1. Exact intake endpoint URL (`TEAM2_BASE_URL`) and HTTP authentication mechanism.
2. Any required field-name adjustments in the handoff JSON or multipart vs. URL-based file retrieval.
3. Webhook secret (`TEAM2_WEBHOOK_KEY`) and callback URL registration for `POST /api/evaluations/visits/:visitId/result`.
