/* Shared FieldOps core: authentication, API client, Create New wizard, live camera, EXIF/GPS & reverse geocoding, review modal. */
(function () {
    const API_BASE = "http://localhost:5000";
    const SURVEY_PAGES = {
        pre: "pre-visit.html",
        post: "post-visit.html",
        om: "o&m.html",
        pre_installation: "pre-visit.html",
        post_installation: "post-visit.html",
        maintenance: "o&m.html"
    };
    const TYPE_CODE_MAP = {
        pre: "pre_installation",
        post: "post_installation",
        om: "maintenance",
        pre_installation: "pre_installation",
        post_installation: "post_installation",
        maintenance: "maintenance"
    };
    const CODE_SHORT_MAP = {
        pre_installation: "pre",
        post_installation: "post",
        maintenance: "om"
    };

    const TOKEN_KEY = "soledify_auth_token";
    const USER_KEY = "soledify_auth_user";
    const geocodeMemo = new Map();

    const escHtml = s => String(s ?? "").replace(/[&<>"]/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
    }[c]));

    function getToken() {
        try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
    }

    function getUser() {
        try {
            const raw = localStorage.getItem(USER_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch { return null; }
    }

    function setSession(token, user) {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    }

    function clearSession() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    }

    function lockAppUi() {
        if (document.body) document.body.classList.add("auth-locked");
    }

    function unlockAppUi() {
        if (document.body) document.body.classList.remove("auth-locked");
    }

    let loginPromise = null;

    function validateStrongPassword(password, confirmPassword = null) {
        if (typeof password !== "string" || password.length < 8 || password.length > 128) {
            return "Password must be between 8 and 128 characters.";
        }
        if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9\s]/.test(password)) {
            return "Password must include uppercase, lowercase, a number, and a special character.";
        }
        if (confirmPassword !== null && password !== confirmPassword) {
            return "Password and Confirm Password do not match.";
        }
        return null;
    }

    function validateUserForm({ fullName, email, password, confirmPassword }) {
        if (fullName.length < 2 || fullName.length > 100) {
            return "Full Name must be between 2 and 100 characters.";
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) {
            return "Please enter a valid email address.";
        }
        return validateStrongPassword(password, confirmPassword);
    }

    function validateClientSignup(fields) {
        return validateUserForm(fields);
    }

    function openLoginModal(message = "", initialMode = "login") {
        if (loginPromise) return loginPromise;

        loginPromise = new Promise(resolve => {
            const existing = document.getElementById("soledifyLoginBackdrop");
            if (existing) existing.remove();

            const backdrop = document.createElement("div");
            backdrop.id = "soledifyLoginBackdrop";
            backdrop.className = "modal-backdrop";
            backdrop.innerHTML = `
                <div class="modal" style="max-width:460px" role="dialog" aria-modal="true" aria-labelledby="loginTitle">
                    <div class="modal-hd">
                        <h3 id="loginTitle">Soledify FieldOps — Account Access</h3>
                    </div>
                    <div class="modal-body" style="padding-bottom:10px">
                        <div class="auth-tabs" role="tablist" aria-label="Authentication mode">
                            <button type="button" class="auth-tab" id="authTabLogin" role="tab" aria-selected="true" aria-controls="soledifyLoginForm">Sign In</button>
                            <button type="button" class="auth-tab" id="authTabSignup" role="tab" aria-selected="false" aria-controls="soledifySignupForm">Sign Up</button>
                        </div>
                        ${message ? `<div class="alert err">${escHtml(message)}</div>` : ""}

                        <form id="soledifyLoginForm" novalidate>
                            <div class="alert info">Sign in with your technician, coordinator, reviewer, or administrator account.</div>
                            <div id="loginErr" class="alert err" hidden></div>
                            <div class="fg">
                                <label for="loginEmail">Email</label>
                                <input id="loginEmail" type="email" required autocomplete="username" placeholder="technician.demo@soledify.local">
                            </div>
                            <div class="fg">
                                <label for="loginPassword">Password</label>
                                <div class="pw-wrap">
                                    <input id="loginPassword" type="password" required autocomplete="current-password" placeholder="Enter password">
                                    <button type="button" class="pw-toggle" data-pw-toggle="loginPassword">Show</button>
                                </div>
                            </div>
                            <div class="modal-ft" style="padding:12px 0 0;background:transparent;position:static">
                                <button type="submit" class="btn" id="loginSubmitBtn" style="width:100%">Sign In</button>
                            </div>
                            <div class="auth-switch">
                                New to Soledify FieldOps?
                                <button type="button" class="link-btn" id="switchToSignupBtn">Create an account</button>
                            </div>
                        </form>

                        <form id="soledifySignupForm" hidden novalidate>
                            <div class="alert info">
                                New self-registered accounts are created with the standard <b>Technician</b> role and activated immediately (no email verification required in this module). Privileged roles are assigned only by administrators.
                            </div>
                            <div id="signupErr" class="alert err" hidden></div>
                            <div id="signupOk" class="alert ok" hidden></div>
                            <div class="fg">
                                <label for="signupName">Full Name</label>
                                <input id="signupName" type="text" required minlength="2" maxlength="100" autocomplete="name" placeholder="e.g. Aarav Kulkarni">
                            </div>
                            <div class="fg">
                                <label for="signupEmail">Email Address</label>
                                <input id="signupEmail" type="email" required maxlength="150" autocomplete="email" placeholder="name@company.com">
                            </div>
                            <div class="fg">
                                <label for="signupPassword">Password</label>
                                <div class="pw-wrap">
                                    <input id="signupPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Create strong password">
                                    <button type="button" class="pw-toggle" data-pw-toggle="signupPassword">Show</button>
                                </div>
                                <ul class="pw-rules" aria-live="polite">
                                    <li id="pwRuleLen">• 8+ characters</li>
                                    <li id="pwRuleUpper">• Uppercase (A-Z)</li>
                                    <li id="pwRuleLower">• Lowercase (a-z)</li>
                                    <li id="pwRuleDigit">• Number (0-9)</li>
                                    <li id="pwRuleSpec">• Special char (!@#$)</li>
                                </ul>
                            </div>
                            <div class="fg">
                                <label for="signupConfirmPassword">Confirm Password</label>
                                <div class="pw-wrap">
                                    <input id="signupConfirmPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Re-enter password">
                                    <button type="button" class="pw-toggle" data-pw-toggle="signupConfirmPassword">Show</button>
                                </div>
                                <small id="pwMatchHint" class="mu"></small>
                            </div>
                            <div class="modal-ft" style="padding:12px 0 0;background:transparent;position:static">
                                <button type="submit" class="btn" id="signupSubmitBtn" style="width:100%">Create Account</button>
                            </div>
                            <div class="auth-switch">
                                Already have an account?
                                <button type="button" class="link-btn" id="switchToLoginBtn">Sign In instead</button>
                            </div>
                        </form>
                    </div>
                </div>
            `;
            document.body.appendChild(backdrop);

            const tabLogin = backdrop.querySelector("#authTabLogin");
            const tabSignup = backdrop.querySelector("#authTabSignup");
            const loginForm = backdrop.querySelector("#soledifyLoginForm");
            const signupForm = backdrop.querySelector("#soledifySignupForm");
            const errBox = backdrop.querySelector("#loginErr");
            const loginBtn = backdrop.querySelector("#loginSubmitBtn");

            const signupErr = backdrop.querySelector("#signupErr");
            const signupOk = backdrop.querySelector("#signupOk");
            const signupBtn = backdrop.querySelector("#signupSubmitBtn");
            const signupPw = backdrop.querySelector("#signupPassword");
            const signupConfirmPw = backdrop.querySelector("#signupConfirmPassword");
            const pwMatchHint = backdrop.querySelector("#pwMatchHint");

            let isSubmitting = false;

            function setAuthMode(mode) {
                const isSignup = mode === "signup";
                tabLogin.classList.toggle("on", !isSignup);
                tabSignup.classList.toggle("on", isSignup);
                tabLogin.setAttribute("aria-selected", String(!isSignup));
                tabSignup.setAttribute("aria-selected", String(isSignup));
                loginForm.hidden = isSignup;
                signupForm.hidden = !isSignup;
                errBox.hidden = true;
                signupErr.hidden = true;
                signupOk.hidden = true;
            }

            tabLogin.onclick = () => setAuthMode("login");
            tabSignup.onclick = () => setAuthMode("signup");
            backdrop.querySelector("#switchToSignupBtn").onclick = () => setAuthMode("signup");
            backdrop.querySelector("#switchToLoginBtn").onclick = () => setAuthMode("login");
            setAuthMode(initialMode === "signup" ? "signup" : "login");

            backdrop.querySelectorAll("[data-pw-toggle]").forEach(btn => {
                btn.onclick = () => {
                    const inp = backdrop.querySelector(`#${btn.dataset.pwToggle}`);
                    if (!inp) return;
                    const show = inp.type === "password";
                    inp.type = show ? "text" : "password";
                    btn.textContent = show ? "Hide" : "Show";
                };
            });

            function updatePasswordHints() {
                const val = signupPw.value;
                const cval = signupConfirmPw.value;
                backdrop.querySelector("#pwRuleLen").classList.toggle("met", val.length >= 8 && val.length <= 128);
                backdrop.querySelector("#pwRuleUpper").classList.toggle("met", /[A-Z]/.test(val));
                backdrop.querySelector("#pwRuleLower").classList.toggle("met", /[a-z]/.test(val));
                backdrop.querySelector("#pwRuleDigit").classList.toggle("met", /[0-9]/.test(val));
                backdrop.querySelector("#pwRuleSpec").classList.toggle("met", /[^A-Za-z0-9\s]/.test(val));
                if (!cval) {
                    pwMatchHint.textContent = "";
                    pwMatchHint.style.color = "";
                } else if (val === cval) {
                    pwMatchHint.textContent = "Passwords match.";
                    pwMatchHint.style.color = "#166534";
                } else {
                    pwMatchHint.textContent = "Passwords do not match yet.";
                    pwMatchHint.style.color = "#991b1b";
                }
            }
            signupPw.addEventListener("input", updatePasswordHints);
            signupConfirmPw.addEventListener("input", updatePasswordHints);

            loginForm.addEventListener("submit", async e => {
                e.preventDefault();
                if (isSubmitting) return;
                errBox.hidden = true;

                const email = backdrop.querySelector("#loginEmail").value.trim();
                const password = backdrop.querySelector("#loginPassword").value;
                if (!email || !password) {
                    errBox.textContent = "Please enter both email and password.";
                    errBox.hidden = false;
                    return;
                }

                isSubmitting = true;
                loginBtn.disabled = true;
                loginBtn.textContent = "Signing in...";

                try {
                    const res = await fetch(`${API_BASE}/api/auth/login`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email, password })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || data.success !== true) {
                        throw new Error(data.message || "Sign in failed");
                    }
                    setSession(data.token, data.user);
                    backdrop.remove();
                    loginPromise = null;
                    resolve(data.user);
                } catch (err) {
                    errBox.textContent = err.message;
                    errBox.hidden = false;
                    loginBtn.disabled = false;
                    loginBtn.textContent = "Sign In";
                    isSubmitting = false;
                }
            });

            signupForm.addEventListener("submit", async e => {
                e.preventDefault();
                if (isSubmitting) return;
                signupErr.hidden = true;
                signupOk.hidden = true;

                const fullName = backdrop.querySelector("#signupName").value.trim();
                const email = backdrop.querySelector("#signupEmail").value.trim().toLowerCase();
                const password = signupPw.value;
                const confirmPassword = signupConfirmPw.value;

                const clientErr = validateClientSignup({ fullName, email, password, confirmPassword });
                if (clientErr) {
                    signupErr.textContent = clientErr;
                    signupErr.hidden = false;
                    return;
                }

                isSubmitting = true;
                signupBtn.disabled = true;
                signupBtn.textContent = "Creating account...";

                try {
                    const res = await fetch(`${API_BASE}/api/auth/register`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            full_name: fullName,
                            email,
                            password,
                            confirm_password: confirmPassword
                        })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || data.success !== true) {
                        throw new Error(data.message || "Account creation failed");
                    }
                    setSession(data.token, data.user);
                    signupOk.textContent = data.message || "Account created! Signing you in...";
                    signupOk.hidden = false;
                    backdrop.remove();
                    loginPromise = null;
                    resolve(data.user);
                } catch (err) {
                    signupErr.textContent = err.message;
                    signupErr.hidden = false;
                    signupBtn.disabled = false;
                    signupBtn.textContent = "Create Account";
                    isSubmitting = false;
                }
            });
        });

        return loginPromise;
    }

    async function apiFetch(path, options = {}) {
        const headers = new Headers(options.headers || {});
        const token = getToken();
        if (token) {
            headers.set("Authorization", `Bearer ${token}`);
        }
        if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }

        const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
        const contentType = res.headers.get("content-type") || "";
        const data = contentType.includes("application/json")
            ? await res.json().catch(() => ({}))
            : res;

        if (res.status === 401) {
            clearSession();
            lockAppUi();
            await openLoginModal(data.message || "Your session expired. Please sign in again.");
            unlockAppUi();
            const retryHeaders = new Headers(options.headers || {});
            retryHeaders.set("Authorization", `Bearer ${getToken()}`);
            if (options.body && !(options.body instanceof FormData) && !retryHeaders.has("Content-Type")) {
                retryHeaders.set("Content-Type", "application/json");
            }
            const retryRes = await fetch(`${API_BASE}${path}`, { ...options, headers: retryHeaders });
            const retryCt = retryRes.headers.get("content-type") || "";
            const retryData = retryCt.includes("application/json")
                ? await retryRes.json().catch(() => ({}))
                : retryRes;
            if (!retryRes.ok) {
                const err = new Error(retryData.message || `HTTP ${retryRes.status}`);
                err.status = retryRes.status;
                err.data = retryData;
                throw err;
            }
            return retryData;
        }

        if (!res.ok) {
            const err = new Error((data && data.message) || `Request failed (HTTP ${res.status})`);
            err.status = res.status;
            err.data = data;
            throw err;
        }

        return data;
    }

    async function downloadFile(path, fallbackName) {
        const res = await apiFetch(path, { method: "GET" });
        const disp = res.headers.get("Content-Disposition") || "";
        const match = disp.match(/filename="([^"]+)"/);
        const fileName = match ? match[1] : fallbackName;
        const blob = await res.blob();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2500);
        return fileName;
    }

    async function ensureAuthenticated() {
        lockAppUi();
        const tok = getToken();
        if (!tok) {
            clearSession();
            const user = await openLoginModal();
            unlockAppUi();
            return user;
        }
        try {
            const res = await fetch(`${API_BASE}/api/auth/me`, {
                headers: { Authorization: `Bearer ${tok}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success || !data.user) {
                clearSession();
                const user = await openLoginModal(data.message || "Your session has expired or is invalid. Please sign in again.");
                unlockAppUi();
                return user;
            }
            setSession(tok, data.user);
            unlockAppUi();
            return data.user;
        } catch {
            clearSession();
            const user = await openLoginModal("Unable to verify your session with the server. Please sign in.");
            unlockAppUi();
            return user;
        }
    }

    async function logout() {
        lockAppUi();
        const tok = getToken();
        try {
            if (tok) {
                await fetch(`${API_BASE}/api/auth/logout`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${tok}` }
                });
            }
        } catch { /* ignore network errors during logout */ }
        clearSession();
        location.reload();
    }

    function mediaUrl(fileId) {
        return `${API_BASE}/api/visits/files/${Number(fileId)}?token=${encodeURIComponent(getToken())}`;
    }

    /* ---------- Reverse Geocoding & GPS ---------- */
    async function reverseGeocode(lat, lon) {
        const key = `${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;
        if (geocodeMemo.has(key)) return geocodeMemo.get(key);

        try {
            const res = await apiFetch(`/api/geocode/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
            const result = {
                location_name: res.location_name || null,
                fallback: res.fallback || `${Number(lat).toFixed(5)}, ${Number(lon).toFixed(5)}`
            };
            if (res.location_name) geocodeMemo.set(key, result);
            return result;
        } catch {
            return {
                location_name: null,
                fallback: `${Number(lat).toFixed(5)}, ${Number(lon).toFixed(5)}`
            };
        }
    }

    function formatCheckinGpsDisplay(v) {
        if (!v || v.checkin_latitude === null || v.checkin_latitude === undefined ||
            v.checkin_longitude === null || v.checkin_longitude === undefined) {
            return "Not captured";
        }
        const lat = Number(v.checkin_latitude);
        const lon = Number(v.checkin_longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "Not captured";
        const acc = v.checkin_gps_accuracy !== null && v.checkin_gps_accuracy !== undefined
            ? ` ±${Number(v.checkin_gps_accuracy)}m`
            : "";
        let ts = "";
        if (v.checkin_captured_at) {
            const d = new Date(v.checkin_captured_at);
            ts = Number.isNaN(d.getTime()) ? "" : ` at ${d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`;
        }
        return `${v.checkin_location_name || "Place name unavailable"} (${lat.toFixed(5)}, ${lon.toFixed(5)}${acc})${ts}`;
    }

    async function captureDeviceLocation() {
        if (!navigator.geolocation) {
            return {
                latitude: null,
                longitude: null,
                accuracy: null,
                location_name: null,
                captured_at: new Date().toISOString(),
                errorCode: "unsupported",
                retryable: false,
                error: "Geolocation is not supported in this browser or context. Open the app over localhost or HTTPS."
            };
        }
        const requestPos = opts => new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, opts);
        });
        try {
            let pos;
            try {
                pos = await requestPos({
                    enableHighAccuracy: true,
                    timeout: 8000,
                    maximumAge: 15000
                });
            } catch (firstErr) {
                if (firstErr && firstErr.code === 1) throw firstErr;
                // Retry once without forcing high-accuracy hardware GPS so transient timeouts don't drop device location
                pos = await requestPos({
                    enableHighAccuracy: false,
                    timeout: 5000,
                    maximumAge: 60000
                });
            }
            const latitude = pos.coords.latitude;
            const longitude = pos.coords.longitude;
            const accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy * 100) / 100 : null;
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
                return {
                    latitude: null,
                    longitude: null,
                    accuracy: null,
                    location_name: null,
                    captured_at: new Date().toISOString(),
                    errorCode: "position_unavailable",
                    retryable: true,
                    error: "Received invalid GPS coordinates from device. Click Retry Location."
                };
            }
            const geo = await reverseGeocode(latitude, longitude);
            return {
                latitude,
                longitude,
                accuracy,
                location_name: geo.location_name,
                fallback: geo.fallback,
                captured_at: new Date().toISOString(),
                errorCode: null,
                retryable: false,
                error: null
            };
        } catch (err) {
            const code = err && typeof err.code === "number" ? err.code : 2;
            const errorCode = code === 1 ? "permission_denied" : code === 3 ? "timeout" : "position_unavailable";
            const error = code === 1
                ? "Location permission denied. Click the lock / site-settings icon in your browser address bar, set Location to Allow, then click Retry Location."
                : code === 3
                    ? "GPS location timed out. Move to an open area or ensure device Location Services are active, then click Retry Location."
                    : "GPS location is currently unavailable. Check device Location Services and click Retry Location.";
            return {
                latitude: null,
                longitude: null,
                accuracy: null,
                location_name: null,
                captured_at: new Date().toISOString(),
                errorCode,
                retryable: true,
                error
            };
        }
    }

    /* ---------- Lightweight Browser JPEG EXIF GPS + Date Parser ---------- */
    function readUint16(view, offset, le) { return view.getUint16(offset, le); }
    function readUint32(view, offset, le) { return view.getUint32(offset, le); }
    function readRational(view, offset, le) {
        const num = view.getUint32(offset, le);
        const den = view.getUint32(offset + 4, le);
        return den ? num / den : 0;
    }

    async function readGalleryExif(file) {
        if (!file || !file.type || !file.type.includes("jpeg") && !file.type.includes("jpg") && !/\.jpe?g$/i.test(file.name)) {
            return null;
        }
        try {
            const slice = await file.slice(0, 131072).arrayBuffer();
            const view = new DataView(slice);
            if (view.byteLength < 12 || view.getUint16(0, false) !== 0xFFD8) return null;

            let offset = 2;
            while (offset + 4 < view.byteLength) {
                const marker = view.getUint16(offset, false);
                offset += 2;
                if (marker === 0xFFE1) {
                    if (view.getUint32(offset + 2, false) !== 0x45786966) break; // "Exif"
                    const tiffStart = offset + 8;
                    const le = view.getUint16(tiffStart, false) === 0x4949;
                    const ifd0Offset = tiffStart + readUint32(view, tiffStart + 4, le);
                    const entries = readUint16(view, ifd0Offset, le);

                    let gpsIfdOffset = null;
                    let exifIfdOffset = null;

                    for (let i = 0; i < entries; i++) {
                        const entry = ifd0Offset + 2 + i * 12;
                        const tag = readUint16(view, entry, le);
                        if (tag === 0x8825) gpsIfdOffset = tiffStart + readUint32(view, entry + 8, le);
                        if (tag === 0x8769) exifIfdOffset = tiffStart + readUint32(view, entry + 8, le);
                    }

                    let capturedAt = null;
                    if (exifIfdOffset && exifIfdOffset + 2 < view.byteLength) {
                        const exCount = readUint16(view, exifIfdOffset, le);
                        for (let i = 0; i < exCount; i++) {
                            const entry = exifIfdOffset + 2 + i * 12;
                            const tag = readUint16(view, entry, le);
                            if (tag === 0x9003 || tag === 0x9004) {
                                const count = readUint32(view, entry + 4, le);
                                const strOff = tiffStart + readUint32(view, entry + 8, le);
                                if (strOff + count <= view.byteLength) {
                                    let raw = "";
                                    for (let j = 0; j < count - 1; j++) raw += String.fromCharCode(view.getUint8(strOff + j));
                                    const iso = raw.replace(/^(\d{4}):(\d{2}):(\d{2})\s/, "$1-$2-$3T");
                                    const dt = new Date(iso);
                                    if (!Number.isNaN(dt.getTime())) capturedAt = dt.toISOString();
                                }
                                break;
                            }
                        }
                    }

                    if (!gpsIfdOffset || gpsIfdOffset + 2 >= view.byteLength) {
                        return capturedAt ? { latitude: null, longitude: null, capturedAt } : null;
                    }

                    const gpsCount = readUint16(view, gpsIfdOffset, le);
                    let latRef = "N", lonRef = "E", latArr = null, lonArr = null;
                    for (let i = 0; i < gpsCount; i++) {
                        const entry = gpsIfdOffset + 2 + i * 12;
                        const tag = readUint16(view, entry, le);
                        if (tag === 1) latRef = String.fromCharCode(view.getUint8(entry + 8));
                        if (tag === 3) lonRef = String.fromCharCode(view.getUint8(entry + 8));
                        if (tag === 2) {
                            const off = tiffStart + readUint32(view, entry + 8, le);
                            if (off + 24 <= view.byteLength) {
                                latArr = [readRational(view, off, le), readRational(view, off + 8, le), readRational(view, off + 16, le)];
                            }
                        }
                        if (tag === 4) {
                            const off = tiffStart + readUint32(view, entry + 8, le);
                            if (off + 24 <= view.byteLength) {
                                lonArr = [readRational(view, off, le), readRational(view, off + 8, le), readRational(view, off + 16, le)];
                            }
                        }
                    }

                    if (latArr && lonArr) {
                        let lat = latArr[0] + latArr[1] / 60 + latArr[2] / 3600;
                        let lon = lonArr[0] + lonArr[1] / 60 + lonArr[2] / 3600;
                        if (latRef === "S") lat = -lat;
                        if (lonRef === "W") lon = -lon;
                        if (Number.isFinite(lat) && Number.isFinite(lon)) {
                            return { latitude: lat, longitude: lon, capturedAt };
                        }
                    }
                    return capturedAt ? { latitude: null, longitude: null, capturedAt } : null;
                } else {
                    if (offset + 2 > view.byteLength) break;
                    const len = view.getUint16(offset, false);
                    offset += len;
                }
            }
        } catch { /* ignore malformed EXIF */ }
        return null;
    }

    /* ---------- Live Camera Modal (getUserMedia) ---------- */
    function openCameraModal(onCaptured) {
        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.innerHTML = `
            <div class="modal" role="dialog" aria-modal="true" aria-labelledby="camTitle">
                <div class="modal-hd">
                    <h3 id="camTitle">Live Camera Capture</h3>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body">
                    <div id="camStatus" class="alert info">Starting camera...</div>
                    <div class="cam-box">
                        <video id="camVideo" autoplay playsinline muted></video>
                        <img id="camPreview" hidden alt="Captured preview">
                    </div>
                    <p class="mu" id="camGpsNote">Capturing GPS & place name when you take the photo.</p>
                </div>
                <div class="modal-ft">
                    <button type="button" class="btn s" id="camSwitchBtn">Switch Camera</button>
                    <button type="button" class="btn s" id="camRetakeBtn" hidden>Retake</button>
                    <button type="button" class="btn" id="camSnapBtn">Take Photo</button>
                    <button type="button" class="btn" id="camUseBtn" hidden>Use Photo</button>
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);

        const video = backdrop.querySelector("#camVideo");
        const preview = backdrop.querySelector("#camPreview");
        const statusBox = backdrop.querySelector("#camStatus");
        const snapBtn = backdrop.querySelector("#camSnapBtn");
        const retakeBtn = backdrop.querySelector("#camRetakeBtn");
        const useBtn = backdrop.querySelector("#camUseBtn");
        const switchBtn = backdrop.querySelector("#camSwitchBtn");
        const gpsNote = backdrop.querySelector("#camGpsNote");

        let stream = null;
        let facingMode = "environment";
        let capturedBlob = null;
        let capturedGps = null;

        const stopStream = () => {
            if (stream) {
                stream.getTracks().forEach(t => t.stop());
                stream = null;
            }
        };

        const close = () => {
            stopStream();
            backdrop.remove();
        };

        backdrop.querySelector(".modal-close").onclick = close;

        async function startCamera() {
            stopStream();
            capturedBlob = null;
            preview.hidden = true;
            video.hidden = false;
            snapBtn.hidden = false;
            retakeBtn.hidden = true;
            useBtn.hidden = true;

            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                statusBox.className = "alert err";
                statusBox.textContent = "Live camera API is unavailable in this browser/context. Use 'Choose from Gallery' or open on localhost/HTTPS.";
                snapBtn.disabled = true;
                switchBtn.disabled = true;
                return;
            }

            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
                    audio: false
                });
                video.srcObject = stream;
                statusBox.className = "alert ok";
                statusBox.textContent = "Camera ready. Frame the subject and click Take Photo.";
                snapBtn.disabled = false;
            } catch (err) {
                statusBox.className = "alert err";
                statusBox.textContent = `Camera access denied or unavailable (${err.message}). Allow camera permission or use Choose from Gallery.`;
                snapBtn.disabled = true;
            }
        }

        switchBtn.onclick = () => {
            facingMode = facingMode === "environment" ? "user" : "environment";
            startCamera();
        };

        snapBtn.onclick = async () => {
            if (!video.videoWidth) return;
            snapBtn.disabled = true;
            gpsNote.textContent = "Capturing GPS location & place name...";

            const canvas = document.createElement("canvas");
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext("2d").drawImage(video, 0, 0);

            capturedBlob = await new Promise(res => canvas.toBlob(res, "image/jpeg", 0.9));
            preview.src = URL.createObjectURL(capturedBlob);
            video.hidden = true;
            preview.hidden = false;
            snapBtn.hidden = true;
            retakeBtn.hidden = false;
            useBtn.hidden = false;

            capturedGps = await captureDeviceLocation();
            if (capturedGps.latitude !== null) {
                gpsNote.textContent = `Captured GPS: ${capturedGps.location_name || capturedGps.fallback} (${capturedGps.latitude.toFixed(5)}, ${capturedGps.longitude.toFixed(5)}${capturedGps.accuracy ? ` ±${capturedGps.accuracy}m` : ""})`;
            } else {
                gpsNote.textContent = `GPS unavailable (${capturedGps.error || "permission denied"}). Photo can still be attached.`;
            }
        };

        retakeBtn.onclick = () => {
            URL.revokeObjectURL(preview.src);
            startCamera();
        };

        useBtn.onclick = () => {
            if (!capturedBlob) return;
            const file = new File([capturedBlob], `camera_${Date.now()}.jpg`, { type: "image/jpeg" });
            const gps = capturedGps || { latitude: null, longitude: null, accuracy: null, location_name: null, captured_at: new Date().toISOString() };
            close();
            onCaptured(file, {
                latitude: gps.latitude,
                longitude: gps.longitude,
                location_name: gps.location_name,
                gps_accuracy: gps.accuracy,
                captured_at: gps.captured_at,
                location_source: "camera",
                location_origin: gps.latitude !== null ? "camera_gps" : "unavailable"
            });
        };

        startCamera();
    }

    /* ---------- Create New Guided Wizard Modal ---------- */
    async function openCreateNewModal(defaultType = "pre", onCreated = null) {
        const user = await ensureAuthenticated();
        if (!user) return;

        const defaultVisitType = TYPE_CODE_MAP[defaultType] || "pre_installation";
        let step = 1;
        let customersList = [];
        let sitesList = [];
        let techniciansList = [];

        const state = {
            customerMode: "new", // "new" | "existing"
            existingCustomerId: "",
            confirmNewCustomer: false,
            matches: [],
            customer: { full_name: "", phone: "", email: "", address: "" },
            siteMode: "new", // "new" | "existing"
            existingSiteId: "",
            site: { project_name: "", site_address: "", city: "", state: "", system_capacity_kw: "" },
            visit: {
                visit_type: defaultVisitType,
                scheduled_date: new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 16),
                technician_id: String(user.user_id)
            }
        };

        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.innerHTML = `
            <div class="modal" role="dialog" aria-modal="true" aria-labelledby="cnTitle">
                <div class="modal-hd">
                    <h3 id="cnTitle">Create New Customer, Site & Visit</h3>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body" id="cnBody"><p class="mu">Loading customers and technicians...</p></div>
                <div class="modal-ft" id="cnFooter"></div>
            </div>
        `;
        document.body.appendChild(backdrop);

        const bodyEl = backdrop.querySelector("#cnBody");
        const footEl = backdrop.querySelector("#cnFooter");
        backdrop.querySelector(".modal-close").onclick = () => backdrop.remove();

        try {
            const [cRes, uRes] = await Promise.all([
                apiFetch("/api/customers"),
                apiFetch("/api/auth/users")
            ]);
            customersList = cRes.data || [];
            techniciansList = (uRes.data || []).filter(u => ["technician", "coordinator", "admin"].includes(u.role));
        } catch (err) {
            bodyEl.innerHTML = `<div class="alert err">Failed to load form options: ${escHtml(err.message)}</div>`;
            return;
        }

        async function loadSitesForCustomer(custId) {
            if (!custId) { sitesList = []; return; }
            try {
                const res = await apiFetch(`/api/sites?customer_id=${encodeURIComponent(custId)}`);
                sitesList = res.data || [];
            } catch { sitesList = []; }
        }

        function renderWizard(errorMsg = "") {
            const stepsHtml = `
                <div class="wizard-steps">
                    <div class="wizard-step ${step === 1 ? "on" : step > 1 ? "dn" : ""}">1. Customer</div>
                    <div class="wizard-step ${step === 2 ? "on" : step > 2 ? "dn" : ""}">2. Site</div>
                    <div class="wizard-step ${step === 3 ? "on" : ""}">3. Visit</div>
                </div>
                ${errorMsg ? `<div class="alert err">${escHtml(errorMsg)}</div>` : ""}
            `;

            if (step === 1) {
                const matchHtml = state.matches.length > 0 && state.customerMode === "new" ? `
                    <div class="dup-box">
                        <b>Possible matching existing customer(s) found</b>
                        <p class="mu" style="font-size:12px">Select an existing customer below to avoid duplicates, or confirm creating a separate new record.</p>
                        ${state.matches.map(m => `
                            <div class="dup-item">
                                <div>
                                    <b>${escHtml(m.full_name)}</b> <small>(${escHtml(m.customer_code || "ID " + m.customer_id)})</small><br>
                                    <small>${escHtml(m.phone || "No phone")} · ${escHtml(m.email || "No email")} · ${m.site_count} site(s)</small>
                                </div>
                                <button type="button" class="btn sm" data-use-cust="${m.customer_id}">Use Existing</button>
                            </div>
                        `).join("")}
                        <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;font-weight:600;cursor:pointer">
                            <input type="checkbox" id="cnConfirmNew" style="width:18px;height:18px;min-height:0" ${state.confirmNewCustomer ? "checked" : ""}>
                            Confirm: Create a separate new customer record
                        </label>
                    </div>
                ` : "";

                bodyEl.innerHTML = stepsHtml + `
                    <div class="chips" style="margin-bottom:12px">
                        <button type="button" class="chip ${state.customerMode === "new" ? "on" : ""}" id="modeNewCust">New Customer</button>
                        <button type="button" class="chip ${state.customerMode === "existing" ? "on" : ""}" id="modeExCust">Select Existing (${customersList.length})</button>
                    </div>
                    ${state.customerMode === "existing" ? `
                        <div class="fg">
                            <label for="cnExistingCust">Existing Customer *</label>
                            <select id="cnExistingCust">
                                <option value="">Choose customer...</option>
                                ${customersList.map(c => `<option value="${c.customer_id}" ${String(c.customer_id) === String(state.existingCustomerId) ? "selected" : ""}>${escHtml(c.customer_code || "")} — ${escHtml(c.full_name)} (${escHtml(c.phone || "No phone")})</option>`).join("")}
                            </select>
                        </div>
                    ` : `
                        ${matchHtml}
                        <div class="fg"><label for="cnName">Customer Full Name *</label><input id="cnName" value="${escHtml(state.customer.full_name)}" placeholder="e.g. Rajesh Kulkarni"></div>
                        <div class="fg-row">
                            <div class="fg"><label for="cnPhone">Contact Phone *</label><input id="cnPhone" type="tel" value="${escHtml(state.customer.phone)}" placeholder="10-15 digits"></div>
                            <div class="fg"><label for="cnEmail">Email</label><input id="cnEmail" type="email" value="${escHtml(state.customer.email)}" placeholder="optional"></div>
                        </div>
                        <div class="fg"><label for="cnCustAddr">Billing / Primary Address</label><textarea id="cnCustAddr" rows="2" placeholder="Optional customer address">${escHtml(state.customer.address)}</textarea></div>
                    `}
                `;

                footEl.innerHTML = `
                    <button type="button" class="btn s" id="cnCancel">Cancel</button>
                    <button type="button" class="btn" id="cnNext1">Next: Site Details</button>
                `;

                bodyEl.querySelector("#modeNewCust").onclick = () => { state.customerMode = "new"; renderWizard(); };
                bodyEl.querySelector("#modeExCust").onclick = () => { state.customerMode = "existing"; renderWizard(); };
                bodyEl.querySelectorAll("[data-use-cust]").forEach(b => {
                    b.onclick = async () => {
                        state.customerMode = "existing";
                        state.existingCustomerId = b.dataset.useCust;
                        state.matches = [];
                        await loadSitesForCustomer(state.existingCustomerId);
                        step = 2;
                        renderWizard();
                    };
                });
                const ccb = bodyEl.querySelector("#cnConfirmNew");
                if (ccb) ccb.onchange = () => { state.confirmNewCustomer = ccb.checked; };

                footEl.querySelector("#cnCancel").onclick = () => backdrop.remove();
                footEl.querySelector("#cnNext1").onclick = async () => {
                    if (state.customerMode === "existing") {
                        state.existingCustomerId = bodyEl.querySelector("#cnExistingCust").value;
                        if (!state.existingCustomerId) return renderWizard("Please select an existing customer.");
                        await loadSitesForCustomer(state.existingCustomerId);
                        step = 2;
                        return renderWizard();
                    }

                    state.customer = {
                        full_name: bodyEl.querySelector("#cnName").value.trim(),
                        phone: bodyEl.querySelector("#cnPhone").value.trim(),
                        email: bodyEl.querySelector("#cnEmail").value.trim(),
                        address: bodyEl.querySelector("#cnCustAddr").value.trim()
                    };
                    if (!state.customer.full_name) return renderWizard("Customer full name is required.");
                    if (!/^\+?[\d\s-]{10,15}$/.test(state.customer.phone)) return renderWizard("Enter a valid contact number (10–15 digits).");

                    if (!state.confirmNewCustomer) {
                        const res = await apiFetch(`/api/customers/matches?phone=${encodeURIComponent(state.customer.phone)}&email=${encodeURIComponent(state.customer.email)}&name=${encodeURIComponent(state.customer.full_name)}`);
                        if (res.data && res.data.length > 0) {
                            state.matches = res.data;
                            return renderWizard();
                        }
                    }
                    state.siteMode = "new";
                    sitesList = [];
                    step = 2;
                    renderWizard();
                };
            } else if (step === 2) {
                const canPickSite = state.customerMode === "existing" && sitesList.length > 0;
                bodyEl.innerHTML = stepsHtml + `
                    ${canPickSite ? `
                        <div class="chips" style="margin-bottom:12px">
                            <button type="button" class="chip ${state.siteMode === "new" ? "on" : ""}" id="modeNewSite">New Site</button>
                            <button type="button" class="chip ${state.siteMode === "existing" ? "on" : ""}" id="modeExSite">Existing Site (${sitesList.length})</button>
                        </div>
                    ` : ""}
                    ${canPickSite && state.siteMode === "existing" ? `
                        <div class="fg">
                            <label for="cnExistingSite">Select Existing Site *</label>
                            <select id="cnExistingSite">
                                <option value="">Choose site...</option>
                                ${sitesList.map(s => `<option value="${s.site_id}" ${String(s.site_id) === String(state.existingSiteId) ? "selected" : ""}>${escHtml(s.site_code || "")} — ${escHtml(s.project_name || s.site_address)} (${escHtml(s.city || "")})</option>`).join("")}
                            </select>
                        </div>
                    ` : `
                        <div class="fg"><label for="cnProj">Site / Project Name *</label><input id="cnProj" value="${escHtml(state.site.project_name)}" placeholder="e.g. Vasundhara Vaibhav Rooftop Solar"></div>
                        <div class="fg"><label for="cnSiteAddr">Site Address *</label><textarea id="cnSiteAddr" rows="2" placeholder="Street, landmark, locality">${escHtml(state.site.site_address)}</textarea></div>
                        <div class="fg-row">
                            <div class="fg"><label for="cnCity">City *</label><input id="cnCity" value="${escHtml(state.site.city)}" placeholder="e.g. Pune"></div>
                            <div class="fg"><label for="cnState">State *</label><input id="cnState" value="${escHtml(state.site.state)}" placeholder="e.g. Maharashtra"></div>
                        </div>
                        <div class="fg"><label for="cnCap">System Capacity (kWp)</label><input id="cnCap" type="number" step="any" min="0.1" value="${escHtml(state.site.system_capacity_kw)}" placeholder="e.g. 10"></div>
                    `}
                `;

                footEl.innerHTML = `
                    <button type="button" class="btn s" id="cnBack2">Back</button>
                    <button type="button" class="btn" id="cnNext2">Next: Visit Details</button>
                `;

                if (canPickSite) {
                    bodyEl.querySelector("#modeNewSite").onclick = () => { state.siteMode = "new"; renderWizard(); };
                    bodyEl.querySelector("#modeExSite").onclick = () => { state.siteMode = "existing"; renderWizard(); };
                }

                footEl.querySelector("#cnBack2").onclick = () => { step = 1; renderWizard(); };
                footEl.querySelector("#cnNext2").onclick = () => {
                    if (canPickSite && state.siteMode === "existing") {
                        state.existingSiteId = bodyEl.querySelector("#cnExistingSite").value;
                        if (!state.existingSiteId) return renderWizard("Please select an existing site.");
                    } else {
                        state.site = {
                            project_name: bodyEl.querySelector("#cnProj").value.trim(),
                            site_address: bodyEl.querySelector("#cnSiteAddr").value.trim(),
                            city: bodyEl.querySelector("#cnCity").value.trim(),
                            state: bodyEl.querySelector("#cnState").value.trim(),
                            system_capacity_kw: bodyEl.querySelector("#cnCap").value.trim()
                        };
                        if (!state.site.project_name) return renderWizard("Site / project name is required.");
                        if (!state.site.site_address) return renderWizard("Site address is required.");
                        if (!state.site.city || !state.site.state) return renderWizard("City and state are required.");
                        if (state.site.system_capacity_kw && Number(state.site.system_capacity_kw) <= 0) {
                            return renderWizard("System capacity must be greater than 0.");
                        }
                    }
                    step = 3;
                    renderWizard();
                };
            } else {
                const techLocked = user.role === "technician";
                bodyEl.innerHTML = stepsHtml + `
                    <div class="fg">
                        <label for="cnVisitType">Visit Type *</label>
                        <select id="cnVisitType">
                            <option value="pre_installation" ${state.visit.visit_type === "pre_installation" ? "selected" : ""}>Pre-Installation Survey</option>
                            <option value="post_installation" ${state.visit.visit_type === "post_installation" ? "selected" : ""}>Post-Installation Handover</option>
                            <option value="maintenance" ${state.visit.visit_type === "maintenance" ? "selected" : ""}>O&amp;M Maintenance Survey</option>
                        </select>
                    </div>
                    <div class="fg-row">
                        <div class="fg">
                            <label for="cnSched">Scheduled Date & Time *</label>
                            <input id="cnSched" type="datetime-local" value="${escHtml(state.visit.scheduled_date)}">
                        </div>
                        <div class="fg">
                            <label for="cnTech">Assigned Technician *</label>
                            <select id="cnTech" ${techLocked ? "disabled" : ""}>
                                ${techniciansList.map(t => `<option value="${t.user_id}" ${String(t.user_id) === String(state.visit.technician_id) ? "selected" : ""}>${escHtml(t.full_name)} (${escHtml(t.role)})</option>`).join("")}
                            </select>
                        </div>
                    </div>
                    <div class="alert info">Saving will create persistent customer, site, and visit records in MySQL and open the survey.</div>
                `;

                footEl.innerHTML = `
                    <button type="button" class="btn s" id="cnBack3">Back</button>
                    <button type="button" class="btn" id="cnSaveBtn">Save & Open Survey</button>
                `;

                footEl.querySelector("#cnBack3").onclick = () => { step = 2; renderWizard(); };
                footEl.querySelector("#cnSaveBtn").onclick = async () => {
                    const saveBtn = footEl.querySelector("#cnSaveBtn");
                    state.visit.visit_type = bodyEl.querySelector("#cnVisitType").value;
                    state.visit.scheduled_date = bodyEl.querySelector("#cnSched").value;
                    state.visit.technician_id = techLocked ? String(user.user_id) : bodyEl.querySelector("#cnTech").value;

                    if (!state.visit.scheduled_date) return renderWizard("Scheduled date and time are required.");

                    saveBtn.disabled = true;
                    saveBtn.textContent = "Saving...";

                    const payload = {
                        existing_customer_id: state.customerMode === "existing" ? Number(state.existingCustomerId) : null,
                        customer: state.customerMode === "new" ? state.customer : null,
                        confirm_new_customer: state.confirmNewCustomer,
                        existing_site_id: state.customerMode === "existing" && state.siteMode === "existing" ? Number(state.existingSiteId) : null,
                        site: state.customerMode === "existing" && state.siteMode === "existing" ? null : {
                            ...state.site,
                            system_capacity_kw: state.site.system_capacity_kw ? Number(state.site.system_capacity_kw) : null
                        },
                        visit: {
                            visit_type: state.visit.visit_type,
                            scheduled_date: new Date(state.visit.scheduled_date).toISOString(),
                            technician_id: Number(state.visit.technician_id)
                        }
                    };

                    try {
                        const res = await apiFetch("/api/visits/create-full", {
                            method: "POST",
                            body: JSON.stringify(payload)
                        });
                        const created = res.data;
                        backdrop.remove();
                        if (typeof onCreated === "function") {
                            onCreated(created);
                        } else {
                            location.href = `${SURVEY_PAGES[created.visit_type]}?visitId=${created.visit_id}`;
                        }
                    } catch (err) {
                        if (err.data && err.data.code === "DUPLICATE_CANDIDATES") {
                            state.matches = err.data.matches || [];
                            step = 1;
                            return renderWizard("Matching customer(s) found. Please review and confirm before saving.");
                        }
                        renderWizard(err.message);
                    }
                };
            }
        }

        renderWizard();
    }

    /* ---------- Reviewer Inspection & Approval Modal ---------- */
    async function openReviewModal(visitId, onUpdated) {
        const user = await ensureAuthenticated();
        if (!user) return;

        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.innerHTML = `
            <div class="modal" style="max-width:740px" role="dialog" aria-modal="true" aria-labelledby="revTitle">
                <div class="modal-hd">
                    <h3 id="revTitle">Visit Submission Review</h3>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body" id="revBody"><p class="mu">Loading visit details...</p></div>
                <div class="modal-ft" id="revFoot"></div>
            </div>
        `;
        document.body.appendChild(backdrop);
        backdrop.querySelector(".modal-close").onclick = () => backdrop.remove();

        const bodyEl = backdrop.querySelector("#revBody");
        const footEl = backdrop.querySelector("#revFoot");

        try {
            const [vRes, aRes, fRes] = await Promise.all([
                apiFetch(`/api/visits/${visitId}`),
                apiFetch(`/api/visits/${visitId}/answers`),
                apiFetch(`/api/visits/${visitId}/files`)
            ]);
            const v = vRes.data;
            const answers = aRes.data || [];
            const files = fRes.data || [];
            const canReview = ["coordinator", "reviewer", "admin"].includes(user.role) && v.status === "Submitted";

            bodyEl.innerHTML = `
                <div class="ban">
                    <b>${escHtml(v.visit_code || "VIS-" + v.visit_id)}</b> · ${escHtml(v.project_name)}
                    <span class="st s-${v.status.replace(/\s+/g, "")}" style="float:right">${escHtml(v.status)}</span><br>
                    <small>Customer: ${escHtml(v.customer_name)} (${escHtml(v.customer_phone || "—")}) · Tech: ${escHtml(v.technician_name)}</small><br>
                    <small>Check-in GPS: ${escHtml(formatCheckinGpsDisplay(v))}</small>
                </div>
                <div id="revAlert" class="alert err" hidden></div>
                <h4>Survey Answers (${answers.length})</h4>
                <div class="rv" style="max-height:240px;overflow:auto;border:1px solid var(--b);border-radius:8px;margin-bottom:12px">
                    <table>
                        ${answers.map(a => `<tr><td>${escHtml(a.question_label || a.question_key)}<br><small>${escHtml(a.section_name || "")}</small></td><td>${escHtml(a.answer_value)}</td></tr>`).join("") || '<tr><td colspan="2">No answers saved.</td></tr>'}
                    </table>
                </div>
                <h4>Uploaded Evidence (${files.length})</h4>
                <div class="th" style="margin-bottom:12px">
                    ${files.map(f => {
                        const url = mediaUrl(f.file_id);
                        const gps = f.location_name || (f.latitude ? `${f.latitude}, ${f.longitude}` : (f.upload_location_name ? `Upload: ${f.upload_location_name}` : "No GPS"));
                        const preview = f.file_type === "photo" || f.file_type === "signature"
                            ? `<img src="${url}" alt="${escHtml(f.original_name)}">`
                            : f.file_type === "video"
                                ? `<video src="${url}" controls preload="metadata"></video>`
                                : `<div class="dc">PDF</div>`;
                        return `<div class="tb">${preview}<small><b>${escHtml(f.file_type)}</b> · ${escHtml(f.original_name)}</small><small class="gps-tag">${escHtml(gps)}</small></div>`;
                    }).join("") || '<p class="mu">No files uploaded.</p>'}
                </div>
                ${canReview ? `
                    <div class="fg">
                        <label for="revComments">Reviewer Comments (required when returning for corrections)</label>
                        <textarea id="revComments" rows="3" placeholder="Enter approval notes or required corrections..."></textarea>
                    </div>
                ` : v.reviewer_comments ? `<div class="alert info"><b>Reviewer Comments:</b> ${escHtml(v.reviewer_comments)}</div>` : ""}
            `;

            if (canReview) {
                footEl.innerHTML = `
                    <button type="button" class="btn s" id="revClose">Close</button>
                    <button type="button" class="btn danger" id="revReturnBtn">Return for Corrections</button>
                    <button type="button" class="btn" id="revApproveBtn">Approve Submission</button>
                `;
                const alertBox = bodyEl.querySelector("#revAlert");
                const runReview = async action => {
                    alertBox.hidden = true;
                    const comments = bodyEl.querySelector("#revComments").value.trim();
                    if (action === "return" && !comments) {
                        alertBox.textContent = "Reviewer comments are required when returning a visit.";
                        alertBox.hidden = false;
                        return;
                    }
                    try {
                        await apiFetch(`/api/visits/${visitId}/review`, {
                            method: "PATCH",
                            body: JSON.stringify({ action, reviewer_comments: comments || null })
                        });
                        backdrop.remove();
                        if (typeof onUpdated === "function") onUpdated();
                    } catch (err) {
                        alertBox.textContent = err.message;
                        alertBox.hidden = false;
                    }
                };
                footEl.querySelector("#revReturnBtn").onclick = () => runReview("return");
                footEl.querySelector("#revApproveBtn").onclick = () => runReview("approve");
            } else {
                footEl.innerHTML = `
                    <button type="button" class="btn s" id="revDocxBtn">Download DOCX</button>
                    <button type="button" class="btn s" id="revPdfBtn">Download PDF</button>
                    <button type="button" class="btn" id="revClose">Close</button>
                `;
                footEl.querySelector("#revDocxBtn").onclick = async () => {
                    const b = footEl.querySelector("#revDocxBtn");
                    b.disabled = true;
                    try { await downloadFile(`/api/reports/visit/${visitId}/docx`, `visit_${visitId}.docx`); }
                    catch (err) { alert(err.message); }
                    b.disabled = false;
                };
                footEl.querySelector("#revPdfBtn").onclick = async () => {
                    const b = footEl.querySelector("#revPdfBtn");
                    b.disabled = true;
                    try { await downloadFile(`/api/reports/visit/${visitId}/pdf`, `visit_${visitId}.pdf`); }
                    catch (err) { alert(err.message); }
                    b.disabled = false;
                };
            }
            footEl.querySelector("#revClose").onclick = () => backdrop.remove();
        } catch (err) {
            bodyEl.innerHTML = `<div class="alert err">${escHtml(err.message)}</div>`;
            footEl.innerHTML = `<button type="button" class="btn" onclick="this.closest('.modal-backdrop').remove()">Close</button>`;
        }
    }

    async function startNewPreAttempt(siteId) {
        const res = await apiFetch(`/api/evaluations/sites/${siteId}/new-attempt`, {
            method: "POST",
            body: JSON.stringify({})
        });
        return res.data;
    }

    /* ---------- Team 2 Pre-Installation Evaluation Modal ---------- */
    async function openEvaluationModal(visitId, onUpdated) {
        const user = await ensureAuthenticated();
        if (!user) return;

        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.innerHTML = `
            <div class="modal" style="max-width:740px" role="dialog" aria-modal="true" aria-labelledby="evTitle">
                <div class="modal-hd">
                    <h3 id="evTitle">Team 2 Evaluation Handoff &amp; History</h3>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body" id="evBody"><p class="mu">Loading evaluation status...</p></div>
                <div class="modal-ft" id="evFoot"></div>
            </div>
        `;
        document.body.appendChild(backdrop);
        backdrop.querySelector(".modal-close").onclick = () => backdrop.remove();

        const bodyEl = backdrop.querySelector("#evBody");
        const footEl = backdrop.querySelector("#evFoot");

        async function loadAndRender(statusAlert = "", errorAlert = "") {
            try {
                const [cfgRes, histRes, repRes, handoffRes] = await Promise.all([
                    apiFetch("/api/evaluations/config"),
                    apiFetch(`/api/evaluations/visits/${visitId}/history`),
                    apiFetch(`/api/reports?visit_id=${visitId}`),
                    apiFetch(`/api/evaluations/handoffs/${visitId}`).catch(() => ({ data: null }))
                ]);
                const adapter = cfgRes.adapter;
                const v = histRes.visit;
                const events = histRes.events || [];
                const reports = repRes.data || [];
                const handoff = handoffRes ? handoffRes.data : null;

                const canSend = ["technician", "coordinator", "admin"].includes(user.role) &&
                    v.status === "Approved" &&
                    v.evaluation_status === "Not Sent";
                const canSimulateResult = ["coordinator", "reviewer", "admin"].includes(user.role) &&
                    ["Sent", "In Progress"].includes(v.evaluation_status);
                const canStartNewAttempt = ["technician", "coordinator", "admin"].includes(user.role) &&
                    v.evaluation_status === "Rejected";

                const evClass = "eval-" + (v.evaluation_status || "NotSent").replace(/\s+/g, "");

                bodyEl.innerHTML = `
                    ${statusAlert ? `<div class="alert ok">${escHtml(statusAlert)}</div>` : ""}
                    <div id="evErr" class="alert err" ${errorAlert ? "" : "hidden"}>${escHtml(errorAlert)}</div>
                    <div class="ban">
                        <b>${escHtml(v.visit_code)}</b> · Attempt #${v.attempt_number || 1}
                        <span class="ev-badge ${evClass}" style="float:right">External Eval: ${escHtml(v.evaluation_status)}</span><br>
                        <small>Internal Status: <b>${escHtml(v.status)}</b>${v.previous_visit_id ? ` · Follow-up to Visit #${v.previous_visit_id}` : ""}</small>
                        ${handoff ? `<br><small>Quotation Handoff Record: <b>${escHtml(handoff.handoff_code || "#" + handoff.handoff_id)}</b> · Status: <b>${escHtml(handoff.handoff_status)}</b>${handoff.approved_at ? ` · Ready at ${escHtml(new Date(handoff.approved_at).toLocaleString("en-IN"))}` : ""}</small>` : ""}
                    </div>
                    <div class="alert ${adapter.configured ? "info" : "err"}">
                        <b>Team 2 Adapter:</b> ${escHtml(adapter.mode.toUpperCase())} — ${escHtml(adapter.note)}
                    </div>
                    <div style="margin-bottom:12px">
                        <b>Step 1 — Generate &amp; Review Pre-Installation Reports</b>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
                            <button type="button" class="btn s sm" id="evGenDocx">Generate / Download DOCX</button>
                            <button type="button" class="btn s sm" id="evGenPdf">Generate / Download PDF</button>
                        </div>
                        <small class="mu" style="display:block;margin-top:4px">Saved versions: ${reports.length ? reports.map(r => `${escHtml(r.file_name)} (v${r.version} ${r.report_format.toUpperCase()})`).join(", ") : "None yet (will auto-generate on send if needed)"}</small>
                    </div>
                    ${v.evaluation_status === "Rejected" ? `
                        <div class="ban ret">
                            <b>Rejected by Team 2</b>${v.evaluator_ref ? ` (${escHtml(v.evaluator_ref)})` : ""}<br>
                            <b>Rejection Reason:</b> ${escHtml(v.rejection_reason || "—")}<br>
                            ${v.evaluation_comments ? `<small><b>Comments:</b> ${escHtml(v.evaluation_comments)}</small>` : ""}
                        </div>
                    ` : ""}
                    ${v.evaluation_status === "Accepted" ? `
                        <div class="ban ok">
                            <b>Accepted by Team 2</b>${v.evaluator_ref ? ` (${escHtml(v.evaluator_ref)})` : ""}<br>
                            ${v.external_quotation_ref ? `<b>Quotation Ref:</b> ${escHtml(v.external_quotation_ref)}<br>` : ""}
                            ${v.external_quotation_url ? `<b>Quotation Document:</b> <a href="${escHtml(v.external_quotation_url)}" target="_blank" rel="noopener">${escHtml(v.external_quotation_url)}</a><br>` : ""}
                            ${v.evaluation_comments ? `<small>${escHtml(v.evaluation_comments)}</small>` : ""}
                        </div>
                    ` : ""}
                    ${canSend ? `
                        <div class="fg">
                            <label for="evSendNotes">Handoff Notes for Team 2 (optional)</label>
                            <textarea id="evSendNotes" rows="2" placeholder="Optional context for Team 2 quotation evaluators..."></textarea>
                        </div>
                    ` : ""}
                    ${canSimulateResult ? `
                        <div class="dup-box" style="margin-top:12px">
                            <b>${adapter.simulated ? "Simulate Team 2 Evaluation Result (Mock Test Mode)" : "Record Team 2 Evaluation Result"}</b>
                            <div class="fg" style="margin-top:8px"><label for="evRef">Evaluator Reference</label><input id="evRef" placeholder="e.g. Team2-Eng-04"></div>
                            <div class="fg"><label for="evComm">Evaluation Comments</label><textarea id="evComm" rows="2" placeholder="Evaluation feedback..."></textarea></div>
                            <div class="fg"><label for="evRej">Rejection Reason (mandatory if Rejected)</label><textarea id="evRej" rows="2" placeholder="Required when marking Rejected..."></textarea></div>
                            <div class="fg-row">
                                <div class="fg"><label for="evQtRef">External Quotation Ref (if Accepted)</label><input id="evQtRef" placeholder="e.g. QTN-2026-0101"></div>
                                <div class="fg"><label for="evQtUrl">External Quotation URL (if Accepted)</label><input id="evQtUrl" placeholder="https://..."></div>
                            </div>
                            <div style="display:flex;gap:8px;flex-wrap:wrap">
                                <button type="button" class="btn s sm" data-sim="In Progress">Mark In Progress</button>
                                <button type="button" class="btn sm" data-sim="Accepted">Mark Accepted</button>
                                <button type="button" class="btn danger sm" data-sim="Rejected">Mark Rejected</button>
                            </div>
                        </div>
                    ` : ""}
                    <h4 style="margin:14px 0 6px">Evaluation Event History (${events.length})</h4>
                    <div class="rv" style="max-height:200px;overflow:auto;border:1px solid var(--b);border-radius:8px">
                        <table>
                            ${events.map(ev => `<tr>
                                <td><b>${escHtml(ev.evaluation_status)}</b> (${escHtml(ev.event_type)})<br><small>${escHtml(new Date(ev.event_at).toLocaleString("en-IN"))} · ${escHtml(ev.adapter_mode)}</small></td>
                                <td>${escHtml(ev.rejection_reason || ev.evaluation_comments || ev.error_message || ev.external_quotation_ref || "—")}${ev.recorded_by_name ? `<br><small>By: ${escHtml(ev.recorded_by_name)}</small>` : ""}</td>
                            </tr>`).join("") || '<tr><td colspan="2">No evaluation events yet.</td></tr>'}
                        </table>
                    </div>
                `;

                const buttons = [`<button type="button" class="btn s" id="evClose">Close</button>`];
                if (canSend) {
                    buttons.push(`<button type="button" class="btn btn-accent" id="evSendBtn">Send for Evaluation</button>`);
                }
                if (canStartNewAttempt) {
                    buttons.push(`<button type="button" class="btn" id="evNewAttemptBtn">Start New Pre-Installation Attempt</button>`);
                }
                footEl.innerHTML = buttons.join("");

                const errBox = bodyEl.querySelector("#evErr");
                const showErr = msg => { errBox.textContent = msg; errBox.hidden = false; };

                bodyEl.querySelector("#evGenDocx").onclick = async () => {
                    try {
                        await downloadFile(`/api/reports/visit/${visitId}/docx`, `${v.visit_code}.docx`);
                        await loadAndRender("DOCX report generated and downloaded.");
                    } catch (err) { showErr(err.message); }
                };
                bodyEl.querySelector("#evGenPdf").onclick = async () => {
                    try {
                        await downloadFile(`/api/reports/visit/${visitId}/pdf`, `${v.visit_code}.pdf`);
                        await loadAndRender("PDF report generated and downloaded.");
                    } catch (err) { showErr(err.message); }
                };

                const sendBtn = footEl.querySelector("#evSendBtn");
                if (sendBtn) {
                    sendBtn.onclick = async () => {
                        sendBtn.disabled = true;
                        sendBtn.textContent = "Sending...";
                        errBox.hidden = true;
                        try {
                            const notes = bodyEl.querySelector("#evSendNotes")?.value.trim() || "";
                            const res = await apiFetch(`/api/evaluations/visits/${visitId}/send`, {
                                method: "POST",
                                body: JSON.stringify({ notes })
                            });
                            if (typeof onUpdated === "function") onUpdated();
                            await loadAndRender(res.message);
                        } catch (err) {
                            sendBtn.disabled = false;
                            sendBtn.textContent = "Send for Evaluation";
                            await loadAndRender("", err.message);
                        }
                    };
                }

                bodyEl.querySelectorAll("[data-sim]").forEach(btn => {
                    btn.onclick = async () => {
                        errBox.hidden = true;
                        const status = btn.dataset.sim;
                        const rejection_reason = bodyEl.querySelector("#evRej").value.trim();
                        if (status === "Rejected" && !rejection_reason) {
                            return showErr("Rejection reason is mandatory when marking Rejected.");
                        }
                        try {
                            await apiFetch(`/api/evaluations/visits/${visitId}/result`, {
                                method: "POST",
                                body: JSON.stringify({
                                    evaluation_status: status,
                                    evaluator_ref: bodyEl.querySelector("#evRef").value.trim() || null,
                                    evaluation_comments: bodyEl.querySelector("#evComm").value.trim() || null,
                                    rejection_reason: rejection_reason || null,
                                    external_quotation_ref: bodyEl.querySelector("#evQtRef").value.trim() || null,
                                    external_quotation_url: bodyEl.querySelector("#evQtUrl").value.trim() || null
                                })
                            });
                            if (typeof onUpdated === "function") onUpdated();
                            await loadAndRender(`Evaluation status updated to ${status}.`);
                        } catch (err) {
                            showErr(err.message);
                        }
                    };
                });

                const naBtn = footEl.querySelector("#evNewAttemptBtn");
                if (naBtn) {
                    naBtn.onclick = async () => {
                        naBtn.disabled = true;
                        try {
                            const created = await startNewPreAttempt(v.site_id);
                            backdrop.remove();
                            location.href = `pre-visit.html?visitId=${created.visit_id}`;
                        } catch (err) {
                            showErr(err.message);
                            naBtn.disabled = false;
                        }
                    };
                }

                footEl.querySelector("#evClose").onclick = () => backdrop.remove();
            } catch (err) {
                bodyEl.innerHTML = `<div class="alert err">${escHtml(err.message)}</div>`;
                footEl.innerHTML = `<button type="button" class="btn" onclick="this.closest('.modal-backdrop').remove()">Close</button>`;
            }
        }

        loadAndRender();
    }

    async function openQuotationHandoffQueueModal() {
        const user = await ensureAuthenticated();
        if (!user) return;

        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.innerHTML = `
            <div class="modal" style="max-width:780px" role="dialog" aria-modal="true" aria-labelledby="qhTitle">
                <div class="modal-hd">
                    <h3 id="qhTitle">Quotation Team Handoff Queue (MySQL)</h3>
                    <button type="button" class="modal-close" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body" id="qhBody"><p class="mu">Loading quotation handoffs...</p></div>
                <div class="modal-ft"><button type="button" class="btn" id="qhClose">Close</button></div>
            </div>
        `;
        document.body.appendChild(backdrop);
        backdrop.querySelector(".modal-close").onclick = () => backdrop.remove();
        backdrop.querySelector("#qhClose").onclick = () => backdrop.remove();

        const bodyEl = backdrop.querySelector("#qhBody");
        try {
            const [cfgRes, listRes] = await Promise.all([
                apiFetch("/api/evaluations/config"),
                apiFetch("/api/evaluations/handoffs")
            ]);
            const adapter = cfgRes.adapter;
            const rows = listRes.data || [];

            bodyEl.innerHTML = `
                <div class="alert ${adapter.configured ? "info" : "err"}">
                    <b>External Team 2 Delivery:</b> ${escHtml(adapter.note)}
                </div>
                ${!rows.length ? '<p class="mu">No quotation handoff records yet. Submitting a Pre-Installation survey with "Hand off findings to the quotation team? = Yes" creates a handoff record automatically.</p>' : rows.map(h => `
                    <article class="visit-rec" style="margin-top:10px">
                        <div class="r1">
                            <b>${escHtml(h.handoff_code || "#" + h.handoff_id)}</b> · ${escHtml(h.visit_code)}
                            <span class="att-badge">${escHtml(h.handoff_status)}</span>
                            <span class="st s-${h.visit_status.replace(/\s+/g, "")}">${escHtml(h.visit_status)}</span>
                        </div>
                        <div style="font-size:13px;margin-top:6px">
                            <b>${escHtml(h.customer_name)}</b> (${escHtml(h.customer_code)}) — ${escHtml(h.project_name)} (${escHtml(h.site_code)})<br>
                            <small>Check-in GPS: ${escHtml(formatCheckinGpsDisplay(h))}</small><br>
                            <small>Requested: ${h.requested_at ? escHtml(new Date(h.requested_at).toLocaleString("en-IN")) : "—"} · Ready: ${h.approved_at ? escHtml(new Date(h.approved_at).toLocaleString("en-IN")) : "Pending approval"}</small>
                            ${h.error_message ? `<div style="color:#9a5b00;margin-top:4px"><small>${escHtml(h.error_message)}</small></div>` : ""}
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
                            ${h.docx_report_id ? `<button type="button" class="btn s sm" data-qh-dl="/api/reports/${h.docx_report_id}/download" data-qh-name="${escHtml(h.docx_file_name || h.visit_code + ".docx")}">DOCX</button>` : ""}
                            ${h.pdf_report_id ? `<button type="button" class="btn s sm" data-qh-dl="/api/reports/${h.pdf_report_id}/download" data-qh-name="${escHtml(h.pdf_file_name || h.visit_code + ".pdf")}">PDF</button>` : ""}
                            <button type="button" class="btn s sm" data-qh-pkg="${h.visit_id}">View Handoff Package JSON</button>
                        </div>
                        <pre id="qhPkg_${h.visit_id}" hidden style="margin-top:8px"></pre>
                    </article>
                `).join("")}
            `;

            bodyEl.querySelectorAll("[data-qh-dl]").forEach(b => {
                b.onclick = () => downloadFile(b.dataset.qhDl, b.dataset.qhName);
            });
            bodyEl.querySelectorAll("[data-qh-pkg]").forEach(b => {
                b.onclick = async () => {
                    const pre = bodyEl.querySelector(`#qhPkg_${b.dataset.qhPkg}`);
                    if (!pre.hidden) { pre.hidden = true; return; }
                    pre.hidden = false;
                    pre.textContent = "Loading handoff JSON...";
                    try {
                        const res = await apiFetch(`/api/evaluations/handoffs/${b.dataset.qhPkg}`);
                        pre.textContent = JSON.stringify(res.data.package_json || res.data, null, 2);
                    } catch (err) { pre.textContent = err.message; }
                };
            });
        } catch (err) {
            bodyEl.innerHTML = `<div class="alert err">${escHtml(err.message)}</div>`;
        }
    }

    window.SoledifyApp = {
        API_BASE,
        SURVEY_PAGES,
        TYPE_CODE_MAP,
        CODE_SHORT_MAP,
        getToken,
        getUser,
        ensureAuthenticated,
        openLoginModal,
        openAuthModal: openLoginModal,
        validateStrongPassword,
        validateUserForm,
        logout,
        apiFetch,
        downloadFile,
        mediaUrl,
        reverseGeocode,
        captureDeviceLocation,
        formatCheckinGpsDisplay,
        readGalleryExif,
        openCameraModal,
        openCreateNewModal,
        openReviewModal,
        openEvaluationModal,
        openQuotationHandoffQueueModal,
        startNewPreAttempt
    };

    const headerCreateBtn = document.getElementById("btnCreateNew");
    if (headerCreateBtn) {
        headerCreateBtn.onclick = () => openCreateNewModal(document.body.dataset.type || "pre");
    }
})();
