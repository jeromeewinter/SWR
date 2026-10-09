const API = "https://swr.inexomit.myhostpoint.ch/unload.php?category=";
const CATS = { inc: { b50: "inc_value_fifty", t10: "inc_value_ten", t1: "inc_value_one" }, wea: { b50: "wlth_value_fifty", t10: "wlth_value_ten", t1: "wlth_value_one" } };
async function loadData() {
    const out = { inc: {}, wea: {} };
    const jobs = [["inc", "inc_value"], ["wea", "wlth_value"]].map(async ([k, cat]) => {
        const res = await fetch(API + cat);
        if (!res.ok) throw new Error("HTTP " + res.status + " bei " + cat);
        const rows = await res.json();
        for (const g of ["b50", "t10", "t1"]) {
            // Zeilen ohne echten Wert (null, leer, 0) sind Lücken in der Reihe und werden übersprungen,
            // sonst fällt die Linie in jedem fehlenden Jahr auf null.
            out[k][g] = rows
                .filter(r => r.category === CATS[k][g] && r.value !== null && r.value !== "" && r.year !== null)
                .map(r => [Number(r.year), Number(r.value)])
                .filter(r => isFinite(r[0]) && isFinite(r[1]) && r[1] > 0)
                .sort((a, b) => a[0] - b[0]);
            if (out[k][g].length < 5) throw new Error("Zu wenige Daten für " + CATS[k][g]);
        }
    });
    await Promise.all(jobs);
    return out;
}
function showStatus(html) {
    for (const id of ["stageA", "stageB"]) {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="status" role="status">${html}</div>`;
    }
}
(async () => {
    showStatus("Daten werden geladen …");
    let D;
    try {
        D = await loadData();
    } catch (e) {
        console.error("Daten konnten nicht aus der Datenbank geladen werden:", e);
        showStatus("<b>Daten konnten nicht geladen werden.</b><br>Die Datenbank unter swr.inexomit.myhostpoint.ch ist nicht erreichbar oder liefert keine gültigen Daten.<br><small>" + String(e.message || e) + "</small>");
        return;
    }
    const G = [
        { k: "b50", name: "Untere Hälfte" },
        { k: "t10", name: "Top 10 %" },
        { k: "t1",  name: "Top 1 %" }
    ];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function valAt(arr, yr) {
        if (yr < arr[0][0]) return null;
        if (yr >= arr[arr.length - 1][0]) return arr[arr.length - 1][1];
        for (let i = 0; i < arr.length - 1; i++) {
            const a = arr[i], b = arr[i + 1];
            if (yr >= a[0] && yr <= b[0]) return a[1] + (b[1] - a[1]) * (yr - a[0]) / (b[0] - a[0]);
        }
        return null;
    }
    const grp = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'");
    function fmt(v) {
        if (v == null) return "–";
        if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + " Mio.";
        return grp(v);
    }
    function fmtTick(v) {
        if (v >= 1e6) return (v / 1e6) + " Mio.";
        if (v >= 1e3) return grp(v / 1e3) + "k";
        return String(v);
    }

    /* ---- Datenreihen ---- */
    const moneySeries = key => G.map(g => ({ cls: g.k, label: g.name, dash: false, data: D[key][g.k], f: fmt }));
    const idx = (type, g) => D.wea[g].map(([y]) => [y, valAt(D[type][g], y) / valAt(D[type][g], 1980) * 100]);
    const indexSeries = [
        { cls: "t1",  label: "Top 1 % Vermögen",       dash: false, data: idx("wea", "t1"),  f: v => Math.round(v) },
        { cls: "t1",  label: "Top 1 % Einkommen",      dash: true,  data: idx("inc", "t1"),  f: v => Math.round(v) },
        { cls: "b50", label: "Untere Hälfte Vermögen",  dash: false, data: idx("wea", "b50"), f: v => Math.round(v) },
        { cls: "b50", label: "Untere Hälfte Einkommen", dash: true,  data: idx("inc", "b50"), f: v => Math.round(v) }
    ];

    const STAGES = [
        {
            id: "A", y0: 1933, y1: 2024, ticks: [1940, 1960, 1980, 2000, 2020], factor: "inc", scale: "log", alt: false,
            mode: "Abstand beim Einkommen", what: "verdient",
            panels: [{ type: "money", title: "Einkommen", sub: "vor Steuern, pro Kopf, Fr., teuerungsbereinigt", series: moneySeries("inc"), lin: 1200000, logMin: 4000, logMax: 1500000 }]
        },
        {
            id: "B", y0: 1980, y1: 2024, ticks: [1980, 1990, 2000, 2010, 2020], factor: "wea", scale: "lin", alt: true,
            mode: "Abstand beim Vermögen", what: "besitzt",
            panels: [
                { type: "money", title: "Vermögen", sub: "netto, pro Kopf, Fr.", series: moneySeries("wea"), lin: 25000000, logMin: 20000, logMax: 30000000 },
                { type: "index", title: "Wachstum seit 1980", sub: "1980 = 100", series: indexSeries, max: 400 }
            ]
        }
    ];

    /* ---- Stage aufbauen ---- */
    function buildStage(st) {
        st.el = document.getElementById("stage" + st.id);
        st.root = document.getElementById("scrolly" + st.id);
        st.steps = [...st.root.querySelectorAll(".step")];
        const hasMoney = st.panels.some(p => p.type === "money");
        st.el.innerHTML = `
    <div class="shear">
      <div class="year">${st.y0}</div>
      <div class="mode">${st.mode}</div>
      <svg class="scissors" viewBox="30 62 240 232" role="img" aria-label="Schere, deren Öffnung den Abstand zwischen dem obersten 1 % und der unteren Hälfte zeigt">
        <use class="gTop" href="#scGold"/>
        <use class="gBot" href="#scPurple"/>
        <circle class="pin" cx="107.6" cy="176.6" r="5"/>
        <text class="tiplabel lblTop" text-anchor="end" style="fill:var(--ink)"><tspan style="fill:#e7b566">●</tspan> Top 1 %</text>
        <text class="tiplabel lblBot" text-anchor="end" style="fill:var(--ink)"><tspan style="fill:#806a8b">●</tspan> Untere Hälfte</text>
      </svg>
      <div class="factor"><b class="factorV">–</b><span>so viel</span></div>
      <p class="factor-note"></p>
      ${st.alt ? `<div class="factor-alt"><div class="altWea"><span>Vermögen</span><span class="fWea">–</span></div><div class="altInc"><span>Einkommen</span><span class="fInc">–</span></div></div>` : ""}
    </div>
    <div class="charts" style="grid-template-rows: repeat(${st.panels.length}, minmax(0,1fr))${hasMoney ? " " : ""}">
      ${st.panels.map((p, i) => `
        <div class="panel">
          <div class="chart-head">
            <h2>${p.title}<small>${p.sub}</small></h2>
            <div class="legend${p.series.length > 3 ? " legend4" : ""}">${p.series.map(s => `<span><i class="sw ${s.cls}${s.dash ? " dashed" : ""}"></i>${s.label} <em class="lv">–</em></span>`).join("")}</div>
          </div>
          <div class="plot"><svg role="img" aria-label="Liniendiagramm ${p.title}"></svg></div>
        </div>`).join("")}
    </div>`;
        // Skala-Umschalter in die erste Geldgrafik
        if (hasMoney) {
            const first = st.el.querySelector(".panel");
            const tools = document.createElement("div");
            tools.className = "chart-tools";
            tools.innerHTML = `<p class="scale-note">${st.scale === "log" ? "Logarithmisch: gleiche Steigung = gleiches Wachstum in %" : "Linear: der absolute Abstand in Franken"}</p>
      <div class="scale" role="group" aria-label="Skala"><button type="button" data-m="lin" aria-pressed="${st.scale === "lin"}">Linear</button><button type="button" data-m="log" aria-pressed="${st.scale === "log"}">Logarithmisch</button></div>`;
            first.querySelector(".chart-head").after(tools);
            first.style.gridTemplateRows = "auto auto minmax(0,1fr)";
            tools.addEventListener("click", e => {
                const b = e.target.closest("button"); if (!b) return;
                st.scale = b.dataset.m;
                tools.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
                tools.querySelector(".scale-note").textContent = st.scale === "log" ? "Logarithmisch: gleiche Steigung = gleiches Wachstum in %" : "Linear: der absolute Abstand in Franken";
                st.dirty = true;
            });
        }
        st.yearEl = st.el.querySelector(".year");
        st.modeEl = st.el.querySelector(".mode");
        st.factorEl = st.el.querySelector(".factorV");
        st.noteEl = st.el.querySelector(".factor-note");
        st.gTop = st.el.querySelector(".gTop"); st.gBot = st.el.querySelector(".gBot");
        st.lblTop = st.el.querySelector(".lblTop"); st.lblBot = st.el.querySelector(".lblBot");
        st.panelEls = [...st.el.querySelectorAll(".panel")].map((el, i) => ({
            svg: el.querySelector("svg"), lv: [...el.querySelectorAll(".lv")], spec: st.panels[i]
        }));
        if (st.alt) { st.fWea = st.el.querySelector(".fWea"); st.fInc = st.el.querySelector(".fInc"); st.altWea = st.el.querySelector(".altWea"); st.altInc = st.el.querySelector(".altInc"); }
        st.targetYear = st.y0; st.curYear = st.y0; st.curAngle = 0; st.dirty = true;
    }

    /* ---- Schere ---- */
    /* Geometrie der Schere (aus dem SVG gemessen): Drehpunkt, Winkel und Länge der Klingenspitzen */
    const PX = 107.6, PY = 176.6, RREF = 430;
    const GOLD = { a: -37.26, len: 120.0 }, PURPLE = { a: 28.07, len: 120.1 };
    const MAXA = PURPLE.a - GOLD.a, BIS = (GOLD.a + PURPLE.a) / 2;
    const ratio = (type, yr) => {
        const b = valAt(D[type].b50, yr), t = valAt(D[type].t1, yr);
        return b ? t / b : null;
    };
    const angleFor = f => Math.sqrt(Math.min(1, f / RREF)) * MAXA;
    function setScissors(st, angle) {
        const ag = BIS - angle / 2, ap = BIS + angle / 2;
        st.gTop.setAttribute("transform", `rotate(${(ag - GOLD.a).toFixed(2)} ${PX} ${PY})`);
        st.gBot.setAttribute("transform", `rotate(${(ap - PURPLE.a).toFixed(2)} ${PX} ${PY})`);
        const tip = (blade, al) => [PX + blade.len * Math.cos(al * Math.PI / 180), PY + blade.len * Math.sin(al * Math.PI / 180)];
        const [gx, gy] = tip(GOLD, ag), [qx, qy] = tip(PURPLE, ap);
        st.lblTop.setAttribute("x", (gx + 8).toFixed(1)); st.lblTop.setAttribute("y", (gy - 12).toFixed(1));
        st.lblBot.setAttribute("x", (qx + 8).toFixed(1)); st.lblBot.setAttribute("y", (qy + 24).toFixed(1));
    }

    /* ---- Graphen ---- */
    const logTicks = (min, max) => { const t = []; for (let e = 3; e <= 8; e++) for (const m of [1, 3]) { const v = m * 10 ** e; if (v >= min && v <= max) t.push(v); } return t; };
    function drawPanel(st, pe, yr) {
        const p = pe.spec, svg = pe.svg;
        const W = svg.clientWidth || 600, H = svg.clientHeight || 160;
        const m = { l: p.type === "index" ? 38 : 58, r: 14, t: 10, b: 22 };
        const iw = Math.max(10, W - m.l - m.r), ih = Math.max(10, H - m.t - m.b);
        const x = y => m.l + (y - st.y0) / (st.y1 - st.y0) * iw;
        let yS, ticks, fmtT = fmtTick;
        if (p.type === "index") {
            yS = v => m.t + ih - v / p.max * ih; ticks = [0, 100, 200, 300, 400]; fmtT = String;
        } else if (st.scale === "lin") {
            yS = v => m.t + ih - v / p.lin * ih; ticks = [0, 1, 2, 3, 4].map(i => p.lin / 4 * i);
        } else {
            const a = Math.log10(p.logMin), b = Math.log10(p.logMax);
            yS = v => m.t + ih - (Math.log10(Math.max(v, p.logMin)) - a) / (b - a) * ih; ticks = logTicks(p.logMin, p.logMax);
        }
        let s = `<g class="ax">`;
        for (const t of ticks) {
            const ty = yS(t).toFixed(1);
            s += `<line class="${t === (p.type === "index" ? 100 : -1) ? "base" : ""}" x1="${m.l}" x2="${m.l + iw}" y1="${ty}" y2="${ty}"/><text x="${m.l - 8}" y="${ty}" dy="0.32em" text-anchor="end">${fmtT(t)}</text>`;
        }
        for (const d of st.ticks) s += `<text x="${x(d).toFixed(1)}" y="${m.t + ih + 16}" text-anchor="middle">${d}</text>`;
        s += `</g><line class="cursor" x1="${x(yr).toFixed(1)}" x2="${x(yr).toFixed(1)}" y1="${m.t}" y2="${m.t + ih}"/>`;
        p.series.forEach((se, i) => {
            const end = valAt(se.data, yr);
            pe.lv[i].textContent = end == null ? "–" : se.f(end);
            if (end == null) return;
            const pts = se.data.filter(q => q[0] <= yr && q[0] >= st.y0);
            if (!pts.length || pts[pts.length - 1][0] < yr) pts.push([yr, end]);
            const d = pts.map((q, j) => (j ? "L" : "M") + x(q[0]).toFixed(1) + " " + yS(q[1]).toFixed(1)).join("");
            s += `<path class="ln ${se.cls}${se.dash ? " dash" : ""}" d="${d}"/><circle class="dot ${se.cls}" cx="${x(yr).toFixed(1)}" cy="${yS(end).toFixed(1)}" r="${se.dash ? 3 : 4}"/>`;
        });
        svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
        svg.innerHTML = s;
    }

    function render(st, yr, angle) {
        st.yearEl.textContent = Math.round(yr);
        const fm = ratio(st.factor === "inc" ? "inc" : "wea", yr);
        st.factorEl.textContent = Math.round(fm) + "×";
        st.noteEl.textContent = `Eine Person aus dem obersten Prozent ${st.what} im Schnitt so viel wie ${Math.round(fm)} Personen aus der unteren Hälfte zusammen.`;
        if (st.alt) {
            st.fWea.textContent = Math.round(ratio("wea", yr)) + "×";
            st.fInc.textContent = Math.round(ratio("inc", yr)) + "×";
        }
        setScissors(st, angle);
        st.panelEls.forEach(pe => drawPanel(st, pe, yr));
    }

    /* ---- Scroll → Jahr ---- */
    function readScroll(st) {
        const mobile = window.innerWidth <= 900;
        const line = window.innerHeight * (mobile ? 0.8 : 0.55);
        let yr = null;
        st.steps.forEach(s => {
            const r = s.getBoundingClientRect();
            const on = r.top <= line && r.bottom > line;
            s.classList.toggle("is-active", on);
            if (on) {
                const from = +s.dataset.from, to = +s.dataset.to;
                const p = Math.min(1, Math.max(0, ((line - r.top) / r.height - 0.08) / 0.72));
                yr = from + (to - from) * p;
            }
        });
        if (yr == null) {
            const before = st.steps[0].getBoundingClientRect().top > line;
            yr = before ? st.y0 : st.y1;
            st.steps[before ? 0 : st.steps.length - 1].classList.add("is-active");
        }
        st.targetYear = yr; st.dirty = true;
    }
    function tick() {
        for (const st of STAGES) {
            const r = st.root.getBoundingClientRect();
            if (r.bottom < -200 || r.top > window.innerHeight + 200) continue;
            const ta = angleFor(ratio(st.factor === "inc" ? "inc" : "wea", st.curYear));
            if (st.dirty || Math.abs(st.targetYear - st.curYear) > 0.005 || Math.abs(ta - st.curAngle) > 0.05) {
                if (reduce) st.curYear = st.targetYear;
                else { st.curYear += (st.targetYear - st.curYear) * 0.14; if (Math.abs(st.targetYear - st.curYear) < 0.005) st.curYear = st.targetYear; }
                const tgt = angleFor(ratio(st.factor === "inc" ? "inc" : "wea", st.curYear));
                if (reduce) st.curAngle = tgt;
                else { st.curAngle += (tgt - st.curAngle) * 0.1; if (Math.abs(tgt - st.curAngle) < 0.05) st.curAngle = tgt; }
                render(st, st.curYear, st.curAngle);
                st.dirty = false;
            }
        }
        requestAnimationFrame(tick);
    }
    STAGES.forEach(st => {
        buildStage(st);
        readScroll(st);
        st.curYear = st.targetYear;
        st.curAngle = angleFor(ratio(st.factor === "inc" ? "inc" : "wea", st.curYear));
        render(st, st.curYear, st.curAngle);
    });
    window.addEventListener("scroll", () => STAGES.forEach(readScroll), { passive: true });
    window.addEventListener("resize", () => { STAGES.forEach(st => { readScroll(st); st.dirty = true; }); });
    requestAnimationFrame(tick);

    /* ---- Waffel: 100 Vermögensfranken, 50 geerbt ---- */
    (function () {
        const w = document.getElementById("waffle");
        w.innerHTML = Array.from({ length: 100 }, (_, i) => `<i class="${i < 50 ? "gift" : ""}"></i>`).join("");
    })();

    /* ---- Rendite-Rechner ---- */
    (function () {
        const rate = document.getElementById("rate");
        const W = { b50: 53010, t10: 4476598, t1: 22439915 }, I = { b50: 41411 };
        function upd() {
            const r = +rate.value;
            const txt = String(r).replace(".", ",") + " %";
            document.getElementById("rateOut").textContent = txt;
            document.getElementById("rateTxt").textContent = txt;
            for (const k of ["b50", "t10", "t1"]) document.getElementById("y-" + k).textContent = grp(W[k] * r / 100);
            const mult = W.t1 * r / 100 / I.b50;
            document.getElementById("rateMult").textContent = (mult >= 10 ? Math.round(mult) : mult.toFixed(1).replace(".", ",")) + "-mal";
        }
        rate.addEventListener("input", upd);
        upd();
    })();
})();