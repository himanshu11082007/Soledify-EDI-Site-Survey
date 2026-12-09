/* Survey definitions: 25 company/flow-chart/suggested parameters per survey.
   Param: [key, label, spec, optional?, condition?]
   Spec tokens joined by "+", each "type:opt1|opt2@Sub-label":
   a auto | t text | to optional text | x textarea | ph phone | n number >=0 | N number >0 | d date
   s select | m multi-select | y yes/no (No asks r/p) | Y yes/no (Yes asks r/p) | pf pass/fail (Fail asks r/p)
   pfg pass/fail group | r remarks | g signature | gps location | ci check-in/out | cnt cleaning counter
   FILES: p photo | po optional photo | u upload (photo or PDF) | k sketch photo | c camera photos (opt = one tile each) | v video
   Field keys sent to the API are <key>_<position>, e.g. roofType_0, earthR_0. */
const SV = {
pre:{title:'Pre-installation survey',steps:[
 ['Visit and customer',[
  ['visit','Visit ID, date and technician','a+t@Technician name'],
  ['cust','Customer name and contact number','a+ph@Contact number'],
  ['addr','Site address','t'],
  ['gps','GPS location (captured at check-in)','gps'],
  ['siteType','Site type','s:Residential|Commercial|Industrial']]],
 ['Roof',[
  ['roofType','Roof type','s:Metal sheet|RCC'],
  ['roofAngle','Roof angle (degrees)','n'],
  ['space','Available space for panels (m²)','N'],
  ['roofCond','Roof assessment: condition (leakage, cracks, corrosion)','s:Good|Leakage|Cracks|Corrosion+r'],
  ['facing','Roof direction (facing)','s:North|North-East|East|South-East|South|South-West|West|North-West'],
  ['dims','Roof assessment: dimensions and sketch','t@Length × width (m)+k@Sketch'],
  ['shade','Shading sources (trees, buildings, tanks, etc.)','m:Trees|Buildings|Water tank|Other|None+po@Shading photo'],
  ['access','Roof access','s:Stairs|Ladder|Crane needed']]],
 ['Electrical',[
  ['supply','Electrical check: supply type and voltage','s:Single phase 230V|Three phase 415V'],
  ['load','Electrical check: sanctioned load / contract demand','N@Load+s:kW|kVA@Unit'],
  ['meter','Electrical check: meter and main panel location and condition','p+t@Location and condition'],
  ['bills','Electrical bills (last 12 months)','u'],
  ['consume','Average monthly consumption (kWh)','N'],
  ['earthing','Earthing details (existing earthing)','s:Good|Needs repair|Not available+p']]],
 ['Plant layout',[
  ['invLoc','Proposed inverter location','p+t@Location notes'],
  ['cable','Proposed cable route and injection point','k']]],
 ['Photos and videos',[
  ['photos','Site photos (mandatory set, time-stamped)','c:Front|Roof|Shade|Meter|Panel|Earthing'],
  ['videos','Site videos (walkthrough)','v',1]]],
 ['Sign-off',[
  ['custReq','Customer requirements and customer signature','x@Customer requirements+g@Customer signature'],
  ['status','Survey report status and handoff to quotation','s:Ready for review|Needs revisit@Report status+y@Hand off findings to the quotation team?']]]]},
post:{title:'Post-installation survey',steps:[
 ['Installation',[
  ['visit','Visit ID, date and technician','a+t@Technician name'],
  ['plant','Plant ID, customer and site','a'],
  ['gps','GPS location (captured at check-in)','gps'],
  ['instDate','Installation completion date','d'],
  ['kwp','Installed capacity (kWp)','N'],
  ['equip','Equipment details (panel, inverter make, model, serial)','t@Panel make, model, serial+t@Inverter make, model, serial'],
  ['layout','Panel count and layout compared with the approved pre-survey','N@Panels installed+y@Layout matches the approved pre-survey?']]],
 ['Array and roof',[
  ['arrayArea','Area covered by the solar array (m²)','N'],
  ['spaceLeft','Space available (remaining / for expansion)','n@Space (m²)+p'],
  ['roofAfter','Roof assessment after installation (leakage, sealing, drilling)','s:Good|Leakage|Sealing needed|Drilling damage+p'],
  ['angle','Panel angle as installed (degrees)','n'],
  ['panelCond','Inspection: panel physical condition (cracks, damage)','s:Good|Cracks|Damaged+p']]],
 ['Electrical',[
  ['room','Electrical space / room condition','s:Good|Needs attention|Unsafe+p'],
  ['wiring','Electrical check: DC / AC wiring, cable route and junction box','s:Good|Needs attention|Not satisfactory+p'],
  ['meterConn','Electrical check: meter and main panel connection','p+t@Notes'],
  ['invInst','Inverter installation and location','p+t@Notes'],
  ['inject','Injection point details and location','t@Details+p'],
  ['earthLoc','Earthing location','p+t@Notes'],
  ['earthR','Earthing resistance reading (Ω)','N']]],
 ['Protection and commissioning',[
  ['prot','Protection devices (MCB, SPD, fuse) and lightning arrester','pfg:MCB|SPD|Fuse|Lightning arrester'],
  ['comm','Commissioning readings (voltage, current, initial generation)','n@DC voltage (V)+n@AC voltage (V)+n@DC current (A)+n@AC current (A)+n@Initial generation (kWh)'],
  ['sched','Maintenance schedule set up (frequency and first due date)','s:Monthly|Quarterly|Half-yearly|Yearly@Frequency+d@First due date'],
  ['reqMet','Customer requirements met (compared with the pre-survey)','y+r']]],
 ['Photos and videos',[
  ['photos','Photos (as built, time-stamped)','c:Array|Inverter|Meter|Earthing|Injection point'],
  ['videos','Videos (plant walkthrough)','v']]],
 ['Handover',[
  ['handoff','Post-survey report, handoff and customer signature','s:Ready for review|Pending work@Report status+g@Customer signature']]]]},
om:{title:'Maintenance survey',steps:[
 ['Visit',[
  ['visit','Visit ID, date and O&M technician / team','a+t@Technician / team'],
  ['plant','Plant ID, customer and site','a'],
  ['vtype','Visit type','s:Maintenance|Cleaning|Inspection'],
  ['yearly','Yearly re-check visit? (extra field, shows the yearly steps)','y',1],
  ['sched','Maintenance schedule: planned date and frequency','d@Planned date+s:Monthly|Quarterly|Half-yearly|Yearly@Frequency'],
  ['nextDue','Next maintenance due date','d'],
  ['checkio','Check-in and check-out time with GPS location','ci'],
  ['cleanCnt','Cleaning checks completed this year (target 18 to 24 for C&I)','cnt']]],
 ['Cleaning',[
  ['method','Cleaning method','s:Dry|Water|Other'],
  ['qty','Panels / area cleaned (count or m²)','N@Quantity+s:Panels|m²@Unit'],
  ['surface','Panel surface condition (dust, bird droppings, stains)','s:Clean|Dust|Bird droppings|Stains+r'],
  ['before','Before photos / videos (time-stamped)','c'],
  ['after','After photos / videos (time-stamped)','c']]],
 ['Inspection',[
  ['damage','Inspection: visible damage (cracks, broken glass, frame)','Y+p'],
  ['mount','Inspection: mounting structure and clamps condition','s:Good|Loose|Damaged+r'],
  ['cable','Inspection: cable and connector condition','s:Good|Needs attention|Damaged+r'],
  ['inverter','Inverter status and error codes','s:Normal|Warning|Fault+to@Error code (if any)'],
  ['gen','Generation reading on the day (kWh)','n'],
  ['prot','Earthing and protection devices check (MCB, SPD, fuse)','pfg:MCB|SPD|Fuse']]],
 ['Yearly re-check',[
  ['yRecheck','Yearly re-check: area, electrical space, space, injection point, earthing location','n@Area (m²)+p',0,['yearly_0','Yes']],
  ['yVideo','Yearly videos of the plant','v',0,['yearly_0','Yes']]]],
 ['Work performed',[
  ['issues','Issues found and parts replaced','x+po@Photo (optional)'],
  ['action','Corrective action taken / follow-up visit needed','x@Corrective action taken (write None if nothing)+y@Follow-up visit needed?']]],
 ['Sign-off and reports',[
  ['feedback','Customer feedback and signature','x@Customer feedback+g@Customer signature'],
  ['report','Maintenance report: sent quarterly through WhatsApp, and yearly','s:Not due|Pending|Sent@Status+d@Date'],
  ['recip','Reporting schedule and recipient','s:O&M team|Management|Customer']]]]}
};

const PAGE = { pre: 'pre-visit.html', post: 'post-visit.html', om: 'o&m.html' };
const G = id => document.getElementById(id), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LS = {
    g: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    s: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    d: k => { try { localStorage.removeItem(k); } catch {} }
};
const TN = { pre: 'Pre-installation', post: 'Post-installation', om: 'Maintenance', pre_installation: 'Pre-installation', post_installation: 'Post-installation', maintenance: 'Maintenance' };
const dk = (id, t) => `soledify_draft_v2_${id}_${t}`;
const ACC = { p: 'image/*', po: 'image/*', k: 'image/*', c: 'image/*', u: 'image/*,application/pdf', v: 'video/*' };

/* ---------- file storage for offline/unsent drafts (IndexedDB) ---------- */
const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('soledify', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => res(r.result);
    r.onerror = rej;
});
async function fput(k, v) { try { const d = await idb(); d.transaction('f', 'readwrite').objectStore('f').put(v, k); } catch {} }
async function fdel(k) { try { const d = await idb(); d.transaction('f', 'readwrite').objectStore('f').delete(k); } catch {} }
async function fget(k) {
    try {
        const d = await idb();
        return await new Promise(r => {
            const q = d.transaction('f').objectStore('f').get(k);
            q.onsuccess = () => r(q.result);
            q.onerror = () => r(null);
        });
    } catch { return null; }
}

function side(activeKey, user) {
    const links = [
        ['all', 'Dashboard', 'dashboard.html'],
        ['pre', 'Pre-installation', 'dashboard.html?type=pre'],
        ['post', 'Post-installation', 'dashboard.html?type=post'],
        ['om', 'Maintenance', 'dashboard.html?type=om']
    ];
    if (user && ['coordinator', 'admin'].includes(user.role)) {
        links.push(['manage', 'Customers & Sites', 'dashboard.html?type=manage']);
    }
    if (user && user.role === 'admin') {
        links.push(['users', 'User Management', 'dashboard.html?type=users']);
    }
    const navLinks = links.map(([k, l, href]) => `<a href="${href}" class="${k === activeKey ? 'on' : ''}">${l}</a>`).join('');

    const extraLinks = `<a href="site-records.html">Site Records &amp; Reports</a>`;
    const userBox = user ? `
        <div class="side-user">
            <b>${esc(user.full_name)}</b>
            <span>${esc(user.role.toUpperCase())}</span>
            <button type="button" id="btnSignOut">Sign Out</button>
        </div>
    ` : '';

    G('side').innerHTML = `<b class="br">Soledify</b><small>FIELDOPS SUITE</small>${navLinks}${extraLinks}${userBox}`;
    const so = G('btnSignOut');
    if (so) so.onclick = () => SoledifyApp.logout();
}

/* ---------- DASHBOARD (MySQL-backed) ---------- */
async function dash() {
    const typeParam = new URLSearchParams(location.search).get('type') || 'all';
    const visitTypeApi = typeParam === 'all' ? 'all' : (SoledifyApp.TYPE_CODE_MAP[typeParam] || 'all');

    const user = await SoledifyApp.ensureAuthenticated();
    if (!user) return;
    side(typeParam, user);
    const isAdmin = user.role === 'admin';
    const canManageCustomersSites = ['coordinator', 'admin'].includes(user.role);
    const adminSection = G('adminUsersSection');
    if (!isAdmin && adminSection) {
        adminSection.remove();
    }
    const coordSection = G('coordMgmtSection');
    if (!canManageCustomersSites && coordSection) {
        coordSection.remove();
    }
    const techSitesSection = G('techAssignedSitesSection');
    if (user.role !== 'technician' && techSitesSection) {
        techSitesSection.remove();
    }

    let flt = 'All';
    let evalFlt = 'all';
    let q = '';
    let fromDate = '';
    let toDate = '';

    const sts = ['Scheduled', 'In Progress', 'Returned', 'Submitted', 'Approved', 'Closed'];
    const COL = ['#94A3B8', '#F59E0B', '#C0392B', '#2563A8', '#0F4C3A', '#475569'];

    const SURVEY_TYPE_META = {
        pre: { page: 'pre-visit.html?new=1', newBtn: '+ New Pre-Installation Survey', title: 'Pre-Installation Survey Records' },
        post: { page: 'post-visit.html?new=1', newBtn: '+ New Post-Installation Survey', title: 'Post-Installation Survey Records' },
        om: { page: 'o&m.html?new=1', newBtn: '+ New Maintenance Survey', title: 'Maintenance Survey Records' }
    };

    const renderHero = (openCount) => {
        const hr = new Date().getHours();
        const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
        const firstName = user ? user.full_name.split(' ')[0] : 'User';
        const canCreate = Boolean(user && user.role === 'technician');
        const typeMeta = SURVEY_TYPE_META[typeParam] || null;
        const primaryCreateHtml = canCreate
            ? (typeMeta
                ? `<a class="btn btn-accent" id="dashNewSurvey" href="${typeMeta.page}">${typeMeta.newBtn}</a>`
                : `<button type="button" class="btn btn-accent" id="dashCreateNew">+ Create New Visit</button>`)
            : '';

        G('hero').innerHTML = `
            <div>
                <small>${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · Live MySQL Data</small>
                <h1>${greet}, ${esc(firstName)}</h1>
                <p>${openCount} open site visit(s) in current scope.</p>
            </div>
            <div class="hero-actions">
                ${primaryCreateHtml}
                ${canManageCustomersSites && typeParam !== 'manage' ? `<a class="btn s" id="heroManageBtn" href="dashboard.html?type=manage" style="border-color:#fff">Customers &amp; Sites</a>` : ''}
                ${isAdmin && typeParam !== 'users' ? `<a class="btn s" id="heroUserMgmtBtn" href="dashboard.html?type=users" style="border-color:#fff">User Management</a>` : ''}
                ${typeParam === 'users' || typeParam === 'manage' ? `<a class="btn s" href="dashboard.html" style="border-color:#fff">Back to Surveys</a>` : ''}
                <a class="btn s" href="site-records.html" style="border-color:#fff">Site Records &amp; Reports</a>
            </div>
        `;
        const cn = G('dashCreateNew');
        if (cn) {
            cn.onclick = () => SoledifyApp.openCreateNewModal(typeParam === 'all' ? 'pre' : typeParam, () => loadDashboard());
        }
        const listPanelHeading = document.querySelector('.grid > section.panel > h2');
        if (listPanelHeading && typeMeta) {
            listPanelHeading.innerHTML = `<span style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>${typeMeta.title}</span>${canCreate ? `<a class="btn btn-accent sm" id="panelNewSurvey" href="${typeMeta.page}">${typeMeta.newBtn}</a>` : ''}</span>`;
        }
    };

    const drawChips = () => {
        G('chips').innerHTML = ['All', ...sts].map(s => `<button class="chip ${s === flt ? 'on' : ''}" data-f="${s}">${s}</button>`).join('');
    };

    async function loadDashboard() {
        G('dashMsg').innerHTML = '<div class="alert info">Loading dashboard data from MySQL...</div>';
        G('kpis').innerHTML = ['Total visits', 'In progress', 'Pending review', 'Maintenance due']
            .map(l => `<div class="kpi"><span>${l}</span><b>…</b></div>`).join('');

        const params = new URLSearchParams();
        if (visitTypeApi !== 'all') params.set('visit_type', visitTypeApi);
        if (flt !== 'All') params.set('status', flt);
        if (evalFlt !== 'all') params.set('evaluation_status', evalFlt);
        if (fromDate) params.set('from_date', fromDate);
        if (toDate) params.set('to_date', toDate);
        if (q.trim()) params.set('q', q.trim());

        try {
            const data = await SoledifyApp.apiFetch(`/api/dashboard?${params.toString()}`);
            G('dashMsg').innerHTML = '';

            const k = data.kpis;
            const es = data.evaluation_summary || {};
            const openCount = (data.status_counts.Scheduled || 0) + (data.status_counts['In Progress'] || 0) + (data.status_counts.Returned || 0);
            renderHero(openCount);

            G('kpis').innerHTML = [
                ['Total visits', k.total_visits],
                ['In progress', k.in_progress],
                ['Pending review', k.pending_review],
                ['Maintenance due', k.maintenance_due]
            ].map(([l, n]) => `<div class="kpi"><span>${l}</span><b>${n}</b></div>`).join('');

            if (G('evalKpis')) {
                const evalTiles = [
                    ['Awaiting Evaluation', es.awaiting_evaluation || 0, 'Not Sent'],
                    ['Eval Sent / In Progress', (es.evaluation_sent || 0) + (es.evaluation_in_progress || 0), 'In Progress'],
                    ['Accepted Reports', es.evaluation_accepted || 0, 'Accepted'],
                    ['Rejected Reports', es.evaluation_rejected || 0, 'Rejected'],
                    ['Sites Needing Re-Survey', es.sites_needing_reattempt || 0, 'Rejected']
                ];
                G('evalKpis').innerHTML = evalTiles.map(([lbl, num, filterVal]) =>
                    `<button type="button" class="eval-tile ${evalFlt === filterVal ? 'on' : ''}" data-eval-tile="${filterVal}"><span>${lbl}</span><b>${num}</b></button>`
                ).join('');
                G('evalKpis').querySelectorAll('[data-eval-tile]').forEach(btn => {
                    btn.onclick = () => {
                        const target = btn.dataset.evalTile;
                        evalFlt = evalFlt === target ? 'all' : target;
                        if (G('evalFilter')) G('evalFilter').value = evalFlt;
                        loadDashboard();
                    };
                });
            }

            drawChips();

            const visits = data.visits || [];
            const canEditSurvey = Boolean(user && user.role === 'technician');
            const canReview = user && ['coordinator', 'reviewer', 'admin'].includes(user.role);

            G('list').innerHTML = visits.map(v => {
                const shortType = SoledifyApp.CODE_SHORT_MAP[v.visit_type] || 'pre';
                const isOpen = ['Scheduled', 'In Progress', 'Returned'].includes(v.status);
                const schedStr = v.scheduled_date ? new Date(v.scheduled_date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Unscheduled';
                const statusClass = 's-' + v.status.replace(/\s+/g, '');
                const evStatus = v.evaluation_status || 'Not Sent';
                const evClass = 'eval-' + evStatus.replace(/\s+/g, '');
                const isPre = v.visit_type === 'pre_installation';

                const actions = [];
                if (isOpen && canEditSurvey) {
                    const label = v.status === 'Scheduled' ? 'Open survey' : v.status === 'Returned' ? 'Fix & Resubmit' : 'Continue';
                    actions.push(`<a class="btn sm" href="${PAGE[shortType]}?visitId=${v.visit_id}">${label}</a>`);
                } else if (v.status === 'Submitted' && canReview) {
                    actions.push(`<button type="button" class="btn sm" data-review-id="${v.visit_id}">Inspect &amp; Review</button>`);
                }
                if (isPre && v.status === 'Approved' && evStatus === 'Not Sent' && canEditSurvey) {
                    actions.push(`<button type="button" class="btn btn-accent sm" data-eval-id="${v.visit_id}">Send for Evaluation</button>`);
                } else if (isPre && ['Sent', 'In Progress', 'Accepted', 'Rejected'].includes(evStatus)) {
                    actions.push(`<button type="button" class="btn s sm" data-eval-id="${v.visit_id}">Evaluation Details</button>`);
                }
                if (isPre && evStatus === 'Rejected' && v.is_latest_pre_attempt && canEditSurvey) {
                    actions.push(`<button type="button" class="btn sm" data-reattempt-site="${v.site_id}">Start New Attempt</button>`);
                }
                actions.push(`<a class="btn s sm" href="site-records.html?visitId=${v.visit_id}">Records</a>`);

                return `
                    <article class="vc">
                        <div class="r1">
                            <b>${esc(v.visit_code || 'VIS-' + v.visit_id)}</b>
                            <small>${esc(v.customer_code || '')}</small>
                            <span class="tag t-${shortType}">${esc(TN[v.visit_type] || v.visit_type)}</span>
                            ${isPre ? `<span class="att-badge">Attempt #${v.attempt_number || 1}${v.site_attempt_count > 1 ? ` of ${v.site_attempt_count}` : ''}</span>` : ''}
                            ${isPre ? `<span class="ev-badge ${evClass}">Eval: ${esc(evStatus)}</span>` : ''}
                            ${isPre && v.handoff_status ? `<span class="att-badge">Handoff: ${esc(v.handoff_code ? `${v.handoff_code} · ${v.handoff_status}` : v.handoff_status)}</span>` : ''}
                            <span class="st ${statusClass}">${esc(v.status)}</span>
                        </div>
                        <h3>${esc(v.customer_name)} — ${esc(v.project_name || 'Solar Project')}</h3>
                        <p>${esc(v.site_address)}${v.city ? ', ' + esc(v.city) : ''}${v.system_capacity_kw ? ` · ${v.system_capacity_kw} kWp` : ''}</p>
                        ${v.status === 'Returned' && v.reviewer_comments ? `<p style="color:var(--er)"><b>Returned note:</b> ${esc(v.reviewer_comments)}</p>` : ''}
                        ${isPre && evStatus === 'Rejected' && v.rejection_reason ? `<p style="color:var(--er)"><b>Team 2 Rejected:</b> ${esc(v.rejection_reason)}</p>` : ''}
                        ${isPre && evStatus === 'Accepted' && v.external_quotation_ref ? `<p style="color:var(--ok)"><b>Quotation Ref:</b> ${esc(v.external_quotation_ref)}${v.external_quotation_url ? ` · <a href="${esc(v.external_quotation_url)}" target="_blank" rel="noopener" style="text-decoration:underline">Open Quotation</a>` : ''}</p>` : ''}
                        <div class="r2">
                            <small>${esc(schedStr)} · Tech: ${esc(v.technician_name)}</small>
                            <div style="display:flex;gap:6px;flex-wrap:wrap">${actions.join('')}</div>
                        </div>
                    </article>
                `;
            }).join('') || '<p class="mu">No visits found in database for the selected filters.</p>';

            G('list').querySelectorAll('[data-review-id]').forEach(btn => {
                btn.onclick = () => SoledifyApp.openReviewModal(Number(btn.dataset.reviewId), () => loadDashboard());
            });
            G('list').querySelectorAll('[data-eval-id]').forEach(btn => {
                btn.onclick = () => SoledifyApp.openEvaluationModal(Number(btn.dataset.evalId), () => loadDashboard());
            });
            G('list').querySelectorAll('[data-reattempt-site]').forEach(btn => {
                btn.onclick = async () => {
                    btn.disabled = true;
                    try {
                        const created = await SoledifyApp.startNewPreAttempt(Number(btn.dataset.reattemptSite));
                        location.href = `pre-visit.html?visitId=${created.visit_id}`;
                    } catch (err) {
                        alert(err.message);
                        btn.disabled = false;
                    }
                };
            });

            // Donut chart using exact same status_counts & total_visits
            const total = k.total_visits;
            const cnt = sts.map(s => data.status_counts[s] || 0);
            const C = 2 * Math.PI * 40;
            let off = 0;
            const circles = total > 0 ? cnt.map((n, i) => {
                const L = (n / total) * C;
                const svg = `<circle cx="50" cy="50" r="40" fill="none" stroke="${COL[i]}" stroke-width="14" stroke-dasharray="${L} ${C - L}" stroke-dashoffset="${-off}"/>`;
                off += L;
                return svg;
            }).join('') : `<circle cx="50" cy="50" r="40" fill="none" stroke="#e2e8f0" stroke-width="14"/>`;

            G('donut').innerHTML = `
                <svg viewBox="0 0 100 100" class="dn">
                    <g transform="rotate(-90 50 50)">${circles}</g>
                    <text x="50" y="52" text-anchor="middle" font-size="16" font-weight="700">${total}</text>
                    <text x="50" y="62" text-anchor="middle" font-size="6">TOTAL VISITS</text>
                </svg>
                <ul class="lg">${sts.map((s, i) => `<li><i style="background:${COL[i]}"></i>${s}: ${cnt[i]}</li>`).join('')}</ul>
            `;
        } catch (err) {
            renderHero(0);
            G('dashMsg').innerHTML = `<div class="alert err">Failed to load dashboard: ${esc(err.message)} <button type="button" class="btn sm s" id="dashRetry" style="margin-left:8px">Retry</button></div>`;
            G('kpis').innerHTML = '';
            G('list').innerHTML = '';
            const retry = G('dashRetry');
            if (retry) retry.onclick = loadDashboard;
        }
    }

    async function renderCoordinatorManagement() {
        const host = G('coordMgmtSection');
        if (!host || !canManageCustomersSites) return;

        host.hidden = false;
        host.innerHTML = `
            <div class="admin-users-head">
                <div>
                    <h2>Customer, Site &amp; Technician Assignment Management</h2>
                    <small>Manage customers, add multiple solar sites per customer, and assign or reassign Technicians in MySQL.</small>
                </div>
                <button type="button" class="btn s sm" id="cmRefreshAllBtn">Refresh All</button>
            </div>
            <div class="coord-split">
                <div class="subpanel">
                    <div class="admin-users-head" style="margin-bottom:8px">
                        <h3 style="font-size:16px">1. Customers</h3>
                        <button type="button" class="btn s sm" id="cmResetCustBtn" hidden>Cancel Edit</button>
                    </div>
                    <form id="cmCustomerForm" class="admin-user-form" novalidate>
                        <input type="hidden" id="cmCustEditId" value="">
                        <div id="cmCustErr" class="alert err" hidden></div>
                        <div id="cmCustDupBox" class="dup-box" hidden></div>
                        <div id="cmCustOk" class="alert ok" hidden></div>
                        <div class="admin-form-grid">
                            <div class="fg" style="margin:0">
                                <label for="cmCustName">Full Name *</label>
                                <input id="cmCustName" type="text" required minlength="2" maxlength="100" placeholder="Customer full name">
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="cmCustPhone">Phone</label>
                                <input id="cmCustPhone" type="tel" maxlength="15" placeholder="+919822001122">
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="cmCustEmail">Email</label>
                                <input id="cmCustEmail" type="email" maxlength="150" placeholder="customer@example.com">
                            </div>
                        </div>
                        <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin-top:10px">
                            <div class="fg" style="margin:0;flex:1;min-width:220px">
                                <label for="cmCustAddress">Address</label>
                                <input id="cmCustAddress" type="text" maxlength="1000" placeholder="Street, city, state">
                            </div>
                            <button type="submit" class="btn" id="cmCustSubmitBtn">Add Customer</button>
                        </div>
                    </form>
                    <div class="admin-filter-row">
                        <input id="cmCustSearch" type="text" placeholder="Search customers by code, name, phone, or email">
                    </div>
                    <div class="users-table-wrap">
                        <table class="users-table">
                            <thead>
                                <tr>
                                    <th>Code</th>
                                    <th>Customer</th>
                                    <th>Contact</th>
                                    <th>Sites</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody id="cmCustomersBody">
                                <tr><td colspan="5" class="mu">Loading customers...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="subpanel">
                    <div class="admin-users-head" style="margin-bottom:8px">
                        <h3 style="font-size:16px">2. Sites &amp; Technician Assignment</h3>
                        <button type="button" class="btn s sm" id="cmResetSiteBtn" hidden>Cancel Edit</button>
                    </div>
                    <form id="cmSiteForm" class="admin-user-form" novalidate>
                        <input type="hidden" id="cmSiteEditId" value="">
                        <div id="cmSiteErr" class="alert err" hidden></div>
                        <div id="cmSiteOk" class="alert ok" hidden></div>
                        <div class="admin-form-grid">
                            <div class="fg" style="margin:0">
                                <label for="smCustomerId">Customer *</label>
                                <select id="smCustomerId" required>
                                    <option value="">Select customer...</option>
                                </select>
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="smProjectName">Site / Project Name *</label>
                                <input id="smProjectName" type="text" required maxlength="150" placeholder="e.g. Baner Warehouse Rooftop">
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="smTechId">Assign Technician</label>
                                <select id="smTechId">
                                    <option value="">Unassigned</option>
                                </select>
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="smAddress">Site Address *</label>
                                <input id="smAddress" type="text" required maxlength="1000" placeholder="Plot / street address">
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="smCity">City</label>
                                <input id="smCity" type="text" maxlength="100" placeholder="City">
                            </div>
                            <div class="fg" style="margin:0">
                                <label for="smState">State</label>
                                <input id="smState" type="text" maxlength="100" placeholder="State">
                            </div>
                        </div>
                        <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin-top:10px">
                            <div class="fg" style="margin:0;max-width:200px">
                                <label for="smCapacity">System Capacity (kWp)</label>
                                <input id="smCapacity" type="number" step="0.01" min="0.01" placeholder="e.g. 15.5">
                            </div>
                            <button type="submit" class="btn" id="cmSiteSubmitBtn">Add Site</button>
                        </div>
                    </form>
                    <div id="cmAssignMsg"></div>
                    <div class="admin-filter-row">
                        <input id="cmSiteSearch" type="text" placeholder="Search sites by code, project, address, city, or customer">
                        <select id="cmSiteCustFilter">
                            <option value="">All customers</option>
                        </select>
                        <select id="cmSiteTechFilter">
                            <option value="">All technicians</option>
                            <option value="unassigned">Unassigned only</option>
                        </select>
                    </div>
                    <div class="users-table-wrap">
                        <table class="users-table">
                            <thead>
                                <tr>
                                    <th>Site</th>
                                    <th>Customer</th>
                                    <th>Assigned Technician</th>
                                    <th>Visits</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody id="cmSitesBody">
                                <tr><td colspan="5" class="mu">Loading sites...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        let customersData = [];
        let sitesData = [];
        let techUsersData = [];
        let savingCust = false;
        let savingSite = false;

        const custErr = G('cmCustErr');
        const custDup = G('cmCustDupBox');
        const custOk = G('cmCustOk');
        const siteErr = G('cmSiteErr');
        const siteOk = G('cmSiteOk');
        const assignMsg = G('cmAssignMsg');

        function populateDropdowns() {
            const custOpts = customersData.map(c => `<option value="${c.customer_id}">${esc(c.customer_code || '#' + c.customer_id)} — ${esc(c.full_name)}</option>`).join('');
            const prevSmCust = G('smCustomerId').value;
            const prevFilterCust = G('cmSiteCustFilter').value;
            G('smCustomerId').innerHTML = `<option value="">Select customer...</option>${custOpts}`;
            G('cmSiteCustFilter').innerHTML = `<option value="">All customers</option>${custOpts}`;
            if (prevSmCust) G('smCustomerId').value = prevSmCust;
            if (prevFilterCust) G('cmSiteCustFilter').value = prevFilterCust;

            const techOpts = techUsersData.map(t => `<option value="${t.user_id}">${esc(t.full_name)} (${esc(t.email)})</option>`).join('');
            const prevSmTech = G('smTechId').value;
            const prevFilterTech = G('cmSiteTechFilter').value;
            G('smTechId').innerHTML = `<option value="">Unassigned</option>${techOpts}`;
            G('cmSiteTechFilter').innerHTML = `<option value="">All technicians</option><option value="unassigned">Unassigned only</option>${techOpts}`;
            if (prevSmTech) G('smTechId').value = prevSmTech;
            if (prevFilterTech) G('cmSiteTechFilter').value = prevFilterTech;
        }

        function drawCustomersTable() {
            const term = (G('cmCustSearch')?.value || '').trim().toLowerCase();
            const list = customersData.filter(c => !term || `${c.customer_code} ${c.full_name} ${c.phone || ''} ${c.email || ''}`.toLowerCase().includes(term));
            const tbody = G('cmCustomersBody');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="5" class="mu">No customers found. Use Add Customer above to create one.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(c => `
                <tr data-cust-row="${c.customer_id}">
                    <td><b>${esc(c.customer_code || '#' + c.customer_id)}</b></td>
                    <td><b>${esc(c.full_name)}</b><div><small>${esc(c.address || '—')}</small></div></td>
                    <td><div>${esc(c.phone || '—')}</div><small>${esc(c.email || '—')}</small></td>
                    <td><b>${Number(c.site_count || 0)}</b> site(s)</td>
                    <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                            <button type="button" class="btn sm s" data-filter-cust-sites="${c.customer_id}">Sites</button>
                            <button type="button" class="btn sm s" data-edit-cust="${c.customer_id}">Edit</button>
                        </div>
                    </td>
                </tr>
            `).join('');

            tbody.querySelectorAll('[data-edit-cust]').forEach(btn => {
                btn.onclick = () => {
                    const c = customersData.find(x => x.customer_id === Number(btn.dataset.editCust));
                    if (!c) return;
                    G('cmCustEditId').value = String(c.customer_id);
                    G('cmCustName').value = c.full_name || '';
                    G('cmCustPhone').value = c.phone || '';
                    G('cmCustEmail').value = c.email || '';
                    G('cmCustAddress').value = c.address || '';
                    G('cmCustSubmitBtn').textContent = 'Save Customer';
                    G('cmResetCustBtn').hidden = false;
                    custErr.hidden = true;
                    custDup.hidden = true;
                    custOk.hidden = true;
                };
            });

            tbody.querySelectorAll('[data-filter-cust-sites]').forEach(btn => {
                btn.onclick = () => {
                    const cid = String(btn.dataset.filterCustSites);
                    G('cmSiteCustFilter').value = cid;
                    G('smCustomerId').value = cid;
                    drawSitesTable();
                    G('cmSiteForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                };
            });
        }

        function drawSitesTable() {
            const term = (G('cmSiteSearch')?.value || '').trim().toLowerCase();
            const custF = G('cmSiteCustFilter')?.value || '';
            const techF = G('cmSiteTechFilter')?.value || '';
            const list = sitesData.filter(s => {
                if (custF && String(s.customer_id) !== custF) return false;
                if (techF === 'unassigned' && s.assigned_technician_id !== null) return false;
                if (techF && techF !== 'unassigned' && String(s.assigned_technician_id) !== techF) return false;
                if (term && !`${s.site_code} ${s.project_name} ${s.site_address} ${s.city || ''} ${s.customer_name} ${s.assigned_technician_name || ''}`.toLowerCase().includes(term)) return false;
                return true;
            });

            const tbody = G('cmSitesBody');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="5" class="mu">No matching sites found.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(s => {
                const techOpts = `<option value="">Unassigned</option>` + techUsersData.map(t =>
                    `<option value="${t.user_id}" ${Number(s.assigned_technician_id) === t.user_id ? 'selected' : ''}>${esc(t.full_name)}</option>`
                ).join('');
                return `
                    <tr data-site-row="${s.site_id}">
                        <td>
                            <b>${esc(s.site_code || '#' + s.site_id)}</b> · ${esc(s.project_name || 'Site')}
                            <div><small>${esc(s.site_address)}${s.city ? ', ' + esc(s.city) : ''}${s.state ? ', ' + esc(s.state) : ''}${s.system_capacity_kw ? ` · ${s.system_capacity_kw} kWp` : ''}</small></div>
                        </td>
                        <td><b>${esc(s.customer_name)}</b><div><small>${esc(s.customer_code || '')}</small></div></td>
                        <td>
                            <div>${s.assigned_technician_name ? `<span class="site-assigned-badge">${esc(s.assigned_technician_name)}</span>` : '<span class="site-unassigned-badge">Unassigned</span>'}</div>
                            <div style="margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                                <select aria-label="Assign technician for ${esc(s.site_code || s.site_id)}" data-site-tech="${s.site_id}">${techOpts}</select>
                                <button type="button" class="btn sm" data-assign-site="${s.site_id}">${s.assigned_technician_id ? 'Reassign' : 'Assign'}</button>
                            </div>
                        </td>
                        <td><b>${Number(s.visit_count || 0)}</b></td>
                        <td><button type="button" class="btn sm s" data-edit-site="${s.site_id}">Edit Site</button></td>
                    </tr>
                `;
            }).join('');

            tbody.querySelectorAll('[data-assign-site]').forEach(btn => {
                btn.onclick = async () => {
                    const sid = Number(btn.dataset.assignSite);
                    const sel = tbody.querySelector(`[data-site-tech="${sid}"]`);
                    assignMsg.innerHTML = '';
                    btn.disabled = true;
                    try {
                        const techVal = sel && sel.value ? Number(sel.value) : null;
                        const res = await SoledifyApp.apiFetch(`/api/sites/${sid}/assign`, {
                            method: 'PATCH',
                            body: JSON.stringify({ technician_id: techVal })
                        });
                        assignMsg.innerHTML = `<div class="alert ok">${esc(res.message)}</div>`;
                        await loadCoordData();
                    } catch (err) {
                        assignMsg.innerHTML = `<div class="alert err">${esc(err.message)}</div>`;
                    } finally {
                        btn.disabled = false;
                    }
                };
            });

            tbody.querySelectorAll('[data-edit-site]').forEach(btn => {
                btn.onclick = () => {
                    const s = sitesData.find(x => x.site_id === Number(btn.dataset.editSite));
                    if (!s) return;
                    G('cmSiteEditId').value = String(s.site_id);
                    G('smCustomerId').value = String(s.customer_id);
                    G('smProjectName').value = s.project_name || '';
                    G('smAddress').value = s.site_address || '';
                    G('smCity').value = s.city || '';
                    G('smState').value = s.state || '';
                    G('smCapacity').value = s.system_capacity_kw || '';
                    G('smTechId').value = s.assigned_technician_id ? String(s.assigned_technician_id) : '';
                    G('cmSiteSubmitBtn').textContent = 'Save Site';
                    G('cmResetSiteBtn').hidden = false;
                    siteErr.hidden = true;
                    siteOk.hidden = true;
                };
            });
        }

        async function loadCoordData() {
            const [cRes, sRes, tRes] = await Promise.all([
                SoledifyApp.apiFetch('/api/customers'),
                SoledifyApp.apiFetch('/api/sites'),
                SoledifyApp.apiFetch('/api/auth/users?role=technician')
            ]);
            customersData = cRes.data || [];
            sitesData = sRes.data || [];
            techUsersData = tRes.data || [];
            populateDropdowns();
            drawCustomersTable();
            drawSitesTable();
        }

        function resetCustomerForm() {
            G('cmCustomerForm').reset();
            G('cmCustEditId').value = '';
            G('cmCustSubmitBtn').textContent = 'Add Customer';
            G('cmResetCustBtn').hidden = true;
            custDup.hidden = true;
        }

        function resetSiteForm() {
            G('cmSiteForm').reset();
            G('cmSiteEditId').value = '';
            G('cmSiteSubmitBtn').textContent = 'Add Site';
            G('cmResetSiteBtn').hidden = true;
        }

        G('cmResetCustBtn').onclick = () => { resetCustomerForm(); custErr.hidden = true; custOk.hidden = true; };
        G('cmResetSiteBtn').onclick = () => { resetSiteForm(); siteErr.hidden = true; siteOk.hidden = true; };
        G('cmRefreshAllBtn').onclick = loadCoordData;
        G('cmCustSearch').oninput = drawCustomersTable;
        G('cmSiteSearch').oninput = drawSitesTable;
        G('cmSiteCustFilter').onchange = drawSitesTable;
        G('cmSiteTechFilter').onchange = drawSitesTable;

        async function submitCustomer(confirmNew = false) {
            if (savingCust) return;
            custErr.hidden = true;
            custDup.hidden = true;
            custOk.hidden = true;

            const editId = G('cmCustEditId').value;
            const full_name = G('cmCustName').value.trim();
            const phone = G('cmCustPhone').value.trim() || null;
            const email = G('cmCustEmail').value.trim() || null;
            const address = G('cmCustAddress').value.trim() || null;

            if (full_name.length < 2) {
                custErr.textContent = 'Customer Full Name must be at least 2 characters.';
                custErr.hidden = false;
                return;
            }
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                custErr.textContent = 'Please enter a valid customer email address.';
                custErr.hidden = false;
                return;
            }

            savingCust = true;
            G('cmCustSubmitBtn').disabled = true;
            try {
                if (editId) {
                    const res = await SoledifyApp.apiFetch(`/api/customers/${editId}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ full_name, phone, email, address })
                    });
                    resetCustomerForm();
                    custOk.textContent = `Updated customer "${res.data.full_name}" (${res.data.customer_code}).`;
                    custOk.hidden = false;
                } else {
                    const res = await SoledifyApp.apiFetch('/api/customers', {
                        method: 'POST',
                        body: JSON.stringify({ full_name, phone, email, address, confirm_new: confirmNew })
                    });
                    resetCustomerForm();
                    custOk.textContent = `Created customer "${res.data.full_name}" (${res.data.customer_code}).`;
                    custOk.hidden = false;
                }
                await loadCoordData();
            } catch (err) {
                if (err.data && err.data.code === 'DUPLICATE_CANDIDATES' && Array.isArray(err.data.matches)) {
                    custDup.innerHTML = `
                        <b>Possible matching customer(s) found:</b>
                        ${err.data.matches.map(m => `<div class="dup-item"><span><b>${esc(m.full_name)}</b> (${esc(m.customer_code)}) · ${esc(m.phone || '—')}</span></div>`).join('')}
                        <div style="margin-top:8px"><button type="button" class="btn sm" id="cmConfirmDupCustBtn">Create as New Customer Anyway</button></div>
                    `;
                    custDup.hidden = false;
                    G('cmConfirmDupCustBtn').onclick = () => submitCustomer(true);
                } else {
                    custErr.textContent = err.message;
                    custErr.hidden = false;
                }
            } finally {
                savingCust = false;
                G('cmCustSubmitBtn').disabled = false;
            }
        }

        G('cmCustomerForm').onsubmit = e => {
            e.preventDefault();
            submitCustomer(false);
        };

        G('cmSiteForm').onsubmit = async e => {
            e.preventDefault();
            if (savingSite) return;
            siteErr.hidden = true;
            siteOk.hidden = true;

            const editId = G('cmSiteEditId').value;
            const customer_id = Number(G('smCustomerId').value);
            const project_name = G('smProjectName').value.trim();
            const site_address = G('smAddress').value.trim();
            const city = G('smCity').value.trim() || null;
            const state = G('smState').value.trim() || null;
            const capRaw = G('smCapacity').value.trim();
            const system_capacity_kw = capRaw ? Number(capRaw) : null;
            const techRaw = G('smTechId').value;
            const assigned_technician_id = techRaw ? Number(techRaw) : null;

            if (!customer_id) {
                siteErr.textContent = 'Please select a customer for this site.';
                siteErr.hidden = false;
                return;
            }
            if (!project_name || !site_address) {
                siteErr.textContent = 'Site Project Name and Address are required.';
                siteErr.hidden = false;
                return;
            }

            savingSite = true;
            G('cmSiteSubmitBtn').disabled = true;
            try {
                const payload = {
                    customer_id,
                    project_name,
                    site_address,
                    city,
                    state,
                    system_capacity_kw,
                    assigned_technician_id
                };
                if (editId) {
                    const res = await SoledifyApp.apiFetch(`/api/sites/${editId}`, {
                        method: 'PATCH',
                        body: JSON.stringify(payload)
                    });
                    resetSiteForm();
                    siteOk.textContent = `Updated site "${res.data.project_name}" (${res.data.site_code}).`;
                } else {
                    const res = await SoledifyApp.apiFetch('/api/sites', {
                        method: 'POST',
                        body: JSON.stringify(payload)
                    });
                    resetSiteForm();
                    siteOk.textContent = `Created site "${res.data.project_name}" (${res.data.site_code}).`;
                }
                siteOk.hidden = false;
                await loadCoordData();
            } catch (err) {
                siteErr.textContent = err.message;
                siteErr.hidden = false;
            } finally {
                savingSite = false;
                G('cmSiteSubmitBtn').disabled = false;
            }
        };

        await loadCoordData();
    }

    async function renderTechnicianAssignedSites() {
        const host = G('techAssignedSitesSection');
        if (!host || user.role !== 'technician') return;
        try {
            const res = await SoledifyApp.apiFetch('/api/sites');
            const sites = res.data || [];
            host.hidden = false;
            host.innerHTML = `
                <div class="admin-users-head">
                    <div>
                        <h2>My Assigned Sites</h2>
                        <small>Sites assigned specifically to you (${esc(user.full_name)}). Other technicians' sites are hidden.</small>
                    </div>
                </div>
                ${!sites.length ? '<p class="mu">No sites assigned to your account yet.</p>' : `
                    <div class="users-table-wrap">
                        <table class="users-table">
                            <thead>
                                <tr>
                                    <th>Site</th>
                                    <th>Customer</th>
                                    <th>Address &amp; Capacity</th>
                                    <th>Visits</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${sites.map(s => `
                                    <tr>
                                        <td><b>${esc(s.site_code || '#' + s.site_id)}</b><br><small>${esc(s.project_name || 'Solar Site')}</small></td>
                                        <td><b>${esc(s.customer_name)}</b><br><small>${esc(s.customer_code || '')}</small></td>
                                        <td><small>${esc(s.site_address)}${s.city ? ', ' + esc(s.city) : ''}${s.system_capacity_kw ? ` · ${s.system_capacity_kw} kWp` : ''}</small></td>
                                        <td><b>${Number(s.visit_count || 0)}</b></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            `;
        } catch {
            host.hidden = true;
        }
    }

    async function renderAdminUserManagement() {
        const host = G('adminUsersSection');
        if (!host || !isAdmin) return;

        host.hidden = false;
        host.innerHTML = `
            <div class="admin-users-head">
                <div>
                    <h2>User Management (Admin Only)</h2>
                    <small>Create Technician, Coordinator, Reviewer, or Admin accounts and manage roles or active access via live MySQL APIs.</small>
                </div>
                <button type="button" class="btn s sm" id="auRefreshBtn">Refresh Users</button>
            </div>

            <form id="adminCreateUserForm" class="admin-user-form" novalidate>
                <h3 style="margin-bottom:10px;font-size:15px">Create New User</h3>
                <div id="auCreateErr" class="alert err" hidden></div>
                <div id="auCreateOk" class="alert ok" hidden></div>
                <div class="admin-form-grid">
                    <div class="fg" style="margin:0">
                        <label for="auName">Full Name</label>
                        <input id="auName" type="text" required minlength="2" maxlength="100" placeholder="e.g. Rohan Deshmukh">
                    </div>
                    <div class="fg" style="margin:0">
                        <label for="auEmail">Email Address</label>
                        <input id="auEmail" type="email" required maxlength="150" placeholder="user@soledify.local">
                    </div>
                    <div class="fg" style="margin:0">
                        <label for="auRole">Role</label>
                        <select id="auRole">
                            <option value="technician">Technician</option>
                            <option value="coordinator">Coordinator</option>
                            <option value="reviewer">Reviewer</option>
                            <option value="admin">Admin</option>
                        </select>
                    </div>
                    <div class="fg" style="margin:0">
                        <label for="auPassword">Password</label>
                        <div class="pw-wrap">
                            <input id="auPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Strong password">
                            <button type="button" class="pw-toggle" data-au-pw="auPassword">Show</button>
                        </div>
                    </div>
                    <div class="fg" style="margin:0">
                        <label for="auConfirmPassword">Confirm Password</label>
                        <div class="pw-wrap">
                            <input id="auConfirmPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Re-enter password">
                            <button type="button" class="pw-toggle" data-au-pw="auConfirmPassword">Show</button>
                        </div>
                    </div>
                    <div class="fg" style="margin:0">
                        <label for="auActive">Initial Status</label>
                        <select id="auActive">
                            <option value="true">Active</option>
                            <option value="false">Inactive</option>
                        </select>
                    </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px">
                    <small>Password rule: 8+ chars with uppercase, lowercase, number &amp; special character.</small>
                    <button type="submit" class="btn" id="auCreateBtn">Create User</button>
                </div>
            </form>

            <div id="auTableMsg"></div>
            <div class="admin-filter-row">
                <input id="auSearch" type="text" placeholder="Filter users by name or email">
                <select id="auFilterRole">
                    <option value="all">All roles</option>
                    <option value="technician">Technician</option>
                    <option value="coordinator">Coordinator</option>
                    <option value="reviewer">Reviewer</option>
                    <option value="admin">Admin</option>
                </select>
                <select id="auFilterStatus">
                    <option value="all">All statuses</option>
                    <option value="1">Active only</option>
                    <option value="0">Inactive only</option>
                </select>
            </div>
            <div class="users-table-wrap">
                <table class="users-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>User</th>
                            <th>Role</th>
                            <th>Status</th>
                            <th>Last Login</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody id="auTableBody">
                        <tr><td colspan="6" class="mu">Loading users...</td></tr>
                    </tbody>
                </table>
            </div>
        `;

        const createForm = G('adminCreateUserForm');
        const createErr = G('auCreateErr');
        const createOk = G('auCreateOk');
        const createBtn = G('auCreateBtn');
        const tableMsg = G('auTableMsg');
        const tbody = G('auTableBody');
        let allUsers = [];
        let creatingUser = false;

        host.querySelectorAll('[data-au-pw]').forEach(btn => {
            btn.onclick = () => {
                const inp = G(btn.dataset.auPw);
                if (!inp) return;
                const show = inp.type === 'password';
                inp.type = show ? 'text' : 'password';
                btn.textContent = show ? 'Hide' : 'Show';
            };
        });

        const drawUsersTable = () => {
            const term = (G('auSearch')?.value || '').trim().toLowerCase();
            const roleF = G('auFilterRole')?.value || 'all';
            const statusF = G('auFilterStatus')?.value || 'all';

            const filtered = allUsers.filter(u => {
                if (roleF !== 'all' && u.role !== roleF) return false;
                if (statusF !== 'all' && String(Number(u.is_active)) !== statusF) return false;
                if (term && !`${u.full_name} ${u.email}`.toLowerCase().includes(term)) return false;
                return true;
            });

            if (!filtered.length) {
                tbody.innerHTML = '<tr><td colspan="6" class="mu">No matching users found.</td></tr>';
                return;
            }

            tbody.innerHTML = filtered.map(u => {
                const active = Number(u.is_active) === 1;
                const isSelf = u.user_id === user.user_id;
                const lastLogin = u.last_login_at
                    ? new Date(u.last_login_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                    : 'Never';
                const roleOpts = ['technician', 'coordinator', 'reviewer', 'admin']
                    .map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r.charAt(0).toUpperCase() + r.slice(1)}</option>`)
                    .join('');

                return `
                    <tr data-user-row="${u.user_id}">
                        <td><b>#${u.user_id}</b></td>
                        <td>
                            <b>${esc(u.full_name)}</b> ${isSelf ? '<span class="att-badge">You</span>' : ''}
                            <div><small>${esc(u.email)}</small></div>
                        </td>
                        <td>
                            <span class="role-badge role-${esc(u.role)}">${esc(u.role)}</span>
                            <div style="margin-top:4px">
                                <select aria-label="Role for ${esc(u.email)}" data-role-select="${u.user_id}">${roleOpts}</select>
                            </div>
                        </td>
                        <td><span class="${active ? 'status-active' : 'status-inactive'}">${active ? 'Active' : 'Inactive'}</span></td>
                        <td><small>${esc(lastLogin)}</small></td>
                        <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap">
                                <button type="button" class="btn sm s" data-save-role="${u.user_id}">Save Role</button>
                                <button type="button" class="btn sm ${active ? 'danger' : ''}" data-toggle-active="${u.user_id}" data-next-active="${active ? '0' : '1'}" ${isSelf && active ? 'disabled title="Cannot deactivate your own account"' : ''}>
                                    ${active ? 'Deactivate' : 'Activate'}
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

            tbody.querySelectorAll('[data-save-role]').forEach(btn => {
                btn.onclick = async () => {
                    const uid = Number(btn.dataset.saveRole);
                    const sel = tbody.querySelector(`[data-role-select="${uid}"]`);
                    if (!sel) return;
                    tableMsg.innerHTML = '';
                    btn.disabled = true;
                    try {
                        const res = await SoledifyApp.apiFetch(`/api/auth/users/${uid}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ role: sel.value })
                        });
                        tableMsg.innerHTML = `<div class="alert ok">Updated ${esc(res.data.full_name)} role to <b>${esc(res.data.role)}</b>.</div>`;
                        await fetchUsersList();
                    } catch (err) {
                        tableMsg.innerHTML = `<div class="alert err">${esc(err.message)}</div>`;
                    } finally {
                        btn.disabled = false;
                    }
                };
            });

            tbody.querySelectorAll('[data-toggle-active]').forEach(btn => {
                btn.onclick = async () => {
                    const uid = Number(btn.dataset.toggleActive);
                    const nextActive = btn.dataset.nextActive === '1';
                    tableMsg.innerHTML = '';
                    btn.disabled = true;
                    try {
                        const res = await SoledifyApp.apiFetch(`/api/auth/users/${uid}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ is_active: nextActive })
                        });
                        tableMsg.innerHTML = `<div class="alert ok">${esc(res.data.full_name)} is now <b>${Number(res.data.is_active) === 1 ? 'Active' : 'Inactive'}</b>.</div>`;
                        await fetchUsersList();
                    } catch (err) {
                        tableMsg.innerHTML = `<div class="alert err">${esc(err.message)}</div>`;
                    } finally {
                        btn.disabled = false;
                    }
                };
            });
        };

        async function fetchUsersList() {
            tbody.innerHTML = '<tr><td colspan="6" class="mu">Loading users from MySQL...</td></tr>';
            try {
                const res = await SoledifyApp.apiFetch('/api/auth/users?include_inactive=1');
                allUsers = res.data || [];
                drawUsersTable();
            } catch (err) {
                tbody.innerHTML = `<tr><td colspan="6"><div class="alert err" style="margin:0">${esc(err.message)}</div></td></tr>`;
            }
        }

        createForm.onsubmit = async e => {
            e.preventDefault();
            if (creatingUser) return;
            createErr.hidden = true;
            createOk.hidden = true;

            const fullName = (G('auName')?.value || '').trim();
            const email = (G('auEmail')?.value || '').trim().toLowerCase();
            const role = G('auRole')?.value || 'technician';
            const password = G('auPassword')?.value || '';
            const confirmPassword = G('auConfirmPassword')?.value || '';
            const isActive = G('auActive')?.value !== 'false';

            const err = SoledifyApp.validateUserForm({ fullName, email, password, confirmPassword });
            if (err) {
                createErr.textContent = err;
                createErr.hidden = false;
                return;
            }

            creatingUser = true;
            createBtn.disabled = true;
            createBtn.textContent = 'Creating...';

            try {
                const res = await SoledifyApp.apiFetch('/api/auth/users', {
                    method: 'POST',
                    body: JSON.stringify({
                        full_name: fullName,
                        email,
                        password,
                        role,
                        is_active: isActive
                    })
                });
                createForm.reset();
                createOk.textContent = `User "${res.data.full_name}" (${res.data.email}) created as ${res.data.role}.`;
                createOk.hidden = false;
                await fetchUsersList();
            } catch (apiErr) {
                createErr.textContent = apiErr.message;
                createErr.hidden = false;
            } finally {
                creatingUser = false;
                createBtn.disabled = false;
                createBtn.textContent = 'Create User';
            }
        };

        G('auRefreshBtn').onclick = fetchUsersList;
        G('auSearch').oninput = drawUsersTable;
        G('auFilterRole').onchange = drawUsersTable;
        G('auFilterStatus').onchange = drawUsersTable;

        await fetchUsersList();
    }

    if (typeParam === 'manage') {
        ['q', 'kpis', 'evalKpis'].forEach(id => { if (G(id)) G(id).hidden = true; });
        const gridEl = document.querySelector('.grid');
        if (gridEl) gridEl.hidden = true;

        if (!canManageCustomersSites) {
            renderHero(0);
            G('dashMsg').innerHTML = '<div class="alert err">Access denied: Customer, Site &amp; Assignment Management is restricted to Coordinator and Administrator accounts only.</div>';
            return;
        }
        renderHero(0);
        await renderCoordinatorManagement();
        return;
    }

    if (typeParam === 'users') {
        ['q', 'kpis', 'evalKpis'].forEach(id => { if (G(id)) G(id).hidden = true; });
        const gridEl = document.querySelector('.grid');
        if (gridEl) gridEl.hidden = true;

        if (!isAdmin) {
            renderHero(0);
            G('dashMsg').innerHTML = '<div class="alert err">Access denied: User Management is restricted to Administrator accounts only.</div>';
            return;
        }
        renderHero(0);
        await renderAdminUserManagement();
        return;
    }

    drawChips();
    G('chips').onclick = e => { if (e.target.dataset.f) { flt = e.target.dataset.f; loadDashboard(); } };
    let searchTimer = null;
    G('q').oninput = e => {
        q = e.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(loadDashboard, 250);
    };
    G('fromDate').onchange = e => { fromDate = e.target.value; loadDashboard(); };
    G('toDate').onchange = e => { toDate = e.target.value; loadDashboard(); };
    if (G('evalFilter')) {
        G('evalFilter').onchange = e => { evalFlt = e.target.value; loadDashboard(); };
    }
    G('clearDates').onclick = () => {
        fromDate = '';
        toDate = '';
        evalFlt = 'all';
        G('fromDate').value = '';
        G('toDate').value = '';
        if (G('evalFilter')) G('evalFilter').value = 'all';
        loadDashboard();
    };

    loadDashboard();
    if (user.role === 'technician' && typeParam === 'all') {
        renderTechnicianAssignedSites();
    }
    if (canManageCustomersSites && typeParam === 'all') {
        renderCoordinatorManagement();
    }
    if (isAdmin && typeParam === 'all') {
        renderAdminUserManagement();
    }
}

/* ---------- SURVEY ENGINE ---------- */
let cur, newReg = null, pendingCheckinGps = null, currentUser = null, P, D = {}, F = {}, FM = {}, SF = {}, sigDirty = {}, step = 0, conf = 0, submitting = false;
const mk = ([k, l, spec, opt, cond]) => {
    const c = spec.split('+').map((tok, i) => {
        const [h, lab] = tok.split('@'), [t, o] = h.split(':');
        return { t, o: o ? o.split('|') : [], l: lab || '', k: k + '_' + i };
    });
    const tr = c.find(x => ['y', 'Y', 'pf'].includes(x.t)), tv = tr && c.some(x => x.t === 'r' || x.t === 'p') ? { y: 'No', Y: 'Yes', pf: 'Fail' }[tr.t] : null;
    return { k, l, opt: !!opt, cond, c, tr, tv };
};
const slots = x => x.t === 'c' && x.o.length ? x.o.map((c, j) => [x.k + '.' + j, c]) : [[x.k, '']];
const vis = pa => !pa.cond || D[pa.cond[0]] === pa.cond[1];
const shown = (pa, x) => pa.tv && (x.t === 'r' || x.t === 'p') ? D[pa.tr.k] === pa.tv : true;
const vs = i => i < P.length && P[i].ps.some(vis);
const go = (i, d) => { while (i >= 0 && i < P.length && !vs(i)) i += d; return i; };
const fkey = k => dk((cur && (cur.visitId || cur.draftId)) || 'draft', cur.type) + '|' + k;
const rad = (k, o, v) => `<div class="opts">${o.map(z => `<label><input type="radio" name="${k}" data-k="${k}" value="${z}" ${v === z ? 'checked' : ''}>${z}</label>`).join('')}</div>`;

function buildFieldMetaMap() {
    const map = {};
    P.forEach(sec => {
        sec.ps.forEach(pa => {
            pa.c.forEach(x => {
                map[x.k] = {
                    section_name: sec.t,
                    question_label: x.l ? `${pa.l} — ${x.l}` : pa.l,
                    param: pa,
                    comp: x
                };
                if (x.t === 'pfg') {
                    x.o.forEach((optName, j) => {
                        map[`${x.k}.${j}`] = {
                            section_name: sec.t,
                            question_label: `${pa.l} — ${optName}`,
                            param: pa,
                            comp: x
                        };
                    });
                }
                if (x.t === 'ci') {
                    ['in', 'out'].forEach(z => {
                        map[`${x.k}.${z}`] = {
                            section_name: sec.t,
                            question_label: `${pa.l} (${z === 'in' ? 'Check-in' : 'Check-out'})`,
                            param: pa,
                            comp: x
                        };
                    });
                }
            });
        });
    });
    return map;
}

function hydrateSurveyFromServer(visitRow, answers, files) {
    const shortType = SoledifyApp.CODE_SHORT_MAP[visitRow.visit_type] || 'pre';
    const schedDate = visitRow.scheduled_date ? new Date(visitRow.scheduled_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    return {
        visitId: visitRow.visit_id,
        visitCode: visitRow.visit_code || `VIS-${visitRow.visit_id}`,
        id: visitRow.customer_code || `CUST-${visitRow.customer_id}`,
        siteId: visitRow.site_id,
        siteCode: visitRow.site_code || `SITE-${visitRow.site_id}`,
        name: visitRow.customer_name || 'Customer',
        phone: visitRow.customer_phone || '',
        projectName: visitRow.project_name || '',
        addr: `${visitRow.site_address || ''}${visitRow.city ? ', ' + visitRow.city : ''}${visitRow.state ? ', ' + visitRow.state : ''}`,
        type: shortType,
        visitTypeDb: visitRow.visit_type,
        date: schedDate,
        st: visitRow.status,
        tech: visitRow.technician_name || 'Technician',
        reviewerComments: visitRow.reviewer_comments || '',
        reviewerName: visitRow.reviewer_name || '',
        attemptNumber: visitRow.attempt_number || 1,
        previousVisitId: visitRow.previous_visit_id || null,
        previousVisitCode: visitRow.previous_visit_code || '',
        previousRejectionReason: visitRow.previous_rejection_reason || '',
        evaluationStatus: visitRow.evaluation_status || 'Not Sent',
        rejectionReason: visitRow.rejection_reason || '',
        checkinGps: (visitRow.checkin_latitude !== null && visitRow.checkin_latitude !== undefined &&
                     visitRow.checkin_longitude !== null && visitRow.checkin_longitude !== undefined &&
                     visitRow.checkin_captured_at)
            ? {
                latitude: Number(visitRow.checkin_latitude),
                longitude: Number(visitRow.checkin_longitude),
                accuracy: visitRow.checkin_gps_accuracy !== null && visitRow.checkin_gps_accuracy !== undefined
                    ? Number(visitRow.checkin_gps_accuracy) : null,
                location_name: visitRow.checkin_location_name || null,
                captured_at: visitRow.checkin_captured_at
            }
            : null,
        answers,
        files
    };
}

function defaultLocalDatetimeValue() {
    const dt = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return dt.toISOString().slice(0, 16);
}

function findSurveySyncKeys() {
    let phoneKey = null;
    let addrKey = null;
    if (Array.isArray(P)) {
        P.forEach(s => s.ps.forEach(pa => pa.c.forEach(x => {
            if (pa.k === 'cust' && x.t === 'ph' && !phoneKey) phoneKey = x.k;
            if (pa.k === 'addr' && !addrKey) addrKey = x.k;
        })));
    }
    return { phoneKey, addrKey };
}

function applyVisitDefaultsToForm(omSubsCount = 0) {
    if (!cur || !Array.isArray(P)) return;
    const visitSummary = cur.isDraftNew
        ? 'Will be auto-generated when saved or continuing to next section'
        : `${cur.visitCode} (${cur.id}) · ${cur.date}`;
    const custSummary = cur.isDraftNew
        ? (newReg?.customerMode === 'new' ? (newReg.customer.full_name || 'New customer (enter below)') : 'Selected existing customer')
        : cur.name;
    const plantSummary = cur.isDraftNew
        ? 'Will be linked to site when saved or continuing to next section'
        : `${cur.siteCode} · ${cur.name} · ${cur.addr}`;

    P.forEach(s => s.ps.forEach(pa => pa.c.forEach(x => {
        if (x.t === 'a') {
            D[x.k] = pa.k === 'visit' ? visitSummary : pa.k === 'cust' ? custSummary : plantSummary;
        }
        if (x.t === 'cnt') D[x.k] = omSubsCount + 1;
        if (pa.k === 'visit' && x.t === 't' && !D[x.k]) D[x.k] = cur.tech;
        if (pa.k === 'cust' && x.t === 'ph' && !D[x.k] && cur.phone) D[x.k] = cur.phone;
        if (pa.k === 'addr' && !D[x.k] && cur.addr) D[x.k] = cur.addr;
        if (x.t === 'gps' && !D[x.k] && cur.checkinGps && isValidGpsObj(cur.checkinGps)) {
            const g = cur.checkinGps;
            const accTxt = g.accuracy ? ` ±${g.accuracy}m${g.accuracy > 100 ? ' (approx)' : ''}` : '';
            D[x.k] = g.location_name
                ? `${g.location_name} (${Number(g.latitude).toFixed(5)}, ${Number(g.longitude).toFixed(5)}${accTxt})`
                : `${Number(g.latitude).toFixed(5)}, ${Number(g.longitude).toFixed(5)}${accTxt}`;
        }
        if (x.t === 'ci' && !D[x.k + '.in'] && cur.checkinGps && isValidGpsObj(cur.checkinGps)) {
            const g = cur.checkinGps;
            const accTxt = g.accuracy ? ` ±${g.accuracy}m${g.accuracy > 100 ? ' (approx)' : ''}` : '';
            const ts = new Date(g.captured_at).toLocaleString('en-IN');
            D[x.k + '.in'] = `${ts} @ ${g.location_name || 'Captured GPS'} (${Number(g.latitude).toFixed(5)}, ${Number(g.longitude).toFixed(5)}${accTxt})`;
        }
    })));
}

async function loadNewRegCustomers() {
    if (!newReg || newReg.customersLoaded) return;
    try {
        const res = await SoledifyApp.apiFetch('/api/customers');
        newReg.customersList = res.data || [];
        newReg.customersLoaded = true;
    } catch (err) {
        newReg.error = `Could not load customers: ${err.message}`;
    }
}

async function loadNewRegSites(customerId) {
    if (!newReg) return;
    if (!customerId) { newReg.sitesList = []; return; }
    try {
        const res = await SoledifyApp.apiFetch(`/api/sites?customer_id=${encodeURIComponent(customerId)}`);
        newReg.sitesList = res.data || [];
    } catch {
        newReg.sitesList = [];
    }
}

function renderNewSiteRegistrationCard() {
    if (!cur || !cur.isDraftNew || !newReg || step !== 0) return '';
    const canPickExistingSite = newReg.customerMode === 'existing' && newReg.sitesList.length > 0;
    const matchHtml = newReg.matches.length > 0 && newReg.customerMode === 'new' ? `
        <div class="dup-box" style="margin-bottom:12px">
            <b>Possible matching existing customer(s) found</b>
            <p class="mu" style="font-size:12px">Select an existing customer below to avoid duplicates, or confirm creating a separate new customer record.</p>
            ${newReg.matches.map(m => `
                <div class="dup-item">
                    <div>
                        <b>${esc(m.full_name)}</b> <small>(${esc(m.customer_code || 'ID ' + m.customer_id)})</small><br>
                        <small>${esc(m.phone || 'No phone')} · ${esc(m.email || 'No email')} · ${m.site_count} site(s)</small>
                    </div>
                    <button type="button" class="btn sm" data-ns-use-cust="${m.customer_id}">Use Existing</button>
                </div>
            `).join('')}
            <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;font-weight:600;cursor:pointer">
                <input type="checkbox" id="nsConfirmNewCust" style="width:18px;height:18px;min-height:0" ${newReg.confirmNewCustomer ? 'checked' : ''}>
                Confirm: Create a separate new customer record
            </label>
        </div>
    ` : '';

    const customerFields = newReg.customerMode === 'existing' ? `
        <div class="c">
            <div class="sl">Select Existing Customer <b class="rq">*</b></div>
            <select id="nsExistingCust">
                <option value="">Choose customer…</option>
                ${newReg.customersList.map(c => `<option value="${c.customer_id}" ${String(c.customer_id) === String(newReg.existingCustomerId) ? 'selected' : ''}>${esc(c.customer_code || '')} — ${esc(c.full_name)} (${esc(c.phone || 'No phone')})</option>`).join('')}
            </select>
        </div>
    ` : `
        ${matchHtml}
        <div class="fg-row">
            <div class="c"><div class="sl">Customer Full Name <b class="rq">*</b></div><input id="nsCustName" type="text" value="${esc(newReg.customer.full_name)}" placeholder="e.g. Rajesh Kulkarni"></div>
            <div class="c"><div class="sl">Customer Contact Phone <b class="rq">*</b></div><input id="nsCustPhone" type="tel" inputmode="tel" value="${esc(newReg.customer.phone)}" placeholder="10-15 digits"></div>
        </div>
        <div class="fg-row">
            <div class="c"><div class="sl">Customer Email (optional)</div><input id="nsCustEmail" type="email" value="${esc(newReg.customer.email)}" placeholder="customer@example.com"></div>
            <div class="c"><div class="sl">Scheduled Visit Date &amp; Time <b class="rq">*</b></div><input id="nsSchedDate" type="datetime-local" value="${esc(newReg.scheduled_date)}"></div>
        </div>
    `;

    const siteToggle = canPickExistingSite ? `
        <div class="chips" style="margin-bottom:10px">
            <button type="button" class="chip ${newReg.siteMode === 'new' ? 'on' : ''}" id="nsModeNewSite">+ New Site for This Customer</button>
            <button type="button" class="chip ${newReg.siteMode === 'existing' ? 'on' : ''}" id="nsModeExSite">Use Existing Site (${newReg.sitesList.length})</button>
        </div>
    ` : '';

    const siteFields = canPickExistingSite && newReg.siteMode === 'existing' ? `
        <div class="c">
            <div class="sl">Select Existing Site <b class="rq">*</b></div>
            <select id="nsExistingSite">
                <option value="">Choose site…</option>
                ${newReg.sitesList.map(s => `<option value="${s.site_id}" ${String(s.site_id) === String(newReg.existingSiteId) ? 'selected' : ''}>${esc(s.site_code || '')} — ${esc(s.project_name || s.site_address)} (${esc(s.city || '')})</option>`).join('')}
            </select>
        </div>
        <div class="c"><div class="sl">Scheduled Visit Date &amp; Time <b class="rq">*</b></div><input id="nsSchedDate" type="datetime-local" value="${esc(newReg.scheduled_date)}"></div>
    ` : `
        <div class="fg-row">
            <div class="c"><div class="sl">Site / Project Name <b class="rq">*</b></div><input id="nsProjectName" type="text" value="${esc(newReg.site.project_name)}" placeholder="e.g. Shantiniketan Bungalow Solar"></div>
            <div class="c"><div class="sl">System Capacity (kWp)</div><input id="nsCapacity" type="number" step="any" min="0.1" value="${esc(newReg.site.system_capacity_kw)}" placeholder="e.g. 10"></div>
        </div>
        <div class="c"><div class="sl">Site Address <b class="rq">*</b></div><textarea id="nsSiteAddr" rows="2" placeholder="Street, landmark, locality">${esc(newReg.site.site_address)}</textarea></div>
        <div class="fg-row">
            <div class="c"><div class="sl">City <b class="rq">*</b></div><input id="nsCity" type="text" value="${esc(newReg.site.city)}" placeholder="e.g. Pune"></div>
            <div class="c"><div class="sl">State <b class="rq">*</b></div><input id="nsState" type="text" value="${esc(newReg.site.state)}" placeholder="e.g. Maharashtra"></div>
        </div>
        ${newReg.customerMode === 'existing' ? `<div class="c"><div class="sl">Scheduled Visit Date &amp; Time <b class="rq">*</b></div><input id="nsSchedDate" type="datetime-local" value="${esc(newReg.scheduled_date)}"></div>` : ''}
    `;

    return `
        <section class="pc ${newReg.error ? 'bad' : ''}" id="newSiteRegCard" style="border-left:5px solid var(--g)">
            <div class="pl">New Customer &amp; Site Registration <b class="rq">*</b> <em>(creates an independent site &amp; visit record in MySQL)</em></div>
            <div class="chips" style="margin-bottom:12px">
                <button type="button" class="chip ${newReg.customerMode === 'new' ? 'on' : ''}" id="nsModeNewCust">New Customer &amp; Site</button>
                <button type="button" class="chip ${newReg.customerMode === 'existing' ? 'on' : ''}" id="nsModeExCust">Existing Customer / Site</button>
            </div>
            ${customerFields}
            ${siteToggle}
            ${siteFields}
            <div class="er" id="nsErr">${esc(newReg.error || '')}</div>
        </section>
    `;
}

function syncNewRegFromDom() {
    if (!newReg || !G('newSiteRegCard')) return;
    if (G('nsCustName')) newReg.customer.full_name = G('nsCustName').value;
    if (G('nsCustPhone')) newReg.customer.phone = G('nsCustPhone').value;
    if (G('nsCustEmail')) newReg.customer.email = G('nsCustEmail').value;
    if (G('nsExistingCust')) newReg.existingCustomerId = G('nsExistingCust').value;
    if (G('nsExistingSite')) newReg.existingSiteId = G('nsExistingSite').value;
    if (G('nsProjectName')) newReg.site.project_name = G('nsProjectName').value;
    if (G('nsSiteAddr')) newReg.site.site_address = G('nsSiteAddr').value;
    if (G('nsCity')) newReg.site.city = G('nsCity').value;
    if (G('nsState')) newReg.site.state = G('nsState').value;
    if (G('nsCapacity')) newReg.site.system_capacity_kw = G('nsCapacity').value;
    if (G('nsSchedDate')) newReg.scheduled_date = G('nsSchedDate').value;
    if (G('nsConfirmNewCust')) newReg.confirmNewCustomer = G('nsConfirmNewCust').checked;
}

function bindNewSiteRegCard() {
    const card = G('newSiteRegCard');
    if (!card || !newReg) return;

    const { phoneKey, addrKey } = findSurveySyncKeys();
    const syncFieldToSurvey = (key, val) => {
        if (!key) return;
        D[key] = val;
        const inp = document.querySelector(`[data-k="${key}"]`);
        if (inp) inp.value = val;
    };

    const mNew = G('nsModeNewCust');
    const mEx = G('nsModeExCust');
    if (mNew) mNew.onclick = () => {
        syncNewRegFromDom();
        newReg.customerMode = 'new';
        newReg.error = '';
        render();
    };
    if (mEx) mEx.onclick = async () => {
        syncNewRegFromDom();
        newReg.customerMode = 'existing';
        newReg.error = '';
        await loadNewRegCustomers();
        if (newReg.existingCustomerId) await loadNewRegSites(newReg.existingCustomerId);
        render();
    };

    const mNewSite = G('nsModeNewSite');
    const mExSite = G('nsModeExSite');
    if (mNewSite) mNewSite.onclick = () => { syncNewRegFromDom(); newReg.siteMode = 'new'; newReg.error = ''; render(); };
    if (mExSite) mExSite.onclick = () => { syncNewRegFromDom(); newReg.siteMode = 'existing'; newReg.error = ''; render(); };

    const exCust = G('nsExistingCust');
    if (exCust) {
        exCust.onchange = async () => {
            newReg.existingCustomerId = exCust.value;
            newReg.existingSiteId = '';
            const selectedCust = newReg.customersList.find(c => String(c.customer_id) === String(exCust.value));
            if (selectedCust && phoneKey && selectedCust.phone) syncFieldToSurvey(phoneKey, selectedCust.phone);
            await loadNewRegSites(newReg.existingCustomerId);
            newReg.siteMode = newReg.sitesList.length > 0 ? 'existing' : 'new';
            newReg.error = '';
            render();
        };
    }

    const exSite = G('nsExistingSite');
    if (exSite) {
        exSite.onchange = () => {
            newReg.existingSiteId = exSite.value;
            const s = newReg.sitesList.find(x => String(x.site_id) === String(exSite.value));
            if (s && addrKey) {
                syncFieldToSurvey(addrKey, `${s.site_address || ''}${s.city ? ', ' + s.city : ''}${s.state ? ', ' + s.state : ''}`);
            }
            newReg.error = '';
        };
    }

    card.querySelectorAll('[data-ns-use-cust]').forEach(btn => {
        btn.onclick = async () => {
            newReg.customerMode = 'existing';
            newReg.existingCustomerId = btn.dataset.nsUseCust;
            newReg.matches = [];
            newReg.error = '';
            await loadNewRegCustomers();
            await loadNewRegSites(newReg.existingCustomerId);
            newReg.siteMode = newReg.sitesList.length > 0 ? 'existing' : 'new';
            render();
        };
    });

    card.oninput = () => {
        syncNewRegFromDom();
        newReg.error = '';
        card.classList.remove('bad');
        if (G('nsErr')) G('nsErr').textContent = '';
        if (G('nsCustPhone') && phoneKey && newReg.customerMode === 'new') {
            syncFieldToSurvey(phoneKey, G('nsCustPhone').value.trim());
        }
        if (G('nsSiteAddr') && addrKey && (newReg.customerMode === 'new' || newReg.siteMode === 'new')) {
            const addrParts = [newReg.site.site_address.trim(), newReg.site.city.trim(), newReg.site.state.trim()].filter(Boolean);
            if (addrParts.length) syncFieldToSurvey(addrKey, addrParts.join(', '));
        }
    };
}

function validateNewSiteRegClient() {
    if (!cur || !cur.isDraftNew || !newReg) return '';
    syncNewRegFromDom();
    if (newReg.customerMode === 'existing') {
        if (!newReg.existingCustomerId) return 'Select an existing customer or switch to New Customer.';
    } else {
        if (!newReg.customer.full_name.trim()) return 'Enter the customer full name.';
        if (!/^\+?[\d\s-]{10,15}$/.test(newReg.customer.phone.trim())) return 'Enter a valid customer contact phone (10–15 digits).';
    }
    const useExSite = newReg.customerMode === 'existing' && newReg.sitesList.length > 0 && newReg.siteMode === 'existing';
    if (useExSite) {
        if (!newReg.existingSiteId) return 'Select an existing site or switch to New Site.';
    } else {
        if (!newReg.site.project_name.trim()) return 'Enter the site / project name.';
        if (!newReg.site.site_address.trim()) return 'Enter the site address.';
        if (!newReg.site.city.trim() || !newReg.site.state.trim()) return 'Enter both city and state for the site.';
        if (newReg.site.system_capacity_kw !== '' && (!Number.isFinite(Number(newReg.site.system_capacity_kw)) || Number(newReg.site.system_capacity_kw) <= 0)) {
            return 'System capacity must be greater than 0.';
        }
    }
    if (!newReg.scheduled_date) return 'Pick a scheduled date and time for this visit.';
    return '';
}

function isValidGpsObj(g) {
    if (!g || g.latitude === null || g.latitude === undefined || g.longitude === null || g.longitude === undefined || !g.captured_at) {
        return false;
    }
    const lat = Number(g.latitude);
    const lon = Number(g.longitude);
    const dt = new Date(g.captured_at);
    return Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
           Number.isFinite(lon) && lon >= -180 && lon <= 180 &&
           !Number.isNaN(dt.getTime());
}

function hasValidCheckinGps() {
    return isValidGpsObj(pendingCheckinGps) || isValidGpsObj(cur && cur.checkinGps);
}

function getCheckinCardKey() {
    if (!Array.isArray(P) || !P[0]) return 'gps';
    const found = P[0].ps.find(pa => pa.c.some(x => x.t === 'gps' || x.t === 'ci'));
    return found ? found.k : 'gps';
}

function showGpsError(paKey, loc, retryMode, retryKey) {
    const card = G('p_' + paKey);
    const errEl = G('e_' + paKey);
    if (card) card.classList.add('bad');
    const msg = (loc && loc.error) || 'Valid live GPS location is required. Enable location access and click Retry Location.';
    const retryHtml = (!loc || loc.retryable !== false)
        ? `<div><button type="button" class="btn s sm" style="margin-top:6px" data-retry-gps="${esc(retryMode)}|${esc(retryKey)}">Retry Location</button></div>`
        : '';
    if (errEl) errEl.innerHTML = `${esc(msg)}${retryHtml}`;
}

function requireValidCheckinGpsForAction(actionLabel) {
    if (hasValidCheckinGps()) return true;
    const paKey = getCheckinCardKey();
    if (step !== 0) {
        step = 0;
        render();
    }
    const mode = paKey === 'checkio' ? 'ci' : 'gps';
    const targetKey = mode === 'ci' ? 'checkio_0.in' : 'gps_0';
    showGpsError(paKey, {
        retryable: true,
        error: `Check-in GPS is mandatory before ${actionLabel}. Tap ${mode === 'ci' ? 'Check in' : 'Capture location'} to capture live GPS coordinates and timestamp.`
    }, mode, targetKey);
    if (G('svt')) G('svt').textContent = `Check-in GPS required before ${actionLabel}.`;
    G('p_' + paKey)?.scrollIntoView({ block: 'center' });
    return false;
}

async function flushPendingCheckinGps(visitId) {
    if (!visitId) return false;
    if (!pendingCheckinGps) {
        return isValidGpsObj(cur && cur.checkinGps);
    }
    if (!isValidGpsObj(pendingCheckinGps)) return false;
    try {
        const res = await SoledifyApp.apiFetch(`/api/visits/${visitId}/checkin-gps`, {
            method: 'PATCH',
            body: JSON.stringify(pendingCheckinGps)
        });
        if (cur) {
            cur.checkinGps = {
                ...pendingCheckinGps,
                location_name: res.checkin_location_name ?? pendingCheckinGps.location_name,
                captured_at: res.checkin_captured_at || pendingCheckinGps.captured_at
            };
        }
        pendingCheckinGps = null;
        return true;
    } catch {
        return false;
    }
}

async function ensureVisitPersisted() {
    if (!cur) return false;
    if (!cur.isDraftNew && cur.visitId) return true;
    if (!requireValidCheckinGpsForAction('saving this visit')) return false;

    const valErr = validateNewSiteRegClient();
    if (valErr) {
        newReg.error = valErr;
        if (step !== 0) step = 0;
        render();
        G('newSiteRegCard')?.scrollIntoView({ block: 'center' });
        return false;
    }

    const useExSite = newReg.customerMode === 'existing' && newReg.sitesList.length > 0 && newReg.siteMode === 'existing';
    const payload = {
        existing_customer_id: newReg.customerMode === 'existing' ? Number(newReg.existingCustomerId) : null,
        customer: newReg.customerMode === 'new' ? {
            full_name: newReg.customer.full_name.trim(),
            phone: newReg.customer.phone.trim(),
            email: newReg.customer.email.trim(),
            address: newReg.site.site_address.trim()
        } : null,
        confirm_new_customer: !!newReg.confirmNewCustomer,
        existing_site_id: useExSite ? Number(newReg.existingSiteId) : null,
        site: useExSite ? null : {
            project_name: newReg.site.project_name.trim(),
            site_address: newReg.site.site_address.trim(),
            city: newReg.site.city.trim(),
            state: newReg.site.state.trim(),
            system_capacity_kw: newReg.site.system_capacity_kw ? Number(newReg.site.system_capacity_kw) : null
        },
        visit: {
            visit_type: cur.visitTypeDb,
            scheduled_date: new Date(newReg.scheduled_date).toISOString(),
            technician_id: currentUser ? Number(currentUser.user_id) : undefined
        }
    };

    try {
        const res = await SoledifyApp.apiFetch('/api/visits/create-full', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        const created = res.data;
        const oldDraftId = cur.draftId;
        cur = hydrateSurveyFromServer(created, [], []);
        newReg = null;

        let omSubsCount = 0;
        if (cur.type === 'om') {
            try {
                const siteVisits = await SoledifyApp.apiFetch(`/api/visits/records?site_id=${cur.siteId}&visit_type=maintenance`);
                omSubsCount = (siteVisits.data || []).filter(v => ['Submitted', 'Approved', 'Closed'].includes(v.status)).length;
            } catch { omSubsCount = 0; }
        }
        applyVisitDefaultsToForm(omSubsCount);

        if (oldDraftId) {
            LS.d(dk(oldDraftId, cur.type));
        }
        history.replaceState(null, '', `${PAGE[cur.type]}?visitId=${cur.visitId}`);
        const gpsFlushed = await flushPendingCheckinGps(cur.visitId);
        if (!gpsFlushed) {
            if (G('svt')) G('svt').textContent = 'Check-in GPS could not be saved to server. Retry Location before saving.';
            return false;
        }
        return true;
    } catch (err) {
        if (err.data && err.data.code === 'DUPLICATE_CANDIDATES') {
            newReg.matches = err.data.matches || [];
            newReg.error = 'Matching existing customer(s) found. Select an existing customer or confirm creating a new record.';
        } else {
            newReg.error = err.message || 'Unable to register site and visit.';
        }
        if (step !== 0) step = 0;
        render();
        G('newSiteRegCard')?.scrollIntoView({ block: 'center' });
        return false;
    }
}

async function survey() {
    const ty = document.body.dataset.type;
    const targetVisitType = SoledifyApp.TYPE_CODE_MAP[ty];

    const btnCreate = G('btnCreateNew');
    if (btnCreate) {
        btnCreate.onclick = () => SoledifyApp.openCreateNewModal(ty);
    }

    const user = await SoledifyApp.ensureAuthenticated();
    if (!user) return;
    currentUser = user;
    if (G('userBadge') && user) {
        G('userBadge').textContent = `${user.full_name} (${user.role})`;
    }
    if (user.role !== 'technician') {
        if (btnCreate) btnCreate.remove();
        G('ttl').textContent = SV[ty] ? `${SV[ty].title} (Technician Only)` : 'Survey Access Restricted';
        G('root').innerHTML = `
            <div class="alert err">
                Only Technician accounts can create, fill, or submit surveys. Coordinators and Administrators manage customers, sites, technician assignments, and reviews from the Dashboard.
            </div>
            <a class="btn" href="dashboard.html">Back to Dashboard</a>
        `;
        return;
    }

    net();
    addEventListener('online', net);
    addEventListener('offline', net);

    const params = new URLSearchParams(location.search);
    const visitIdParam = Number(params.get('visitId') || params.get('visit_id'));
    const isExplicitNew = params.get('new') === '1';
    const custParam = params.get('cust');

    let visitRow = null;
    try {
        if (!isExplicitNew && Number.isSafeInteger(visitIdParam) && visitIdParam > 0) {
            const vRes = await SoledifyApp.apiFetch(`/api/visits/${visitIdParam}`);
            visitRow = vRes.data;
        } else if (!isExplicitNew && custParam) {
            const listRes = await SoledifyApp.apiFetch('/api/visits');
            const matching = (listRes.data || []).filter(v => v.visit_type === targetVisitType);
            visitRow = matching.find(v => v.customer_code === custParam) || null;
        }
    } catch (err) {
        G('root').innerHTML = `<div class="alert err">Unable to load visit: ${esc(err.message)}</div><a class="btn" href="dashboard.html">Back to dashboard</a>`;
        return;
    }

    if (visitRow) {
        if (visitRow.visit_type !== targetVisitType) {
            const correctPage = SoledifyApp.SURVEY_PAGES[visitRow.visit_type];
            if (correctPage) {
                location.replace(`${correctPage}?visitId=${visitRow.visit_id}`);
                return;
            }
        }

        const [aRes, fRes] = await Promise.all([
            SoledifyApp.apiFetch(`/api/visits/${visitRow.visit_id}/answers`),
            SoledifyApp.apiFetch(`/api/visits/${visitRow.visit_id}/files`)
        ]);

        cur = hydrateSurveyFromServer(visitRow, aRes.data || [], fRes.data || []);
        newReg = null;
        G('ttl').textContent = SV[cur.type].title;

        P = SV[cur.type].steps.map(([t, ps]) => ({ t, ps: ps.map(mk) }));
        D = {};
        F = {};
        FM = {};
        SF = {};
        sigDirty = {};

        // 1. Restore answers saved in MySQL first
        for (const ans of cur.answers) {
            if (ans.answer_type === 'json') {
                try { D[ans.question_key] = JSON.parse(ans.answer_value); } catch { D[ans.question_key] = ans.answer_value; }
            } else {
                D[ans.question_key] = ans.answer_value;
            }
        }

        // 2. Overlay any newer unsent local draft values
        const localDraft = LS.g(dk(cur.visitId, cur.type));
        pendingCheckinGps = (localDraft && localDraft.pendingCheckinGps) ? localDraft.pendingCheckinGps : null;
        if (localDraft && localDraft.D) {
            Object.assign(D, localDraft.D);
        }

        // 3. Restore previously uploaded server files mapped by field_key
        for (const sf of cur.files) {
            const fk = sf.field_key || '__unmapped__';
            if (!SF[fk]) SF[fk] = [];
            SF[fk].push(sf);
            if (sf.file_type === 'signature' && sf.field_key && !D[sf.field_key]) {
                D[sf.field_key] = SoledifyApp.mediaUrl(sf.file_id);
            }
        }

        // 4. Populate auto-filled defaults (without overwriting restored answers)
        let omSubsCount = 0;
        if (cur.type === 'om') {
            try {
                const siteVisits = await SoledifyApp.apiFetch(`/api/visits/records?site_id=${cur.siteId}&visit_type=maintenance`);
                omSubsCount = (siteVisits.data || []).filter(v => ['Submitted', 'Approved', 'Closed'].includes(v.status)).length;
            } catch { omSubsCount = 0; }
        }
        applyVisitDefaultsToForm(omSubsCount);

        const jobs = [];
        P.forEach(s => s.ps.forEach(pa => pa.c.forEach(x => {
            if (ACC[x.t]) {
                slots(x).forEach(([k]) => {
                    jobs.push((async () => {
                        const files = await fget(fkey(k));
                        const metadata = await fget(fkey(k) + '|metadata');
                        if (files && files.length) {
                            F[k] = files;
                            FM[k] = files.map((_, index) => (metadata && metadata[index]) || {
                                latitude: null, longitude: null, location_name: null,
                                captured_at: null, location_source: 'unknown', location_origin: 'unavailable'
                            });
                        }
                    })());
                });
            }
        })));
        await Promise.all(jobs);

        step = go(0, 1);
        render();
        return;
    }

    // Blank New Survey initialization (fresh form with zero prior site data)
    cur = {
        isDraftNew: true,
        draftId: `new_${ty}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        visitId: null,
        visitCode: 'New (Unsaved)',
        id: 'NEW',
        siteId: null,
        siteCode: 'NEW-SITE',
        name: 'New Customer',
        phone: '',
        projectName: 'New Site',
        addr: '',
        type: ty,
        visitTypeDb: targetVisitType,
        date: new Date().toLocaleDateString('en-IN'),
        st: 'New',
        tech: user ? user.full_name : 'Technician',
        reviewerComments: '',
        reviewerName: '',
        attemptNumber: 1,
        previousVisitId: null,
        previousVisitCode: '',
        previousRejectionReason: '',
        evaluationStatus: 'Not Sent',
        rejectionReason: '',
        answers: [],
        files: []
    };
    newReg = {
        customerMode: 'new',
        existingCustomerId: '',
        confirmNewCustomer: false,
        matches: [],
        customer: { full_name: '', phone: '', email: '', address: '' },
        siteMode: 'new',
        existingSiteId: '',
        site: { project_name: '', site_address: '', city: '', state: '', system_capacity_kw: '' },
        scheduled_date: defaultLocalDatetimeValue(),
        customersList: [],
        sitesList: [],
        customersLoaded: false,
        error: ''
    };

    G('ttl').textContent = `New ${SV[cur.type].title}`;
    P = SV[cur.type].steps.map(([t, ps]) => ({ t, ps: ps.map(mk) }));
    D = {};
    F = {};
    FM = {};
    SF = {};
    sigDirty = {};
    pendingCheckinGps = null;
    applyVisitDefaultsToForm(0);
    step = go(0, 1);
    render();
}

function net() {
    const e = G('net');
    if (!e) return;
    e.textContent = navigator.onLine ? 'Online' : 'Offline mode';
    e.className = 'net' + (navigator.onLine ? '' : ' off');
}

function rc(x, pa) {
    const v = D[x.k] ?? '', t = x.t, L = x.l && !['pfg', 'c'].includes(t) ? `<div class="sl">${esc(x.l)}</div>` : '';
    let h = '';
    if (t === 'a') h = `<input class="ro" readonly value="${esc(v)}">`;
    else if (t === 'cnt') h = `<input class="ro" readonly value="Check ${v} of 24 this year">`;
    else if (['t', 'to', 'ph'].includes(t)) h = `<input data-k="${x.k}" type="${t === 'ph' ? 'tel' : 'text'}" value="${esc(v)}" ${t === 'ph' ? 'inputmode="tel" placeholder="10-digit mobile number"' : ''}>`;
    else if (t === 'x' || t === 'r') h = `<textarea data-k="${x.k}" rows="3" placeholder="${t === 'r' ? 'Remarks' : ''}">${esc(v)}</textarea>`;
    else if (t === 'n' || t === 'N') h = `<input data-k="${x.k}" type="number" inputmode="decimal" step="any" min="0" value="${esc(v)}">`;
    else if (t === 'd') h = `<input data-k="${x.k}" type="date" value="${esc(v)}">`;
    else if (t === 's') h = `<select data-k="${x.k}"><option value="">Select…</option>${x.o.map(o => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (t === 'm') h = `<div class="opts">${x.o.map(o => `<label><input type="checkbox" data-k="${x.k}" value="${esc(o)}" ${(v || []).includes(o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`;
    else if (['y', 'Y', 'pf'].includes(t)) h = rad(x.k, t === 'pf' ? ['Pass', 'Fail'] : ['Yes', 'No'], v);
    else if (t === 'pfg') h = x.o.map((o, j) => `<div class="pg"><span>${esc(o)}</span>${rad(x.k + '.' + j, ['Pass', 'Fail'], D[x.k + '.' + j])}</div>`).join('');
    else if (t === 'g') h = `<canvas data-sig="${x.k}"></canvas><button type="button" class="chip" data-clr="${x.k}">Clear signature</button>`;
    else if (t === 'gps') h = `<div class="row"><input class="ro" readonly data-k="${x.k}" value="${esc(v)}" placeholder="Tap Capture location to record live GPS"><button type="button" class="btn s sm" data-gps="${x.k}">Capture location</button></div>`;
    else if (t === 'ci') h = ['in', 'out'].map(z => `<div class="row"><input class="ro" readonly id="ci_${x.k}.${z}" value="${esc(D[x.k + '.' + z] || '')}" placeholder="${z === 'in' ? 'Check-in' : 'Check-out'} time and location"><button type="button" class="btn s sm" data-ci="${x.k}.${z}">${z === 'in' ? 'Check in' : 'Check out'}</button></div>`).join('');
    else h = slots(x).map(([k, c]) => `
        <div class="fs">
            ${c ? `<div class="sl">${esc(c)}</div>` : ''}
            <div class="upload-options">
                <label class="fb">
                    <input type="file" hidden data-k="${k}" data-source="gallery" accept="${ACC[t]}" multiple>
                    ＋ Choose from Gallery
                </label>
                ${t !== 'v' && t !== 'u' ? `
                    <button type="button" class="fb" data-cam="${k}">
                        ＋ Take Photo (Live Camera)
                    </button>
                ` : ''}
            </div>
            <div class="th" id="th_${k}"></div>
            <div class="fe" id="fe_${k}"></div>
        </div>
    `).join('');
    return `<div class="c" id="c_${x.k}" ${shown(pa, x) ? '' : 'hidden'}>${L}${h}</div>`;
}

const pcard = pa => `<section class="pc" id="p_${pa.k}" ${vis(pa) ? '' : 'hidden'}><div class="pl">${esc(pa.l)}${pa.opt ? ' <em>(optional)</em>' : '<b class="rq">*</b>'}</div>${pa.c.map(x => rc(x, pa)).join('')}<div class="er" id="e_${pa.k}"></div></section>`;

function render() {
    const n = P.length, rev = step === n, vsl = P.map((_, i) => i).filter(vs), pos = rev ? vsl.length : vsl.indexOf(step);
    const isLocked = ['Submitted', 'Approved', 'Closed'].includes(cur.st);
    const isPre = cur.visitTypeDb === 'pre_installation';
    const returnedBanner = cur.st === 'Returned'
        ? `<div class="ban ret"><b>Returned for corrections</b>${cur.reviewerName ? ` by ${esc(cur.reviewerName)}` : ''}<br><small>${esc(cur.reviewerComments || 'Please review and update before resubmitting.')}</small></div>`
        : isLocked
            ? `<div class="ban ok"><b>Status: ${esc(cur.st)}</b>${isPre ? ` · Evaluation: <b>${esc(cur.evaluationStatus)}</b>` : ''} — This survey has already been ${esc(cur.st.toLowerCase())}. <a href="site-records.html?visitId=${cur.visitId}" style="font-weight:600;text-decoration:underline">View in Site Records</a>
               <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
                   <button type="button" class="btn s sm" id="banDocxBtn">Download DOCX</button>
                   <button type="button" class="btn s sm" id="banPdfBtn">Download PDF</button>
                   ${isPre && cur.st === 'Approved' ? `<button type="button" class="btn btn-accent sm" id="banEvalBtn">${cur.evaluationStatus === 'Not Sent' ? 'Send for Evaluation' : 'Evaluation &amp; History'}</button>` : ''}
               </div></div>`
            : '';
    const prevAttemptBanner = cur.previousVisitId
        ? `<div class="ban"><b>New Pre-Installation Attempt #${cur.attemptNumber}</b> (following rejected ${esc(cur.previousVisitCode || 'Visit #' + cur.previousVisitId)})<br><small><b>Previous Team 2 Rejection Reason:</b> ${esc(cur.previousRejectionReason || 'See site records for details')}</small></div>`
        : '';

    const topBannerHtml = cur.isDraftNew
        ? `<div class="ban">
               <b>New ${esc(SV[cur.type].title)}</b>
               <span class="st s-Scheduled" style="float:right">New (Unsaved)</span><br>
               <small>Enter customer &amp; site details below. Each submission creates an independent record in MySQL.</small>
           </div>`
        : `<div class="ban">
               <b>${esc(cur.visitCode)}</b>${isPre ? ` · <span class="att-badge">Attempt #${cur.attemptNumber}</span>` : ''} · ${esc(cur.id)} · ${esc(cur.name)}
               <span class="st s-${cur.st.replace(/\s+/g, '')}" style="float:right">${esc(cur.st)}</span><br>
               <small>${esc(cur.projectName)} · ${esc(cur.addr)} · Visit ${esc(cur.date)}</small>
           </div>`;

    G('root').innerHTML = `
        ${topBannerHtml}
        ${prevAttemptBanner}
        ${returnedBanner}
        <div class="pills">${vsl.map((i, j) => `<button class="pill ${i === step ? 'on' : j < pos ? 'dn' : ''}" data-s="${i}">${j + 1}. ${P[i].t}</button>`).join('')}<button class="pill ${rev ? 'on' : ''}" data-s="${n}">Review</button></div>
        <div class="bar"><i style="width:${Math.round((pos / vsl.length) * 100)}%"></i></div>
        <h2>${rev ? 'Review and submit' : P[step].t}</h2>
        ${!rev ? renderNewSiteRegistrationCard() : ''}
        <form id="fm" novalidate onsubmit="return false">${rev ? review() : P[step].ps.map(pcard).join('')}</form>
        <div class="svt" id="svt"></div>
        <div class="nav">
            <button class="btn s" id="bk">Previous</button>
            ${isLocked ? '' : `<button class="btn s" id="sv">Save draft</button>`}
            ${isLocked && rev ? `<a class="btn" href="dashboard.html">Back to dashboard</a>` : `<button class="btn" id="nx" ${isLocked && !rev ? '' : ''}>${rev ? (isLocked ? 'Locked' : 'Submit survey') : 'Next section'}</button>`}
        </div>
    `;
    if (isLocked && rev && G('nx')) G('nx').disabled = true;
    if (G('banDocxBtn')) G('banDocxBtn').onclick = () => SoledifyApp.downloadFile(`/api/reports/visit/${cur.visitId}/docx`, `${cur.visitCode}.docx`);
    if (G('banPdfBtn')) G('banPdfBtn').onclick = () => SoledifyApp.downloadFile(`/api/reports/visit/${cur.visitId}/pdf`, `${cur.visitCode}.pdf`);
    if (G('banEvalBtn')) G('banEvalBtn').onclick = () => SoledifyApp.openEvaluationModal(cur.visitId, () => location.reload());

    bindNewSiteRegCard();
    if (!rev) P[step].ps.forEach(pa => pa.c.forEach(x => { if (ACC[x.t]) slots(x).forEach(([k]) => th(k)); }));
    $$('canvas[data-sig]').forEach(sig);
    G('bk').onclick = () => { const i = go(step - 1, -1); if (i >= 0) { step = i; render(); } };
    if (G('sv')) G('sv').onclick = () => save(0, true);
    if (G('nx')) G('nx').onclick = next;
    $$('[data-s]').forEach(b => b.onclick = async () => {
        const i = +b.dataset.s;
        if (i <= step || isLocked) { step = i; render(); return; }
        if (cur.isDraftNew && step === 0) {
            const regErr = validateNewSiteRegClient();
            if (regErr) {
                newReg.error = regErr;
                render();
                G('newSiteRegCard')?.scrollIntoView({ block: 'center' });
                return;
            }
        }
        if (!valTo(i)) return;
        if (cur.isDraftNew && !(await ensureVisitPersisted())) return;
        step = i;
        render();
    });
    const f = G('fm');
    f.oninput = f.onchange = onInput;
    f.onclick = onClick;
    scrollTo(0, 0);
}

function onInput(e) {
    const t = e.target, k = t.dataset.k;
    if (!k) return;
    if (t.type === 'file') {
        if (e.type !== 'change') return;
        return addF(t);
    }
    D[k] = t.type === 'checkbox' ? $$(`[data-k="${k}"]:checked`, G('fm')).map(x => x.value) : t.value;
    const pc = t.closest('.pc');
    if (pc) pc.classList.remove('bad');
    P[step].ps.forEach(pa => {
        G('p_' + pa.k).hidden = !vis(pa);
        pa.c.forEach(x => { G('c_' + x.k).hidden = !shown(pa, x); });
    });
    save(1, false);
}

async function handleGpsCaptureAction(mode, key, triggerBtn) {
    if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.textContent = 'Locating…';
    }
    const loc = await SoledifyApp.captureDeviceLocation();
    if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = mode === 'gps' ? 'Capture location' : (key.endsWith('.in') ? 'Check in' : 'Check out');
    }

    const paKey = key.split('_')[0];
    if (!isValidGpsObj(loc)) {
        showGpsError(paKey, loc, mode, key);
        return false;
    }

    const card = G('p_' + paKey);
    if (card) card.classList.remove('bad');
    if (G('e_' + paKey)) G('e_' + paKey).textContent = '';

    const accTxt = loc.accuracy ? ` ±${loc.accuracy}m${loc.accuracy > 100 ? ' (approx)' : ''}` : '';
    if (mode === 'gps') {
        const label = loc.location_name
            ? `${loc.location_name} (${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}${accTxt})`
            : `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}${accTxt}`;
        D[key] = label;
        const el = document.querySelector(`[data-k="${key}"]`);
        if (el) el.value = label;
    } else {
        const timeStr = new Date().toLocaleString('en-IN');
        D[key] = `${timeStr} @ ${loc.location_name || loc.fallback} (${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}${accTxt})`;
        const ciInput = G('ci_' + key);
        if (ciInput) ciInput.value = D[key];
    }

    if (mode === 'gps' || key.endsWith('.in')) {
        pendingCheckinGps = {
            latitude: loc.latitude,
            longitude: loc.longitude,
            accuracy: loc.accuracy,
            location_name: loc.location_name,
            captured_at: loc.captured_at
        };
        if (cur.visitId) {
            await flushPendingCheckinGps(cur.visitId);
        }
    }
    save(1, false);
    return true;
}

async function onClick(e) {
    const btn = e.target.closest('button');
    if (!btn) return;
    const d = btn.dataset;

    if (d.cam) {
        const k = d.cam;
        SoledifyApp.openCameraModal(async (file, meta) => {
            F[k] = F[k] || [];
            FM[k] = FM[k] || [];
            F[k].push(file);
            FM[k].push(meta);
            th(k);
            const pc = G('th_' + k)?.closest('.pc');
            if (pc) pc.classList.remove('bad');
            await fput(fkey(k), F[k]);
            await fput(fkey(k) + '|metadata', FM[k]);
            save(1, false);
        });
        return;
    }

    if (d.rm) {
        const [k, i] = d.rm.split('|');
        if (F[k]) F[k].splice(Number(i), 1);
        if (FM[k]) FM[k].splice(Number(i), 1);
        th(k);
        await fput(fkey(k), F[k] || []);
        await fput(fkey(k) + '|metadata', FM[k] || []);
        save(1, false);
        return;
    }

    if (d.rmServer) {
        const [k, fileId] = d.rmServer.split('|');
        try {
            await SoledifyApp.apiFetch(`/api/visits/${cur.visitId}/files/${Number(fileId)}`, { method: 'DELETE' });
            SF[k] = (SF[k] || []).filter(f => f.file_id !== Number(fileId));
            th(k);
        } catch (err) {
            if (G('fe_' + k)) G('fe_' + k).textContent = err.message;
        }
        return;
    }

    if (d.clr) {
        D[d.clr] = '';
        sigDirty[d.clr] = false;
        const c = document.querySelector(`[data-sig="${d.clr}"]`);
        c.getContext('2d').clearRect(0, 0, c.width, c.height);
        save(1, false);
        return;
    }

    if (d.retryGps) {
        const [retryMode, retryKey] = d.retryGps.split('|');
        const mainBtn = document.querySelector(`[data-${retryMode}="${retryKey}"]`);
        await handleGpsCaptureAction(retryMode, retryKey, mainBtn || btn);
        return;
    }

    if (d.gps) {
        await handleGpsCaptureAction('gps', d.gps, btn);
        return;
    }

    if (d.ci) {
        await handleGpsCaptureAction('ci', d.ci, btn);
        return;
    }
}

async function addF(inp) {
    const k = inp.dataset.k;
    const source = inp.dataset.source || 'gallery';
    const pickedFiles = [...(inp.files || [])];
    inp.value = '';
    if (!pickedFiles.length) return;
    const bad = [];

    F[k] = F[k] || [];
    FM[k] = FM[k] || [];

    // For gallery uploads, check device upload-time location ONCE for the batch (separate from photo EXIF!)
    let uploadTimeLoc = null;
    if (source === 'gallery') {
        uploadTimeLoc = await SoledifyApp.captureDeviceLocation();
    }

    for (const file of pickedFiles) {
        const allowed = inp.accept.split(',').some(a =>
            a.endsWith('/*') ? file.type.startsWith(a.slice(0, -1)) : file.type === a
        );
        const maxSize = file.type.startsWith('video') ? 100 : 25;

        if (!allowed) {
            bad.push(`${file.name}: file type not allowed`);
            continue;
        }
        if (file.size > maxSize * 1024 * 1024) {
            bad.push(`${file.name}: over ${maxSize} MB`);
            continue;
        }

        if (source === 'gallery') {
            const exif = await SoledifyApp.readGalleryExif(file);
            let exifName = null;
            if (exif && exif.latitude !== null && exif.longitude !== null) {
                const geo = await SoledifyApp.reverseGeocode(exif.latitude, exif.longitude);
                exifName = geo.location_name;
            }
            const hasExifGps = !!(exif && exif.latitude !== null && exif.longitude !== null);
            const hasUploadGps = !!(uploadTimeLoc && uploadTimeLoc.latitude !== null);

            F[k].push(file);
            FM[k].push({
                latitude: hasExifGps ? exif.latitude : null,
                longitude: hasExifGps ? exif.longitude : null,
                location_name: hasExifGps ? exifName : null,
                gps_accuracy: null,
                captured_at: (exif && exif.capturedAt) ? exif.capturedAt : new Date().toISOString(),
                location_source: 'gallery',
                location_origin: hasExifGps ? 'gallery_exif' : (hasUploadGps ? 'upload_time_gps' : 'unavailable'),
                upload_latitude: hasUploadGps ? uploadTimeLoc.latitude : null,
                upload_longitude: hasUploadGps ? uploadTimeLoc.longitude : null,
                upload_location_name: hasUploadGps ? uploadTimeLoc.location_name : null,
                upload_gps_accuracy: hasUploadGps ? uploadTimeLoc.accuracy : null
            });
        }
    }

    inp.value = '';
    th(k);
    G('fe_' + k).textContent = bad.join('; ');
    const pc = G('th_' + k)?.closest('.pc');
    if (pc) pc.classList.remove('bad');

    await fput(fkey(k), F[k]);
    await fput(fkey(k) + '|metadata', FM[k]);
    save(1, false);
}

/* ---------- media previews ---------- */
const objectUrls = new Map();

function formatPreviewGps(meta) {
    if (!meta) return { text: 'Location unavailable', cls: 'gps-warn' };
    if (meta.location_origin === 'camera_gps' && meta.latitude !== null) {
        return {
            text: `Camera: ${meta.location_name || `${Number(meta.latitude).toFixed(4)}, ${Number(meta.longitude).toFixed(4)}`}`,
            cls: 'gps-tag'
        };
    }
    if (meta.location_origin === 'gallery_exif' && meta.latitude !== null) {
        return {
            text: `EXIF: ${meta.location_name || `${Number(meta.latitude).toFixed(4)}, ${Number(meta.longitude).toFixed(4)}`}`,
            cls: 'gps-tag'
        };
    }
    if (meta.location_origin === 'upload_time_gps' && meta.upload_latitude !== null) {
        return {
            text: `Upload loc: ${meta.upload_location_name || `${Number(meta.upload_latitude).toFixed(4)}, ${Number(meta.upload_longitude).toFixed(4)}`} (no photo EXIF)`,
            cls: 'gps-warn'
        };
    }
    return { text: 'Location unavailable', cls: 'gps-warn' };
}

function th(k) {
    const host = G('th_' + k);
    if (!host) return;
    (objectUrls.get(k) || []).forEach(url => URL.revokeObjectURL(url));
    objectUrls.set(k, []);

    const serverCards = (SF[k] || []).map(sf => {
        const url = SoledifyApp.mediaUrl(sf.file_id);
        const gps = formatPreviewGps(sf);
        const preview = sf.file_type === 'photo'
            ? `<img src="${url}" alt="${esc(sf.original_name)}">`
            : sf.file_type === 'video'
                ? `<video src="${url}" controls preload="metadata"></video>`
                : `<div class="dc">PDF / FILE</div>`;
        const canDel = !['Submitted', 'Approved', 'Closed'].includes(cur.st);
        return `
            <div class="tb">
                ${preview}
                <small>${esc(sf.original_name)} <b>(Saved)</b></small>
                <small class="${gps.cls}">${esc(gps.text)}</small>
                ${canDel ? `<button type="button" aria-label="Remove saved file" data-rm-server="${esc(k)}|${sf.file_id}">×</button>` : ''}
            </div>
        `;
    });

    const localCards = (F[k] || []).map((file, index) => {
        const url = URL.createObjectURL(file);
        objectUrls.get(k).push(url);
        const meta = (FM[k] || [])[index];
        const gps = formatPreviewGps(meta);
        const preview = file.type.startsWith('image/')
            ? `<img src="${url}" alt="${esc(file.name)}">`
            : file.type.startsWith('video/')
                ? `<video src="${url}" controls preload="metadata"></video>`
                : `<div class="dc">PDF / FILE</div>`;
        return `
            <div class="tb">
                ${preview}
                <small>${esc(file.name)}</small>
                <small class="${gps.cls}">${esc(gps.text)}</small>
                <button type="button" aria-label="Remove file" data-rm="${esc(k)}|${index}">×</button>
            </div>
        `;
    });

    host.innerHTML = [...serverCards, ...localCards].join('');
}

/* ---------- signature pad ---------- */
function sig(canvas) {
    const ctx = canvas.getContext('2d');
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const saved = D[canvas.dataset.sig];
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#123b32';

    if (saved && (saved.startsWith('data:image') || saved.startsWith('http'))) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
        img.src = saved;
    }

    let drawing = false;
    const point = e => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', e => {
        e.preventDefault();
        drawing = true;
        try { canvas.setPointerCapture?.(e.pointerId); } catch {}
        const p = point(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
    });
    canvas.addEventListener('pointermove', e => {
        if (!drawing) return;
        e.preventDefault();
        const p = point(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    });
    const finish = () => {
        if (!drawing) return;
        drawing = false;
        D[canvas.dataset.sig] = canvas.toDataURL('image/png');
        sigDirty[canvas.dataset.sig] = true;
        save(1, false);
    };
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
}

/* ---------- draft saving (local + MySQL sync) ---------- */
let saveTimer = null;

function buildAnswerEntries() {
    const metaMap = buildFieldMetaMap();
    const entries = [];

    for (const [key, value] of Object.entries(D)) {
        if (value === undefined || value === null || value === '') continue;
        if (typeof value === 'string' && (value.startsWith('data:image') || value.startsWith('http://localhost:5000/api/visits/files/'))) continue;

        const meta = metaMap[key];
        entries.push({
            question_key: key,
            question_label: meta ? meta.question_label.slice(0, 255) : key,
            section_name: meta ? meta.section_name.slice(0, 100) : 'Site Survey',
            answer_value: typeof value === 'object' ? JSON.stringify(value) : String(value),
            answer_type: typeof value === 'number'
                ? 'number'
                : typeof value === 'boolean'
                    ? 'boolean'
                    : typeof value === 'object'
                        ? 'json'
                        : 'text'
        });
    }
    return entries;
}

async function uploadPendingFilesAndSignatures(visitId) {
    const metaMap = buildFieldMetaMap();
    const items = [];

    for (const [fieldKey, fieldFiles] of Object.entries(F || {})) {
        const baseKey = fieldKey.split('.')[0];
        const slotDesc = metaMap[baseKey]?.question_label || fieldKey;
        (fieldFiles || []).forEach((file, idx) => {
            const m = (FM[fieldKey] || [])[idx] || {};
            items.push({
                file,
                fileName: file.name,
                fieldKey,
                meta: {
                    ...m,
                    field_key: fieldKey,
                    description: slotDesc.slice(0, 255)
                }
            });
        });
    }

    // Include newly drawn signatures as PNG signature files
    for (const [sigKey, isDirty] of Object.entries(sigDirty)) {
        const val = D[sigKey];
        if (isDirty && typeof val === 'string' && val.startsWith('data:image/')) {
            const blob = await (await fetch(val)).blob();
            const label = metaMap[sigKey]?.question_label || 'Customer signature';
            items.push({
                file: blob,
                fileName: `signature_${sigKey}_${Date.now()}.png`,
                fieldKey: sigKey,
                isSignature: true,
                meta: {
                    field_key: sigKey,
                    file_type: 'signature',
                    description: label.slice(0, 255),
                    captured_at: new Date().toISOString(),
                    location_source: 'unknown',
                    location_origin: 'unavailable'
                }
            });
        }
    }

    if (!items.length) return 0;

    let uploaded = 0;
    for (let i = 0; i < items.length; i += 5) {
        const batch = items.slice(i, i + 5);
        const formData = new FormData();
        batch.forEach(it => formData.append('files', it.file, it.fileName));
        formData.append('metadata', JSON.stringify(batch.map(it => it.meta)));

        const res = await SoledifyApp.apiFetch(`/api/visits/${visitId}/files`, {
            method: 'POST',
            body: formData
        });

        const savedRows = res.data || [];
        for (let j = 0; j < savedRows.length; j++) {
            const sf = savedRows[j];
            const fk = sf.field_key || batch[j].fieldKey;
            if (!SF[fk]) SF[fk] = [];
            SF[fk].push(sf);
            if (batch[j].isSignature) {
                sigDirty[fk] = false;
                D[fk] = SoledifyApp.mediaUrl(sf.file_id);
            }
        }
        uploaded += batch.length;
    }

    // Clear uploaded pending local files so they aren't duplicated on next save/submit
    for (const key of Object.keys(F)) {
        F[key] = [];
        FM[key] = [];
        await fdel(fkey(key));
        await fdel(fkey(key) + '|metadata');
        th(key);
    }

    return uploaded;
}

async function save(silent = 0, syncRemote = false) {
    if (!cur) return;
    const draftKeyId = cur.visitId || cur.draftId;
    LS.s(dk(draftKeyId, cur.type), { D: { ...D }, pendingCheckinGps, savedAt: new Date().toISOString() });

    Object.keys(F).forEach(k => {
        fput(fkey(k), F[k] || []);
        fput(fkey(k) + '|metadata', FM[k] || []);
    });

    if (syncRemote && !['Submitted', 'Approved', 'Closed'].includes(cur.st)) {
        if (!requireValidCheckinGpsForAction('saving a draft')) return;
        const wasDraftNew = !!cur.isDraftNew;
        if (wasDraftNew) {
            const persisted = await ensureVisitPersisted();
            if (!persisted) return;
        }
        const msgEl = G('svt');
        if (msgEl) msgEl.textContent = 'Saving draft to database...';
        try {
            const gpsOk = await flushPendingCheckinGps(cur.visitId);
            if (!gpsOk) {
                requireValidCheckinGpsForAction('saving a draft');
                return;
            }
            await flushPendingCheckinGps(cur.visitId);
        const answers = buildAnswerEntries();
            if (answers.length > 0) {
                await SoledifyApp.apiFetch(`/api/visits/${cur.visitId}/answers`, {
                    method: 'POST',
                    body: JSON.stringify({ answers, save_draft: true })
                });
            }
            await uploadPendingFilesAndSignatures(cur.visitId);
            if (cur.st === 'Scheduled' || cur.st === 'Returned') {
                await SoledifyApp.apiFetch(`/api/visits/${cur.visitId}/status`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: 'In Progress' })
                });
                cur.st = 'In Progress';
            }
            LS.s(dk(cur.visitId, cur.type), { D: { ...D }, savedAt: new Date().toISOString() });
            if (wasDraftNew) render();
            if (G('svt')) G('svt').textContent = 'Draft saved to MySQL database.';
        } catch (err) {
            if (G('svt')) G('svt').textContent = `Saved locally; server sync failed (${err.message}).`;
        }
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { if (G('svt')) G('svt').textContent = ''; }, 3500);
        return;
    }

    if (!silent && G('svt')) {
        G('svt').textContent = 'Draft saved on this device.';
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { if (G('svt')) G('svt').textContent = ''; }, 2500);
    }
}

/* ---------- validation ---------- */
function fileCountForSlot(k) {
    return (F[k] || []).length + (SF[k] || []).length;
}

function chk(pa) {
    if (!vis(pa) || pa.opt) return '';
    for (const x of pa.c) {
        if (!shown(pa, x)) continue;
        const t = x.t, v = D[x.k], nm = x.l.replace(/ \(.*\)/, ''), z = +v;
        let m = '';
        if (t === 't' || t === 'x') { if (!(v || '').trim()) m = `Fill in ${nm || 'this field'}`; }
        else if (t === 'r') { if (pa.tv && !(v || '').trim()) m = 'Add remarks for this answer'; }
        else if (t === 'ph') { if (!/^\+?[\d\s-]{10,14}$/.test(v || '')) m = 'Enter a valid contact number'; }
        else if (t === 'n' || t === 'N') { if (v === '' || v == null || isNaN(z) || z < 0 || (t === 'N' && z === 0)) m = `Enter ${t === 'N' ? 'a number above 0' : 'a number (0 or more)'}${nm ? ' for ' + nm : ''}`; }
        else if (t === 'd' || t === 's') { if (!v) m = `${t === 'd' ? 'Pick a date' : 'Select an option'}${nm ? ' for ' + nm : ''}`; }
        else if (t === 'm') { if (!(v || []).length) m = 'Select at least one option'; }
        else if (['y', 'Y', 'pf'].includes(t)) { if (!v) m = 'Choose an answer'; }
        else if (t === 'pfg') { if (x.o.some((_, j) => !D[x.k + '.' + j])) m = 'Mark every item Pass or Fail'; }
        else if (t === 'g') { if (!v && !(SF[x.k] || []).length) m = 'Signature required'; }
        else if (t === 'gps') { if (!(v || '').trim() || !hasValidCheckinGps()) m = 'Capture live Check-in GPS location'; }
        else if (t === 'ci') { if (!D[x.k + '.in'] || !hasValidCheckinGps()) m = 'Capture Check-in with live GPS'; else if (!D[x.k + '.out']) m = 'Record check-out'; }
        else if (ACC[t] && t !== 'po') {
            const ms = slots(x).filter(([k]) => !fileCountForSlot(k)).map(s => s[1]);
            if (ms.length) m = t === 'v' ? 'Add a video' : ms[0] ? 'Add photos for: ' + ms.join(', ') : `Add at least one ${t === 'u' ? 'file' : 'photo'}`;
        }
        if (m) return m;
    }
    return '';
}

function valStep(i) {
    let ok = 1, first;
    P[i].ps.forEach(pa => {
        const m = chk(pa), e = G('p_' + pa.k);
        if (!e) return;
        e.classList.toggle('bad', !!m);
        G('e_' + pa.k).textContent = m;
        if (m) { ok = 0; first = first || e; }
    });
    if (first) first.scrollIntoView({ block: 'center' });
    return ok;
}
function valTo(i) {
    for (let s = 0; s < Math.min(i, P.length); s++) {
        if (vs(s) && P[s].ps.some(pa => chk(pa))) { step = s; render(); valStep(s); return 0; }
    }
    return 1;
}
async function next() {
    if (step === P.length) return submit();
    if (!['Submitted', 'Approved', 'Closed'].includes(cur.st)) {
        if (cur.isDraftNew && step === 0) {
            const regErr = validateNewSiteRegClient();
            if (regErr) {
                newReg.error = regErr;
                render();
                G('newSiteRegCard')?.scrollIntoView({ block: 'center' });
                return;
            }
        }
        if (!valStep(step)) return;
        if (cur.isDraftNew) {
            const persisted = await ensureVisitPersisted();
            if (!persisted) return;
        }
        save(1, false);
    }
    const i = go(step + 1, 1);
    step = i >= P.length ? P.length : i;
    render();
}

/* ---------- review, submit ---------- */
function sum(pa) {
    return pa.c.filter(x => shown(pa, x) && x.t !== 'cnt').map(x => {
        const t = x.t, v = D[x.k];
        if (t === 'g') return (v || (SF[x.k] || []).length) ? 'Signed' : 'Not signed';
        if (t === 'pfg') return x.o.map((o, j) => `${o}: ${D[x.k + '.' + j] || '-'}`).join(', ');
        if (t === 'ci') return `In: ${D[x.k + '.in'] || '-'}; Out: ${D[x.k + '.out'] || '-'}`;
        if (ACC[t]) return slots(x).map(([k, c]) => `${c ? c + ': ' : ''}${fileCountForSlot(k)} file(s)`).join(', ');
        if (Array.isArray(v)) return v.join(', ') || '-';
        return `${x.l && t !== 'a' ? x.l + ': ' : ''}${v || '-'}`;
    }).join(' · ');
}
const review = () => `<p class="mu">Check your answers. Use the step buttons above to correct anything.</p><div class="rv"><table>${P.flatMap(s => s.ps.filter(vis)).map(pa => `<tr><td>${esc(pa.l)}</td><td>${esc(sum(pa))}</td></tr>`).join('')}</table></div><p class="mu" id="cf" style="margin-top:10px"></p>`;

async function submit() {
    if (submitting || ['Submitted', 'Approved', 'Closed'].includes(cur.st)) return;

    if (!requireValidCheckinGpsForAction('submitting this survey')) return;

    if (cur.isDraftNew) {
        const persisted = await ensureVisitPersisted();
        if (!persisted) return;
    }

    for (let i = 0; i < P.length; i++) {
        if (vs(i) && P[i].ps.some(pa => chk(pa))) { step = i; render(); valStep(i); return; }
    }

    if (!conf) {
        conf = 1;
        G('nx').textContent = 'Tap again to confirm';
        G('cf').textContent = 'Once submitted, this survey goes to the reviewer/coordinator for approval.';
        setTimeout(() => {
            conf = 0;
            const b = G('nx');
            if (b && !b.disabled && !submitting) b.textContent = 'Submit survey';
        }, 6000);
        return;
    }

    submitting = true;
    G('nx').disabled = true;
    G('nx').textContent = 'Submitting…';

    try {
        const gpsOk = await flushPendingCheckinGps(cur.visitId);
        if (!gpsOk) {
            throw new Error('Check-in GPS coordinates and timestamp are required before submitting');
        }
        const answers = buildAnswerEntries();
        if (answers.length > 0) {
            await SoledifyApp.apiFetch(`/api/visits/${cur.visitId}/answers`, {
                method: 'POST',
                body: JSON.stringify({ answers })
            });
        }
        await uploadPendingFilesAndSignatures(cur.visitId);

        const statusRes = await SoledifyApp.apiFetch(`/api/visits/${cur.visitId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'Submitted' })
        });
        if (!statusRes.success) throw new Error(statusRes.message || 'Status update failed');

        cur.st = 'Submitted';
        LS.d(dk(cur.visitId, cur.type));
        F = {};
        FM = {};

        const summaryRows = buildAnswerEntries();
        G('root').innerHTML = `
            <div class="ban ok">
                <h2>Survey Submitted</h2>
                <p class="mu">${esc(cur.visitCode)} · ${esc(cur.projectName)} (${esc(cur.name)}) · ${esc(SV[cur.type].title)}. Status is now <b>Submitted</b> in MySQL.</p>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0">
                <a class="btn btn-accent" id="postSubmitNewBtn" href="${PAGE[cur.type]}?new=1">+ New ${esc(TN[cur.type])} Survey</a>
                <a class="btn" href="dashboard.html?type=${cur.type}">Back to ${esc(TN[cur.type])}</a>
                <a class="btn s" href="site-records.html?visitId=${cur.visitId}">View in Site Records</a>
                <button type="button" class="btn s" id="postSubmitDocxBtn">Download DOCX</button>
                <button type="button" class="btn s" id="postSubmitPdfBtn">Download PDF</button>
            </div>
            <details><summary>Saved Answers (${summaryRows.length})</summary><pre>${esc(JSON.stringify(summaryRows, null, 2))}</pre></details>
        `;
        const dlBtn = G('postSubmitDocxBtn');
        if (dlBtn) {
            dlBtn.onclick = async () => {
                dlBtn.disabled = true;
                try { await SoledifyApp.downloadFile(`/api/reports/visit/${cur.visitId}/docx`, `${cur.visitCode}.docx`); }
                catch (err) { alert(err.message); }
                dlBtn.disabled = false;
            };
        }
        const dlPdfBtn = G('postSubmitPdfBtn');
        if (dlPdfBtn) {
            dlPdfBtn.onclick = async () => {
                dlPdfBtn.disabled = true;
                try { await SoledifyApp.downloadFile(`/api/reports/visit/${cur.visitId}/pdf`, `${cur.visitCode}.pdf`); }
                catch (err) { alert(err.message); }
                dlPdfBtn.disabled = false;
            };
        }
    } catch (e) {
        conf = 0;
        submitting = false;
        G('nx').disabled = false;
        G('nx').textContent = 'Submit survey';
        G('cf').textContent = `Could not submit (${e.message}). Your answers remain saved as a draft.`;
    }
}
