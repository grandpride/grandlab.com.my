/* GrandLab website usage counting (no cookie, no persistent id, no IP stored).
   Each visit gets a random code kept only in this tab (sessionStorage) and gone when the tab is closed.
   Records: pages opened, time on page, how far a page was scrolled, taps on buttons and links, contact buttons,
   form steps (never what was typed), FAQ questions opened, page errors, loading speed, and pages not found.
   Sends to the GrandLab server only. Skipped when the browser says Do Not Track / Global Privacy Control. */
(function () {
  try {
    var W = window, D = document, L = location, N = navigator;
    var API = W.GL_T_API || "https://gl-api.jimmykuek94.workers.dev/gl/public/t";
    if (!W.GL_T_API && (L.protocol === "file:" || L.hostname === "localhost" || L.hostname === "127.0.0.1")) return;
    if (N.doNotTrack === "1" || W.doNotTrack === "1" || N.globalPrivacyControl === true) return;
    if (W.__glt) return; W.__glt = 1;

    var host = L.hostname.replace(/^www\./, "");
    var now = function () { return Date.now(); };
    function pathOf() {
      var p = L.pathname || "/";
      if (p === "/index.html") p = "/";
      p = p.replace(/[^A-Za-z0-9._~\-\/]/g, "_").slice(0, 120);
      return p.charAt(0) === "/" ? p : "/" + p;
    }
    function rnd() {
      var s = "", a = "abcdefghijklmnopqrstuvwxyz0123456789", i, b;
      try { b = new Uint8Array(16); (W.crypto || W.msCrypto).getRandomValues(b); for (i = 0; i < 16; i++) s += a.charAt(b[i] % 36); }
      catch (e) { for (i = 0; i < 16; i++) s += a.charAt(Math.floor(Math.random() * 36)); }
      return s;
    }
    // ---- visit code: this tab only, new after 30 minutes without any page activity
    var sid = "", isNew = true, KEY = "gl_t";
    try {
      var raw = W.sessionStorage.getItem(KEY) || "", m = /^([a-z0-9]{16})\.(\d+)$/.exec(raw);
      if (m && now() - Number(m[2]) < 30 * 60000) { sid = m[1]; isNew = false; }
    } catch (e) {}
    if (!sid) sid = rnd();
    function touch() { try { W.sessionStorage.setItem(KEY, sid + "." + now()); } catch (e) {} }
    touch();

    var q = [], sentMeta = !isNew, page = pathOf(), is404 = !!W.GL_404;
    function clean(s, n) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n); }
    function add(t, a, n, p) {
      var e = { t: t, p: p || page };
      if (a != null && a !== "") e.a = a;
      if (n != null && isFinite(n)) e.n = Math.max(0, Math.round(n));
      q.push(e);
      if (q.length >= 20) flush(false);
    }
    W.glT = function (t, a, n) { try { add(String(t), a, n); } catch (e) {} }; // pages may add a step, e.g. glT("form","apply:submit")

    function meta() {
      var s = {}, qs = L.search || "", g = function (k) { var r = new RegExp("[?&]" + k + "=([^&#]*)").exec(qs); try { return r ? decodeURIComponent(r[1].replace(/\+/g, " ")) : ""; } catch (e) { return ""; } };
      try { var r = D.referrer ? new URL(D.referrer).hostname.replace(/^www\./, "") : ""; if (r && r !== host) s.ref = r.slice(0, 120); } catch (e) {}
      var us = g("utm_source"), um = g("utm_medium"), uc = g("utm_campaign");
      if (!us && /[?&]fbclid=/.test(qs)) { us = "facebook"; um = um || "click-id"; }
      if (!us && /[?&]gclid=/.test(qs)) { us = "google"; um = um || "click-id"; }
      if (us) s.us = clean(us, 60); if (um) s.um = clean(um, 60); if (uc) s.uc = clean(uc, 80);
      if (N.language) s.lang = N.language;
      s.vw = Math.round((W.innerWidth || 0) / 10) * 10; s.vh = Math.round((W.innerHeight || 0) / 10) * 10;
      try { var c = N.connection && N.connection.effectiveType; if (c) s.conn = c; } catch (e) {}
      return s;
    }
    function post(body, last) {
      var j = JSON.stringify(body);
      try { if (last && N.sendBeacon && N.sendBeacon(API, new Blob([j], { type: "text/plain" }))) return; } catch (e) {}
      try { W.fetch(API, { method: "POST", body: j, headers: { "Content-Type": "text/plain" }, keepalive: true, mode: "cors", credentials: "omit" }).catch(function () {}); } catch (e) {}
    }
    function flush(last) {
      try {
        while (q.length) {
          var b = { sid: sid, e: q.splice(0, 20) };
          if (!sentMeta) { b.s = meta(); sentMeta = true; }
          post(b, last);
        }
        touch();
      } catch (e) {}
    }

    // ---- page opened / not found
    if (is404) add("nf", clean(L.pathname, 120) || "/", null, "/404"); else add("pv");

    // ---- active time (visible and the person did something in the last 15 s)
    var lastAct = now(), active = 0, tick = null;
    function act() { lastAct = now(); }
    ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "wheel"].forEach(function (ev) { D.addEventListener(ev, act, { passive: true, capture: true }); });
    tick = W.setInterval(function () { if (D.visibilityState === "visible" && now() - lastAct < 15000) active += 1000; }, 1000);

    // ---- scroll depth (deepest point reached, to the nearest 5 %)
    var maxScroll = 0, sentScroll = -1;
    function sc() {
      try {
        var de = D.documentElement, h = Math.max(de.scrollHeight, D.body ? D.body.scrollHeight : 0), v = W.innerHeight || 0;
        if (h <= 0) return; var p = Math.min(100, Math.round(((W.pageYOffset || de.scrollTop || 0) + v) / h * 20) * 5);
        if (p > maxScroll) maxScroll = p;
      } catch (e) {}
    }
    W.addEventListener("scroll", sc, { passive: true }); sc();

    // ---- taps
    var taps = 0, rages = 0, hist = [];
    function lab(el) { return el.tagName.toLowerCase() + (el.id ? "#" + clean(el.id, 30) : ""); }
    D.addEventListener("click", function (e) {
      try {
        var t = e.target; if (!t || !t.closest) return;
        // rage taps: 3 taps within 0.7 s and 30 px
        var tt = now(); hist.push({ t: tt, x: e.clientX, y: e.clientY }); hist = hist.filter(function (h) { return tt - h.t < 700; });
        if (hist.length >= 3 && rages < 3 && Math.abs(hist[0].x - e.clientX) < 30 && Math.abs(hist[0].y - e.clientY) < 30) { rages++; add("rage", lab(t)); hist = []; }
        var q1 = t.closest("[data-t]"), a = t.closest("a[href]"), b = t.closest("button");
        var faq = t.closest(".faq button");
        if (faq) { var f = faq; setTimeout(function () { try { var box = f.closest(".faq"); if (box && /\bopen\b/.test(box.className)) add("faq", clean(f.textContent, 60)); } catch (x) {} }, 0); return; }
        var href = a ? (a.getAttribute("href") || "") : "";
        if (/wa\.me|api\.whatsapp\.com/i.test(href)) { add("cta", "wa"); return; }
        if (/^tel:/i.test(href)) { add("cta", "tel"); return; }
        if (/maps\.app\.goo\.gl|google\.[a-z.]+\/maps|waze\.com/i.test(href)) { add("cta", "map"); return; }
        if (taps >= 30) return;
        var l = "";
        if (q1) l = clean(q1.getAttribute("data-t"), 40);
        else if (a) {
          try { var u = new URL(a.href, L.href); l = u.hostname.replace(/^www\./, "") === host ? "go:" + u.pathname.replace(/^\/|\/$/g, "").replace(/index\.html$/, "") : "out:" + u.hostname.replace(/^www\./, ""); } catch (x) {}
          if (l === "go:") l = "go:home";
        } else if (b) l = "btn:" + clean(b.getAttribute("aria-label") || b.textContent, 30);
        if (l) { taps++; add("tap", l); }
      } catch (x) {}
    }, true);

    // ---- forms: only the step (started), never what was typed
    var started = {};
    D.addEventListener("focusin", function (e) {
      try {
        var f = e.target && e.target.closest && e.target.closest("form"); if (!f) return;
        var nm = clean(f.getAttribute("data-t") || f.id || "form", 30).toLowerCase().replace(/[^a-z0-9_\-]/g, "-") || "form";
        if (!started[nm]) { started[nm] = 1; add("form", nm + ":start"); }
      } catch (x) {}
    }, true);

    // ---- errors on the page
    var errs = 0;
    function err(msg, line) {
      try {
        msg = clean(msg, 200); if (!msg || errs >= 5 || /ResizeObserver|^Script error\.?$/i.test(msg)) return;
        errs++; add("err", msg, line || 0);
      } catch (x) {}
    }
    W.addEventListener("error", function (e) { try { if (e && e.filename && e.filename.indexOf(L.host) < 0 && !/gstatic|cloudflare|jsdelivr/.test(e.filename)) return; err(e && e.message, e && e.lineno); } catch (x) {} });
    W.addEventListener("unhandledrejection", function (e) { try { var r = e && e.reason; err("Promise: " + (r && (r.message || r))); } catch (x) {} });

    // ---- loading speed (LCP, CLS, INP, FCP, TTFB), sent once when the person leaves the page
    var lcp = 0, cls = 0, wv = 0, ws = 0, we = 0, inp = {}, fcp = 0;
    function po(type, cb, opt) { try { var o = new PerformanceObserver(function (l) { try { l.getEntries().forEach(cb); } catch (x) {} }); var d = { type: type, buffered: true }; for (var k in opt) d[k] = opt[k]; o.observe(d); } catch (x) {} }
    po("largest-contentful-paint", function (en) { lcp = en.startTime; });
    po("paint", function (en) { if (en.name === "first-contentful-paint") fcp = en.startTime; });
    po("layout-shift", function (en) {
      if (en.hadRecentInput) return;
      if (wv && en.startTime - we < 1000 && en.startTime - ws < 5000) { wv += en.value; we = en.startTime; } else { wv = en.value; ws = en.startTime; we = en.startTime; }
      if (wv > cls) cls = wv;
    });
    po("event", function (en) { if (en.interactionId) { var d = en.duration; if (!inp[en.interactionId] || d > inp[en.interactionId]) inp[en.interactionId] = d; } }, { durationThreshold: 40 });
    var vitSent = false;
    function vitals() {
      if (vitSent) return; vitSent = true;
      try {
        var nav = W.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
        if (nav && nav.responseStart > 0) add("vit", "TTFB", nav.responseStart);
        if (fcp) add("vit", "FCP", fcp);
        if (lcp) add("vit", "LCP", lcp);
        add("vit", "CLS", cls * 1000);
        var arr = Object.keys(inp).map(function (k) { return inp[k]; }).sort(function (a, b) { return b - a; });
        if (arr.length) add("vit", "INP", arr[Math.min(arr.length - 1, Math.floor(arr.length / 50))]);
      } catch (x) {}
    }

    // ---- leaving
    var sentActive = 0;
    function leave() {
      try {
        sc();
        var d = active - sentActive; sentActive = active;
        if (!is404) {
          if (d >= 500) add("time", "", d);
          if (maxScroll > sentScroll) { add("scroll", "", maxScroll); sentScroll = maxScroll; }
          vitals();
        }
        flush(true);
      } catch (x) {}
    }
    D.addEventListener("visibilitychange", function () { if (D.visibilityState === "hidden") leave(); });
    W.addEventListener("pagehide", leave);
    // first send soon, so a visit shows up quickly; then every 10 s while there is something to send
    W.setTimeout(function () { flush(false); }, 2500);
    W.setInterval(function () { if (q.length) flush(false); }, 10000);
  } catch (e) {}
})();
