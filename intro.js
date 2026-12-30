/* Einstieg des Swiss Wealth Report, vollständig vom Scrollen gesteuert:
   1. Die Schere ist zu und öffnet sich.
   2. Offen fährt sie der Linie entlang nach links, Noten und Münzen kommen nach.
   3. Der Titel scrollt weg, die Schere dreht sich um 180° und landet in der ersten Grafik.
      Dort übernimmt die Schere aus script.js (window.introTarget). */
{
  const root = document.documentElement;
  const intro = document.getElementById("intro");
  const introStage = intro.querySelector(".intro-stage");
  const title = intro.querySelector(".intro-title");
  const strip = intro.querySelector(".intro-strip");
  const cut = document.getElementById("introCut");
  const money = document.getElementById("introMoney");
  const coin = document.getElementById("introCoin");
  const box = document.getElementById("introBox");
  const flyer = document.getElementById("flyer");
  const body = flyer.querySelector("g");
  const [bladeT1, bladeB50, bladeT10] = body.children;
  const partHead = document.querySelector(".titlewrap");
  const scrolly = document.getElementById("scrollyA");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---- Einstellungen ---- */
  const OPEN_UNTIL = 0.22;  // bis zu diesem Anteil der Strecke öffnet sich die Schere
  const MOVE_FROM = 0.15;   // ab hier fährt sie los
  const COIN_TURN = -180;   // Drehung der Münze im O, in Grad
  const BOX_TRAVEL = 535;   // Weg des Textkastens von oben, in Entwurfseinheiten
  const COIN_SIZE = 64;

  /* ---- Schere ----
     Winkel der Klingen in Grad, bezogen auf eine Schere, die nach rechts zeigt */
  const PIN = { x: 107.6, y: 176.6 };                    // Drehpunkt in den SVG-Pfaden
  const DRAWN = { t1: -37.26, t10: -3.2, b50: 28.07 };   // so sind die Pfade gezeichnet
  const OPEN = DRAWN;
  const CLOSED = { t1: -2.8, t10: -3.2, b50: -3.7 };
  const SCALE = 1.24;                                    // Grösse im Einstieg, mal --k
  const CUT_PIN = { x: 164, y: 104.5 };                  // Drehpunkt im Streifen, in Entwurfseinheiten

  /* Endpositionen in Entwurfseinheiten: Bild, Mitte x, Mitte y, Drehung.
     Reihenfolge = Ebenen, das Letzte liegt zuoberst. y zählt ab Oberkante des Streifens. */
  const ITEMS = [
    ["note-7", 329, 139, 38],
    ["muenze-5fr", 420, 150, 0],
    ["note-10", 487, 108, -12],
    ["note-12", 540, 144, 6],
    ["note-13", 787, 114, -62],
    ["muenze-helvetia", 799, 246, 0],
    ["note-11", 925, 194, 6],
    ["muenze-2fr", 898, 118, 0],
    ["note-16", 1084, 120, 4],
    ["muenze-5fr", 1200, 168, 0],
    ["note-12", 1254, 164, 192],
    ["note-6", 1442, 104, 30],
    ["note-17", 1600, 206, 8],
    ["note-2", 1490, 142, 74],
    ["note-1", 1706, 154, 200],
    ["muenze-1fr", 1843, 178, 0],
    ["note-7", 1852, 130, 180]
  ];
  const REPEAT = 1610;      // auf sehr breiten Fenstern wiederholt sich die Reihe

  const clamp = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const mixPose = (a, b, t) => ({ t1: mix(a.t1, b.t1, t), t10: mix(a.t10, b.t10, t), b50: mix(a.b50, b.b50, t) });
  const ease = t => (1 - Math.cos(Math.PI * t)) / 2;

  /* ---- Bilder anlegen ---- */
  const pieces = [];
  function add([name, x, y, rot], shift) {
    const img = new Image();
    const isCoin = name.startsWith("muenze");
    const o = { img, x: x + shift, y, rot, w: isCoin ? COIN_SIZE : 0, h: isCoin ? COIN_SIZE : 0 };
    img.alt = "";
    img.onload = () => {
      // Alle Noten sind im gleichen Massstab exportiert, 0.45 trifft die Grösse im Entwurf
      if (!isCoin) { o.w = img.naturalWidth * 0.45; o.h = img.naturalHeight * 0.45; }
      layout();
    };
    img.src = `assets/${name}.webp`;
    money.append(img);
    pieces.push(o);
  }
  ITEMS.forEach(i => add(i, 0));

  /* ---- Masse ---- */
  let k = 1, u = 1, run = 0, copies = 0;
  function layout() {
    k = strip.offsetHeight / 290;
    u = coin.offsetWidth / 148;
    const width = strip.clientWidth / k;           // Fensterbreite in Entwurfseinheiten
    while (width > 1918 + copies * REPEAT) {
      copies++;
      ITEMS.slice(1).forEach(i => add(i, copies * REPEAT));
    }
    run = width - 370;                             // Weg der Schere
    for (const o of pieces) {
      o.img.style.width = o.w * k + "px";
      o.img.style.height = o.h * k + "px";
    }
    render();
  }

  function drawScissors(x, y, scale, rot, pose) {
    body.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${scale.toFixed(4)}) translate(${-PIN.x} ${-PIN.y})`);
    for (const [el, key] of [[bladeT1, "t1"], [bladeT10, "t10"], [bladeB50, "b50"]])
      el.setAttribute("transform", `rotate(${(pose[key] - DRAWN[key]).toFixed(2)} ${PIN.x} ${PIN.y})`);
  }

  /* ---- Zeichnen ---- */
  function render() {
    const still = reduce.matches;
    const track = intro.offsetHeight - introStage.offsetHeight;
    const top = intro.getBoundingClientRect().top;

    /* Teil 1 und 2: öffnen, dann fahren */
    const p = still || track < 1 ? 1 : clamp(-top / track);
    const open = ease(clamp(p / OPEN_UNTIL));
    const move = clamp((p - MOVE_FROM) / (1 - MOVE_FROM));
    const rest = 1 - move;

    const cutX = 12 + run * rest;
    cut.style.transform = `translate3d(${cutX * k}px,0,0)`;
    for (const o of pieces) {
      // Je weiter hinten ein Stück liegt, desto weiter holt es aus: Die Reihe schiebt sich zusammen.
      const x = o.x + run * rest * (0.74 + 0.00105 * o.x);
      o.img.style.transform = `translate3d(${(x - o.w / 2) * k}px,${(o.y - o.h / 2) * k}px,0) rotate(${o.rot}deg)`;
    }
    money.style.opacity = move;
    coin.style.transform = `rotate(${COIN_TURN * move}deg)`;
    box.style.opacity = move;
    box.style.transform = `translate3d(0,${-BOX_TRAVEL * u * rest}px,0)`;

    /* Teil 3: drehen und landen. q läuft, bis die erste Grafik oben einrastet. */
    const target = still ? null : window.introTarget;
    const past = Math.max(0, -top - track);
    const flight = scrolly.getBoundingClientRect().top - top - track;
    const q = still ? 0 : clamp(past / flight);
    const landed = target && q >= 1;

    title.style.opacity = 1 - q;
    const fade = still ? 1 : clamp((q - 0.1) / 0.75);
    partHead.style.opacity = scrolly.style.opacity = fade;
    root.classList.toggle("is-flying", !!target && !landed);
    flyer.style.visibility = landed ? "hidden" : "visible";
    if (landed) return;

    const stripTop = strip.offsetTop;
    const from = { x: (cutX + CUT_PIN.x) * k, y: stripTop + CUT_PIN.y * k, s: SCALE * k };
    const pose = mixPose(CLOSED, OPEN, open);
    if (!target) {                                  // ohne Grafik bleibt die Schere im Streifen
      drawScissors(from.x, from.y + introStage.getBoundingClientRect().top, from.s, 180, pose);
      return;
    }
    const r = target.svg.getBoundingClientRect(), st = target.stage.getBoundingClientRect();
    const s = r.width / 240;                        // viewBox der Schere in script.js: 30 62 240 232
    const to = { x: r.left + (PIN.x - 30) * s, y: r.top - st.top + (PIN.y - 62) * s, s };
    const t = ease(q);
    drawScissors(mix(from.x, to.x, t), mix(from.y, to.y, t), mix(from.s, to.s, t), 180 * (1 - t), mixPose(pose, target.pose(), t));
  }

  let queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }
  addEventListener("scroll", queue, { passive: true });
  addEventListener("introtarget", queue);
  addEventListener("resize", queue);
  new ResizeObserver(layout).observe(strip);
  reduce.addEventListener("change", layout);
  layout();
}
