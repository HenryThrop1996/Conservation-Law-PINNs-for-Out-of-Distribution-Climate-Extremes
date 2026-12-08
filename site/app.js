/* Heat-dome PINN explorer: vanilla JS + SVG, no dependencies. Data: window.HD (site/data/data.js). */
(function () {
  "use strict";
  const HD = window.HD, T = HD.tables;
  const NS = "http://www.w3.org/2000/svg";
  const FAMS = [
    { key: "lin", name: "Linear baseline", color: "var(--ctx)", mk: "diamond" },
    { key: "unc", name: "Unconstrained NN", color: "var(--s1)", mk: "circle" },
    { key: "soft", name: "Soft-PINN", color: "var(--s2)", mk: "square" },
    { key: "hard", name: "Hard-Constrained NN", color: "var(--s3)", mk: "triangle" },
  ];
  const famByName = Object.fromEntries(FAMS.map(f => [f.name, f]));
  const TERR = ["Low-relief plains", "All high relief", "Moderate relief", "Alpine / high relief"];
  const $ = id => document.getElementById(id);

  // ---------------------------------------------------------------- small helpers
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) { if (k === "text") e.textContent = attrs[k]; else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  }
  function s(tag, attrs, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in (attrs || {})) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  const fmt = (v, d = 2) => (v == null || !isFinite(v)) ? "–" : Number(v).toFixed(d).replace("-", "−");
  const sgn = (v, d = 2) => (v == null || !isFinite(v)) ? "–" : (v > 0 ? "+" : "") + Number(v).toFixed(d).replace("-", "−");
  function ticks(lo, hi, n = 5) {
    if (lo === hi) { lo -= 1; hi += 1; }
    const span = hi - lo, step0 = Math.pow(10, Math.floor(Math.log10(span / n)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * step0).find(st => span / st <= n + 1) || step0 * 10;
    const a = Math.floor(lo / step) * step, out = [];
    for (let v = a; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toFixed(10));
    if (out[out.length - 1] < hi - step * 1e-9) out.push(+(out[out.length - 1] + step).toFixed(10));
    return out;
  }
  const tickFmt = (v, tk) => {            // as many decimals as the tick step needs (0.25 -> 2), never a rounded label
    const st = Math.abs(tk[1] - tk[0]); let d = 0;
    while (d < 4 && Math.abs(st * Math.pow(10, d) - Math.round(st * Math.pow(10, d))) > 1e-6) d++;
    return v.toFixed(d).replace("-", "−");
  };
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function mix(a, b, t) {
    const p = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }
  function marker(kind, x, y, color, r = 4.5) {
    let e;
    if (kind === "circle") e = s("circle", { cx: x, cy: y, r });
    else if (kind === "square") e = s("rect", { x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8 });
    else if (kind === "triangle") e = s("path", { d: `M${x},${y - r * 1.15}L${x + r * 1.1},${y + r * 0.85}L${x - r * 1.1},${y + r * 0.85}Z` });
    else e = s("path", { d: `M${x},${y - r * 1.2}L${x + r * 1.2},${y}L${x},${y + r * 1.2}L${x - r * 1.2},${y}Z` });
    e.setAttribute("fill", color); e.setAttribute("stroke", "var(--surface)"); e.setAttribute("stroke-width", 2);
    return e;
  }

  // ---------------------------------------------------------------- tooltip (one for the page)
  const tip = h("div", { class: "tip", role: "status" });
  document.body.append(tip);
  function showTip(evt, title, rows) {
    tip.replaceChildren();
    tip.append(h("div", { class: "t", text: title }));
    for (const r of rows) {
      const left = h("span", {});
      if (r.color) { const k = h("i", { class: "key" }); k.style.background = r.color; left.append(k); }
      left.append(document.createTextNode(r.label));
      tip.append(h("div", { class: "r" }, h("b", { text: r.value }), left));
    }
    tip.style.display = "block";
    let x, y;
    if (evt && evt.clientX != null && evt.type !== "focus") { x = evt.clientX + 14; y = evt.clientY + 14; }
    else { const b = (evt.target || evt).getBoundingClientRect(); x = b.right + 8; y = b.top; }
    const w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + "px";
    tip.style.top = Math.max(8, Math.min(y, window.innerHeight - hh - 8)) + "px";
  }
  const hideTip = () => { tip.style.display = "none"; };
  function hover(el, fn) {
    el.addEventListener("pointermove", e => fn(e)); el.addEventListener("pointerleave", hideTip);
    el.addEventListener("focus", e => fn(e)); el.addEventListener("blur", hideTip);
  }

  // ---------------------------------------------------------------- card with legend and table view
  function card(parent, o) {
    const fig = h("figure", { class: "card" + (o.wide ? " wide" : "") });
    const btn = h("button", { class: "tbtn", type: "button", "aria-pressed": "false", text: "Table" });
    fig.append(h("div", { class: "head" }, h("div", {}, h("h3", { text: o.title }), o.sub ? h("p", { class: "sub", text: o.sub }) : null), btn));
    const legend = h("div", { class: "legend" }), body = h("div", {}), tw = h("div", { class: "tablewrap" });
    tw.hidden = true;
    fig.append(legend, body, tw);
    if (o.caption) fig.append(h("figcaption", { text: o.caption }));
    btn.addEventListener("click", () => { tw.hidden = !tw.hidden; btn.setAttribute("aria-pressed", String(!tw.hidden)); });
    parent.append(fig);
    return {
      body,
      legend(items) {
        legend.replaceChildren();
        if (!items || items.length < 2) return;
        for (const it of items) {
          const sv = s("svg", { width: 26, height: 12, viewBox: "0 0 26 12" });
          if (it.rect) sv.append(s("rect", { x: 6, y: 2, width: 14, height: 8, rx: 2, fill: it.color }));
          else { sv.append(s("line", { x1: 1, y1: 6, x2: 25, y2: 6, stroke: it.color, "stroke-width": 2, "stroke-linecap": "round" })); if (it.mk) sv.append(marker(it.mk, 13, 6, it.color, 3.6)); }
          legend.append(h("span", {}, sv, document.createTextNode(it.name)));
        }
      },
      table(head, rows) {
        const t = h("table", { class: "data" }), tr = h("tr", {});
        head.forEach(x => tr.append(h("th", { text: x, scope: "col" })));
        t.append(h("thead", {}, tr));
        const tb = h("tbody", {});
        rows.forEach(r => { const row = h("tr", {}); r.forEach(x => row.append(h("td", { text: x == null ? "–" : String(x) }))); tb.append(row); });
        t.append(tb); tw.replaceChildren(t);
      },
    };
  }

  // ---------------------------------------------------------------- charts
  function frame(W, H, m, ylo, yhi, yLabel, xLabel, zero) {
    const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img" });
    const tk = ticks(ylo, yhi), y0 = tk[0], y1 = tk[tk.length - 1];
    const Y = v => m.t + (H - m.t - m.b) * (1 - (v - y0) / (y1 - y0));
    for (const v of tk) {
      svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: "var(--grid)", "stroke-width": 1 }));
      svg.append(s("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end", class: "tick" }, tickFmt(v, tk)));
    }
    if (zero && y0 < 0 && y1 > 0) svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), stroke: "var(--axis)", "stroke-width": 1.5 }));
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: "var(--axis)", "stroke-width": 1 }));
    if (yLabel) svg.append(s("text", { x: 14, y: m.t + (H - m.t - m.b) / 2, transform: `rotate(-90 14 ${m.t + (H - m.t - m.b) / 2})`, "text-anchor": "middle" }, yLabel));
    if (xLabel) svg.append(s("text", { x: m.l + (W - m.l - m.r) / 2, y: H - 6, "text-anchor": "middle" }, xLabel));
    return { svg, Y };
  }
  function extent(arrs, pad = 0.08, zero = false) {
    let lo = Infinity, hi = -Infinity;
    for (const a of arrs) for (const v of a) if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const p = (hi - lo || 1) * pad;
    return [lo - (zero && lo === 0 ? 0 : p), hi + (zero && hi === 0 ? 0 : p)];
  }

  function lineChart(c, o) {
    const W = o.W || 560, H = o.height || 300, n = o.cats.length;
    const [ylo, yhi] = extent(o.series.flatMap(q => [q.y, q.lo || [], q.hi || []]), 0.08, o.zero);
    const tk = ticks(ylo, yhi), span = tk[tk.length - 1] - tk[0];
    const ends = o.series.map(q => { for (let i = n - 1; i >= 0; i--) if (q.y[i] != null) return q.y[i]; return null; });
    const sorted = ends.filter(v => v != null).sort((a, b) => a - b);
    const longest = Math.max(...o.series.map(q => q.name.length));
    let label = o.series.length > 1 && o.series.length <= 4 && longest <= 22;      // direct labels only when they fit and separate
    for (let i = 1; i < sorted.length; i++) if ((sorted[i] - sorted[i - 1]) / span * (H - 54) < 14) label = false;
    const m = { l: 54, r: label ? 16 + longest * 6.4 : 18, t: 12, b: 44 };
    const { svg, Y } = frame(W, H, m, ylo, yhi, o.yLabel, o.xLabel, o.zero);
    svg.setAttribute("aria-label", o.aria || o.yLabel || "line chart");
    const X = i => m.l + (W - m.l - m.r) * (n === 1 ? 0.5 : (i + 0.5) / n);
    o.cats.forEach((cname, i) => { if (n <= 12 || i % 2 === 0) svg.append(s("text", { x: X(i), y: H - m.b + 16, "text-anchor": "middle", class: "tick" }, cname)); });
    for (const q of o.series) {
      if (q.lo && q.hi) {
        const pts = [], back = [];
        q.y.forEach((v, i) => { if (v != null && q.lo[i] != null) { pts.push(`${X(i)},${Y(q.hi[i])}`); back.unshift(`${X(i)},${Y(q.lo[i])}`); } });
        if (pts.length > 1) svg.append(s("polygon", { points: pts.concat(back).join(" "), fill: q.color, opacity: 0.10 }));
      }
    }
    for (const q of o.series) {
      let d = "", pen = false;
      q.y.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + X(i) + "," + Y(v); pen = true; });
      svg.append(s("path", { d, fill: "none", stroke: q.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    }
    for (const q of o.series) q.y.forEach((v, i) => { if (v != null) svg.append(marker(q.mk || "circle", X(i), Y(v), q.color)); });
    if (label) o.series.forEach((q, k) => { if (ends[k] != null) svg.append(s("text", { x: W - m.r + 10, y: Y(ends[k]) + 4 }, q.name)); });
    const cross = s("line", { y1: m.t, y2: H - m.b, stroke: "var(--axis)", "stroke-width": 1, visibility: "hidden" });
    svg.append(cross);
    const bw = (W - m.l - m.r) / n;
    o.cats.forEach((cname, i) => {
      const r = s("rect", { class: "hit", x: X(i) - bw / 2, y: m.t, width: bw, height: H - m.t - m.b, tabindex: 0, "aria-label": `${o.catPrefix || ""}${cname}` });
      hover(r, e => {
        cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
        showTip(e, (o.catPrefix || "") + cname, o.series.filter(q => q.y[i] != null).map(q => ({ color: q.color, label: q.name, value: (o.signed ? sgn : fmt)(q.y[i], o.digits ?? 2) + (o.unit ? " " + o.unit : "") })));
      });
      r.addEventListener("pointerleave", () => cross.setAttribute("visibility", "hidden"));
      r.addEventListener("blur", () => cross.setAttribute("visibility", "hidden"));
      svg.append(r);
    });
    c.body.replaceChildren(svg);
    c.legend(o.series.map(q => ({ name: q.name, color: q.color, mk: q.mk || "circle" })));
    c.table([o.xLabel || ""].concat(o.series.map(q => q.name + (o.unit ? ` (${o.unit})` : ""))),
      o.cats.map((cn, i) => [cn].concat(o.series.map(q => fmt(q.y[i], o.digits ?? 2)))));
  }

  function barChart(c, o) {        // vertical grouped bars; o.groups, o.series[{name,color,values}]
    const W = 560, H = o.height || 300, m = { l: 54, r: 14, t: 12, b: o.xLabel ? 50 : 34 };
    const [ylo, yhi] = extent(o.series.map(q => q.values), 0.08, true);
    const { svg, Y } = frame(W, H, m, ylo, yhi, o.yLabel, o.xLabel, true);
    svg.setAttribute("aria-label", o.aria || o.yLabel || "bar chart");
    const ng = o.groups.length, ns = o.series.length, band = (W - m.l - m.r) / ng, bw = Math.min(24, (band - 12) / ns - 2);
    o.groups.forEach((gname, gi) => {
      const cx = m.l + band * (gi + 0.5);
      svg.append(s("text", { x: cx, y: H - m.b + 16, "text-anchor": "middle", class: "tick" }, gname));
      o.series.forEach((q, si) => {
        const v = q.values[gi]; if (v == null || !isFinite(v)) return;
        const x = cx + (si - (ns - 1) / 2) * (bw + 2) - bw / 2, y0 = Y(0), y1 = Y(v), r = Math.min(4, bw / 2, Math.abs(y1 - y0));
        const d = v >= 0 ? `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + bw - r}Q${x + bw},${y1} ${x + bw},${y1 + r}V${y0}Z`
          : `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + bw - r}Q${x + bw},${y1} ${x + bw},${y1 - r}V${y0}Z`;
        const p = s("path", { d, fill: q.color, tabindex: 0, "aria-label": `${gname}, ${q.name}: ${fmt(v, o.digits ?? 2)}` });
        hover(p, e => { p.setAttribute("opacity", 0.8); showTip(e, gname, [{ color: q.color, label: q.name, value: (o.signed ? sgn : fmt)(v, o.digits ?? 2) + (o.unit ? " " + o.unit : "") }]); });
        p.addEventListener("pointerleave", () => p.removeAttribute("opacity")); p.addEventListener("blur", () => p.removeAttribute("opacity"));
        svg.append(p);
      });
    });
    c.body.replaceChildren(svg);
    c.legend(o.series.map(q => ({ name: q.name, color: q.color, rect: true })));
    c.table([o.groupLabel || ""].concat(o.series.map(q => q.name + (o.unit ? ` (${o.unit})` : ""))),
      o.groups.map((g, i) => [g].concat(o.series.map(q => fmt(q.values[i], o.digits ?? 2)))));
  }

  function hbarChart(c, o) {       // horizontal grouped bars; o.cats (rows), o.series
    const nc = o.cats.length, ns = o.series.length, bh = Math.min(12, 22 / Math.max(ns / 2, 1)), rowH = ns * (bh + 2) + 14;
    const W = o.W || 560, m = { l: o.left || 190, r: 18, t: 8, b: 40 }, H = m.t + m.b + nc * rowH;
    const [lo, hi] = extent(o.series.map(q => q.values), 0.06, true), tk = ticks(lo, hi), x0 = tk[0], x1 = tk[tk.length - 1];
    const X = v => m.l + (W - m.l - m.r) * (v - x0) / (x1 - x0);
    const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.aria || o.xLabel || "bar chart" });
    for (const v of tk) {
      svg.append(s("line", { x1: X(v), x2: X(v), y1: m.t, y2: H - m.b, stroke: v === 0 ? "var(--axis)" : "var(--grid)", "stroke-width": v === 0 ? 1.5 : 1 }));
      svg.append(s("text", { x: X(v), y: H - m.b + 16, "text-anchor": "middle", class: "tick" }, tickFmt(v, tk)));
    }
    svg.append(s("text", { x: m.l + (W - m.l - m.r) / 2, y: H - 6, "text-anchor": "middle" }, o.xLabel || ""));
    o.cats.forEach((cn, ci) => {
      const top = m.t + ci * rowH + 7;
      svg.append(s("text", { x: m.l - 10, y: top + ns * (bh + 2) / 2 + 3, "text-anchor": "end" }, cn));
      o.series.forEach((q, si) => {
        const v = q.values[ci]; if (v == null || !isFinite(v)) return;
        const y = top + si * (bh + 2), xa = X(0), xb = X(v), r = Math.min(4, bh / 2, Math.abs(xb - xa));
        const d = v >= 0 ? `M${xa},${y}H${xb - r}Q${xb},${y} ${xb},${y + r}V${y + bh - r}Q${xb},${y + bh} ${xb - r},${y + bh}H${xa}Z`
          : `M${xa},${y}H${xb + r}Q${xb},${y} ${xb},${y + r}V${y + bh - r}Q${xb},${y + bh} ${xb + r},${y + bh}H${xa}Z`;
        const p = s("path", { d, fill: q.color, tabindex: 0, "aria-label": `${cn}, ${q.name}: ${fmt(v, o.digits ?? 1)}` });
        hover(p, e => { p.setAttribute("opacity", 0.8); showTip(e, cn, [{ color: q.color, label: q.name, value: (o.signed ? sgn : fmt)(v, o.digits ?? 1) + (o.unit ? " " + o.unit : "") }]); });
        p.addEventListener("pointerleave", () => p.removeAttribute("opacity")); p.addEventListener("blur", () => p.removeAttribute("opacity"));
        svg.append(p);
      });
    });
    c.body.replaceChildren(svg);
    c.legend(o.series.map(q => ({ name: q.name, color: q.color, rect: true })));
    c.table([o.catLabel || ""].concat(o.series.map(q => q.name + (o.unit ? ` (${o.unit})` : ""))),
      o.cats.map((cn, i) => [cn].concat(o.series.map(q => fmt(q.values[i], o.digits ?? 1)))));
  }

  function forest(c, o) {          // rows: {label, diff, lo, hi, slo, shi, n, unit}
    const rowH = 26, W = 1060, m = { l: 440, r: 24, t: 8, b: 40 }, H = m.t + m.b + o.rows.length * rowH;
    const [lo, hi] = extent(o.rows.map(r => [r.diff, r.lo, r.hi, r.slo, r.shi]), 0.06, true), tk = ticks(lo, hi), x0 = tk[0], x1 = tk[tk.length - 1];
    const X = v => m.l + (W - m.l - m.r) * (v - x0) / (x1 - x0);
    const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.aria || "differences with intervals" });
    for (const v of tk) {
      svg.append(s("line", { x1: X(v), x2: X(v), y1: m.t, y2: H - m.b, stroke: v === 0 ? "var(--axis)" : "var(--grid)", "stroke-width": v === 0 ? 1.5 : 1 }));
      svg.append(s("text", { x: X(v), y: H - m.b + 16, "text-anchor": "middle", class: "tick" }, tickFmt(v, tk)));
    }
    svg.append(s("text", { x: m.l + (W - m.l - m.r) / 2, y: H - 6, "text-anchor": "middle" }, o.xLabel));
    o.rows.forEach((r, i) => {
      const y = m.t + i * rowH + rowH / 2;
      svg.append(s("text", { x: m.l - 12, y: y + 4, "text-anchor": "end" }, r.label));
      svg.append(s("line", { x1: X(r.slo), x2: X(r.shi), y1: y, y2: y, stroke: "var(--ctx)", "stroke-width": 2, "stroke-linecap": "round", opacity: 0.55 }));
      svg.append(s("line", { x1: X(r.lo), x2: X(r.hi), y1: y, y2: y, stroke: "var(--single)", "stroke-width": 5, "stroke-linecap": "round" }));
      svg.append(marker("circle", X(r.diff), y, "var(--single)", 5));
      const hit = s("rect", { class: "hit", x: m.l, y: y - rowH / 2, width: W - m.l - m.r, height: rowH, tabindex: 0, "aria-label": `${r.label}: ${sgn(r.diff, 3)} ${r.unit}` });
      hover(hit, e => showTip(e, r.label, [
        { label: "difference", value: sgn(r.diff, 3) + " " + r.unit },
        { label: "95% over days", value: `${sgn(r.lo, 3)} to ${sgn(r.hi, 3)}` },
        { label: "95% over seeds", value: `${sgn(r.slo, 3)} to ${sgn(r.shi, 3)}` },
        { label: "seeds in which lower", value: `${r.n} of 5` },
        ...(r.val != null ? [{ label: "same on 2015–2019 validation", value: sgn(r.val, 3) }] : []),
      ]));
      svg.append(hit);
    });
    c.body.replaceChildren(svg);
    c.legend([{ name: "95% interval over days (locked criterion)", color: "var(--single)" }, { name: "95% interval over the 5 training seeds", color: "var(--ctx)" }]);
    c.table(["Comparison", "Difference", "95% over days", "95% over seeds", "Lower in seeds", "Validation", "Unit"],
      o.rows.map(r => [r.label, sgn(r.diff, 3), `${sgn(r.lo, 3)} to ${sgn(r.hi, 3)}`, `${sgn(r.slo, 3)} to ${sgn(r.shi, 3)}`, `${r.n}/5`, r.val == null ? "–" : sgn(r.val, 3), r.unit]));
  }

  function strip(c, o) {           // one column per family, a dot per seed, a tick at the mean
    const W = 560, H = 300, m = { l: 54, r: 14, t: 12, b: 34 };
    const [ylo, yhi] = extent(o.groups.map(g => g.values), 0.12, o.zero);
    const { svg, Y } = frame(W, H, m, ylo, yhi, o.yLabel, null, o.zero);
    svg.setAttribute("aria-label", o.aria || o.yLabel);
    const band = (W - m.l - m.r) / o.groups.length;
    o.groups.forEach((g, gi) => {
      const cx = m.l + band * (gi + 0.5), mean = g.values.reduce((a, b) => a + b, 0) / g.values.length;
      svg.append(s("text", { x: cx, y: H - m.b + 16, "text-anchor": "middle", class: "tick" }, g.name));
      svg.append(s("line", { x1: cx - 26, x2: cx + 26, y1: Y(mean), y2: Y(mean), stroke: "var(--ink)", "stroke-width": 2, "stroke-linecap": "round" }));
      g.values.forEach((v, si) => {
        const x = cx + (si - (g.values.length - 1) / 2) * 11, dot = marker(g.mk, x, Y(v), g.color, 5);
        const hit = s("circle", { class: "hit", cx: x, cy: Y(v), r: 12, tabindex: 0, "aria-label": `${g.name} seed ${si}: ${fmt(v)} ${o.unit}` });
        hover(hit, e => showTip(e, g.name, [{ color: g.color, label: `seed ${si}`, value: (o.signed ? sgn : fmt)(v) + " " + o.unit }, { label: "mean of seeds", value: (o.signed ? sgn : fmt)(mean) + " " + o.unit }]));
        svg.append(dot, hit);
      });
    });
    c.body.replaceChildren(svg);
    c.legend([]);
    c.table(["Model", "Mean", "Seeds"], o.groups.map(g => [g.name, fmt(g.values.reduce((a, b) => a + b, 0) / g.values.length), g.values.map(v => fmt(v)).join(", ")]));
  }

  // ---------------------------------------------------------------- lookups into the tables
  const thrName = q => q === "rec" ? "record" : "P" + q;                // terrain_* tables
  const thrName2 = q => q === "rec" ? "> record" : ">= P" + q;          // interp_* tables
  const thrLabel = q => q === "rec" ? "above the 1990–2019 record" : `at or above the ${q}th percentile`;
  const QS = [90, 91, 92, 93, 94, 95, 96, 97, 98, 99];
  function select(id, options, value, onchange) {
    const e = $(id); e.replaceChildren();
    for (const [v, label] of options) { const o = h("option", { value: v, text: label }); if (String(v) === String(value)) o.selected = true; e.append(o); }
    e.onchange = () => onchange(e.value);
  }

  // ================================================================= heat-dome explorer
  const st = { reg: "north_america", di: 0, layer: "cls", cell: null };
  const LAYERS = [["cls", "Observed: how extreme the daily peak was"], ["unc", "24-h forecast error: Unconstrained NN"], ["soft", "24-h forecast error: Soft-PINN"],
    ["hard", "24-h forecast error: Hard-Constrained NN"], ["lin", "24-h forecast error: Linear baseline"], ["pers", "24-h error of persistence (yesterday's value)"],
    ["cmp", "Which is closer: Soft-PINN or Unconstrained"]];
  const TNAME = ["Low-relief plains", "Moderate relief", "Alpine / high relief"];
  const CLSN = ["below P90", "P90 to P95", "P95 to P99", "at or above P99", "above the 1990–2019 record"];
  function cellColor(layer, d, p, pal) {
    if (layer === "cls") { const k = d.cls[p]; return k === 0 ? pal.land : [pal.seq0, pal.seq1, pal.seq3, pal.seq4][k - 1]; }
    let v, lim = 6;
    if (layer === "cmp") { if (d.soft[p] == null) return pal.land; v = (Math.abs(d.soft[p]) - Math.abs(d.unc[p])) / 10; lim = 3; }
    else { if (d[layer][p] == null) return pal.land; v = d[layer][p] / 10; }
    const t = Math.max(-1, Math.min(1, v / lim));
    return t < 0 ? mix(pal.mid, pal.neg, -t) : mix(pal.mid, pal.pos, t);
  }
  function layerValue(layer, d, p) {
    if (layer === "cls") return CLSN[d.cls[p]];
    if (layer === "cmp") return d.soft[p] == null ? "no forecast (first day of the season)" : sgn((Math.abs(d.soft[p]) - Math.abs(d.unc[p])) / 10, 1) + " K (negative: Soft-PINN closer)";
    return d[layer][p] == null ? "no forecast (first day of the season)" : sgn(d[layer][p] / 10, 1) + " K";
  }
  function drawMap() {
    const g = HD.grid[st.reg], c = HD.cells[st.reg], d = HD.days[st.reg][st.di], ny = g.lat.length, nx = g.lon.length;
    const pal = { land: cssVar("--land"), seq0: cssVar("--seq0"), seq1: cssVar("--seq1"), seq3: cssVar("--seq3"), seq4: cssVar("--seq4"), mid: cssVar("--div-mid"), neg: cssVar("--div-neg"), pos: cssVar("--div-pos") };
    const svg = s("svg", { viewBox: `-0.2 -0.2 ${nx + 0.4} ${ny + 0.4}`, role: "img", "aria-label": `Map of ${st.reg.replace("_", " ")} on ${d.date}` });
    const pos = new Map(c.idx.map((v, i) => [v, i]));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = i, y = ny - 1 - j;
      if (!g.land[k]) continue;
      if (!pos.has(k)) { svg.append(s("rect", { x, y, width: 1, height: 1, fill: pal.land, opacity: 0.45 })); continue; }
      const p = pos.get(k), r = s("rect", { class: "c", x: x + 0.04, y: y + 0.04, width: 0.92, height: 0.92, rx: 0.12, fill: cellColor(st.layer, d, p, pal) });
      r.addEventListener("pointermove", e => showTip(e, `${fmtLat(g.lat[j])}, ${fmtLon(g.lon[i])} · ${TNAME[g.cls[k]]}`, [
        { label: "observed daily peak", value: fmt(d.obs[p] / 10, 1) + " °C" }, { label: "this layer", value: layerValue(st.layer, d, p) }]));
      r.addEventListener("pointerleave", hideTip);
      r.addEventListener("click", () => { st.cell = p; drawMap(); drawPanel(); });
      svg.append(r);
      if (st.cell === p) svg.append(s("rect", { x: x - 0.1, y: y - 0.1, width: 1.2, height: 1.2, rx: 0.2, fill: "none", stroke: cssVar("--ink"), "stroke-width": 0.22, "pointer-events": "none" }));
    }
    $("map").replaceChildren(svg);
    $("map").style.maxWidth = st.reg === "north_america" ? "640px" : "none";
    const sc = $("scale"); sc.replaceChildren();
    if (st.layer === "cls") {
      [["land", "below P90"], ["seq0", "P90–P95"], ["seq1", "P95–P99"], ["seq3", "≥ P99"], ["seq4", "above the record"]].forEach(([k, t]) => {
        const i = h("i", {}); i.style.background = pal[k]; sc.append(h("span", {}, i, document.createTextNode(t)));
      });
    } else {
      const lim = st.layer === "cmp" ? 3 : 6, ramp = h("span", { class: "ramp" });
      ramp.style.background = `linear-gradient(90deg, ${pal.neg}, ${pal.mid}, ${pal.pos})`;
      sc.append(h("span", { text: st.layer === "cmp" ? `Soft-PINN closer by ${lim} K` : `forecast ${lim} K too cold` }), ramp,
        h("span", { text: st.layer === "cmp" ? `Unconstrained closer by ${lim} K` : `${lim} K too warm` }));
    }
    const i2 = h("i", {}); i2.style.background = pal.land; i2.style.opacity = 0.45;
    sc.append(h("span", {}, i2, document.createTextNode("land not evaluated (coast or boundary zone)")));
    $("mapsub").textContent = `${d.date}: ${d.n99} evaluated cells at or above their 99th percentile, ${d.nrec} above their 1990–2019 record. Click a cell for its diagnostics.`;
    // table view: the 25 cells furthest above their P99
    const rows = c.idx.map((k, p) => ({ p, k, ex: (d.obs[p] - c.p99[p]) / 10 })).sort((a, b) => b.ex - a.ex).slice(0, 25).map(o => {
      const j = Math.floor(o.k / nx), i = o.k % nx;
      return [`${fmtLat(g.lat[j])}, ${fmtLon(g.lon[i])}`, TNAME[g.cls[o.k]], fmt(d.obs[o.p] / 10, 1), sgn(o.ex, 1)].concat(["lin", "unc", "soft", "hard"].map(f => d[f][o.p] == null ? "–" : sgn(d[f][o.p] / 10, 1)));
    });
    mapCard.table(["Cell", "Terrain", "Observed peak (°C)", "Above P99 (K)", "Linear error", "Unconstrained error", "Soft-PINN error", "Hard error"], rows);
  }
  const fmtLat = v => Math.abs(v).toFixed(1) + "°" + (v >= 0 ? "N" : "S");
  const fmtLon = v => Math.abs(v).toFixed(1) + "°" + (v >= 0 ? "E" : "W");
  function drawPanel() {
    const host = $("panel"); host.replaceChildren();
    if (st.cell == null) { host.append(h("h3", { text: "Select a grid cell" }), h("p", { class: "hint", text: "Click any coloured cell on the map, or use one of the two case-study buttons, to see what the frozen models did there and what the diagnostics say." })); return; }
    const g = HD.grid[st.reg], c = HD.cells[st.reg], d = HD.days[st.reg][st.di], p = st.cell, k = c.idx[p], nx = g.lon.length, j = Math.floor(k / nx), i = k % nx;
    host.append(h("h3", { text: `${fmtLat(g.lat[j])}, ${fmtLon(g.lon[i])}` }), h("p", { class: "sub", text: TNAME[g.cls[k]] + (g.cls[k] === 0 ? " (inside the budget constraint's domain)" : " (outside the budget constraint's domain)") }));
    const dl = h("dl", {});
    const add = (a, b) => dl.append(h("dt", { text: a }), h("dd", { text: b }));
    add("Mean elevation", fmt(c.elev[p], 0) + " m");
    add("Sub-grid orography s.d.", fmt(c.sdor[p], 0) + " m");
    add("Mean surface pressure", fmt(c.ps[p], 0) + " hPa");
    const bg = [1000, 925, 850, 700, 600].filter(lv => c["bg" + lv][p] >= 50).map(lv => `${lv} hPa (${c["bg" + lv][p]}%)`);
    add("Levels below ground", bg.length ? bg.join(", ") : "none more than half the time");
    add("P90 / P99 / record", `${fmt(c.p90[p] / 10, 1)} / ${fmt(c.p99[p] / 10, 1)} / ${fmt(c.rec[p] / 10, 1)} °C`);
    host.append(dl);
    host.append(h("h4", { text: `On ${d.date}` }));
    const dl2 = h("dl", {});
    dl2.append(h("dt", { text: "Observed daily peak" }), h("dd", { text: `${fmt(d.obs[p] / 10, 1)} °C at ${String(d.hour[p]).padStart(2, "0")} UTC (${CLSN[d.cls[p]]})` }));
    for (const f of FAMS) dl2.append(h("dt", { text: f.name }), h("dd", { text: d[f.key][p] == null ? "no 24-h forecast (first day of the season)" : `${fmt((d.obs[p] + d[f.key][p]) / 10, 1)} °C (${sgn(d[f.key][p] / 10, 1)} K)` }));
    dl2.append(h("dt", { text: "Persistence" }), h("dd", { text: d.pers[p] == null ? "–" : `${fmt((d.obs[p] + d.pers[p]) / 10, 1)} °C (${sgn(d.pers[p] / 10, 1)} K)` }));
    host.append(dl2, h("p", { class: "hint", text: "Network values are the mean of 5 seeds; 24-hour forecasts verified at the hour of the observed peak." }));
    host.append(h("h4", { text: "Across May–September 2020–2025 at this cell" }));
    const t = h("table", { class: "data" }), hr = h("tr", {});
    ["", `RMSE ≥P90 (${c.n90[p]} days)`, "bias", `RMSE ≥P99 (${c.n99[p]} days)`, "bias"].forEach(x => hr.append(h("th", { text: x })));
    t.append(h("thead", {}, hr)); const tb = h("tbody", {});
    const rowsP = FAMS.map(f => [f.name, c[f.key + "_rmse90"][p], c[f.key + "_bias90"][p], c[f.key + "_rmse99"][p], c[f.key + "_bias99"][p]]).concat([["Persistence", c.pers_rmse90[p], c.pers_bias90[p], c.pers_rmse99[p], c.pers_bias99[p]]]);
    rowsP.forEach(r => { const tr = h("tr", {}); tr.append(h("td", { text: r[0] }), h("td", { text: fmt(r[1]) }), h("td", { text: sgn(r[2]) }), h("td", { text: fmt(r[3]) }), h("td", { text: sgn(r[4]) })); tb.append(tr); });
    t.append(tb); host.append(t);
    host.append(h("h4", { text: "What the diagnostics show here" }));
    const ul = h("ul", {});
    const nets = ["unc", "soft", "hard"], best = Math.min(...nets.map(f => c[f + "_rmse90"][p])), bestName = FAMS.find(f => nets.includes(f.key) && c[f.key + "_rmse90"][p] === best).name;
    const note = x => ul.append(h("li", { text: x }));
    if (c.pers_rmse90[p] < best) note(`Persistence (${fmt(c.pers_rmse90[p])} K) beats all three networks on hot days here; the best network is ${bestName} at ${fmt(best)} K. The linear baseline is essentially persistence.`);
    else note(`The networks beat persistence on hot days here: best is ${bestName} at ${fmt(best)} K, against ${fmt(c.pers_rmse90[p])} K for persistence.`);
    const dsu = c.soft_rmse90[p] - c.unc_rmse90[p];
    note(`Soft-PINN is ${fmt(Math.abs(dsu))} K ${dsu < 0 ? "more" : "less"} accurate than Unconstrained on days at or above P90` + (c.n99[p] >= 5 ? `, and ${fmt(Math.abs(c.soft_rmse99[p] - c.unc_rmse99[p]))} K ${c.soft_rmse99[p] < c.unc_rmse99[p] ? "more" : "less"} accurate at or above P99.` : "."));
    if (bg.length) note(`${bg.length} of the 10 input pressure levels are below the surface here most of the time; the models are fed ERA5's extrapolated values on those levels.`);
    note(`Replacing below-ground inputs moves the Unconstrained forecast by ${fmt(c.unc_shift[p])} K RMS and the Soft-PINN forecast by ${fmt(c.soft_shift[p])} K (linear baseline: ${fmt(c.lin_shift[p])} K)` + (c.unc_shift[p] >= 2 ? ": the network forecast depends strongly on them." : "."));
    if (c.n99[p] < 10) note(`Only ${c.n99[p]} days reached P99 here in six seasons, so the per-cell P99 scores are noisy.`);
    host.append(ul, h("p", { class: "hint", text: "These are diagnostics from frozen models, not proven causes. No model was retrained." }));
  }
  let mapCard;
  function initExplorer() {
    mapCard = card($("mapcard"), { title: "Heat-dome days, May–September 2020–2025", sub: " ", wide: true });
    mapCard.body.append(h("p", { class: "sub", id: "mapsub" }), h("div", { class: "map", id: "map" }), h("div", { class: "scale", id: "scale" }));
    const regOpt = [["north_america", "North America (30–65°N, 130–60°W)"], ["eurasia", "Eurasia (30–65°N, 10°W–150°E)"]];
    const dayOpts = () => HD.days[st.reg].map((d, i) => [i, `${d.date}  ·  ${d.n99} cells ≥ P99`]);
    const best = () => HD.days[st.reg].reduce((b, d, i, a) => d.n99 > a[b].n99 ? i : b, 0);
    const refresh = () => { select("f-day", dayOpts(), st.di, v => { st.di = +v; drawMap(); drawPanel(); }); drawMap(); drawPanel(); };
    st.di = best();
    select("f-reg", regOpt, st.reg, v => { st.reg = v; st.cell = null; st.di = best(); refresh(); });
    select("f-layer", LAYERS, st.layer, v => { st.layer = v; drawMap(); });
    const cb = $("casebtns");
    HD.cases.forEach((cs, i) => cb.append(h("button", { type: "button", text: `Case ${i + 1}: ${cs.terrain.toLowerCase()}, ${cs.date}`, onclick: () => {
      st.reg = cs.region; st.di = Math.max(0, HD.days[cs.region].findIndex(d => d.date === cs.date)); st.cell = cs.cell;
      $("f-reg").value = st.reg; refresh();
    } })));
    refresh();
  }

  // ================================================================= stage charts
  function stage0() {
    const c = card($("s0"), { title: "RMS budget residual by formulation", sub: "Column energy budget over three pre-2020 heat domes, low-relief land, 24-hour tendencies", wide: true,
      caption: "Each bar is one way of writing the same budget. Only the archived-integral forms sampled hourly with a mass correction close well at the grid point; the raw flux form on pressure levels is unusable (about 3,000 W m⁻², off the scale here and listed in the table)." });
    const draw = scale => {
      const rows = T.step0.filter(r => r.scale === scale && r.quantity === "rms_residual" && r.formulation !== "PL_flux_raw").sort((a, b) => a.value - b.value);
      const names = { PL_flux_masscorr: "Pressure levels, flux form, mass-corrected", PL_adv_mse: "Pressure levels, advective (MSE)", PL_adv_enthalpy: "Pressure levels, advective (enthalpy)",
        VI_6h_raw: "Archived integrals, 6-hourly", VI_6h_masscorr: "Archived, 6-hourly, mass-corrected", VI_1h_raw: "Archived integrals, hourly", VI_1h_masscorr: "Archived, hourly, mass-corrected",
        VI_1h_masscorr_F6h: "As above, forcing from 6-hourly stamps", VI_1h_masscorr_wenth: "Archived, hourly, mass-corrected + water enthalpy" };
      hbarChart(c, { cats: rows.map(r => names[r.formulation] || r.formulation), series: [{ name: "RMS residual", color: "var(--single)", values: rows.map(r => r.value) }], xLabel: "RMS residual (W m⁻²)", unit: "W m⁻²", digits: 0, left: 330, W: 1060, catLabel: "Formulation" });
      const all = T.step0.filter(r => r.scale === scale && r.quantity === "rms_residual").sort((a, b) => a.value - b.value);
      c.table(["Formulation", "RMS residual (W m⁻²)"], all.map(r => [names[r.formulation] || r.formulation, fmt(r.value, 0)]));
    };
    select("f-s0", [["gridpoint_0.5deg", "0.5° grid point"], ["boxmean_2.5deg", "2.5° box mean"], ["boxmean_4.5deg", "4.5° box mean"], ["area_mean", "Mean over the region"]], "gridpoint_0.5deg", draw);
    draw("gridpoint_0.5deg");
  }
  function stage1() {
    const host = $("s1");
    const c1 = card(host, { title: "Budget residual with the 1.5° training data, by averaging scale", sub: "13-level advective budget from 6-hourly snapshots against ERA5's own archived integrals",
      caption: "Intra-window steps avoid ERA5's assimilation jumps; cross-window steps contain one; every 24-hour period contains two. The snapshot budget closes about half as tightly as the archived integrals." });
    const c2 = card(host, { title: "What thinning the pressure levels costs", sub: "Budget residual at 1.5° for each level set", caption: "Ten levels without geopotential (hydrostatic substitute) stay within 10% of the 13-level residual and were adopted." });
    const draw = win => {
      const sc = ["1.5deg", "3.0deg", "4.5deg", "area_mean"], lab = ["1.5°", "3°", "4.5°", "region mean"];
      const get = (item, variant) => sc.map(x => (T.wb2_budget.find(r => r.item === item && r.variant === variant && r.window === win && r.scale === x && r.quantity === "rms_residual") || {}).value);
      barChart(c1, { groups: lab, groupLabel: "Averaging scale", series: [{ name: "Snapshot budget (training data)", color: "var(--single)", values: get("WB2_L13_advective", "ARCO_hourly_true") },
        { name: "ERA5 archived integrals (reference)", color: "var(--ctx)", values: get("ARCO_archived_VI_1h", "ARCO_hourly_true+wenth") }], yLabel: "RMS residual (W m⁻²)", unit: "W m⁻²", digits: 0 });
      const order = ["L13", "L10", "L10_noZ", "L8", "L7", "L5", "L4", "L3"], nm = { L13: "13", L10: "10", L10_noZ: "10, no Z", L8: "8", L7: "7", L5: "5", L4: "4", L3: "3" };
      lineChart(c2, { cats: order.map(k => nm[k]), series: [{ name: "RMS residual", color: "var(--single)", mk: "circle", y: order.map(k => (T.levelsets.find(r => r.item === k && r.window === win) || {}).value) }],
        yLabel: "RMS residual (W m⁻²)", xLabel: "Pressure levels kept", unit: "W m⁻²", digits: 0 });
    };
    select("f-s1", [["intra_6h", "Intra-window 6-hour steps"], ["cross_6h", "Cross-window 6-hour steps"], ["full_24h", "24-hour periods"]], "full_24h", draw);
    draw("full_24h");
  }
  function stage2() {
    const host = $("s2"), V = T.validation, lam = [0.01, 0.03, 0.1, 0.3, 1];
    const g = (model, q) => V.find(r => r.model === model && r.quantity === q) || {};
    const c1 = card(host, { title: "Validation tail RMSE against the Soft-PINN penalty weight", sub: "24-hour forecasts on days at or above the 99th percentile, 2015–2019; band: ±1 seed s.d.",
      caption: "The smallest weight in the grid won, and error rose with every larger weight, so the best weight may lie below the grid. The grid was not extended." });
    const y = lam.map(l => g(`iii Soft-PINN lam=${l}`, "tail_rmse_A_24h").mean), sd = lam.map(l => g(`iii Soft-PINN lam=${l}`, "tail_rmse_A_24h").seed_sd);
    const u = g("ii  Unconstrained NN", "tail_rmse_A_24h").mean;
    lineChart(c1, { cats: lam.map(String), series: [{ name: "Soft-PINN", color: "var(--s2)", mk: "square", y, lo: y.map((v, i) => v - sd[i]), hi: y.map((v, i) => v + sd[i]) },
      { name: "Unconstrained NN (no penalty)", color: "var(--s1)", mk: "circle", y: lam.map(() => u) }], yLabel: "Tail RMSE (K)", xLabel: "Penalty weight λ", unit: "K" });
    const c2 = card(host, { title: "Budget violation of the Soft-PINN's own forecasts", sub: "RMS 4.5° residual on cross-window 6-hour steps", caption: "A larger weight buys a smaller residual, but ERA5 itself leaves 140–195 W m⁻² under this budget, so driving the residual toward zero pulls forecasts away from ERA5." });
    lineChart(c2, { cats: lam.map(String), series: [{ name: "Soft-PINN", color: "var(--s2)", mk: "square", y: lam.map(l => g(`iii Soft-PINN lam=${l}`, "Rb_rms_6h_cross").mean) },
      { name: "Unconstrained NN (no penalty)", color: "var(--s1)", mk: "circle", y: lam.map(() => g("ii  Unconstrained NN", "Rb_rms_6h_cross").mean) }], yLabel: "RMS residual (W m⁻²)", xLabel: "Penalty weight λ", unit: "W m⁻²", digits: 0 });
  }
  function stage3() {
    const host = $("s3");
    const c1 = card(host, { title: "Blind test: every seed, low-relief plains", sub: "24-hour forecasts of the daily peak, May–September 2020–2025; black tick: mean of seeds",
      caption: "The Soft-PINN is better on average, but its seeds overlap the Unconstrained network's: the gain is smaller than the seed-to-seed spread." });
    const c2 = card(host, { title: "Paired differences with both kinds of interval", sub: "Negative: the first-named model is better", wide: true,
      caption: "The locked criterion uses the interval over days, which holds the trained networks fixed. The interval over the five paired seeds also includes training randomness, and for the headline H1 comparison it spans zero." });
    const draw = (metric) => {
      const key = { rmse: "rmse", bias: "bias", rmse_rec: "rmse_rec", bias_rec: "bias_rec" }[metric];
      strip(c1, { groups: FAMS.map(f => ({ name: f.name.replace(" NN", ""), color: f.color, mk: f.mk, values: T.blind_seeds.filter(r => r.family === f.key).map(r => r[key]) })),
        yLabel: metric.startsWith("bias") ? "Peak bias, forecast − ERA5 (K)" : "Tail RMSE (K)", unit: "K", zero: metric.startsWith("bias"), signed: metric.startsWith("bias") });
    };
    select("f-s3", [["rmse", "Tail RMSE, days ≥ P99"], ["bias", "Peak bias, days ≥ P99"], ["rmse_rec", "Tail RMSE, record-breaking days"], ["bias_rec", "Peak bias, record-breaking days"]], "rmse", draw);
    draw("rmse");
    const pick = [0, 1, 2, 4, 6, 7, 10, 11, 12, 13, 14];
    const tidy = l => l.replace(/\s+/g, " ").replace("PRIMARY ", "primary: ").replace(/^(H1|H2) (also|control) /, "$1 $2: ").replace(/^interior /, "Interior: ").replace(/^context /, "")
      .replace(" - ", " − ").replace(", A,", ", ≥P99,").replace(", B (records),", ", records,").replace("column enthalpy", "enthalpy");
    forest(c2, { rows: pick.map(i => T.blind_diff[i]).map(r => ({ label: tidy(r.label),
      diff: r.diff, lo: r.lo, hi: r.hi, slo: r.seed_lo, shi: r.seed_hi, n: r.n_lower, unit: r.units, val: r.val })), xLabel: "Difference (K, or MJ m⁻² for column enthalpy)" });
  }
  function stage4() {
    const host = $("s4"), S = T.terrain_threshold_scores, Bs = T.terrain_brier_skill, Df = T.terrain_differences.filter(r => r.kind === "soft_minus_unconstrained");
    const c1 = card(host, { title: "Forecast error from hot to extreme", sub: " ", caption: "Thresholds are cumulative: each point uses all days at or above that percentile of the cell's 1990–2019 daily peaks. Bands: ±1 seed s.d." });
    const c2 = card(host, { title: "Soft-PINN minus Unconstrained NN", sub: " ", caption: "Below zero the Soft-PINN is better. Band: 95% interval over days. Grey: the low-relief plains, where the budget constraint was applied." });
    const state = { terr: TERR[0], metric: "rmse" };
    const draw = () => {
      const col = { rmse: ["rmse_mean", "rmse_seed_sd", "Tail RMSE (K)"], bias: ["bias_mean", "bias_seed_sd", "Peak bias, forecast − ERA5 (K)"] }[state.metric];
      const series = FAMS.map(f => {
        if (state.metric === "bss") { const rr = QS.map(q => Bs.find(r => r.terrain === state.terr && r.threshold === "P" + q && r.family === f.name) || {}); const y = rr.map(r => r.bss_mean), sd = rr.map(r => r.bss_seed_sd);
          return { name: f.name, color: f.color, mk: f.mk, y, lo: sd[0] == null ? null : y.map((v, i) => v - sd[i]), hi: sd[0] == null ? null : y.map((v, i) => v + sd[i]) }; }
        const rr = QS.map(q => S.find(r => r.terrain === state.terr && r.threshold === "P" + q && r.family === f.name) || {}); const y = rr.map(r => r[col[0]]), sd = rr.map(r => r[col[1]]);
        return { name: f.name, color: f.color, mk: f.mk, y, lo: sd[0] == null ? null : y.map((v, i) => v - sd[i]), hi: sd[0] == null ? null : y.map((v, i) => v + sd[i]) };
      });
      lineChart(c1, { cats: QS.map(String), catPrefix: "≥ P", series, yLabel: state.metric === "bss" ? "Brier skill score vs climatology" : col[2], xLabel: "Threshold percentile of the daily peak", zero: state.metric !== "rmse", signed: state.metric !== "rmse", unit: state.metric === "bss" ? "" : "K", digits: state.metric === "bss" ? 3 : 2 });
      const row = (t, q) => Df.find(r => r.terrain === t && r.threshold === "P" + q) || {};
      const mk = (t, name, color, mkr) => ({ name, color, mk: mkr, y: QS.map(q => row(t, q).rmse_diff), lo: QS.map(q => row(t, q).ci_days_lo), hi: QS.map(q => row(t, q).ci_days_hi) });
      const ser = state.terr === TERR[0] ? [mk(TERR[0], "Low-relief plains", "var(--s2)", "square")] : [mk(state.terr, state.terr, "var(--s2)", "square"), mk(TERR[0], "Low-relief plains (reference)", "var(--ctx)", "circle")];
      lineChart(c2, { cats: QS.map(String), catPrefix: "≥ P", series: ser, yLabel: "Tail RMSE difference (K)", xLabel: "Threshold percentile of the daily peak", zero: true, signed: true, unit: "K", digits: 3 });
    };
    select("f-s4t", TERR.map(t => [t, t]), state.terr, v => { state.terr = v; draw(); });
    select("f-s4m", [["rmse", "Tail RMSE"], ["bias", "Peak bias"], ["bss", "Brier skill score (0/1 forecasts)"]], "rmse", v => { state.metric = v; draw(); });
    draw();
  }
  function stage5() {
    const host = $("s5"), E = T.mountain_era5_budget, Pd = T.mountain_pressure_diagnostics, Bv = T.terrain_budget_violation;
    const c1 = card(host, { title: "ERA5's own budget residual by terrain", sub: "Truth states and truth fluxes, 2020–2025", caption: "Residuals are smaller over high terrain because the column holds less mass; relative closure is similar at 4.5° and worse at 1.5° in alpine cells." });
    const c2 = card(host, { title: "Budget violation of each model's forecasts by terrain", sub: "RMS 4.5° residual on cross-window 6-hour steps", caption: "The hard projection closes the budget exactly on the plains only. The Soft-PINN's lower residual carries over to terrain where the penalty was never applied." });
    const draw = (scale, win) => {
      barChart(c1, { groups: TERR.map(t => t.replace(" / high relief", "")), groupLabel: "Terrain", series: [{ name: "RMS residual", color: "var(--single)", values: TERR.map(t => (E.find(r => r.scale === scale && r.terrain === t && r.window === win) || {}).rms_residual) }], yLabel: "RMS residual (W m⁻²)", unit: "W m⁻²", digits: 0 });
    };
    const s5 = { scale: "block_4.5deg", win: "cross_6h" };
    select("f-s5s", [["block_4.5deg", "4.5° blocks"], ["cell_1.5deg", "1.5° cells"]], s5.scale, v => { s5.scale = v; draw(s5.scale, s5.win); });
    select("f-s5w", [["intra_6h", "Intra-window 6 h"], ["cross_6h", "Cross-window 6 h"], ["full_24h", "24 h"]], s5.win, v => { s5.win = v; draw(s5.scale, s5.win); });
    draw(s5.scale, s5.win);
    barChart(c2, { groups: TERR.map(t => t.replace(" / high relief", "")), groupLabel: "Terrain", series: FAMS.slice(1).map(f => ({ name: f.name, color: f.color, values: TERR.map(t => (Bv.find(r => r.terrain === t && r.family === f.name) || {}).Rb_cross) })), yLabel: "RMS residual (W m⁻²)", unit: "W m⁻²", digits: 0 });
    const c3 = card(host, { title: "Pressure levels that are below the ground", sub: "Share of cell-times with the level below the surface, 2020–2025", wide: true, caption: "ERA5 fills below-ground levels by extrapolation. Those values are model inputs, and they enter the vertical and horizontal gradients of the budget." });
    c3.body.append((() => { const t = h("table", { class: "data" }), hr = h("tr", {});
      ["Terrain", "Mean surface pressure (hPa)", "Levels with mass (of 10)", "1000 hPa", "925 hPa", "850 hPa", "700 hPa", "600 hPa", "Mean pressure step to neighbour (hPa)"].forEach(x => hr.append(h("th", { text: x })));
      t.append(h("thead", {}, hr)); const tb = h("tbody", {});
      Pd.forEach(r => { const tr = h("tr", {}); [r.terrain, fmt(r.mean_ps_hPa, 0), fmt(r.mean_levels_with_mass, 1)].concat([1000, 925, 850, 700, 600].map(l => fmt(100 * r[`below_surface_${l}hPa`], 0) + "%")).concat([fmt(r.mean_abs_dps_neighbour_hPa, 0)]).forEach(x => tr.append(h("td", { text: x }))); tb.append(tr); });
      t.append(tb); return t; })());
    c3.table(["See the table above"], []);
  }
  function stage6() {
    const host = $("s6"), D1 = T.interp_d1, At = T.interp_attr, Pr = T.interp_profile;
    const c1 = card(host, { title: "Taking away ERA5's below-ground values", sub: " ", caption: "Change in tail RMSE when below-ground inputs are replaced by the lowest above-ground level, without and with added noise. The networks were trained on these values, so this shows dependence, not what a network trained without them would do." });
    const c2 = card(host, { title: "Which inputs the forecast is attributed to", sub: " ", caption: "Integrated gradients of the 24-hour 2 m temperature forecast with respect to the initial state, from a climatological start. Energy fluxes and geopotential are not inputs. 32 start times, weighted toward large heat domes." });
    const c3 = card(host, { title: "Temperature error by height", sub: " ", wide: true, caption: "24-hour forecast error at 2 m and on each above-ground pressure level, at the hour of the observed daily peak. Levels above ground in under 2% of the sample are omitted." });
    const st6 = { terr: TERR[0], q: 99, attr: "abs", prof: "rmse" };
    const draw = () => {
      const th = thrName2(st6.q), sub = `${st6.terr}, days ${thrLabel(st6.q)}`;
      const d = f => D1.find(r => r.terrain === st6.terr && r.threshold === th && r.family === f.name) || {};
      barChart(c1, { groups: ["Replaced", "Replaced + noise"], groupLabel: "Treatment", series: FAMS.map(f => ({ name: f.name, color: f.color, values: [d(f).rmse_replace - d(f).rmse_orig, d(f).rmse_noise - d(f).rmse_orig] })), yLabel: "Change in tail RMSE (K)", unit: "K", signed: true });
      c1.body.parentNode.querySelector(".sub").textContent = sub;
      const groups = ["2 m temperature", "Temperature on levels", "Moisture (q, 2 m dewpoint)", "Soil water", "Horizontal wind", "Vertical velocity", "Surface pressure"];
      const a = (f, gname) => { const r = At.find(x => x.terrain === st6.terr && x.threshold === th && x.family === f.name && x.quantity === st6.attr + "|" + gname); return r ? 100 * r.mean : null; };
      hbarChart(c2, { cats: groups, catLabel: "Input group", series: FAMS.map(f => ({ name: f.name, color: f.color, values: groups.map(gn => a(f, gn)) })), xLabel: st6.attr === "abs" ? "Share of total absolute attribution (%)" : "Share of the forecast anomaly, signed (%)", unit: "%", signed: st6.attr === "rel", left: 180 });
      c2.body.parentNode.querySelector(".sub").textContent = sub;
      const levels = ["2 m", "1000 hPa", "925 hPa", "850 hPa", "700 hPa", "600 hPa", "500 hPa", "400 hPa", "300 hPa", "200 hPa", "100 hPa"];
      const pr = (f, lv) => { const r = Pr.find(x => x.terrain === st6.terr && x.threshold === th && x.family === f.name && x.level === lv); return (r && r.share_of_sample_above_ground >= 0.02) ? r[st6.prof] : null; };
      lineChart(c3, { height: 330, W: 1060, cats: levels.map(l => l.replace(" hPa", "")), series: FAMS.map(f => ({ name: f.name, color: f.color, mk: f.mk, y: levels.map(lv => pr(f, lv)) })), yLabel: st6.prof === "rmse" ? "RMSE (K)" : "Mean bias, forecast − ERA5 (K)", xLabel: "Level: 2 m, then pressure in hPa from the ground up", zero: st6.prof === "bias", signed: st6.prof === "bias", unit: "K" });
      c3.body.parentNode.querySelector(".sub").textContent = sub;
    };
    select("f-s6t", TERR.map(t => [t, t]), st6.terr, v => { st6.terr = v; draw(); });
    select("f-s6q", [[90, "Days ≥ P90"], [95, "Days ≥ P95"], [99, "Days ≥ P99"], ["rec", "Record-breaking days"]], st6.q, v => { st6.q = v === "rec" ? "rec" : +v; draw(); });
    select("f-s6a", [["abs", "Attribution: absolute share"], ["rel", "Attribution: signed share"]], st6.attr, v => { st6.attr = v; draw(); });
    select("f-s6p", [["rmse", "Profile: RMSE"], ["bias", "Profile: bias"]], st6.prof, v => { st6.prof = v; draw(); });
    draw();
    // coupling and ensemble tables
    const c4 = card(host, { title: "How tightly 2 m temperature follows column energy", sub: "Days ≥ P99; 24-hour changes; slope of 2 m temperature change on column-mean temperature change", caption: "In ERA5 itself the two are only weakly related on the plains and unrelated in alpine cells, so a constraint on column energy has little grip on 2 m temperature." });
    const Cp = T.interp_coupling.filter(r => r.threshold === ">= P99");
    c4.body.append(simpleTable(["Terrain", "ERA5 slope", "ERA5 correlation", "Unconstrained slope", "Soft-PINN slope", "Error correlation (Soft-PINN)"],
      TERR.map(t => { const g = n => Cp.find(r => r.terrain === t && r.family === n) || {}; return [t, fmt(g("Soft-PINN").era5_slope), fmt(g("Soft-PINN").era5_corr), fmt(g("Unconstrained NN").slope), fmt(g("Soft-PINN").slope), sgn(g("Soft-PINN").corr_T2m_error_vs_enthalpy_error)]; })));
    c4.table(["See the table above"], []);
    const c5 = card(host, { title: "Seeds, ensembles and chance", sub: "Days ≥ P99; tail RMSE in K; p from re-splitting the ten Soft-PINN and Unconstrained seeds in all 252 ways", caption: "Soft-PINN seeds disagree more, so averaging five helps more. The resulting edge cannot be told apart from the luck of the seed draw." });
    const En = T.interp_ens;
    c5.body.append(simpleTable(["Terrain", "Unconstrained member → ensemble", "Soft-PINN member → ensemble", "Bias spread (Unc / Soft)", "p, ensemble RMSE", "p, ensemble Brier skill"],
      ["Low-relief plains", "All high relief", "Alpine / high relief"].map(t => { const e = n => En.find(r => r.kind === "ensemble_mean" && r.terrain === t && r.threshold === ">= P99" && r.family === n) || {}, p = En.find(r => r.kind === "permutation" && r.terrain === t && r.threshold === ">= P99") || {};
        return [t, `${fmt(e("Unconstrained NN").member_rmse)} → ${fmt(e("Unconstrained NN").ensemble_mean_rmse)}`, `${fmt(e("Soft-PINN").member_rmse)} → ${fmt(e("Soft-PINN").ensemble_mean_rmse)}`, `${fmt(e("Unconstrained NN").member_bias_sd)} / ${fmt(e("Soft-PINN").member_bias_sd)}`, fmt(p.p_ens_mean_rmse), fmt(p.p_bss)]; })));
    c5.table(["See the table above"], []);
  }
  function simpleTable(head, rows) {
    const t = h("table", { class: "data" }), hr = h("tr", {}); head.forEach(x => hr.append(h("th", { text: x }))); t.append(h("thead", {}, hr));
    const tb = h("tbody", {}); rows.forEach(r => { const tr = h("tr", {}); r.forEach(x => tr.append(h("td", { text: x }))); tb.append(tr); }); t.append(tb); return t;
  }
  function casesSection() {
    const host = $("cases"); host.replaceChildren();
    const surf = cssVar("--surface"), top = cssVar("--seq4"), ink = cssVar("--ink");
    HD.cases.forEach((cs, i) => {
      const c = card(host, { title: `Case ${i + 1}: ${cs.terrain}, ${cs.valid.replace("T", " ")} UTC`, sub: `${fmtLat(cs.lat)}, ${fmtLon(cs.lon)} · observed ${fmt(cs.obs, 1)} °C, ${fmt(cs.excess, 1)} K above the cell's 1990–2019 record · ${cs.n_record} cells above their record at this hour`,
        caption: "Where the attribution of the 24-hour forecast at the ringed cell sits (share per source cell, colour stretched toward small values). The networks draw on a region roughly 1,000 km across; the linear baseline on the target cell alone." });
      const minis = h("div", { class: "minis" }), ny = cs.win.lat.length, nx = cs.win.lon.length, rowsT = [];
      for (const f of FAMS) {
        const a = cs.att[f.key], mx = Math.max(...a), svg = s("svg", { viewBox: `0 0 ${nx} ${ny}`, role: "img", "aria-label": `Attribution map, ${f.name}` });
        for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
          const v = a[j * nx + k], r = s("rect", { x: k, y: ny - 1 - j, width: 1.02, height: 1.02, fill: mix(surf, top, Math.pow(v / mx, 0.35)) });
          r.addEventListener("pointermove", e => showTip(e, `${fmtLat(cs.win.lat[j])}, ${fmtLon(cs.win.lon[k])}`, [{ color: f.color, label: f.name, value: fmt(v, 2) + " % of attribution" }]));
          r.addEventListener("pointerleave", hideTip); svg.append(r);
        }
        svg.append(s("circle", { cx: cs.win.ti + 0.5, cy: ny - 1 - cs.win.tj + 0.5, r: 0.9, fill: "none", stroke: ink, "stroke-width": 0.25 }));
        minis.append(h("div", {}, svg, document.createTextNode(`${f.name}: forecast ${fmt(cs.forecast[f.key], 1)} °C (${sgn(cs.forecast[f.key] - cs.obs, 1)} K)`)));
        rowsT.push([f.name, fmt(cs.forecast[f.key], 1), sgn(cs.forecast[f.key] - cs.obs, 1), fmt(a[cs.win.tj * nx + cs.win.ti], 1)]);
      }
      c.body.append(minis);
      c.table(["Model", "Forecast (°C)", "Error (K)", "Attribution at the target cell (%)"], rowsT);
    });
  }
  function kpis() {
    const d = T.blind_diff, m = T.blind_meta, host = $("kpis");
    const tile = (label, value, sub) => host.append(h("div", { class: "kpi" }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), h("div", { class: "sub", text: sub })));
    tile("Soft-PINN vs Unconstrained, tail RMSE", sgn(d[0].diff, 2) + " K", `days ≥ P99, 24 h; lower in ${d[0].n_lower} of 5 seeds`);
    tile("Soft-PINN vs Unconstrained, peak bias", sgn(d[1].diff, 2) + " K", "absolute bias, days ≥ P99, 24 h");
    tile("Same comparison over high relief", sgn((T.terrain_differences.find(r => r.kind === "soft_minus_unconstrained" && r.terrain === "All high relief" && r.threshold === "P99") || {}).rmse_diff, 2) + " K", "tail RMSE: the advantage reverses");
    tile("Extreme cell-days in the test", m.n_A.toLocaleString("en-US"), `${(100 * m.share_A).toFixed(2)}% of cell-days ≥ P99 (1% expected); ${m.n_B} above the record`);
  }

  // ================================================================= boot
  function boot() {
    try {
      kpis(); initExplorer(); stage0(); stage1(); stage2(); stage3(); stage4(); stage5(); stage6(); casesSection();
      $("theme").addEventListener("click", () => {
        const root = document.documentElement, now = root.dataset.theme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
        root.dataset.theme = now === "dark" ? "light" : "dark";
        drawMap(); casesSection();
      });
    } catch (e) {
      const b = h("div", { class: "err", id: "boot-error", text: "The explorer failed to start: " + (e && e.stack || e) });
      document.querySelector("main").prepend(b);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
