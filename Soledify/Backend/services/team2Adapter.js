function getConfig() {
    const mode = (process.env.TEAM2_ADAPTER_MODE || "http").toLowerCase() === "mock" ? "mock" : "http";
    const baseUrl = (process.env.TEAM2_BASE_URL || "").trim();
    const apiKey = (process.env.TEAM2_API_KEY || "").trim();
    const timeoutMs = Math.max(1000, Number(process.env.TEAM2_TIMEOUT_MS || 8000));
    const maxRetries = Math.max(0, Math.min(5, Number(process.env.TEAM2_MAX_RETRIES || 2)));

    return { mode, baseUrl, apiKey, timeoutMs, maxRetries };
}

function getAdapterInfo() {
    const cfg = getConfig();
    return {
        mode: cfg.mode,
        simulated: cfg.mode === "mock",
        configured: cfg.mode === "mock" ? true : Boolean(cfg.baseUrl),
        baseUrlConfigured: Boolean(cfg.baseUrl),
        timeoutMs: cfg.timeoutMs,
        maxRetries: cfg.maxRetries,
        note: cfg.mode === "mock"
            ? "Explicit mock test mode enabled (TEAM2_ADAPTER_MODE=mock)."
            : cfg.baseUrl
                ? "Connected to configured external Team 2 HTTP endpoint."
                : "External Team 2 HTTP endpoint (TEAM2_BASE_URL) is not configured. Ready packages are persisted in the MySQL Quotation Handoff queue without faking external delivery."
    };
}

async function postWithTimeout(url, payload, headers, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        const text = await res.text();
        let parsed = null;
        try { parsed = JSON.parse(text); } catch { parsed = { raw: text }; }
        return { ok: res.ok, status: res.status, body: parsed };
    } finally {
        clearTimeout(timer);
    }
}

async function sendForEvaluation(handoffPayload) {
    const cfg = getConfig();

    if (cfg.mode === "mock") {
        return {
            ok: true,
            simulated: true,
            adapterMode: "mock",
            externalReference: `MOCK-T2-${handoffPayload.visit.visit_id}-A${handoffPayload.visit.attempt_number}`,
            rawResponse: {
                simulated: true,
                status: "Sent",
                message: "Simulated Team 2 handoff received by local mock adapter (not an external Team 2 system).",
                handoff_id: handoffPayload.handoff_id,
                received_at: new Date().toISOString()
            }
        };
    }

    if (!cfg.baseUrl) {
        return {
            ok: false,
            simulated: false,
            adapterMode: "http",
            statusCode: 503,
            code: "TEAM2_NOT_CONFIGURED",
            error: "External Team 2 endpoint (TEAM2_BASE_URL) is not configured. Survey findings remain persisted in the internal Quotation Handoff Queue without marking external delivery as sent."
        };
    }

    const headers = {
        "Content-Type": "application/json",
        "X-Idempotency-Key": handoffPayload.handoff_id
    };
    if (cfg.apiKey) {
        headers.Authorization = `Bearer ${cfg.apiKey}`;
    }

    let lastError = null;
    for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
        try {
            const resp = await postWithTimeout(cfg.baseUrl, handoffPayload, headers, cfg.timeoutMs);
            if (resp.ok) {
                return {
                    ok: true,
                    simulated: false,
                    adapterMode: "http",
                    externalReference: resp.body?.reference_id || handoffPayload.handoff_id,
                    rawResponse: resp.body
                };
            }
            lastError = {
                statusCode: resp.status >= 500 ? 503 : 502,
                code: "TEAM2_REJECTED_HTTP",
                error: `Team 2 endpoint responded with HTTP ${resp.status}`,
                rawResponse: resp.body
            };
            if (resp.status < 500) break; // Do not retry 4xx client/contract errors
        } catch (err) {
            const isTimeout = err.name === "AbortError";
            lastError = {
                statusCode: isTimeout ? 504 : 503,
                code: isTimeout ? "TEAM2_TIMEOUT" : "TEAM2_UNAVAILABLE",
                error: isTimeout
                    ? `Team 2 endpoint timed out after ${cfg.timeoutMs}ms`
                    : `Unable to reach Team 2 endpoint: ${err.message}`
            };
        }

        if (attempt < cfg.maxRetries) {
            await new Promise(r => setTimeout(r, 300 * (attempt + 1)));
        }
    }

    return {
        ok: false,
        simulated: false,
        adapterMode: "http",
        ...lastError
    };
}

module.exports = {
    getAdapterInfo,
    sendForEvaluation
};
