// Datenquelle: die beiden WID-Dateien im Ordner DATA. Das ä kann je nach System
// unterschiedlich gespeichert sein (macOS / Linux), darum beide Schreibweisen.
const SOURCES = {
    inc: { files: ["Lohndaten.json"], b50: "aptinc_p0p50_992_j", t10: "aptinc_p90p100_992_j", t1: "aptinc_p99p100_992_j" },
    wea: { files: ["Verm\u00f6gensdaten.json", "Vermo\u0308gensdaten.json"], b50: "ahweal_p0p50_992_j", t10: "ahweal_p90p100_992_j", t1: "ahweal_p99p100_992_j" }
};
async function loadJson(files) {
    let status = "";
    for (const f of files) {
        const res = await fetch("DATA/" + encodeURIComponent(f));
        if (res.ok) return res.json();
        status = res.status;
    }
    throw new Error("HTTP " + status + " bei DATA/" + files[0]);
}
async function loadData() {
    const out = {};
    await Promise.all(Object.entries(SOURCES).map(async ([k, src]) => {
        const raw = await loadJson(src.files);
        out[k] = {};
        for (const g of ["b50", "t10", "t1"]) {
            // Zeilen ohne echten Wert sind Lücken in der Reihe und werden übersprungen
            out[k][g] = raw[src[g]][0].CH.values
                .filter(r => r.v !== null && Number(r.v) > 0)
                .map(r => [Number(r.y), Math.round(Number(r.v))])
                .sort((a, b) => a[0] - b[0]);
            if (out[k][g].length < 5) throw new Error("Zu wenige Daten für " + src[g]);
        }
    }));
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
        console.error("Daten konnten nicht geladen werden:", e);
        showStatus("<b>Daten konnten nicht geladen werden.</b><br>Die Dateien im Ordner DATA fehlen oder sind ungültig.<br><small>" + String(e.message || e) + "</small>");
        return;
    }
    const G = [
        { k: "b50", name: "Untere Hälfte" },
        { k: "t10", name: "Top 10%" },
        { k: "t1",  name: "Top 1%" }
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
        if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(".", ",") + " Mio.";
        return grp(v);
    }
    function fmtTick(v) {
        if (v >= 1e6) return String(v / 1e6).replace(".", ",") + " Mio.";
        if (v >= 1e3) return grp(v / 1e3) + "k";
        return String(v);
    }

    /* ---- Datenreihen ---- */
    const moneySeries = key => G.map(g => ({ cls: g.k, label: g.name, dash: false, data: D[key][g.k], f: fmt }));
    // scale: "lin" oder "log", für Achse und Linien.
    // indexMax: Index, bei dem die Schere ganz offen steht (4000 = 40× so viel wie die untere Hälfte).
    const STAGES = [
        {
            id: "A", y0: 1933, y1: 2024, ticks: [1940, 1960, 1980, 2000, 2020], factor: "inc", scale: "lin", alt: false,
            verb: "verdiente", indexMax: 4000,
            title: "Einkommen", sub: "vor Steuern, pro Kopf, Fr., teuerungsbereinigt", series: moneySeries("inc"), lin: 1200000, step: 300000, logMin: 2000, logMax: 3000000
        },
        {
            id: "B", y0: 1980, y1: 2024, ticks: [1980, 1990, 2000, 2010, 2020], factor: "wea", scale: "lin", alt: true,
            verb: "besass", indexMax: 45000,
            title: "Vermögen", sub: "netto, pro Kopf, Fr.", series: moneySeries("wea"), lin: 25000000, step: 5000000, logMin: 20000, logMax: 30000000
        }
    ];

    /* ---- Stage aufbauen ---- */
    function buildStage(st) {
        st.el = document.getElementById("stage" + st.id);
        st.root = document.getElementById("scrolly" + st.id);
        st.steps = [...st.root.querySelectorAll(".step")];
        st.el.innerHTML = `
    <div class="year">${st.y0}</div>
    <div class="chart-head">
      <h2>${st.title}<small>${st.sub}</small></h2>
      <div class="legend">${st.series.map(s => `<span><i class="sw ${s.cls}"></i>${s.label} <em class="lv">–</em></span>`).join("")}</div>
    </div>
    <svg class="fig" role="img" aria-label="Liniendiagramm ${st.title}. Links davon eine Schere mit drei Klingen, die zeigen, wie viel mal mehr das Top 1% und das Top 10% haben als die untere Hälfte.">
      <g class="plot"></g>
      <g class="threads"></g>
      <g class="blades"><use class="bl-t1" href="#scGold"/><use class="bl-b50" href="#scPurple"/><use class="bl-t10" href="#scRed"/></g>
      <g class="tips">
        <text class="tiplabel lblTop" text-anchor="end"><tspan style="fill:var(--t1)">●</tspan> Top 1%</text>
        <text class="tiplabel lblBot" text-anchor="end"><tspan style="fill:var(--b50)">●</tspan> Untere Hälfte</text>
      </g>
    </svg>
    <div class="below">
      <p class="facts">
        <span>Das <em class="k-t1">Top 1%</em> ${st.verb} <b class="xT1">–</b></span>
        <span>so viel wie die <em class="k-b50">untere Hälfte</em>,</span>
        <span>das <em class="k-t10">Top 10%</em> <b class="xT10 k-t10">–</b> so viel.</span>
      </p>
      ${st.alt ? `<div class="factor-alt"><p>Top 1% zu unterer Hälfte</p><div><span>Vermögen</span><span class="fWea">–</span></div><div><span>Einkommen</span><span class="fInc">–</span></div></div>` : ""}
    </div>`;
        const q = c => st.el.querySelector(c);
        st.yearEl = q(".year"); st.xT1 = q(".xT1"); st.xT10 = q(".xT10");
        st.lv = [...st.el.querySelectorAll(".lv")];
        st.fig = q(".fig"); st.plotEl = q(".plot"); st.threadEl = q(".threads"); st.bladesEl = q(".blades");
        st.blade = { t1: q(".blades .bl-t1"), t10: q(".blades .bl-t10"), b50: q(".blades .bl-b50") };
        st.lblTop = q(".lblTop"); st.lblBot = q(".lblBot");
        if (st.alt) { st.fWea = q(".fWea"); st.fInc = q(".fInc"); }
        st.targetYear = st.y0; st.curYear = st.y0; st.dirty = true;
    }
    /* ---- Index: untere Hälfte = feste Basis 100 ---- */
    function indexAt(type, yr) {
        const base = valAt(D[type].b50, yr);
        return { b50: 100, t10: valAt(D[type].t10, yr) / base * 100, t1: valAt(D[type].t1, yr) / base * 100 };
    }
    // Mal-Zahl = Index / 100, unter 10 mit einer Kommastelle
    const times = index => {
        const x = index / 100;
        return (x < 9.95 ? x.toFixed(1).replace(".", ",") : Math.round(x)) + "×";
    };

    /* ---- Geometrie: Schere und Graph teilen sich ein SVG ---- */
    // Drehpunkt der Schere sowie Winkel und Länge der Klingen, wie in den SVG-Pfaden gezeichnet
    const PX = 107.6, PY = 176.6;
    const BLADE = { t1: { a: -37.26, len: 120 }, t10: { a: -3.2, len: 124.2 }, b50: { a: 28.07, len: 120.1 } };
    const REACH = 1.7;    // Platz für Klinge und Griff, in Klingenlängen
    const SPAN = 1.72;    // Höhe des Graphen in Klingenlängen
    const OPENING = 0.75; // Abstand der Spitzen bei ganz offener Schere, als Anteil der Graphenhöhe
    function measure(st) {
        const W = st.el.clientWidth, small = window.innerWidth <= 900;
        const cs = getComputedStyle(st.el);
        const others = [...st.el.children].filter(e => e !== st.fig);
        // Zeilen über und unter dem Graphen
        const head = Math.max(others[0].offsetHeight, others[1].offsetHeight), foot = Math.max(...others.slice(2).map(e => e.offsetHeight));
        const m = { t: 14, b: 40, r: small ? 60 : 56 };
        const free = st.el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - head - foot - 2 * parseFloat(cs.rowGap) - m.t - m.b;
        const x0 = Math.round(W * (small ? 0.5 : 0.48));            // hier steht die y-Achse
        const h = Math.max(90, Math.min(free, (x0 - 30) / REACH * SPAN));
        const len = h / SPAN;
        st.geo = { small, W, H: h + m.t + m.b, m, h, x0, x1: W - m.r, len, px: x0 - Math.max(26, x0 * 0.08) - len };
        st.fig.setAttribute("viewBox", `0 0 ${W} ${st.geo.H}`);
        st.fig.style.height = st.geo.H + "px";
    }
    const logTicks = (min, max) => { const t = []; for (let e = 3; e <= 8; e++) for (const m of [1, 3]) { const v = m * 10 ** e; if (v >= min && v <= max) t.push(v); } return t; };
    function yOf(st, v) {
        const { m, h } = st.geo;
        if (st.scale === "lin") return m.t + h - v / st.lin * h;
        const a = Math.log10(st.logMin), b = Math.log10(st.logMax);
        return m.t + h - (Math.log10(Math.max(v, st.logMin)) - a) / (b - a) * h;
    }

    /* ---- Schere: Stellung nach Index ----
       Die violette Klinge (untere Hälfte, Index 100) und der Drehpunkt bleiben immer am gleichen Platz.
       Die Spitzen der anderen Klingen steigen im Verhältnis zu ihrem Index. */
    const sin = a => Math.sin(a * Math.PI / 180), cos = a => Math.cos(a * Math.PI / 180);
    function drawScissors(st, index) {
        const { px, len, m, h } = st.geo, s = len / 120;
        const floor = m.t + h, range = OPENING * h;
        const py = floor - range / 2;
        const y = {};
        for (const k in index) y[k] = floor - (index[k] - 100) / (st.indexMax - 100) * range;
        st.pin = { x: px, y: py, s };
        st.pose = {};
        st.bladesEl.setAttribute("transform", `translate(${px.toFixed(2)} ${py.toFixed(2)}) scale(${s.toFixed(4)}) translate(${-PX} ${-PY})`);
        const tips = {};
        for (const k of ["t1", "t10", "b50"]) {
            const L = BLADE[k].len * s;
            const a = Math.asin(Math.max(-0.98, Math.min(0.98, (y[k] - py) / L))) * 180 / Math.PI;
            st.pose[k] = a;
            st.blade[k].setAttribute("transform", `rotate(${(a - BLADE[k].a).toFixed(2)} ${PX} ${PY})`);
            tips[k] = [px + L * cos(a), py + L * sin(a)];
        }
        st.lblTop.setAttribute("x", (tips.t1[0] - 12).toFixed(1)); st.lblTop.setAttribute("y", (tips.t1[1] - 14).toFixed(1));
        st.lblBot.setAttribute("x", (tips.b50[0] + 6).toFixed(1)); st.lblBot.setAttribute("y", (tips.b50[1] + 25).toFixed(1));
        return tips;
    }
    // Faden von der Klingenspitze zum Frankenwert an der Achse, mit einer kleinen Schlaufe
    function thread([x, y], xEnd, yEnd, at, dir) {
        const d = xEnd - x, r = Math.min(5, d * 0.07), wave = Math.min(5, d * 0.05), n = 60;
        let p = "";
        for (let i = 0; i <= n; i++) {
            const t = i / n, f = Math.min(1, Math.max(0, (t - at + 0.13) / 0.26)) * 2 * Math.PI;
            const X = x + d * t + r * Math.sin(f) * 1.6, Y = y + (yEnd - y) * t * t * (3 - 2 * t) + dir * (wave * Math.sin(2 * Math.PI * t) - r * (1 - Math.cos(f)));
            p += (i ? "L" : "M") + X.toFixed(1) + " " + Y.toFixed(1);
        }
        return p;
    }

    /* ---- Graph ---- */
    function render(st, yr) {
        const { small, m, h, x0, x1 } = st.geo, base = m.t + h;
        const x = y => x0 + (y - st.y0) / (st.y1 - st.y0) * (x1 - x0);
        const ticks = st.scale === "lin" ? Array.from({ length: st.lin / st.step + 1 }, (_, i) => st.step * i) : logTicks(st.logMin, st.logMax);
        let s = `<g class="ax">`;
        for (const t of ticks) {
            const ty = yOf(st, t).toFixed(1);
            s += `<line x1="${x0}" x2="${x1}" y1="${ty}" y2="${ty}"/><text x="${x1 + 8}" y="${ty}" dy="0.32em">${fmtTick(t)}</text>`;
        }
        for (const d of st.ticks.filter((_, i) => !small || i % 2 === 0)) s += `<text x="${x(d).toFixed(1)}" y="${base + 18}" text-anchor="${d === st.y0 ? "start" : "middle"}">${d}</text>`;
        s += `<path class="base" d="M${x0} ${m.t}V${base}H${x1}"/></g><line class="cursor" x1="${x(yr).toFixed(1)}" x2="${x(yr).toFixed(1)}" y1="${m.t}" y2="${base}"/>`;
        const y = {};
        let lines = "", dots = "", guides = "";
        st.series.forEach((se, i) => {
            const end = valAt(se.data, yr);
            st.lv[i].textContent = se.f(end);
            const Y = y[se.cls] = yOf(st, end);
            const pts = se.data.filter(q => q[0] <= yr && q[0] >= st.y0);
            if (!pts.length || pts[pts.length - 1][0] < yr) pts.push([yr, end]);
            const d = pts.map((q, j) => (j ? "L" : "M") + x(q[0]).toFixed(1) + " " + yOf(st, q[1]).toFixed(1)).join("");
            guides += `<line class="guide ${se.cls}" x1="${x0}" x2="${x(yr).toFixed(1)}" y1="${Y.toFixed(1)}" y2="${Y.toFixed(1)}"/>`;
            lines += `<path class="ln ${se.cls}" d="${d}"/>`;
            dots += `<circle class="dot ${se.cls}" cx="${x0}" cy="${Y.toFixed(1)}" r="4"/><circle class="dot ${se.cls}" cx="${x(yr).toFixed(1)}" cy="${Y.toFixed(1)}" r="4"/>`;
        });
        st.plotEl.innerHTML = s + guides + lines + dots;

        const index = indexAt(st.factor, yr);
        const tips = drawScissors(st, index);
        st.threadEl.innerHTML = [["t1", 0.62, 1], ["t10", 0.4, 1], ["b50", 0.55, -1]]
            .map(([k, at, dir]) => `<path class="thread ${k}" d="${thread(tips[k], x0 - 5, y[k], at, dir)}"/>`).join("");

        st.yearEl.textContent = Math.round(yr);
        st.xT1.textContent = times(index.t1);
        st.xT10.textContent = times(index.t10);
        if (st.alt) {
            st.fWea.textContent = times(index.t1);
            st.fInc.textContent = times(indexAt("inc", yr).t1);
        }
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
            if (st.dirty || Math.abs(st.targetYear - st.curYear) > 0.005) {
                if (reduce) st.curYear = st.targetYear;
                else { st.curYear += (st.targetYear - st.curYear) * 0.14; if (Math.abs(st.targetYear - st.curYear) < 0.005) st.curYear = st.targetYear; }
                render(st, st.curYear);
                st.dirty = false;
            }
        }
        requestAnimationFrame(tick);
    }
    STAGES.forEach(st => {
        buildStage(st);
        readScroll(st);
        st.curYear = st.targetYear;
        measure(st);
        render(st, st.curYear);
    });
    // Ziel für die Schere aus dem Einstieg (intro.js)
    window.introTarget = { fig: STAGES[0].fig, stage: STAGES[0].el, pin: () => STAGES[0].pin, pose: () => STAGES[0].pose };
    window.dispatchEvent(new Event("introtarget"));
    window.addEventListener("scroll", () => STAGES.forEach(readScroll), { passive: true });
    const relayout = () => STAGES.forEach(st => { measure(st); readScroll(st); render(st, st.curYear); });
    window.addEventListener("resize", relayout);
    if (document.fonts) document.fonts.ready.then(relayout);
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
            const txt = String(r).replace(".", ",") + "%";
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