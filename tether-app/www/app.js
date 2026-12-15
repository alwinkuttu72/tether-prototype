(function () {
"use strict";
/* TETHER prototype. Everything here is simulated: the clock, the check-ins, the radio, the control room.
   One shared state drives the Field app (Anand) and Basecamp (Lakshmi). */

const MD = window.MAPDATA, R = MD.route, PI = MD.idx;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ---------------------------------------------------------------- time */
const DAYS = ["Wed", "Thu", "Fri", "Sat", "Sun"];
const day = t => Math.floor(t / 1440);
const clock = t => { t = Math.round(t); let h = Math.floor((t % 1440) / 60); const m = t % 60; const ap = h >= 12 ? "pm" : "am"; h = h % 12 || 12; return h + ":" + String(m).padStart(2, "0") + " " + ap; };
const dayclock = t => DAYS[day(t)] + " " + clock(t);
const dur = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? h + " h " + r + " m" : h + " h") : r + " min"; };
const H = 60;

/* ---------------------------------------------------------------- state */
const KEY = "tether-demo-v2";
const fresh = () => ({
  tripOn: false, closed: false, now: 1440 + 12 * H + 40, idx: 1, tab: "trip", esc: false, escAt: null, good: null, waited: false, share: true,
  pts: [
    { n: "Prini road head", due: null, at: null, done: false, via: "mobile data" },
    { n: "Lake camp", due: 1440 + 16 * H, at: null, done: false, via: "sms" },
    { n: "Pass top", due: 2880 + 18 * H, at: null, done: false, via: "radio" },
    { n: "Chatru road", due: 4320 + 14 * H, at: null, done: false, via: "mobile data" }
  ]
});
let S = fresh(), PREF = { role: null, theme: "auto" };
try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.S && j.PREF) { S = j.S; PREF = j.PREF; } } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ S, PREF })); } catch (e) {} };

const GRACE = 120, ALERT_AFTER = 480;
function phase() {
  if (S.closed) return "closed";
  if (!S.tripOn) return "none";
  if (S.idx >= S.pts.length) return "on";
  if (S.esc) return "alert";
  const late = S.now - S.pts[S.idx].due;
  if (late < 0) return "on";
  if (late < GRACE) return "late";
  if (late < ALERT_AFTER) return "overdue";
  return "alert";
}
const nextPt = () => S.pts[S.idx];
const lateBy = () => S.now - nextPt().due;
const alertAt = () => S.esc ? S.escAt : nextPt().due + ALERT_AFTER;
const prevT = () => { const p = S.pts[S.idx - 1]; return (p && p.at != null) ? p.at : S.now; };
function progress() {
  if (!S.tripOn || S.idx >= S.pts.length) return 1;
  const a = prevT(), b = nextPt().due; if (b <= a) return 1;
  return Math.min(1, Math.max(0, (S.now - a) / (b - a)));
}
const LABEL = { none: "not started", on: "on plan", late: "late", overdue: "overdue", alert: "alert", closed: "closed" };
const CLS = { none: "none", on: "safe", late: "late", overdue: "over", alert: "alert", closed: "none" };
const COL = { on: "safe", late: "late", overdue: "over", alert: "alert", none: "safe", closed: "safe" };

/* ---------------------------------------------------------------- feel */
function buzz(ms) {
  try { const h = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics; if (h) { h.impact({ style: ms > 20 ? "MEDIUM" : "LIGHT" }); return; } } catch (e) {}
  try { navigator.vibrate && navigator.vibrate(ms || 10); } catch (e) {}
}
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }
function sheet(html, demo) { $("#sheet").innerHTML = '<div class="grab"></div>' + html; $("#app").classList.add("sheet-open"); $("#app").classList.toggle("demo", !!demo); }
function closeSheet() { $("#app").classList.remove("sheet-open"); }

/* ---------------------------------------------------------------- map */
const effTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
function applyTheme() {
  const t = PREF.theme === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : PREF.theme;
  document.documentElement.dataset.theme = t;
  const m = $('meta[name="theme-color"]'); if (m) m.content = t === "dark" ? "#0B0C0C" : "#F2F1EC";
}
const lerp = (a, b, f) => a + (b - a) * f;
function routePos(f) { // f 0..1 along stretch idx-1 -> idx
  const i0 = S.idx >= S.pts.length ? PI[3] : PI[S.idx - 1], i1 = S.idx >= S.pts.length ? PI[3] : PI[S.idx];
  const x = lerp(i0, i1, f), a = Math.floor(x), b = Math.min(R.length - 1, a + 1), r = x - a;
  return { x: lerp(R[a][0], R[b][0], r), y: lerp(R[a][1], R[b][1], r), i: x };
}
function youPos() {
  if (!S.tripOn) return { x: R[PI[0]][0], y: R[PI[0]][1], i: PI[0] };
  if (S.idx >= S.pts.length) return { x: MD.home[0], y: MD.home[1], i: R.length - 1 };
  return routePos(Math.min(progress(), 0.96));
}
const path = a => "M" + a.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");

/* o: vb [x,y,w,h], px (css width of the container), labels, you, rings, a (active pin) */
function mapSVG(o) {
  const [x, y, w, h] = o.vb, k = w / o.px, you = o.you ? youPos() : null, th = effTheme();
  const solid = R.slice(0, PI[1] + 1), dash = R.slice(PI[1]);
  let s = `<svg class="map" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid slice" ${o.a ? 'data-a="' + o.a + '"' : ""}>`;
  s += `<image href="assets/map_${th}.svg" x="0" y="0" width="1400" height="1050"/>`;
  s += `<path d="${path(solid)}" pathLength="1" class="drawn" fill="none" stroke="var(--text)" stroke-width="${2.6 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="${path(dash)}" fill="none" stroke="var(--text)" stroke-width="${2.2 * k}" stroke-dasharray="${3 * k} ${7 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (you && S.tripOn) {
    const walked = R.slice(PI[0], Math.floor(you.i) + 1).concat([[you.x, you.y]]);
    if (walked.length > 1) s += `<path d="${path(walked)}" pathLength="1" class="walk" fill="none" stroke="var(--safe)" stroke-width="${4.4 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  // finish
  const hm = MD.home, r = 14 * k;
  s += `<circle cx="${hm[0]}" cy="${hm[1]}" r="${36 * k}" fill="none" stroke="var(--safe)" stroke-opacity=".6" stroke-dasharray="${2 * k} ${4 * k}" stroke-linecap="round"/>`;
  s += `<circle cx="${hm[0]}" cy="${hm[1]}" r="${r}" fill="var(--safe)"/><path d="M${hm[0] - 5.5 * k} ${hm[1] + .4 * k} L${hm[0] - 1.4 * k} ${hm[1] + 4.4 * k} L${hm[0] + 6.4 * k} ${hm[1] - 3.6 * k}" fill="none" stroke="var(--on)" stroke-width="${2.2 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // pins
  MD.pins.forEach((p, i) => {
    const pt = S.pts[i], done = S.tripOn && (i === 0 || pt.done), next = S.tripOn && i === S.idx, rr = 9 * k;
    s += `<g class="pinp p${i}" style="--i:${i}">`;
    if (next || o.a == i) s += `<circle class="halo" cx="${p[0]}" cy="${p[1]}" r="${rr * 1.9}" fill="none" stroke="var(--${next ? COL[phase()] : "safe"})" stroke-width="${2 * k}"/>`;
    s += `<circle class="ph" cx="${p[0]}" cy="${p[1]}" r="${rr * 2.2}" fill="none" stroke="var(--safe)" stroke-width="${1.6 * k}" stroke-dasharray="${2 * k} ${4 * k}"/>`;
    s += `<circle cx="${p[0]}" cy="${p[1]}" r="${rr}" fill="${done ? "var(--safe)" : "var(--mapbg)"}" stroke="var(--safe)" stroke-width="${2 * k}"/>`;
    s += done ? `<path d="M${p[0] - 3.8 * k} ${p[1] + .3 * k} L${p[0] - 1 * k} ${p[1] + 3 * k} L${p[0] + 4 * k} ${p[1] - 2.8 * k}" fill="none" stroke="var(--on)" stroke-width="${1.9 * k}" stroke-linecap="round" stroke-linejoin="round"/>`
                : `<circle cx="${p[0]}" cy="${p[1]}" r="${3.4 * k}" fill="var(--safe)"/>`;
    if (o.labels) { const t = i === 0 ? "start" : clock(S.pts[i].due); s += `<text class="m-label" x="${p[0] + 15 * k}" y="${p[1] - 12 * k}" font-size="${12 * k}" stroke-width="${4 * k}">${S.pts[i].n.split(" ")[0] + " " + (S.pts[i].n.split(" ")[1] || "")} · ${t}</text>`; }
    s += `</g>`;
  });
  // rings: last seen
  if (you && o.rings) {
    const c = phase() === "alert" ? "alert" : "over";
    [[70, .06], [46, .1], [24, .16]].forEach(([rr, f], j) => { s += `<circle cx="${you.x}" cy="${you.y}" r="${rr * k}" fill="var(--${c})" fill-opacity="${f}" stroke="var(--${c})" stroke-opacity="${j === 2 ? 1 : .5}" ${j < 2 ? `stroke-dasharray="${3 * k} ${5 * k}"` : ""}/>`; });
  }
  if (you && S.tripOn && !o.rings) {
    s += `<circle class="halo" cx="${you.x}" cy="${you.y}" r="${18 * k}" fill="var(--text)" fill-opacity=".14"/>`;
  }
  if (you) s += `<circle cx="${you.x}" cy="${you.y}" r="${(o.rings ? 6 : 8) * k}" fill="${o.rings ? "var(--" + (phase() === "alert" ? "alert" : "over") + ")" : "var(--text)"}" stroke="var(--mapbg)" stroke-width="${3 * k}"/>`;
  return s + "</svg>";
}

/* ---------------------------------------------------------------- icons */
const IC = {
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  chev: '<svg width="10" height="18" viewBox="0 0 10 18" fill="none" stroke="var(--text2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l7 7-7 7"/></svg>',
  check: '<svg width="86" height="86" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 33l11 11 22-24"/></svg>',
  up: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--over)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M5 12l7-7 7 7"/></svg>',
  ne: '<svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="var(--over)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18L18 6M8 6h10v10"/></svg>'
};
const chip = (ph, txt) => `<span class="chip c-${CLS[ph]}" ${txt ? "" : 'data-bind="chip"'}><i></i><b>${txt || LABEL[ph]}</b></span>`;
const cdText = () => { const p = nextPt(); if (!p) return ""; const d = p.due - S.now; return d >= 0 ? "in " + dur(d) : dur(-d) + " late"; };

/* ---------------------------------------------------------------- views */
const V = {};

V.welcome = () => `
<div class="bgmap">${mapSVG({ vb: [330, 120, 700, 826], px: 390 })}</div>
<div class="fg">
  <div class="top" data-act="tap3"><span class="mono dim">tether</span></div>
  <h1 class="h1 rise" style="--i:0;margin-top:34px">Silence,<br><span class="g">planned.</span></h1>
  <p class="p dim rise" style="--i:1;margin-top:16px;max-width:270px">Help, on time. Even with no signal.</p>
  <div class="roles">
    <button class="role rise" style="--i:2" data-act="pick" data-r="anand"><span class="av">A</span><div><b>Anand</b><span>Trekker · Field app</span></div>${IC.chev}</button>
    <button class="role b rise" style="--i:3" data-act="pick" data-r="lakshmi"><span class="av">L</span><div><b>Lakshmi</b><span>His mother · Basecamp</span></div>${IC.chev}</button>
  </div>
</div>
<button class="demo-link mono dim" data-act="demo">demo clock</button>`;

V.plan = () => `
<div class="top" data-act="tap3"><button class="icon" data-act="role-reset" aria-label="Back">${IC.back}</button><span class="t">Review plan</span><span style="width:40px"></span></div>
<div class="body">
  <h2 class="h2 rise" style="--i:0;margin-top:10px">Hampta Pass</h2>
  <p class="dim rise" style="--i:1;margin:6px 0 0;font-size:15px">4 days · 3 check-ins · 2 silent stretches</p>
  <div class="mapcard rise" style="--i:2" id="planmap">${mapSVG({ vb: [0, 228, 1160, 663], px: 350 })}</div>
  <div class="rows rise" style="--i:3">
    ${[1, 2, 3].map(i => `<button class="row pinrow" data-act="pin" data-i="${i}"><span class="pn"></span><span class="nm">${S.pts[i].n}</span><span class="mono tm">${DAYS[day(S.pts[i].due)].toLowerCase()}, ${clock(S.pts[i].due)}</span></button>`).join("")}
  </div>
  <div class="card rise" style="--i:4;margin-top:14px"><p class="p" style="font-size:15px">Miss a check-in by 2 h and Lakshmi is told. 6 h more and the control room is.</p></div>
</div>
<div class="dock"><button class="btn safe" data-act="start">Turn protection on</button></div>`;

V.trip = () => {
  const ph = phase(), p = nextPt();
  const top = `<div class="top" data-act="tap3">${chip(ph)}<span class="mono dim">day ${day(S.now) + 1} of 4</span></div>`;
  if (S.idx >= S.pts.length) return top + `<div class="body"><p class="dim rise" style="--i:0;margin:26px 0 0;font-size:17px">All check-ins done</p>
    <h2 class="h1 rise" style="--i:1;margin-top:6px">You made<br>it out.</h2><p class="p dim rise" style="--i:2;margin-top:16px;max-width:290px">Turn protection off when you reach the road. Lakshmi is told once, and your trip data is deleted.</p></div>
    <div class="dock up"><button class="btn safe" data-act="end-trip">I’m out</button></div>`;
  const sameDay = day(p.due) === day(S.now), dayTxt = sameDay ? "" : DAYS[day(p.due)] + " · ";
  const okBtn = (label, sub) => `<div class="okwrap" style="--c:var(--${COL[ph]})"><button class="ok" data-act="checkin" aria-label="Check in">${label}<small>${sub}</small><span class="ck">${IC.check}</span></button></div>`;
  const hold = `<div class="hold rise" style="--i:5" data-hold><div class="hb"><svg class="rg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="none" stroke="var(--over)" stroke-width="3" stroke-linecap="round" stroke-dasharray="182.2" stroke-dashoffset="182.2" id="holdring"/></svg>${IC.up}</div><span>Hold for Run mode</span></div>`;
  const stretch = S.idx === 1 ? ["Signal until Lake camp", "Silence is planned after that."] : S.idx === 2 ? ["Silence is planned", "No signal until Chatru road. That’s fine."] : ["Nearly there", "Signal returns near Chatru road."];

  if (ph === "late") return top + `<div class="body">
    <h2 class="h1 rise" style="--i:0;margin-top:34px">Are you<br>OK?</h2>
    <p class="p rise" style="--i:1;margin-top:16px">You missed ${clock(p.due)} at ${p.n}. Lakshmi hears in <span data-bind="tolak">${dur(GRACE - lateBy())}</span>.</p>
    <div class="okwrap rise" style="--i:2;--c:var(--late);width:190px;height:190px;margin-top:34px"><button class="ok" data-act="checkin">I’m OK<small>tap to check in</small><span class="ck">${IC.check}</span></button></div>
    </div><div class="dock up"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button class="btn lineo s" data-act="help">I need help</button><button class="btn soft s" data-act="add2">Add 2 hours</button></div>
    <p class="mono dim" style="text-align:center;margin:0;font-size:11px">Sends by SMS, radio, or later when signal returns.</p></div>`;

  if (ph === "alert") return top + `<div class="body">
    <h2 class="h1 rise" style="--i:0;margin-top:30px">Help is<br><span class="r">on the way.</span></h2>
    <p class="p rise" style="--i:1;margin-top:16px">The control room has your plan and last position. Stay where you are and keep warm.</p>
    <div class="card alertc rise" style="--i:2;margin-top:22px"><b style="font-size:17px">Location shared</b><p class="p dim" style="font-size:15px;margin-top:4px">With the control room and Lakshmi, until you check in.</p></div>
    ${okBtn("I’m safe", "cancel the alert")}${hold}</div>`;

  const over = ph === "overdue";
  return top + `<div class="body" style="--c:var(--${COL[ph]})">
    <p class="dim rise" style="--i:0;margin:28px 0 0;font-size:17px">Next check-in</p>
    <p class="big rise" style="--i:1;margin-top:4px">${clock(p.due)}</p>
    <p class="rise ${over ? "o" : ""}" style="--i:2;margin:10px 0 0;font-size:17px;font-weight:500">${p.n} · ${dayTxt}<span data-bind="cd">${cdText()}</span></p>
    <div class="prog rise" style="--i:2"><b data-bind="prog" style="width:${progress() * 100}%"></b></div>
    ${over ? `<div class="card over rise" style="--i:3;margin-top:20px"><b style="font-size:17px;color:var(--over)">Lakshmi has been told</b><p class="p" style="font-size:15px;margin-top:4px">The control room hears in <span data-bind="toalert">${dur(ALERT_AFTER - lateBy())}</span>.</p></div>` : ""}
    <div class="rise" style="--i:3">${okBtn("I’m OK", "tap to check in")}</div>
    ${over ? "" : `<div class="card rise sil" style="--i:4"><span class="dash"></span><div><b>${stretch[0]}</b><span>${stretch[1]}</span></div></div>`}
    ${hold}
  </div>`;
};

V.map = () => {
  const ph = phase(), y = youPos(), cy = Math.min(Math.max(y.y, 498), 552);
  const rings = ph === "overdue" || ph === "alert";
  const p = nextPt();
  const card = S.idx >= S.pts.length ? `<b style="font-size:20px">At the finish</b><p class="dim" style="margin:4px 0 0">Turn protection off when you reach the road.</p>`
    : `<p class="mono dim" style="margin:0">${rings ? "last seen here" : "next check-in"}</p><b style="font-size:22px;letter-spacing:-.02em;display:block;margin-top:4px">${p.n} · ${clock(p.due)}</b><p class="dim ${rings ? "o" : ""}" style="margin:2px 0 0" data-bind="cd">${cdText()}</p>`;
  return `<div class="fullmap">${mapSVG({ vb: [y.x - 230, cy - 498, 460, 996], px: 390, labels: true, you: true, rings })}</div>
  <div class="top" data-act="tap3" style="position:relative;z-index:3">${chip(ph)}<span class="mono dim">offline map</span></div>
  <div class="mapui"><div class="card rise" style="--i:1">${card}<div class="legend"><span><i></i>in signal</span><span><i class="d"></i>planned silence</span></div></div></div>`;
};

V.me = () => `
<div class="top" data-act="tap3"><span class="t">Me</span><span class="mono dim">anand rao</span></div>
<div class="body">
  <div class="card rise" style="--i:0;margin-top:12px"><b style="font-size:17px">Look</b>
    <div class="seg">${["auto", "light", "dark"].map(v => `<button data-act="theme" data-v="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}<i style="transform:translateX(${["auto", "light", "dark"].indexOf(PREF.theme) * 100}%)"></i></div></div>
  <div class="card rise" style="--i:1;margin-top:12px;padding-top:6px;padding-bottom:6px">
    <div class="set"><div><b>Share location</b><span>Only if an alert is raised. Deleted when the trip ends.</span></div><button class="tgl ${S.share ? "on" : ""}" data-act="share" aria-label="Share location"></button></div>
    <div class="set" style="display:block"><b>Check in by any channel</b><div class="chs">${["mobile data", "sms", "radio", "qr"].map((c, i) => `<span class="chip ${i < 3 ? "c-safe" : "c-none"}"><i></i><b>${c}</b></span>`).join("")}</div></div>
  </div>
  <div class="rise" style="--i:2;margin-top:16px;display:grid;gap:10px">
    <button class="btn soft s" data-act="demo">Demo clock</button>
    <button class="btn soft s" data-act="role-reset">Switch to Basecamp</button>
    <button class="btn lineo s" data-act="end-trip">I’m out · end trip</button>
  </div>
</div>`;

V.closed = () => `
<div class="top" data-act="tap3">${chip("closed")}<span></span></div>
<div class="body" style="display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:60px">
  <div class="bigcheck rise g" style="--i:0;width:96px;height:96px;border-radius:50%;background:var(--safe-t);display:grid;place-items:center">${IC.check}</div>
  <h2 class="h1 rise" style="--i:1;margin-top:26px">You’re out.</h2>
  <p class="p dim rise" style="--i:2;margin-top:14px;max-width:270px">Lakshmi has been told. Your trip data is deleted.</p>
</div>
<div class="dock"><button class="btn soft" data-act="reset">Run the demo again</button></div>`;

const EVENTS = [[0, "Control room opened a case"], [25, "Kullu SDRF team called"], [70, "Team heading to Pass top"], [160, "Helicopter on standby"]];
const evHTML = (fresh) => EVENTS.filter(e => S.now >= alertAt() + e[0]).reverse().map((e, i) =>
  `<div class="ev ${fresh && i === 0 ? "new" : ""}"><span class="mono dim tm">${clock(alertAt() + e[0])}</span><b>${e[1]}</b></div>`).join("") || '<div class="ev"><span class="mono dim tm">now</span><b>Waiting for the first update</b></div>';

V.base = () => {
  const ph = phase();
  const top = `<div class="top" data-act="tap3"><span class="mono dim">basecamp</span><button class="icon" data-act="menu" aria-label="Menu" style="background:var(--raised);font-weight:600">L</button></div>`;
  if (ph === "none") return top + `<div class="body"><div class="rise" style="--i:0;margin-top:26px">${chip("none", "waiting")}</div><h2 class="h1 rise" style="--i:1;margin-top:18px">Waiting for<br>Anand.</h2>
    <p class="p dim rise" style="--i:2;margin-top:16px;max-width:290px">You’ll see him here the moment protection is on.</p></div>`;
  if (ph === "closed") return top + `<div class="body"><div class="bigcheck rise g" style="--i:0;margin-top:30px;width:96px;height:96px;border-radius:50%;background:var(--safe-t);display:grid;place-items:center">${IC.check}</div>
    <h2 class="h1 rise" style="--i:1;margin-top:24px">Anand is<br><span class="g">back safe.</span></h2><p class="p dim rise" style="--i:2;margin-top:16px">Trip closed. His location data is deleted.</p></div>
    <div class="dock"><button class="btn soft" data-act="reset">Run the demo again</button></div>`;

  if (ph === "alert") return top + `<div class="body"><div class="rise" style="--i:0;margin-top:22px">${chip("alert", "search underway")}</div>
    <h2 class="h1 rise" style="--i:1;margin-top:16px">Help is<br><span class="r">on the way.</span></h2>
    <div id="events" class="rise" style="--i:2;margin-top:22px">${evHTML(false)}</div>
    <div class="card rise" style="--i:3;margin-top:18px"><b style="font-size:17px">What to do now</b>
      <p class="p" style="font-size:15px;margin-top:8px;line-height:1.55">Keep your phone close.<br>Have his details ready: orange jacket, green tent.<br>The team will call you. Don’t call them.</p></div></div>`;

  if (ph === "overdue") return top + `<div class="body"><div class="rise" style="--i:0;margin-top:22px"><span class="chip c-over" data-bind="odchip"><i></i><b>overdue · ${dur(lateBy())}</b></span></div>
    <h2 class="h2 rise" style="--i:1;margin-top:16px;font-size:38px">Anand hasn’t<br><span class="o">checked in.</span></h2>
    <p class="p rise" style="--i:2;margin-top:14px">Usually this means no signal. Here’s what you can do.</p>
    <div style="display:grid;gap:12px;margin-top:22px">
      <button class="card rise opt" style="--i:3;text-align:left" data-act="wait2"><b>${S.waited ? "Waiting · we’ll tell you" : "Wait 2 more hours"}</b><span class="dim">We’ll tell you the moment he checks in.</span></button>
      <button class="card rise opt" style="--i:4;text-align:left" data-act="contact"><b>Call his trek contact</b><span class="dim">Himalaya Homestay · Chatru</span></button>
      <button class="card over rise opt" style="--i:5;text-align:left" data-act="alertcc"><b class="o">Alert the control room</b><span>Kullu district · they get his full plan.</span></button>
    </div>
    <p class="mono dim rise" style="--i:6;text-align:center;margin-top:18px;font-size:11px">Automatic alert in <span data-bind="toalert">${dur(ALERT_AFTER - lateBy())}</span></p></div>`;

  // on plan (and late: Lakshmi is not bothered yet)
  const pts = S.pts, fill = Math.min(1, ((S.idx - 1) + progress()) / 3);
  const rowsH = pts.map((p, i) => {
    const done = i < S.idx, next = i === S.idx, st = done ? "done" : next ? "next" : "later";
    const tm = i === 0 ? (p.at ? clock(p.at) : "—") : done ? clock(p.at) : DAYS[day(p.due)].toLowerCase() + ", " + clock(p.due);
    return `<div class="ti ${st}"><span class="dt"></span><span class="nm">${p.n}</span><span class="mono dim tm">${tm}</span></div>`;
  }).join("");
  const last = [...pts].filter(p => p.at != null).sort((a, b) => b.at - a.at)[0];
  const nxt = nextPt();
  const sub = S.idx >= pts.length ? "He has reached the finish." : S.idx === 1 ? "Signal until Lake camp. The silence after that is planned." : `No signal until ${nxt.n}, ${dayclock(nxt.due)}. That silence is planned.`;
  const good = S.good ? `<div class="card rise" style="--i:0;margin-top:18px;background:var(--safe-t);border-color:transparent"><b class="g" style="font-size:17px">Good news</b><p class="p" style="font-size:15px;margin-top:4px">Anand checked in at ${S.good.n}, ${clock(S.good.at)}.</p></div>` : "";
  return top + `<div class="body">${good}<div class="rise" style="--i:0;margin-top:${S.good ? 22 : 26}px">${chip("on", "on plan")}</div>
    <h2 class="h1 rise" style="--i:1;margin-top:16px">Anand is<br><span class="g">on plan.</span></h2>
    <p class="p dim rise" style="--i:2;margin-top:14px;max-width:310px">${sub}</p>
    <div class="tl rise" style="--i:3;--fill:${fill * 174}px"><span class="ln"></span><span class="fl"></span>${rowsH}</div>
    <div class="card rise" style="--i:4;display:flex;justify-content:space-between;align-items:center"><span class="dim" style="font-size:15px">Last heard</span><span class="mono">${last ? clock(last.at) + " · " + (last.via === "mobile data" ? "data" : last.via) : "—"}</span></div></div>`;
};

/* ---------------------------------------------------------------- render */
const stage = $("#stage"); let curEl = null, curKey = null, lastPhase = null;
function viewNow() {
  if (!PREF.role) return { key: "welcome", cls: "welcome", html: `<div class="fg-wrap" style="position:absolute;inset:0;padding:calc(env(safe-area-inset-top) + 14px) 20px 0">${V.welcome()}</div>` };
  if (PREF.role === "lakshmi") return { key: "base", cls: "", html: V.base() };
  if (S.closed) return { key: "closed", cls: "", html: V.closed() };
  if (!S.tripOn) return { key: "plan", cls: "", html: V.plan() };
  return { key: "tab:" + S.tab, cls: "", html: V[S.tab](), tabs: true };
}
function render(mode) {
  const v = viewNow(); lastPhase = phase();
  if (!mode) mode = (curKey && curKey.startsWith("tab:") && v.key.startsWith("tab:")) ? "soft" : "enter";
  const el = document.createElement("section"); el.className = "screen " + v.cls + (mode === "none" ? "" : " " + mode); el.innerHTML = v.html;
  if (v.key === "welcome") el.style.padding = "0";
  stage.appendChild(el);
  if (curEl) { const old = curEl; if (mode === "none") old.remove(); else { old.classList.add("leave"); setTimeout(() => old.remove(), 340); } }
  curEl = el; curKey = v.key;
  const tabs = $("#tabs"); tabs.classList.toggle("show", !!v.tabs);
  $(".ind", tabs).style.transform = "translateX(" + ["trip", "map", "me"].indexOf(S.tab) * 100 + "%)";
  $$("button", tabs).forEach(b => b.classList.toggle("on", b.dataset.tab === S.tab));
  eventsShown = $("#events") ? EVENTS.filter(e => S.now >= alertAt() + e[0]).length : -1;
  live();
}
let eventsShown = -1;
function live() {
  const ph = phase();
  $$("[data-bind]").forEach(el => {
    const k = el.dataset.bind;
    if (k === "clock") el.textContent = dayclock(S.now);
    else if (k === "cd") el.textContent = cdText();
    else if (k === "prog") el.style.width = progress() * 100 + "%";
    else if (k === "chip") { el.className = "chip c-" + CLS[ph]; $("b", el).textContent = LABEL[ph]; }
    else if (k === "odchip") $("b", el).textContent = "overdue · " + dur(lateBy());
    else if (k === "tolak") el.textContent = dur(GRACE - lateBy());
    else if (k === "toalert") el.textContent = dur(ALERT_AFTER - lateBy());
  });
  const ev = $("#events");
  if (ev) { const n = EVENTS.filter(e => S.now >= alertAt() + e[0]).length; if (n !== eventsShown) { ev.innerHTML = evHTML(eventsShown >= 0); eventsShown = n; } }
}
function tickTo(target, ms) {
  const from = S.now, t0 = performance.now(), d = ms || 2000;
  (function f(t) {
    const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3);
    S.now = Math.round(from + (target - from) * e);
    if (phase() !== lastPhase) { buzz(18); render("soft"); } else live();
    if (p < 1) requestAnimationFrame(f); else { S.now = target; save(); live(); }
  })(t0);
}

/* ---------------------------------------------------------------- actions */
function confirmAlert(who) {
  sheet(`<h3>${who === "anand" ? "Call for help?" : "Alert the control room?"}</h3>
  <p class="p dim" style="font-size:16px">${who === "anand" ? "The control room gets your plan and last position now." : "They get Anand’s plan and last position. A search may start."}</p>
  <div class="acts"><button class="btn over" data-act="do-alert">${who === "anand" ? "Send for help" : "Alert now"}</button><button class="btn soft" data-act="close-sheet">Not yet</button></div>`);
}
function demoSheet() {
  const p = S.tripOn && S.idx < S.pts.length ? nextPt() : null;
  sheet(`<h3>Demo clock</h3><p class="mono dim" style="margin:0">fast-forward the story</p>
  <div class="clk"><span class="time" data-bind="clock">${dayclock(S.now)}</span>${chip(phase())}</div>
  <div class="gr"><button data-act="adv" data-m="60">+ 1 h</button><button data-act="adv" data-m="120">+ 2 h</button><button data-act="adv" data-m="360">+ 6 h</button></div>
  <div class="acts" style="margin-top:12px">
    ${p ? `<button class="btn soft s" data-act="to-deadline">Jump to ${p.n} deadline</button><button class="btn over s" data-act="to-alert">Miss it · run to alert</button>` : ""}
    <button class="btn line s" data-act="reset">Reset demo</button></div>`, true);
}
let tap = [];
const ACT = {
  pick(el) { PREF.role = el.dataset.r; S.tab = "trip"; save(); buzz(10); render(); },
  "role-reset"() { PREF.role = null; save(); closeSheet(); render(); },
  pin(el) { const i = el.dataset.i, m = $("#planmap svg"); const on = m.dataset.a === i; if (on) delete m.dataset.a; else m.dataset.a = i;
    $$(".pinp", m).forEach((g, j) => g.classList.toggle("on", !on && String(j) === i)); $$(".pinrow").forEach(r => r.classList.toggle("on", !on && r === el)); buzz(8); },
  start() { S.tripOn = true; S.pts[0].at = S.now; S.pts[0].done = true; S.tab = "trip"; save(); buzz(25); render(); toast("Protection on. Lakshmi can see your plan."); },
  checkin(el) {
    const ph = phase(); if (ph === "none" || ph === "closed") return;
    const ok = $(".ok", curEl) || el; ok.classList.add("sent"); buzz(30);
    const w = ok.parentNode; if (w) { const b = document.createElement("span"); b.className = "burst"; w.appendChild(b); }
    setTimeout(() => {
      if (S.idx < S.pts.length) {
        const p = S.pts[S.idx]; p.done = true; p.at = S.now;
        S.good = (ph === "overdue" || ph === "alert") ? { n: p.n, at: S.now } : null; S.esc = false; S.escAt = null; S.waited = false; S.idx++;
        toast(p.n + " checked in · sent by " + p.via);
      } else if (ph === "alert") { S.esc = false; }
      save(); render("soft");
    }, 850);
  },
  help() { confirmAlert("anand"); },
  add2() { nextPt().due += 120; save(); toast("New deadline " + clock(nextPt().due)); render("soft"); },
  "do-alert"() { S.esc = true; S.escAt = S.now; save(); closeSheet(); buzz(30); render("soft"); },
  alertcc() { confirmAlert("lakshmi"); },
  wait2() { S.waited = true; save(); toast("Okay. We’ll tell you the moment he checks in."); render("none"); buzz(10); },
  contact() { sheet(`<h3>Himalaya Homestay</h3><p class="p dim" style="font-size:16px">Chatru · the last contact on his route. Calling is switched off in this demo.</p><div class="acts"><button class="btn soft" data-act="close-sheet">Close</button></div>`); },
  menu() { sheet(`<h3>Basecamp</h3><div class="acts"><button class="btn soft s" data-act="demo">Demo clock</button><button class="btn soft s" data-act="role-reset">Switch role</button></div>`); },
  tab(el) { S.tab = el.dataset.tab; save(); buzz(8); render("soft"); },
  theme(el) { PREF.theme = el.dataset.v; save(); applyTheme(); render("soft"); },
  share(el) { S.share = !S.share; el.classList.toggle("on", S.share); save(); buzz(8); },
  "end-trip"() { sheet(`<h3>End your trip?</h3><p class="p dim" style="font-size:16px">Lakshmi is told you’re out. Your location history is deleted.</p><div class="acts"><button class="btn safe" data-act="do-end">I’m out</button><button class="btn soft" data-act="close-sheet">Keep going</button></div>`); },
  "do-end"() { S.closed = true; S.esc = false; save(); closeSheet(); buzz(30); render(); },
  reset() { S = fresh(); save(); closeSheet(); $("#run").classList.remove("on"); render(); toast("Demo reset"); },
  demo() { demoSheet(); },
  adv(el) { tickTo(S.now + +el.dataset.m, 1400); },
  "to-deadline"() { tickTo(nextPt().due, 1800); },
  "to-alert"() { tickTo(nextPt().due + ALERT_AFTER + 5, 3200); },
  "close-sheet"() { closeSheet(); },
  tap3() { const n = Date.now(); tap = tap.filter(t => n - t < 700); tap.push(n); if (tap.length >= 3) { tap = []; buzz(20); demoSheet(); } },
  "run-close"() { runStop(); $("#run").classList.remove("on"); }
};
document.addEventListener("click", e => { const a = e.target.closest("[data-act]"); if (a && ACT[a.dataset.act]) ACT[a.dataset.act](a, e); });

/* ---------------------------------------------------------------- run mode (press and hold) */
let holdRaf = null, holdStart = 0, holding = false;
const HOLD_MS = 1000, CIRC = 182.2;
function holdLoop() {
  const p = Math.min(1, (performance.now() - holdStart) / HOLD_MS), r = $("#holdring"); if (r) r.style.strokeDashoffset = CIRC * (1 - p);
  if (p >= 1) { holding = false; buzz(40); const h = $("[data-hold]"); h && h.classList.remove("pressing"); setTimeout(() => { if (r) r.style.strokeDashoffset = CIRC; }, 700); runStart(); return; }
  holdRaf = requestAnimationFrame(holdLoop);
}
document.addEventListener("pointerdown", e => { const h = e.target.closest("[data-hold]"); if (!h) return; holding = true; holdStart = performance.now(); h.classList.add("pressing"); buzz(8); holdRaf = requestAnimationFrame(holdLoop); });
function holdEnd() {
  if (!holding) return; holding = false; cancelAnimationFrame(holdRaf);
  const h = $("[data-hold]"); h && h.classList.remove("pressing"); const r = $("#holdring"); if (r) { r.style.transition = "stroke-dashoffset .35s var(--ease)"; r.style.strokeDashoffset = CIRC; setTimeout(() => r.style.transition = "", 400); }
}
["pointerup", "pointercancel", "pointerleave"].forEach(ev => document.addEventListener(ev, holdEnd, true));

let runRaf = null;
function runStop() { cancelAnimationFrame(runRaf); }
function runStart() {
  const y = youPos(), cx = y.x, cy = Math.min(Math.max(y.y, 325), 725), k = 300 / 390;
  const tx = cx + 70, ty = cy - 120;
  const run = $("#run");
  run.innerHTML = `<div class="fullmap">${mapSVG({ vb: [cx - 150, cy - 325, 300, 650], px: 390 }).replace('class="map"', 'class="map" id="runmap"')}</div>
  <div class="ui"><div class="top"><span class="chip c-over"><i></i><b>run mode · offline</b></span><span></span></div>
  <h2 class="h1 rise" style="--i:3;margin-top:14px">Go uphill.</h2><p class="p rise" style="--i:4;margin-top:8px" id="rmsg">High ground, northeast.</p>
  <div class="read"><div><p class="big" style="font-size:72px" id="rdist">140 m</p></div><div style="margin-bottom:12px"><svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="var(--over)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18L18 6M8 6h10v10"/></svg><p class="mono dim" id="reta" style="margin:6px 0 0">about 3 min</p></div></div>
  <button class="btn over" data-act="run-close" id="rbtn">I’m safe</button>
  <p class="mono dim" style="text-align:center;margin:12px 0 0;font-size:11px">Your last position is sent the moment any signal appears.</p></div>`;
  const svg = $("#runmap", run), ns = "http://www.w3.org/2000/svg";
  const g = document.createElementNS(ns, "g"); svg.appendChild(g);
  g.innerHTML = `<line id="rline" x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" stroke="var(--over)" stroke-width="${4 * k}" stroke-linecap="round" stroke-dasharray="${1 * k} ${9 * k}"/>
    <circle class="halo" cx="${tx}" cy="${ty}" r="${34 * k}" fill="var(--over)" fill-opacity=".2"/><circle cx="${tx}" cy="${ty}" r="${12 * k}" fill="var(--over)"/>
    <text class="m-label" x="${tx - 30 * k}" y="${ty - 24 * k}" font-size="${12 * k}" stroke-width="${4 * k}">safe ground</text>
    <circle id="ryou" cx="${cx}" cy="${cy}" r="${8 * k}" fill="var(--text)" stroke="var(--mapbg)" stroke-width="${3 * k}"/>`;
  const you = $("#ryou", svg), line = $("#rline", svg);
  run.classList.add("on"); buzz(30);
  const t0 = performance.now() + 1100, D = 9000;
  (function f(t) {
    const p = Math.min(1, Math.max(0, (t - t0) / D)), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const x = lerp(cx, tx, e), yy = lerp(cy, ty, e);
    you.setAttribute("cx", x); you.setAttribute("cy", yy); line.setAttribute("x1", x); line.setAttribute("y1", yy);
    const d = Math.round(140 * (1 - e)); $("#rdist") && ($("#rdist").textContent = d + " m");
    $("#reta") && ($("#reta").textContent = d > 0 ? "about " + Math.max(1, Math.ceil(3 * (1 - e))) + " min" : "arrived");
    if (p >= 1) { $("#rmsg").innerHTML = "You made it. <span class='g'>Stay high.</span>"; $("#rdist").textContent = "Safe"; buzz(40); return; }
    runRaf = requestAnimationFrame(f);
  })(performance.now());
}

/* ---------------------------------------------------------------- boot */
applyTheme();
try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (PREF.theme === "auto") { applyTheme(); render("soft"); } }); } catch (e) {}
render("enter");
window.__tether = { S: () => S, tickTo, render, ACT };
})();
