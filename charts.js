/* VELOX Charts 1.0 — interaktive, barrierearme SVG-Profile ohne Abhängigkeiten.
   Berühren/Ziehen (oder Pfeiltasten) zeigt Werte; onHover erlaubt, die Position auf der Karte zu markieren. */
(function (root) {
  "use strict";
  const finite = Number.isFinite;
  const formats = new Map();
  function fmt(n, d) {
    if (!formats.has(d)) formats.set(d,new Intl.NumberFormat("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d}));
    return formats.get(d).format(n);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let uid = 0;

  function niceStep(range, target) {
    const raw = Math.max(range, 1e-9) / target, pow = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / pow;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
  }
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);
  const mixRgb = (c1, c2, t) => "rgb(" + lerp(c1[0], c2[0], t) + "," + lerp(c1[1], c2[1], t) + "," + lerp(c1[2], c2[2], t) + ")";
  function gradeColor(g) {
    if (g >= 1.5) return mixRgb([233, 178, 96], [222, 84, 80], Math.min(1, (g - 1.5) / 8.5));
    if (g <= -1.5) return mixRgb([118, 178, 228], [58, 108, 204], Math.min(1, (-g - 1.5) / 8.5));
    return "#8fa6b8";
  }
  function thin(rows, max) {
    if (rows.length <= max) return rows;
    const stride = Math.ceil(rows.length / Math.max(1, Math.floor(max / 4))), out = [];
    for (let first = 0; first < rows.length;) {
      let end = first, low = first, high = first;
      while (end + 1 < rows.length && end + 1 - first < stride && rows[end + 1].segment === rows[first].segment) {
        end++;
        if (rows[end].y < rows[low].y) low = end;
        if (rows[end].y > rows[high].y) high = end;
      }
      for (const index of [...new Set([first, low, high, end])].sort((a,b) => a-b)) out.push(rows[index]);
      first = end + 1;
    }
    return out;
  }
  function nearestIndex(rows, x) {
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid].x < x) lo = mid; else hi = mid; }
    return Math.abs(rows[lo].x - x) <= Math.abs(rows[hi].x - x) ? lo : hi;
  }

  function profileChart(box, cfg) {
    if (!box) return null;
    const rows = cfg.validRows ? cfg.rows : (cfg.rows || []).filter((r) => finite(r.x) && finite(r.y));
    if (!rows.length) { box.innerHTML = '<div class="empty-state">' + esc(cfg.emptyText || "Nicht genügend Daten.") + "</div>"; return null; }
    const W = Math.max(240, Math.min(640, box.clientWidth || 640)), H = cfg.height || 200, L = 46, R = 16, T = 22, B = 26, pw = W - L - R, ph = H - T - B;
    const id = "vx" + (++uid), zeroBase = cfg.baseline === "zero";
    const xMin = cfg.xMin ?? 0, xMax = ((cfg.xMax ?? rows.at(-1).x) > xMin ? (cfg.xMax ?? rows.at(-1).x) : xMin + 1);
    const axisScale = cfg.axisScale ?? 1000, axisUnit = cfg.axisUnit ?? "km";
    let yLo = Infinity, yHi = -Infinity;
    const shown = thin(rows, cfg.maxPoints || 480);
    shown.forEach((r) => { if (r.y < yLo) yLo = r.y; if (r.y > yHi) yHi = r.y; });
    if (finite(cfg.reference)) { yLo = Math.min(yLo, cfg.reference); yHi = Math.max(yHi, cfg.reference); }
    if (cfg.yMin !== undefined) yLo = Math.min(yLo, cfg.yMin);
    if (cfg.yMax !== undefined) yHi = Math.max(yHi, cfg.yMax);
    if (zeroBase) { yLo = Math.min(yLo, 0); yHi = Math.max(yHi, 0); }
    const pad = Math.max((yHi - yLo) * 0.1, cfg.minPad || 2);
    const yStep = niceStep(yHi - yLo + pad * 2, 4);
    const yMin = cfg.yMin !== undefined && !zeroBase && cfg.snapMin ? cfg.yMin : Math.floor((yLo - pad) / yStep) * yStep;
    const yMax = Math.ceil((yHi + pad) / yStep) * yStep;
    const xFor = (v) => L + (v - xMin) / (xMax - xMin) * pw, yFor = (v) => T + (yMax - v) / (yMax - yMin) * ph;
    const base = zeroBase ? yFor(0) : T + ph;
    const yFmt = cfg.yFormat || ((v) => fmt(v, 0));

    let grid = "";
    for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + 1e-9; v += yStep) {
      const y = yFor(v);
      grid += '<line class="vx-grid" x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W - R) + '" y2="' + y.toFixed(1) + '"/><text class="vx-axis-label" x="' + (L - 6) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end">' + yFmt(v) + "</text>";
    }
    const axisMax = xMax / axisScale, kmStep = niceStep((xMax-xMin)/axisScale, Math.max(2, Math.floor(pw / 62)));
    const kmDigits = Math.max(0, Math.ceil(-Math.log10(kmStep)));
    let xTicks = "";
    for (let k = Math.ceil(xMin / axisScale / kmStep) * kmStep; k <= axisMax + 1e-9; k += kmStep) {
      const x = xFor(k * axisScale);
      xTicks += '<line class="vx-tick" x1="' + x.toFixed(1) + '" y1="' + (T + ph) + '" x2="' + x.toFixed(1) + '" y2="' + (T + ph + 4) + '"/><text class="vx-axis-label" x="' + x.toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + fmt(k, kmDigits) + (" " + esc(axisUnit)) + "</text>";
    }

    const groups = [];
    shown.forEach((r) => {
      const g = groups[groups.length - 1];
      if (g && g[g.length - 1].segment === r.segment) g.push(r); else groups.push([r]);
    });
    const areas = cfg.area === false ? "" : groups.filter((g) => g.length > 1).map((g) =>
      '<path class="vx-area" fill="url(#' + id + 'g)" d="M ' + xFor(g[0].x).toFixed(1) + " " + base.toFixed(1) + " L " +
      g.map((r) => xFor(r.x).toFixed(1) + " " + yFor(r.y).toFixed(1)).join(" L ") + " L " + xFor(g[g.length - 1].x).toFixed(1) + " " + base.toFixed(1) + ' Z"/>').join("");
    let lines = "";
    groups.forEach((g) => {
      if (g.length === 1) {
        lines += '<circle class="vx-isolated" cx="' + xFor(g[0].x) + '" cy="' + yFor(g[0].y) + '" r="3"/>';
        return;
      }
      let run = [], color = null;
      const flush = () => { if (run.length > 1) lines += '<path class="vx-line" stroke="' + color + '" d="M ' + run.join(" L ") + '"/>'; run = []; };
      for (let i = 1; i < g.length; i++) {
        const c = cfg.colorAt ? cfg.colorAt(g[i - 1], g[i]) : "#5bd6c5";
        const p0 = xFor(g[i - 1].x).toFixed(1) + " " + yFor(g[i - 1].y).toFixed(1), p1 = xFor(g[i].x).toFixed(1) + " " + yFor(g[i].y).toFixed(1);
        if (c !== color) { flush(); color = c; run = [p0]; }
        run.push(p1);
      }
      flush();
    });
    const bands = (cfg.bands || []).filter(b => b.to >= xMin && b.from <= xMax).map((b) => {
      const x1 = xFor(Math.max(xMin, b.from)), x2 = xFor(Math.min(xMax, b.to));
      return '<rect class="vx-band vx-band-'+esc(b.type||'default')+'" x="' + x1.toFixed(1) + '" y="' + T + '" width="' + Math.max(2, x2 - x1).toFixed(1) + '" height="' + ph + '"/>' +
        (b.label ? '<text class="vx-band-label" x="' + (x1 + 4).toFixed(1) + '" y="' + (T + 11) + '">' + esc(b.label) + "</text>" : "");
    }).join("");
    let marks = "";
    if (cfg.extremes) {
      const hi = shown.reduce((m, r) => (r.y > m.y ? r : m), rows[0]), lo = shown.reduce((m, r) => (r.y < m.y ? r : m), rows[0]);
      const mark = (r, up) => {
        const x = xFor(r.x), y = yFor(r.y), anchor = x > W - 70 ? "end" : x < L + 50 ? "start" : "middle";
        return '<circle class="vx-mark" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.2"/><text class="vx-mark-label" x="' + x.toFixed(1) + '" y="' + (up ? y - 7 : y + 14).toFixed(1) + '" text-anchor="' + anchor + '">' + yFmt(r.y) + " " + esc(cfg.unit || "") + "</text>";
      };
      marks = mark(hi, true) + (hi === lo ? "" : mark(lo, false));
    }
    const a0 = rows[0], a1 = rows[rows.length - 1];
    const ends = '<circle class="vx-end vx-start" cx="' + xFor(a0.x).toFixed(1) + '" cy="' + yFor(a0.y).toFixed(1) + '" r="3.6"/><circle class="vx-end vx-finish" cx="' + xFor(a1.x).toFixed(1) + '" cy="' + yFor(a1.y).toFixed(1) + '" r="3.6"/>';
    const zero = zeroBase ? '<line class="vx-zero" x1="' + L + '" y1="' + base.toFixed(1) + '" x2="' + (W - R) + '" y2="' + base.toFixed(1) + '"/>' : "";

    const reference = finite(cfg.reference) ? '<line class="vx-reference" x1="' + L + '" x2="' + (W - R) + '" y1="' + yFor(cfg.reference) + '" y2="' + yFor(cfg.reference) + '"/>' : "";

    box.innerHTML = '<div class="vx-chart"><svg class="vx-svg" viewBox="0 0 ' + W + " " + H + '" tabindex="0" role="img" aria-label="' + esc(cfg.ariaLabel || "Profil") + ' Mit Pfeiltasten oder Wischen Werte ansehen.">' +
      '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + (cfg.areaColor || "#6d91b8") + '" stop-opacity=".34"/><stop offset="100%" stop-color="' + (cfg.areaColor || "#6d91b8") + '" stop-opacity=".02"/></linearGradient></defs>' +
      (cfg.yTitle ? '<text class="vx-axis-title" x="' + L + '" y="9" text-anchor="start">' + esc(cfg.yTitle) + "</text>" : "") +
      grid + bands + areas + zero + reference + '<line class="vx-axis" x1="' + L + '" y1="' + (T + ph) + '" x2="' + (W - R) + '" y2="' + (T + ph) + '"/>' + xTicks + lines + marks + ends +
      '<g class="vx-cursor" hidden><line class="vx-cross" y1="' + T + '" y2="' + (T + ph) + '"/><circle class="vx-dot" r="4.6"/></g></svg><div class="vx-tip" hidden></div><span class="vx-value-announcement" aria-live="polite"></span></div>';

    const svg = box.querySelector(".vx-svg"), tip = box.querySelector(".vx-tip"), cursor = box.querySelector(".vx-cursor");
    if (!svg || !tip || !cursor) return { rows };
    const cross = cursor.querySelector(".vx-cross"), dot = cursor.querySelector(".vx-dot");
    const announcement = box.querySelector(".vx-value-announcement");
    let hideTimer = null, index = 0;
    function showAt(i, announce = false, notify = true) {
      index = Math.max(0, Math.min(rows.length - 1, i));
      const r = rows[index], x = xFor(r.x), y = yFor(r.y);
      cursor.removeAttribute("hidden");
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); dot.setAttribute("cx", x); dot.setAttribute("cy", y);
      dot.setAttribute("fill", cfg.colorAt && index > 0 ? cfg.colorAt(rows[index - 1], r) : "#5bd6c5");
      const lines = (cfg.tooltip ? cfg.tooltip(r) : [["Distanz", fmt(r.x / 1000, 2) + " km"], [cfg.yTitle || "Wert", yFmt(r.y)]]);
      tip.innerHTML = lines.map((l) => "<span>" + esc(l[0]) + "</span><strong>" + esc(l[1]) + "</strong>").join("");
      tip.removeAttribute("hidden");
      tip.style.left = "clamp(" + tip.offsetWidth / 2 + "px, " + x / W * 100 + "%, calc(100% - " + tip.offsetWidth / 2 + "px))";
      if (announce && announcement) announcement.textContent = lines.map((line) => line.join(" ")).join(", ");
      if (notify && cfg.onHover) cfg.onHover(r);
    }
    function hide(notify = true) {
      cursor.setAttribute("hidden", ""); tip.setAttribute("hidden", "");
      if (notify && cfg.onHover && svg.isConnected) cfg.onHover(null);
    }
    const fromClient = (clientX) => {
      const rect = svg.getBoundingClientRect();
      return nearestIndex(rows, ((clientX - rect.left) / rect.width * W - L) / pw * (xMax - xMin) + xMin);
    };
    if (!cfg.managedPointers) {
    svg.addEventListener("pointerdown", (e) => { clearTimeout(hideTimer); showAt(fromClient(e.clientX)); });
    svg.addEventListener("pointermove", (e) => { if ((!cfg.keepSelection && e.pointerType === "mouse") || e.buttons) { clearTimeout(hideTimer); showAt(fromClient(e.clientX)); } });
    svg.addEventListener("pointerleave", (e) => { if (!cfg.keepSelection && e.pointerType === "mouse") hide(); });
    svg.addEventListener("pointerup", (e) => { if (!cfg.keepSelection && e.pointerType !== "mouse") { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 3500); } });
    svg.addEventListener("pointercancel", hide);
    }
    svg.addEventListener("keydown", (e) => {
      const step = Math.max(1, Math.round(rows.length / 60));
      if (e.key === "ArrowRight") { e.preventDefault(); showAt(index + step, true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); showAt(index - step, true); }
      else if (e.key === "Home") { e.preventDefault(); showAt(0, true); }
      else if (e.key === "End") { e.preventDefault(); showAt(rows.length - 1, true); }
      else if (e.key === "Escape") hide();
    });
    if (!cfg.keepSelection) svg.addEventListener("blur", hide);
    return { rows, showAt, hide };
  }

  root.VELOXCharts = { profileChart, gradeColor, nearestIndex, niceStep, thin };
})(typeof self !== "undefined" ? self : this);
