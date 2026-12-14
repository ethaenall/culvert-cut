import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowDown, Hammer, Pause, Play, RotateCcw } from "lucide-react";

/* A scroll-driven side view of one creek, travelled upstream (to the right).
   World units: x along the creek, y downward. The scene is an illustration,
   not a hydraulic or biological model. */

const WORLD = 6400;
const OUTLET = 2800; // downstream mouth of the pipe
const INLET = 3200;
const ROAD_X = 3000;
const BRIDGE = 1820; // far enough downstream that its approach stays off the culvert frame
const POOL = 2660; // where the salmon waits below the outlet
const HOME = 5200; // spawning gravel
const REDDS = [4720, 4960, 5180, 5420, 5650];
const NEAR = [INLET + 230, INLET + 470]; // nests just above the road

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (k: number, a = 0, b = 1) => Math.max(a, Math.min(b, k));
const smooth = (k: number) => k * k * (3 - 2 * k);
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeIn = (k: number) => k * k * k;
// Overshoots a touch, then settles: a deck set down on its bearings.
const bounce = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
function hash(i: number) {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// Water surface: the lower creek, the step at the road, the upper creek.
const surfA = (x: number) => 560 - x * 0.016;
const surfB = (x: number) => 452 - (x - INLET) * 0.01;
const LIP = surfA(OUTLET) - 72; // invert of the perched outlet
function surface(x: number, open: number) {
  const perched = x < OUTLET ? surfA(x) : x > INLET ? surfB(x) : NaN;
  const k = smooth(clamp((x - 2300) / 1500));
  const natural = lerp(surfA(x), surfB(Math.max(x, INLET)), k);
  if (Number.isNaN(perched)) return natural;
  return lerp(perched, natural, open);
}
function bed(x: number, open: number) {
  const s = surface(x, open);
  const pool = Math.exp(-(((x - (OUTLET - 110)) / 160) ** 2)) * 110 * (1 - open);
  const riffle = 210 + Math.sin(x * 0.004) * 18 + Math.sin(x * 0.013) * 7;
  return s + riffle + pool;
}

/* ---------- painters ---------- */
function fir(c: CanvasRenderingContext2D, x: number, base: number, h: number) {
  const tiers = 7;
  const tree = new Path2D();
  for (let b = 0; b < tiers; b++) {
    const top = base - h + (b * h) / (tiers + 0.6);
    const w = h * (0.09 + b * 0.035);
    tree.moveTo(x, top);
    tree.lineTo(x - w, top + h * 0.26);
    tree.lineTo(x - w * 0.35, top + h * 0.22);
    tree.lineTo(x + w * 0.35, top + h * 0.22);
    tree.lineTo(x + w, top + h * 0.26);
    tree.closePath();
  }
  tree.rect(x - h * 0.012, base - h * 0.2, h * 0.024, h * 0.22);
  c.fill(tree);
  // Sun-side rim
  c.save();
  c.clip(tree);
  const fill = c.fillStyle;
  c.fillStyle = "rgba(255,226,170,0.09)";
  c.fillRect(x, base - h - 2, h * 0.4, h + 4);
  c.fillStyle = fill;
  c.restore();
}

type Strip = { img: HTMLCanvasElement; f: number; top: number; h: number; w: number };

function strip(
  f: number,
  top: number,
  h: number,
  view: number,
  s: number,
  paint: (c: CanvasRenderingContext2D, w: number) => void,
  blur = 0,
): Strip {
  const w = view + (WORLD - view) * f + 200;
  const img = document.createElement("canvas");
  img.width = Math.ceil(w * s);
  img.height = Math.ceil(h * s);
  const c = img.getContext("2d")!;
  c.scale(s, s);
  c.translate(0, -top);
  if (blur) c.filter = `blur(${blur * s}px)`;
  paint(c, w);
  return { img, f, top, h, w };
}

function ridge(c: CanvasRenderingContext2D, w: number, base: number, amp: number, seed: number, color: string, trees: number, treeH: number) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 1400);
  const y = (x: number) => base - amp * (0.55 + 0.45 * Math.sin(x * 0.0021 + seed)) - amp * 0.4 * Math.sin(x * 0.0067 + seed * 2);
  for (let x = 0; x <= w; x += 10) c.lineTo(x, y(x));
  c.lineTo(w, 1400);
  c.fill();
  for (let i = 0; i < (w / 1000) * trees; i++) {
    const x = hash(i + seed * 99) * w;
    fir(c, x, y(x) + 8, treeH * (0.6 + hash(i * 3 + seed) * 0.7));
  }
}

function sockeye(c: CanvasRenderingContext2D, x: number, y: number, L: number, t: number, angle: number, dim = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const N = 18;
  const top: [number, number][] = [],
    bot: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const xx = L * 0.5 - u * L;
    const wave = Math.sin(t * 9 - u * 4.2) * L * 0.05 * u * u;
    const th = L * 0.12 * (u < 0.28 ? Math.sqrt(u / 0.28) : 1 - ((u - 0.28) / 0.72) * 0.78) + 0.5;
    const hump = u > 0.15 && u < 0.6 ? Math.sin(((u - 0.15) / 0.45) * Math.PI) * L * 0.035 : 0;
    top.push([xx, wave - th - hump]);
    bot.push([xx, wave + th * 0.92]);
  }
  const tailWave = Math.sin(t * 9 - 4.2) * L * 0.05;
  const tx = -L * 0.5;
  const body = new Path2D();
  body.moveTo(top[0][0] + L * 0.02, top[0][1] + L * 0.04);
  top.forEach(([a, b]) => body.lineTo(a, b));
  body.lineTo(tx - L * 0.2, tailWave - L * 0.14 + Math.sin(t * 9) * L * 0.03);
  body.lineTo(tx - L * 0.13, tailWave);
  body.lineTo(tx - L * 0.2, tailWave + L * 0.14 + Math.sin(t * 9) * L * 0.03);
  for (let i = N; i >= 0; i--) body.lineTo(bot[i][0], bot[i][1]);
  body.closePath();
  const g = c.createLinearGradient(0, -L * 0.16, 0, L * 0.12);
  g.addColorStop(0, `rgba(122,26,18,${dim})`);
  g.addColorStop(0.45, `rgba(214,62,40,${dim})`);
  g.addColorStop(1, `rgba(240,140,96,${dim})`);
  // Fins
  c.fillStyle = `rgba(150,40,26,${dim})`;
  c.beginPath();
  const d = top[7];
  c.moveTo(d[0] + L * 0.06, d[1] + 2);
  c.quadraticCurveTo(d[0], d[1] - L * 0.13, d[0] - L * 0.1, d[1] + 2);
  c.fill();
  c.beginPath();
  const p = bot[5];
  c.moveTo(p[0], p[1] - 2);
  c.quadraticCurveTo(p[0] - L * 0.04, p[1] + L * 0.1, p[0] - L * 0.12, p[1]);
  c.fill();
  c.fillStyle = g;
  c.fill(body);
  c.save();
  c.clip(body);
  c.fillStyle = `rgba(70,92,46,${dim})`;
  c.beginPath();
  c.ellipse(L * 0.42, -L * 0.02, L * 0.16, L * 0.2, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = `rgba(255,220,190,${0.35 * dim})`;
  c.beginPath();
  c.ellipse(0, L * 0.09, L * 0.4, L * 0.04, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
  c.fillStyle = `rgba(16,24,20,${dim})`;
  c.beginPath();
  c.arc(L * 0.4, -L * 0.035, L * 0.018 + 0.6, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

type Scene = {
  strips: Strip[];
  fore: Strip;
  s: number;
  view: number;
  vh: number;
  anchor: number;
  anchor0: number;
};

function build(cw: number, ch: number, dpr: number): Scene {
  // Keep the creek legible on phones: never less than 900 world units across.
  const s = Math.min(ch / 1000, cw / 600);
  const view = cw / s;
  const vh = ch / s;
  const anchor = ch < cw ? 0.6 : 0.64; // screen height of the water surface
  const q = Math.min(dpr, 1.5) * s;
  const wide = cw / Math.min(s, cw / 1000); // widest view, once phones zoom out
  const strips = [
    strip(0.06, 100, 480, wide, q, (c, w) => {
      ridge(c, w, 470, 120, 1, "#a7bba9", 0, 0);
    }),
    strip(0.14, 160, 440, wide, q, (c, w) => {
      ridge(c, w, 530, 80, 3, "#86a395", 50, 70);
    }),
    strip(0.28, 200, 460, wide, q, (c, w) => {
      ridge(c, w, 570, 50, 5, "#5b8577", 70, 120);
    }),
    strip(0.55, 200, 480, wide, q, (c, w) => {
      c.fillStyle = "#2e5249";
      for (let i = 0; i < (w / 1000) * 26; i++) {
        const x = hash(i + 7) * w;
        if (x > view * 0.24 && x < view * 0.76) continue; // a clearing behind the title
        fir(c, x, 610 + hash(i) * 20, 130 + hash(i * 5) * 150);
      }
      c.fillRect(0, 600, w, 80);
    }),
    strip(0.8, 0, 700, wide, q, (c, w) => {
      c.fillStyle = "#17342e";
      for (let i = 0; i < (w / 1000) * 6; i++) {
        const x = hash(i + 51) * w;
        if (x > view * 0.12 && x < view * 0.88) continue;
        fir(c, x, 660, 380 + hash(i * 9) * 240);
      }
    }),
  ];
  const fore = strip(
    1.35,
    560,
    560,
    wide,
    q,
    (c, w) => {
      c.fillStyle = "#06120f";
      for (let i = 0; i < (w / 1000) * 5; i++) {
        const x = hash(i + 201) * w;
        const r = 60 + hash(i * 7) * 120;
        c.beginPath();
        c.ellipse(x, 1120 - r * 0.2, r * 1.6, r, 0, 0, Math.PI * 2);
        c.fill();
      }
    },
    5,
  );
  return { strips, fore, s, view, vh, anchor, anchor0: anchor };
}

function paintSky(c: CanvasRenderingContext2D, sc: Scene, cw: number, ch: number, warm: number) {
  const g = c.createLinearGradient(0, 0, 0, ch * sc.anchor);
  g.addColorStop(0, lerpColor("#6f8f88", "#c99f6a", warm));
  g.addColorStop(0.55, lerpColor("#d9c79f", "#f3cf93", warm));
  g.addColorStop(1, lerpColor("#efd9ab", "#ffe2a8", warm));
  c.fillStyle = g;
  c.fillRect(0, 0, cw, ch);
  const sun = c.createRadialGradient(cw * 0.72, ch * 0.2, 4, cw * 0.72, ch * 0.2, ch * 0.5);
  sun.addColorStop(0, "#fff3cfee");
  sun.addColorStop(0.12, "#ffe7b2aa");
  sun.addColorStop(1, "#ffe7b200");
  c.fillStyle = sun;
  c.fillRect(0, 0, cw, ch);
}
function lerpColor(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return "rgb(" + pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(",") + ")";
}


type Drop = { x: number; y: number; u: number; v: number; age: number; life: number };


export function River({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [home, setHome] = useState(false);
  const openRef = useRef(false);
  openRef.current = open;
  // Keyboard path: the scroll cue carries focus to the culvert, and focus follows the swap.
  const [kb, setKb] = useState(false);
  const pendingFocus = useRef(false);
  const cta = useRef<HTMLButtonElement>(null);
  const undo = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!arrived || !pendingFocus.current) return;
    pendingFocus.current = false;
    const id = setTimeout(() => cta.current?.focus({ preventScroll: true }), 350);
    return () => clearTimeout(id);
  }, [arrived]);
  useEffect(() => {
    if (kb && open) undo.current?.focus({ preventScroll: true });
  }, [kb, open]);
  function toCulvert(e: React.MouseEvent) {
    e.preventDefault();
    goCulvert();
    pendingFocus.current = true;
  }
  function goCulvert() {
    const s = section.current!;
    const top = s.getBoundingClientRect().top + scrollY;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollTo({ top: top + 0.3 * (s.offsetHeight - innerHeight), behavior: still ? "instant" : "smooth" });
  }

  useEffect(() => {
    const el = canvas.current!,
      sec = section.current!,
      root = hud.current!,
      ctx = el.getContext("2d")!;
    const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
    const ui = {
      brand: q(".title-card"),
      cue: q(".scroll-cue"),
      culvert: q("[data-tag=culvert]"),
      spot: q(".pipe-spot"),
    };
    const fixEl = q(".fix");
    let sc!: Scene;
    // Current scale and view in world units; phones zoom out at the culvert.
    let k = 1,
      vw = 1000,
      vhh = 1000;
    let cw = 0,
      ch = 0,
      dpr = 1,
      frame = 0,
      last = 0,
      t = 0,
      cam = 0,
      camY = 0,
      fishX = 0,
      fishY = 0,
      openK = openRef.current ? 1 : 0,
      leap = -1,
      wait = 0.6,
      running = false,
      arrivedNow = false,
      lastP = 0,
      nudged = 0,
      homeNow = false,
      lastOpen = openRef.current;
    const drops: Drop[] = [];
    const school = [...NEAR, ...REDDS].flatMap((x, i) =>
      [0, 1].map((k) => ({ x: x + (k ? 70 : -40) + hash(i * 7 + k) * 30, d: 34 + k * 26 + hash(i + k) * 14, ph: hash(i * 3 + k) * 10, L: 86 + hash(i * 5 + k) * 22 })),
    );
    function size() {
      const r = el.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      cw = r.width;
      ch = r.height;
      el.width = Math.round(cw * dpr);
      el.height = Math.round(ch * dpr);
      sc = build(cw, ch, dpr);
      setScale(sc.s);
    }
    function setScale(v: number) {
      k = v;
      vw = cw / k;
      vhh = ch / k;
    }
    // Portrait screens (phones and tablets held upright) zoom out at the culvert and drop the horizon,
    // so the whole pipe and the water above it fit, with less empty sky.
    const portrait = () => cw < 700 || cw < ch * 0.9;
    // Upright screens: close enough on the crossing that the creek, not the earth below it, fills the frame.
    const zoomTarget = (p: number) => (portrait() && p > 0.16 ? Math.min(sc.s, cw / 740) : sc.s);
    const anchorTarget = (p: number) => (portrait() ? lerp(0.64, 0.44, smooth(clamp((p - 0.03) / 0.12))) : sc.anchor0);
    function progress() {
      const r = sec.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, r.height - innerHeight));
    }
    const lead = () => vw * (!portrait() ? 0.36 : progress() < 0.16 ? 0.32 : 0.15);
    function camTarget(p: number) {
      const reach = POOL - lead();
      // End over the spawning gravel, wherever the screen is narrow.
      const end = Math.min(WORLD - vw, HOME - vw * 0.45);
      if (p < 0.04) return 0;
      if (p < 0.3) return lerp(0, reach, smooth((p - 0.04) / 0.26));
      // Upstream only opens once the culvert is gone.
      if (!openRef.current || p < 0.4) return reach;
      // Hold on the crossing until the bridge is mostly built, even if the reader scrolled past it.
      return lerp(reach, end, smooth(clamp((p - 0.4) / 0.42)) * smooth(clamp((openK - 0.55) / 0.45)));
    }
    function step(dt: number, p: number) {
      if (!paused) t += dt;
      const goal = openRef.current ? 1 : 0;
      if (goal !== (lastOpen ? 1 : 0)) {
        lastOpen = !!goal;
        // Dust where the fill comes out, or goes back in
        for (let n = 0; n < 60; n++)
          drops.push({ x: OUTLET + hash(n + t) * (INLET - OUTLET), y: surfB(INLET) - 170 + hash(n * 2 + t) * 200, u: (hash(n * 3 + t) - 0.5) * 260, v: -60 - hash(n * 5 + t) * 160, age: 0, life: 0.6 + hash(n) * 0.6 });
      }
      openK += Math.sign(goal - openK) * Math.min(Math.abs(goal - openK), dt / 2.2);
      setScale(k + (zoomTarget(p) - k) * Math.min(1, dt * 3));
      sc.anchor += (anchorTarget(p) - sc.anchor) * Math.min(1, dt * 3);
      cam += (camTarget(p) - cam) * Math.min(1, dt * 6);
      const free = openK > 0.85;
      const want = Math.min(cam + lead(), free ? HOME : POOL);
      const far = want - fishX;
      fishX += far * Math.min(1, dt * (free && far > 500 ? 1.4 : 4));
      const s = surface(fishX, openK),
        b = bed(fishX, openK);
      fishY = s + Math.min(120, (b - s) * 0.5) + Math.sin(t * 1.6) * 6;
      camY += (surface(cam + vw * 0.5, openK) - vhh * sc.anchor - camY) * Math.min(1, dt * 3);
      // At the perched outlet the salmon keeps jumping and falling back.
      const atPool = !free && Math.abs(fishX - POOL) < 30;
      if (atPool && !paused) {
        if (leap >= 0) {
          const was = leap;
          leap += dt / 1.3;
          if (was < 0.6 && leap >= 0.6)
            for (let n = 0; n < 14; n++)
              drops.push({ x: OUTLET - 8, y: LIP + 6, u: -40 - hash(n + t) * 120, v: -60 - hash(n * 3 + t) * 120, age: 0, life: 0.4 + hash(n) * 0.3 });
          if (leap >= 1) {
            for (let n = 0; n < 34; n++)
              drops.push({ x: OUTLET - 90, y: surface(OUTLET - 90, openK), u: (hash(n + t) - 0.5) * 260, v: -110 - hash(n * 3 + t) * 240, age: 0, life: 0.5 + hash(n) * 0.5 });
            leap = -1;
            wait = 1.3 + hash(t) * 1.1;
          }
        } else if ((wait -= dt) <= 0) leap = 0;
      } else leap = -1;
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.age += dt;
        d.x += d.u * dt;
        d.y += d.v * dt;
        d.v += 600 * dt;
        if (d.age > d.life) drops.splice(i, 1);
      }
      const arrive = p > 0.28;
      const atHome = p > 0.76;
      if (atHome !== homeNow) {
        homeNow = atHome;
        setHome(atHome);
      }
      if (arrive !== arrivedNow) {
        arrivedNow = arrive;
        setArrived(arrive);
      }
    }
    const X = (x: number) => (x - cam) * k;
    const Y = (y: number) => (y - camY) * k;

    function crossing(c: CanvasRenderingContext2D, x: number, deck: number, w: number, a: number, piers: boolean) {
      if (a <= 0) return;
      c.globalAlpha = a;
      if (piers) {
        c.fillStyle = "#8f8a76";
        for (const px of [x - w / 2 + 26, x + w / 2 - 50]) c.fillRect(X(px), Y(deck + 20), 24 * k, (bed(px, 1) + 20 - deck) * k);
      }
      c.fillStyle = "#26241f";
      c.fillRect(X(x - w / 2), Y(deck), w * k, 24 * k);
      c.fillStyle = "#3b3830";
      c.fillRect(X(x - w / 2), Y(deck + 24), w * k, 8 * k);
      // Guardrail
      c.fillStyle = "#b7b1a0";
      c.fillRect(X(x - w / 2 + 6), Y(deck - 30), (w - 12) * k, 5 * k);
      for (let gx = x - w / 2 + 8; gx <= x + w / 2 - 8; gx += 28) c.fillRect(X(gx), Y(deck - 30), 4 * k, 30 * k);
      c.globalAlpha = 1;
    }

    // The replacement: one clear span on concrete abutments, nothing in the channel.
    // Built in beats: the fill drops away (0–.35), the abutments rise from the bed (.3–.62),
    // then the deck runs across and settles (.55–.9). The water floods upstream after.
    function span(c: CanvasRenderingContext2D, deck: number, op: number) {
      const rise = easeOut(clamp((op - 0.3) / 0.32));
      if (rise <= 0) return;
      const half = 300;
      const run = easeOut(clamp((op - 0.55) / 0.3));
      const drop = (1 - bounce(clamp((op - 0.55) / 0.35))) * -18;
      c.save();
      c.globalAlpha = clamp(rise * 5);
      // Road fill runs out to each abutment, so the road is continuous across the new span.
      for (const side of [-1, 1]) {
        const ax = ROAD_X + side * half,
          out = ax + side * 330;
        const lift = (1 - rise) * 160;
        const ramp = new Path2D();
        ramp.moveTo(X(ax + side * 40), Y(deck + 6 + lift));
        ramp.lineTo(X(ax + side * 200), Y(deck + 6 + lift));
        ramp.lineTo(X(out), Y(surface(out, 1) + 12));
        ramp.lineTo(X(out), Y(bed(out, 1) + 40));
        ramp.lineTo(X(ax + side * 40), Y(bed(ax, 1) + 40));
        ramp.closePath();
        const g = c.createLinearGradient(0, Y(deck), 0, Y(deck + 300));
        g.addColorStop(0, "#5f6a44");
        g.addColorStop(1, "#33382a");
        c.fillStyle = g;
        c.fill(ramp);
        // Grass along the shoulder, as on the old fill
        c.strokeStyle = "#6f7f4a";
        c.lineWidth = 3 * k;
        c.beginPath();
        c.moveTo(X(ax + side * 200), Y(deck + 8 + lift));
        c.lineTo(X(out), Y(surface(out, 1) + 12));
        c.stroke();
        c.fillStyle = "#2a2925";
        c.fillRect(X(Math.min(ax + side * 40, ax + side * 200)), Y(deck + lift), 160 * k, 8 * k);
      }
      for (const side of [-1, 1]) {
        const ax = ROAD_X + side * half;
        const foot = bed(ax, 1) + 30;
        c.save();
        c.translate(0, (1 - rise) * (foot - deck) * k);
        // Poured concrete: lit at the top, darker where it goes into the bed.
        const conc = c.createLinearGradient(0, Y(deck + 30), 0, Y(foot));
        conc.addColorStop(0, "#c4b99d");
        conc.addColorStop(1, "#8a8068");
        c.fillStyle = conc;
        c.beginPath();
        c.moveTo(X(ax - side * 10), Y(deck + 30));
        c.lineTo(X(ax + side * 70), Y(deck + 30));
        c.lineTo(X(ax + side * 110), Y(foot));
        c.lineTo(X(ax - side * 30), Y(foot));
        c.closePath();
        c.fill();
        c.fillStyle = "#968e7a";
        c.fillRect(X(Math.min(ax - side * 10, ax + side * 70)), Y(deck + 30), 80 * k, 8 * k);
        c.fillStyle = "#e3dcc8";
        c.fillRect(X(Math.min(ax - side * 10, ax + side * 70)), Y(deck + 30), 80 * k, 2 * k);
        // Form-board lines
        c.strokeStyle = "#7d755f33";
        c.lineWidth = Math.max(1, k);
        for (let ly = deck + 60; ly < foot - 10; ly += 34) {
          c.beginPath();
          const f = (ly - deck - 30) / (foot - deck - 30);
          c.moveTo(X(ax - side * (10 + 20 * f)), Y(ly));
          c.lineTo(X(ax + side * (70 + 40 * f)), Y(ly));
          c.stroke();
        }
        c.restore();
      }
      if (run <= 0) {
        c.restore();
        return;
      }
      c.translate(0, drop * k);
      const w = half * 2 * run;
      const x0 = ROAD_X - half;
      c.fillStyle = "#cfc7b1";
      c.fillRect(X(x0), Y(deck + 4), w * k, 34 * k);
      c.fillStyle = "#a59d88";
      c.fillRect(X(x0), Y(deck + 30), w * k, 8 * k);
      c.fillStyle = "#2a2925";
      c.fillRect(X(x0 - 6), Y(deck - 4), (w + 12) * k, 10 * k);
      c.fillStyle = "#cfc7b1";
      c.fillRect(X(x0), Y(deck - 34), w * k, 6 * k);
      for (let gx = x0 + 10; gx <= x0 + w - 10; gx += 34) c.fillRect(X(gx), Y(deck - 34), 4 * k, 30 * k);
      c.restore();
    }

    function berm(c: CanvasRenderingContext2D, op: number) {
      const gone = easeIn(clamp(op / 0.35));
      if (gone >= 0.99) return;
      const road = surfB(INLET) - 170;
      c.save();
      c.globalAlpha = 1 - gone;
      c.translate(0, gone * 220 * k);
      const fill = new Path2D();
      fill.moveTo(X(ROAD_X - 150), Y(road + 20));
      fill.lineTo(X(ROAD_X + 150), Y(road + 20));
      fill.lineTo(X(INLET + 160), Y(bed(INLET + 160, 0) + 30));
      fill.lineTo(X(OUTLET - 40), Y(bed(OUTLET - 40, 0) + 30));
      fill.closePath();
      const g = c.createLinearGradient(0, Y(road), 0, Y(road + 420));
      g.addColorStop(0, "#7b6b4c");
      g.addColorStop(1, "#3e382c");
      c.fillStyle = g;
      c.fill(fill);
      c.save();
      c.clip(fill);
      for (let i = 0; i < 240; i++) {
        c.fillStyle = ["#5d533e", "#8d7d5a", "#3f392d", "#6f6449"][i % 4];
        c.beginPath();
        c.ellipse(X(OUTLET - 160 + hash(i + 9) * 720), Y(road + hash(i + 2) * 440), (3 + hash(i) * 7) * k, (2 + hash(i * 2) * 4) * k, i, 0, Math.PI * 2);
        c.fill();
      }
      // Grass on the shoulders
      c.strokeStyle = "#566b3f";
      c.lineWidth = 2.2 * k;
      for (let i = 0; i < 70; i++) {
        const side = i % 2 ? 1 : -1;
        const u = hash(i + 40);
        const gx = ROAD_X + side * (150 + u * 120);
        const gy = road + 30 + u * 150;
        c.beginPath();
        c.moveTo(X(gx), Y(gy));
        c.lineTo(X(gx + (hash(i) - 0.5) * 10), Y(gy - 12 - hash(i * 3) * 14));
        c.stroke();
      }
      c.restore();
      // The road on top: asphalt, a sign, delineator posts
      c.fillStyle = "#2a2925";
      c.fillRect(X(ROAD_X - 158), Y(road), 316 * k, 22 * k);
      c.fillStyle = "#5a574e";
      c.fillRect(X(ROAD_X - 158), Y(road), 316 * k, 3 * k);
      c.fillStyle = "#f2c94c";
      c.fillRect(X(ROAD_X - 6), Y(road + 1), 12 * k, 2 * k);
      for (const px of [ROAD_X - 146, ROAD_X + 140]) {
        c.fillStyle = "#e8e4d8";
        c.fillRect(X(px), Y(road - 40), 6 * k, 40 * k);
        c.fillStyle = "#f0875a";
        c.fillRect(X(px), Y(road - 36), 6 * k, 8 * k);
      }
      // Corrugated pipe, its outlet hanging above the pool
      const inv = (x: number) => lerp(surface(OUTLET - 1, 0) - 72, surfB(INLET) - 8, (x - OUTLET) / (INLET - OUTLET));
      const D = 74;
      c.fillStyle = "#0f1c1a";
      c.beginPath();
      c.moveTo(X(OUTLET), Y(inv(OUTLET) - D));
      c.lineTo(X(INLET), Y(inv(INLET) - D));
      c.lineTo(X(INLET), Y(inv(INLET) + 6));
      c.lineTo(X(OUTLET), Y(inv(OUTLET) + 6));
      c.fill();
      c.fillStyle = "#4f9a8d";
      c.beginPath();
      c.moveTo(X(OUTLET), Y(inv(OUTLET) - 12));
      c.lineTo(X(INLET), Y(inv(INLET) - 14));
      c.lineTo(X(INLET), Y(inv(INLET)));
      c.lineTo(X(OUTLET), Y(inv(OUTLET)));
      c.fill();
      c.strokeStyle = "#9c9888";
      c.lineWidth = 6 * k;
      for (const off of [-D, 4]) {
        c.beginPath();
        for (let x = OUTLET; x <= INLET; x += 6) {
          const y = Y(inv(x) + off + Math.sin(x * 0.3) * 2);
          x === OUTLET ? c.moveTo(X(x), y) : c.lineTo(X(x), y);
        }
        c.stroke();
      }
      c.strokeStyle = "rgba(190,186,170,0.22)";
      c.lineWidth = 2 * k;
      for (let x = OUTLET + 14; x < INLET; x += 16) {
        c.beginPath();
        c.moveTo(X(x), Y(inv(x) - D + 3));
        c.lineTo(X(x), Y(inv(x) + 2));
        c.stroke();
      }
      for (const x of [OUTLET, INLET]) {
        c.fillStyle = "#0b1513";
        c.strokeStyle = "#bdb6a0";
        c.lineWidth = 5 * k;
        c.beginPath();
        c.ellipse(X(x), Y(inv(x) - D / 2 + 2), 10 * k, (D / 2 + 5) * k, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.restore();
    }

    function draw() {
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const home = smooth(clamp((cam + vw * 0.5 - 3600) / 1400));
      paintSky(c, sc, cw, ch, home * (0.25 + 0.75 * openK));
      for (const st of sc.strips) {
        c.drawImage(st.img, -cam * st.f * k, (st.top - camY * st.f - (1 - st.f) * (500 - vhh * sc.anchor)) * k, st.w * k, st.h * k);
        const mist = c.createLinearGradient(0, Y(440), 0, Y(600));
        mist.addColorStop(0, "#f2e2bb00");
        mist.addColorStop(1, `rgba(236,222,186,${0.2 - st.f * 0.14})`);
        c.fillStyle = mist;
        c.fillRect(0, 0, cw, Y(620));
      }
      const x0 = cam - 60,
        x1 = cam + vw + 60;
      const road = surfB(INLET) - 170;
      // Crossings stand behind the water so their piers read as submerged
      // The old road bridge sits on earth approaches at both banks.
      for (const side of [-1, 1]) {
        const ax = BRIDGE + side * 115,
          deck = surface(BRIDGE, 1) - 150;
        c.fillStyle = "#2c463b";
        c.beginPath();
        c.moveTo(X(ax), Y(deck + 30));
        c.lineTo(X(ax + side * 120), Y(deck + 30));
        c.lineTo(X(ax + side * 220), Y(surface(ax + side * 220, 1) + 10));
        c.lineTo(X(ax - side * 10), Y(surface(ax, 1) + 10));
        c.closePath();
        c.fill();
        c.fillStyle = "#2a2925";
        c.fillRect(X(Math.min(ax, ax + side * 120)), Y(deck), 120 * k, 24 * k);
      }
      crossing(c, BRIDGE, surface(BRIDGE, 1) - 150, 230, 1, true);
      span(c, road, openK);
      berm(c, openK);

      // Water
      const step = 10 / k;
      const wave = (x: number) => surface(x, openK) + Math.sin(x * 0.03 + t * 2.2) * 2 + Math.sin(x * 0.011 - t * 1.4) * 2.5;
      const gap = openK < 0.98;
      const runs: [number, number][] = gap ? [[x0, Math.min(x1, OUTLET)], [Math.max(x0, INLET), x1]] : [[x0, x1]];
      const water = new Path2D();
      for (const [a, b] of runs) {
        if (b <= a) continue;
        water.moveTo(X(a), ch + 10);
        for (let x = a; x <= b + step; x += step) water.lineTo(X(x), Y(wave(Math.min(x, b))));
        water.lineTo(X(b), ch + 10);
        water.closePath();
      }
      if (gap && openK > 0.02) {
        const r = new Path2D();
        r.moveTo(X(OUTLET), ch + 10);
        for (let x = OUTLET; x <= INLET; x += step) r.lineTo(X(x), Y(wave(x)));
        r.lineTo(X(INLET), ch + 10);
        r.closePath();
        water.addPath(r);
      }
      const mid = surface(cam + vw / 2, openK);
      const wg = c.createLinearGradient(0, Y(mid), 0, Y(mid + 260));
      wg.addColorStop(0, "rgba(82,160,143,0.9)");
      wg.addColorStop(0.35, "rgba(42,108,99,0.93)");
      wg.addColorStop(1, "#0c312e");
      c.fillStyle = wg;
      c.fill(water);
      c.save();
      c.clip(water);
      for (let i = 0; i < 9; i++) {
        const rx = Math.floor((cam * 0.9) / 260) * 260 + i * 260 - 300;
        const sx = X(rx + Math.sin(t * 0.4 + i) * 30) + cam * 0.1 * k;
        const sy = Y(surface(rx, openK));
        const a = 0.05 + 0.04 * Math.sin(t * 0.7 + i * 1.7);
        const g = c.createLinearGradient(0, sy, 0, sy + 260 * k);
        g.addColorStop(0, `rgba(255,244,200,${a * 2})`);
        g.addColorStop(1, "rgba(255,244,200,0)");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + 50 * k, sy);
        c.lineTo(sx + 160 * k, sy + 280 * k);
        c.lineTo(sx + 60 * k, sy + 280 * k);
        c.fill();
      }
      c.fillStyle = "#e9f5dd";
      for (let i = 0; i < 70; i++) {
        const span = vw + 200;
        const x = cam - 100 + ((((hash(i) * span - t * (20 + hash(i * 2) * 30)) % span) + span) % span);
        const y = surface(x, openK) + 20 + hash(i * 5) * 200;
        c.globalAlpha = 0.18 + hash(i * 7) * 0.3;
        c.beginPath();
        c.arc(X(x), Y(y), (0.8 + hash(i * 9) * 1.6) * k, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      c.restore();
      c.strokeStyle = "#e6f2d8";
      c.lineWidth = Math.max(1.2, 2.4 * k);
      for (const [a, b] of gap ? runs : [[x0, x1]]) {
        if (b <= a) continue;
        c.beginPath();
        for (let x = a; x <= b; x += step) x === a ? c.moveTo(X(x), Y(wave(x))) : c.lineTo(X(x), Y(wave(x)));
        c.stroke();
      }

      // Piers continue down through the water to the bed
      c.save();
      c.clip(water);
      c.fillStyle = "#8f8a76";
      for (const [bx, deck, w, a] of [
        [BRIDGE, surface(BRIDGE, 1) - 150, 230, 0.4],
      ]) {
        if (a <= 0) continue;
        c.globalAlpha = a;
        for (const px of [bx - w / 2 + 26, bx + w / 2 - 50]) c.fillRect(X(px), Y(deck + 20), 24 * k, (bed(px, 1) + 20 - deck) * k);
      }
      c.restore();
      // Streambed. Spawning gravel upstream turns clean and gold only once salmon reach it.
      const bedPath = new Path2D();
      bedPath.moveTo(X(x0), ch + 10);
      for (let x = x0; x <= x1 + step; x += step) bedPath.lineTo(X(x), Y(bed(x, openK)));
      bedPath.lineTo(X(x1 + step), ch + 10);
      bedPath.closePath();
      const bg = c.createLinearGradient(0, Y(bed(cam + vw / 2, openK)), 0, ch);
      bg.addColorStop(0, "#2d3f33");
      bg.addColorStop(1, "#0c1714");
      c.fillStyle = bg;
      c.fill(bedPath);
      // Below the bed, a cut through the bank: layered earth and stones, seen on tall screens.
      if (Y(bed(cam + vw / 2, openK) + 120) < ch) {
        const bands = ["#223229", "#1a271f", "#131e19", "#0e1714"];
        bands.forEach((col, b) => {
          const top = 90 + b * 150;
          const band = new Path2D();
          band.moveTo(X(x0), ch + 10);
          for (let x = x0; x <= x1 + step; x += step * 2) band.lineTo(X(x), Y(bed(x, openK) + top + Math.sin(x * 0.004 + b * 2) * 18 + Math.sin(x * 0.013 + b) * 6));
          band.lineTo(X(x1 + step), ch + 10);
          band.closePath();
          c.fillStyle = col;
          c.fill(band);
          for (let i = Math.floor(x0 / 70); i < x1 / 70; i++) {
            const g = i * 7 + b * 131;
            if (hash(g) < 0.45) continue;
            const sx = i * 70 + hash(g + 1) * 70;
            const sy = bed(sx, openK) + top + 30 + hash(g + 2) * 110;
            if (Y(sy) > ch + 20) continue;
            c.fillStyle = ["#3a4a3f", "#2f3d34", "#46524a", "#283530"][g % 4];
            c.beginPath();
            c.ellipse(X(sx), Y(sy), (8 + hash(g + 3) * 22) * k, (5 + hash(g + 4) * 10) * k, hash(g + 5) - 0.5, 0, Math.PI * 2);
            c.fill();
          }
        });
      }
      const spawn = smooth(openK);
      for (let i = Math.floor(x0 / 16); i < x1 / 16; i++) {
        for (let row = 0; row < 3; row++) {
          const g = i * 3 + row;
          const x = i * 16 + hash(g) * 16;
          const y = bed(x, openK) + 6 + row * 16 + hash(g + 0.3) * 12;
          const gold = row === 0 && x > INLET + 60 && spawn > 0.5;
          c.fillStyle = gold ? ["#a8925e", "#c2a467", "#8a7d55"][g % 3] : ["#56685a", "#3e5247", "#6e735a", "#465849"][g % 4];
          c.beginPath();
          c.ellipse(X(x), Y(y), (5 + hash(g * 3) * 8) * k, (3 + hash(g * 5) * 4) * k, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      // Redds: the nests salmon dig, pale clean gravel
      if (spawn > 0.01) {
        c.globalAlpha = spawn;
        for (const r of [...NEAR, ...REDDS]) {
          if (r < x0 - 100 || r > x1 + 100) continue;
          const g = c.createRadialGradient(X(r), Y(bed(r, 1) + 4), 0, X(r), Y(bed(r, 1) + 4), 80 * k);
          g.addColorStop(0, "#e6d6a6");
          g.addColorStop(1, "#e6d6a600");
          c.fillStyle = g;
          c.beginPath();
          c.ellipse(X(r), Y(bed(r, 1) + 4), 80 * k, 16 * k, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      // The jet from the perched outlet
      if (openK < 0.95) {
        const inv = surface(OUTLET - 1, 0) - 72;
        c.globalAlpha = 1 - openK;
        c.strokeStyle = "#d7ecdf";
        c.lineWidth = 12 * k;
        c.beginPath();
        for (let u = 0; u <= 1.001; u += 0.1) {
          const x = OUTLET - u * 80,
            y = inv + 8 + u * u * 74;
          u === 0 ? c.moveTo(X(x), Y(y)) : c.lineTo(X(x), Y(y));
        }
        c.stroke();
        c.fillStyle = "#f4f8ea";
        for (let i = 0; i < 30; i++) {
          const a = (i * 0.137 + t * 1.4) % 1;
          c.beginPath();
          c.arc(X(OUTLET - 82 + Math.cos(i * 2.3) * a * 60), Y(surface(OUTLET - 80, 0) - a * (1 - a) * 80), (1.5 + (i % 3)) * k, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      // Pairs holding over the redds
      if (spawn > 0.01) {
        for (const f of school) {
          if (f.x < x0 - 100 || f.x > x1 + 100) continue;
          sockeye(c, X(f.x + Math.sin(t * 0.5 + f.ph) * 10), Y(bed(f.x, 1) - f.d), f.L * k, t * 0.7 + f.ph, Math.sin(t + f.ph) * 0.04, spawn);
        }
      }
      // Our salmon
      if (leap >= 0) {
        // Up to the lip of the pipe, a knock, and back down into the pool.
        const u = leap,
          s0 = surface(POOL, openK) + 30;
        let x, y, a;
        if (u < 0.6) {
          const e = Math.sin((u / 0.6) * (Math.PI / 2));
          x = lerp(POOL, OUTLET - 40, u / 0.6);
          y = lerp(s0, LIP + 18, e);
          a = 0.95 * (1 - e * 0.4);
        } else {
          const e = (u - 0.6) / 0.4;
          x = lerp(OUTLET - 40, OUTLET - 120, e);
          y = lerp(LIP + 18, s0, e * e);
          a = lerp(0.6, -1.1, e);
        }
        sockeye(c, X(x), Y(y), 114 * k, t * 1.6, a);
      } else {
        const moving = Math.abs(fishX - Math.min(cam + lead(), openK > 0.85 ? HOME : POOL)) > 20;
        sockeye(c, X(fishX), Y(fishY), 114 * k, t * (moving ? 1.4 : 0.6), Math.sin(t * 1.6) * 0.04);
      }
      c.fillStyle = "#f4f8ea";
      for (const d of drops) {
        c.globalAlpha = Math.max(0, 1 - d.age / d.life);
        c.beginPath();
        c.arc(X(d.x), Y(d.y), 2.4 * k, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // Above a blocked road the creek drains of colour
      const flood = smooth(clamp((openK - 0.62) / 0.38));
      const grey = flood < 1 ? 1 : 0;
      const front = INLET + 20 + flood * 2600;
      if (grey > 0.01 && X(front) < cw) {
        const a = Math.max(x0, front);
        const dead = new Path2D();
        dead.moveTo(X(a), ch + 10);
        for (let x = a; x <= x1 + step; x += step) dead.lineTo(X(x), Y(wave(x) - 2));
        dead.lineTo(X(x1 + step), ch + 10);
        dead.closePath();
        c.save();
        c.globalCompositeOperation = "saturation";
        const g = c.createLinearGradient(X(a), 0, X(a + 260), 0);
        g.addColorStop(0, "rgba(128,128,128,0)");
        g.addColorStop(1, `rgba(128,128,128,${0.95 * grey})`);
        c.fillStyle = g;
        c.fill(dead);
        c.restore();
        // Nests no salmon will dig
        c.save();
        c.globalAlpha = grey * 0.7;
        c.strokeStyle = "#c9c9c0";
        c.setLineDash([5 * k, 6 * k]);
        c.lineWidth = 1.6 * k;
        for (const r of [...NEAR, ...REDDS]) {
          if (r < x0 - 100 || r > x1 + 100 || r < front) continue;
          c.beginPath();
          c.ellipse(X(r), Y(bed(r, 0) + 2), 70 * k, 14 * k, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      }
      // Foreground banks frame wide screens; on tall ones they would only black out the cutaway.
      const fo = sc.fore;
      if (!portrait()) c.drawImage(fo.img, -cam * fo.f * k, (fo.top - camY) * k, fo.w * k, fo.h * k);
      const v = c.createRadialGradient(cw / 2, ch * 0.5, Math.min(cw, ch) * 0.35, cw / 2, ch * 0.5, Math.max(cw, ch) * 0.8);
      v.addColorStop(0, "#00000000");
      v.addColorStop(1, cw < ch ? "#00000055" : "#00000099");
      c.fillStyle = v;
      c.fillRect(0, 0, cw, ch);

      // Overlay positions
      const place = (node: HTMLElement, x: number, y: number, show = true) => {
        const sx = X(x);
        node.style.transform = `translate(${sx.toFixed(1)}px, ${Y(y).toFixed(1)}px) translate(-50%, -100%)`;
        node.style.opacity = show && sx > 70 && sx < cw - 70 ? "1" : "0";
      };
      place(ui.culvert, OUTLET + 10, LIP - 84, openK < 0.3);
      // The pipe itself is the thing to press.
      const sx = X(ROAD_X),
        sy = Y(LIP - 37);
      ui.spot.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
      ui.spot.style.width = (INLET - OUTLET + 40) * k + "px";
      ui.spot.style.height = 110 * k + "px";
      const p = progress();
      const fade = clamp(1 - p / 0.05);
      ui.brand.style.opacity = String(fade);
      ui.brand.style.transform = `translateY(${(-(1 - fade) * 40).toFixed(1)}px)`;
      ui.cue.style.opacity = String(fade);
      // Once it has faded, it leaves the tab order too.
      ui.cue.style.visibility = fade > 0.01 ? "" : "hidden";
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const p = progress();
      // Scrolling against the held culvert answers at once: the salmon tries again, the button nudges.
      // Scrolled well past without building: the bridge goes in anyway, so the story moves on.
      if (!openRef.current && lastP < 0.5 && p >= 0.5) setOpen(true);
      if (!openRef.current && p > 0.34 && Math.abs(p - lastP) > 0.0015) {
        if (leap < 0 && !paused) leap = 0;
        if (now - nudged > 900) {
          nudged = now;
          fixEl.classList.remove("nudge");
          void fixEl.offsetWidth;
          fixEl.classList.add("nudge");
        }
      }
      lastP = p;
      // With motion off, settle at once; scrolling still moves the camera.
      if (paused) for (let i = 0; i < 40; i++) step(0.05, p);
      else step(dt, p);
      draw();
    }
    function settle() {
      const p = progress();
      for (let i = 0; i < 120; i++) step(0.05, p);
      draw();
    }
    const ro = new ResizeObserver(() => {
      size();
      if (!running) settle();
    });
    ro.observe(el);
    size();
    cam = camTarget(progress());
    fishX = Math.min(cam + lead(), POOL);
    settle();
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      running = e.isIntersecting;
      if (running) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    });
    io.observe(sec);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [paused]);

  const caption = open
    ? home
      ? "This gravel is where they spawn. Every crossing downstream decides whether they get here."
      : arrived
        ? "A bridge leaves the creek bed whole, so the fish swim straight through."
        : ""
    : arrived
      ? "The pipe’s outlet hangs above the pool. Salmon can’t jump in, and the creek above stays empty."
      : "";
  return (
    <section id="river" ref={section} className="river" aria-labelledby="brand-h">
      <div className="river-pin">
        <canvas
          ref={canvas}
          role="img"
          aria-label={
            open
              ? "Illustration: with the culvert replaced by a bridge, the salmon swims under the road to spawning gravel upstream, where others are nesting."
              : "Illustration: a salmon swims upstream under a bridge, then reaches a road culvert whose outlet hangs above the pool. It leaps, falls back, and the creek above the road stays empty."
          }
        />
        <div className="river-hud" ref={hud}>
          <div className="title-card">
            <h1 id="brand-h" className="enter" style={{ "--i": 0 } as CSSProperties}>
              Culvert Cut
            </h1>
            <p className="enter" style={{ "--i": 1 } as CSSProperties}>
              The roads that stop salmon
            </p>
          </div>
          <a className="scroll-cue enter" style={{ "--i": 2 } as CSSProperties} href="#river-fix" aria-label="Go to the culvert" onClick={toCulvert}>
            <ArrowDown size={18} />
          </a>
          <div className="tag" data-tag="culvert" aria-hidden="true">
            Culvert
          </div>
          <button className={"pipe-spot" + (arrived && !open ? " live" : "")} aria-hidden="true" tabIndex={-1} onClick={() => setOpen(true)} />
          <button className="motion-btn" aria-label={paused ? "Play motion" : "Pause motion"} title={paused ? "Play motion" : "Pause motion"} onClick={onToggle}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
          {/* One line per beat: the canvas label already describes the scene to screen readers. */}
          {caption && (
            <p key={caption} className={"river-caption" + (open ? " is-open" : "")} aria-hidden="true">
              {caption}
            </p>
          )}
          <div id="river-fix" className={"fix" + ((arrived && !open) || (open && (home || kb)) ? " show" : "") + (open ? " is-open" : "")}>
            {open ? (
              <button
                ref={undo}
                className="undo"
                onBlur={() => setKb(false)}
                onClick={(e) => {
                  setOpen(false);
                  setKb(false);
                  if (e.detail === 0) requestAnimationFrame(() => cta.current?.focus({ preventScroll: true }));
                }}
              >
                <RotateCcw size={14} /> Put the culvert back
              </button>
            ) : (
              <button
                ref={cta}
                className="cta"
                // Reachable by Tab from anywhere in the scene: focusing it brings the camera to the culvert.
                onFocus={() => {
                  if (!arrived) goCulvert();
                }}
                onClick={(e) => {
                  setOpen(true);
                  if (e.detail === 0) setKb(true);
                }}
              >
                <Hammer size={18} /> Build a bridge
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
