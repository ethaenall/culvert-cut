import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { RotateCcw } from "lucide-react";

// An imagined creek seen from above, in the river's palette. Distances exist only for the puzzle.
// Geometry is written once in "raw" units (lake at the left) and mapped to a wide or a tall frame.
type Pt = [number, number];
type Fn = (x: number, y: number) => Pt;
const WIDE = { w: 1210, h: 600, f: ((x, y) => [x + 210, y]) as Fn };
const TALL = { w: 600, h: 1210, f: ((x, y) => [y, 1000 - x]) as Fn };

type Id = "mill" | "fern" | "ridge";
const ROADS = {
  // A small road network: every road runs off the frame or meets another road.
  shore: { name: "Shore Rd", d: "M196 -420 C200 -120 206 120 210 330 S200 480 206 620 S214 900 210 1020", at: [210, 330] as Pt, label: [206, 70] as Pt },
  mill: { name: "Mill Rd", d: "M420 -420 C426 -100 432 120 450 270 S470 380 520 392 S760 400 860 404 S1100 420 1300 430", at: [450, 270] as Pt, label: [437, 110] as Pt },
  fern: { name: "Fern Way", d: "M520 392 C490 405 460 420 440 440 S380 500 330 560 S240 660 206 690", at: [440, 440] as Pt, label: [372, 512] as Pt },
  ridge: { name: "Ridge Ln", d: "M700 -420 C720 -100 760 120 780 200 S830 320 860 404", at: [780, 200] as Pt, label: [745, 100] as Pt },
};
const PICKS: Id[] = ["mill", "fern", "ridge"];
const REACHES = {
  base: { miles: 0, d: "M90 340 C130 336 170 332 210 330 S290 322 330 315 S410 282 450 270 M330 315 C360 350 400 400 440 440", label: [0, 0] as Pt },
  middle: { miles: 2, d: "M450 270 C500 262 520 296 570 292 S650 260 690 246 S750 214 780 200", label: [604, 248] as Pt },
  head: { miles: 6, d: "M780 200 C820 180 850 156 880 150 S940 116 985 84 M880 150 C905 170 930 196 965 212 M930 118 C950 140 960 150 992 158", label: [838, 122] as Pt },
  // 3 mi, so the two biggest numbers (Ridge Ln and Fern Way) are not the best pair: order beats size.
  side: { miles: 3, d: "M440 440 C490 470 540 482 590 480 S700 500 760 516 S870 540 950 538 M760 516 C790 546 815 568 855 590", label: [646, 534] as Pt },
};
type Reach = keyof typeof REACHES;
// The lake and forest run well past the frame, so the scene fills any screen.
const LAKE = "M-700 -420 L40 -420 C70 -250 40 -120 60 -30 C92 90 52 200 86 300 C108 380 60 470 80 630 C96 760 64 860 84 1020 L-700 1020 Z";
const BEST = 8;

function openReaches(fixed: Id[]): Reach[] {
  const open: Reach[] = ["base"];
  if (fixed.includes("mill")) open.push("middle");
  if (fixed.includes("mill") && fixed.includes("ridge")) open.push("head");
  if (fixed.includes("fern")) open.push("side");
  return open;
}
const milesOf = (r: Reach[]) => r.reduce((a, k) => a + REACHES[k].miles, 0);
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const mapD = (d: string, f: Fn) =>
  d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, a, b) =>
    f(+a, +b)
      .map((v) => Math.round(v * 10) / 10)
      .join(" "),
  );

// Points along an absolute M/C/S path, for keeping trees off the water and roads.
function sample(d: string, n = 14): Pt[] {
  const tok = d.match(/[MCS]|-?\d*\.?\d+/g) ?? [];
  const pts: Pt[] = [];
  let i = 0,
    cmd = "",
    cx = 0,
    cy = 0,
    px = 0,
    py = 0;
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    const t = tok[i];
    if (t === "M" || t === "C" || t === "S") {
      cmd = t;
      i++;
      continue;
    }
    if (cmd === "M") {
      cx = px = num();
      cy = py = num();
      pts.push([cx, cy]);
      continue;
    }
    const x1 = cmd === "C" ? num() : 2 * cx - px;
    const y1 = cmd === "C" ? num() : 2 * cy - py;
    const x2 = num(),
      y2 = num(),
      x = num(),
      y = num();
    for (let k = 1; k <= n; k++) {
      const s = k / n,
        u = 1 - s;
      pts.push([
        u * u * u * cx + 3 * u * u * s * x1 + 3 * u * s * s * x2 + s * s * s * x,
        u * u * u * cy + 3 * u * u * s * y1 + 3 * u * s * s * y2 + s * s * s * y,
      ]);
    }
    px = x2;
    py = y2;
    cx = x;
    cy = y;
  }
  return pts;
}
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Road names sit beside their road, along it, like map lettering.
function roadLabel(k: keyof typeof ROADS): { p: Pt; q: Pt } {
  const pts = sample(ROADS[k].d, 30);
  const [tx, ty] = ROADS[k].label;
  let i = 1;
  pts.forEach(([x, y], j) => {
    if (j > 0 && j < pts.length - 1 && (x - tx) ** 2 + (y - ty) ** 2 < (pts[i][0] - tx) ** 2 + (pts[i][1] - ty) ** 2) i = j;
  });
  const [ax, ay] = pts[i - 1],
    [bx, by] = pts[i + 1];
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / len,
    ny = (bx - ax) / len;
  const off = 22;
  return { p: [pts[i][0] + nx * off, pts[i][1] + ny * off], q: [pts[i][0] + nx * off + (bx - ax), pts[i][1] + ny * off + (by - ay)] };
}
type Tree = { x: number; y: number; r: number; tone: number; fir: boolean };
function forest(): Tree[] {
  const water = Object.values(REACHES).flatMap((r) => sample(r.d));
  const roads = Object.values(ROADS).flatMap((r) => sample(r.d));
  const labels = [
    ...(Object.keys(ROADS) as (keyof typeof ROADS)[]).flatMap((k) => {
      const { p, q } = roadLabel(k);
      const dx = (q[0] - p[0]) / 2,
        dy = (q[1] - p[1]) / 2;
      return [p, [p[0] + dx * 2, p[1] + dy * 2] as Pt, [p[0] - dx * 2, p[1] - dy * 2] as Pt];
    }),
    ...Object.values(REACHES).map((r) => r.label),
  ];
  const trees: Tree[] = [];
  const near = (pts: Pt[], x: number, y: number) => Math.sqrt(Math.min(...pts.map(([px, py]) => (px - x) ** 2 + (py - y) ** 2)));
  for (let i = 0; i < 9000 && trees.length < 700; i++) {
    const x = 96 + hash(i) * 1180,
      y = -340 + hash(i + 9000) * 1280,
      r = 5 + hash(i + 4000) ** 1.6 * 12;
    // The lake shore wanders between about 60 and 108.
    if (x - r < 118) continue;
    const dw = near(water, x, y),
      dr = near(roads, x, y),
      dl = near(labels, x, y);
    if (dw < 15 + r || dr < 14 + r || dl < 30 + r) continue;
    // Stands and meadows from a slow wave field; a dense band of trees follows the water.
    const field = 0.5 + 0.28 * Math.sin(x / 83 + 1.3) * Math.cos(y / 97 - 0.4) + 0.22 * Math.sin((x + y) / 151 + 2.1);
    const keep = dw < 46 + r ? 0.95 : field > 0.66 ? 0.6 : field > 0.52 ? 0.14 : 0.01;
    if (hash(i + 2500) > keep) continue;
    const conifer = Math.sin(x / 210 - 0.7) + Math.cos(y / 180 + 1.1) + (hash(i + 600) - 0.5) > 0.2;
    trees.push({ x, y, r: conifer ? r * 0.95 : r * 1.1, tone: hash(i + 7000), fir: conifer });
  }
  return trees.sort((a, b) => a.y - b.y);
}
const TREES = forest();
// Gravel beds that show once fish can reach them.
const REDDS: Record<Reach, Pt[]> = Object.fromEntries(
  (Object.keys(REACHES) as Reach[]).map((k) => {
    const pts = sample(REACHES[k].d.split(" M")[0], 20);
    return [k, k === "base" ? [] : pts.filter((_, j) => j % 7 === 5)];
  }),
) as Record<Reach, Pt[]>;

// Where fish gather below a pipe: just downstream of the crossing, facing it.
function waiting(sub: string): { p: Pt; q: Pt; deg: number }[] {
  const pts = sample(sub, 24);
  return [4, 12].map((k) => {
    const p = pts[pts.length - 1 - k],
      q = pts[pts.length - k];
    return { p, q, deg: 0 };
  });
}
const WAIT: Record<Id, { below: Reach; spots: ReturnType<typeof waiting> }> = {
  mill: { below: "base", spots: waiting(REACHES.base.d.split(" M")[0]) },
  fern: { below: "base", spots: waiting("M" + REACHES.base.d.split(" M")[1]) },
  ridge: { below: "middle", spots: waiting(REACHES.middle.d) },
};
const FISH = "M-12 0 C-6 -4 5 -4.2 11 -1 C12.5 0 12.5 0 11 1 C5 4.2 -6 4 -12 0Z M-11 0 L-17 -4.5 L-15.5 0 L-17 4.5Z";
const BACK = "M-9 0 C-3 -1.6 4 -1.6 9 -0.4";

function useTall() {
  // Phones, and tablets held upright, get the creek running top to bottom.
  const q = "(max-width: 700px), (max-aspect-ratio: 4/5)";
  const [tall, setTall] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setTall(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return tall;
}

function useCount(value: number, still: boolean) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (still) {
      setShown(value);
      from.current = value;
      return;
    }
    const a = from.current,
      start = performance.now();
    let f = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      const v = a + (value - a) * (1 - (1 - k) ** 3);
      setShown(v);
      from.current = v;
      if (k < 1) f = requestAnimationFrame(tick);
    };
    f = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(f);
  }, [value, still]);
  return shown;
}

const GREENS = [
  ["#1f3d33", "#2f5a47"],
  ["#24473a", "#3a6a52"],
  ["#2c4f3c", "#4a7a58"],
];

export function Choice({ paused }: { paused: boolean }) {
  const [fixed, setFixed] = useState<Id[]>([]);
  const tall = useTall();
  const frame = tall ? TALL : WIDE;
  const f = frame.f;
  const open = openReaches(fixed);
  const miles = milesOf(open);
  const shown = useCount(miles, paused);
  const done = fixed.length === 2;
  // A pick can be taken back until both bridges are placed.
  const creek = useRef<HTMLDivElement>(null);
  const pick = (id: Id, keyboard = false) => {
    if (done) return;
    const next = fixed.includes(id) ? fixed.filter((f) => f !== id) : [...fixed, id];
    setFixed(next);
    // "Again" sits with the score, before the crossings; a keyboard user is taken to it when the pair is placed.
    if (keyboard && next.length === 2) requestAnimationFrame(() => creek.current?.querySelector<HTMLButtonElement>(".again")?.focus());
  };
  // Miles above each crossing, if everything below it passes fish.
  const above: Record<Id, number> = { mill: REACHES.middle.miles, ridge: REACHES.head.miles, fern: REACHES.side.miles };
  const stranded = fixed.includes("ridge") && !fixed.includes("mill");
  // Start again with focus on the first crossing, not lost on the page.
  const reset = () => {
    setFixed([]);
    requestAnimationFrame(() => creek.current?.querySelector<HTMLButtonElement>(".crossing")?.focus());
  };
  const at = (p: Pt) => f(p[0], p[1]);
  const pct = (p: Pt): CSSProperties => {
    const [x, y] = at(p);
    return { left: (x / frame.w) * 100 + "%", top: (y / frame.h) * 100 + "%" };
  };
  const paths = useMemo(
    () => ({
      lake: mapD(LAKE, f),
      reaches: Object.fromEntries((Object.keys(REACHES) as Reach[]).map((k) => [k, mapD(REACHES[k].d, f)])) as Record<Reach, string>,
      roads: Object.fromEntries(Object.entries(ROADS).map(([k, r]) => [k, mapD(r.d, f)])) as Record<keyof typeof ROADS, string>,
    }),
    [f],
  );
  const missed = done && miles < BEST;
  const best = done && !missed;
  const cause: Id | null = missed ? (fixed.includes("mill") ? "ridge" : "mill") : null;
  const status = done
    ? missed
      ? cause === "mill"
        ? `${BEST} mi was possible. Nothing above Mill Rd counts until Mill Rd is open.`
        : `${BEST} mi was possible. Opening Mill Rd lets Ridge Ln’s 6 miles count.`
      : "The best pair. Open the lowest crossing first, then the longest creek above it."
    : stranded
      ? "Ridge Ln is open, but nothing gets past Mill Rd."
      : fixed.length === 1
        ? "One bridge left."
        : "Tap a crossing on the map to replace it.";
  // Tangent of a road where it meets the creek, in the current frame.
  const angle = (k: keyof typeof ROADS) => {
    const pts = sample(ROADS[k].d, 20);
    const [cx, cy] = ROADS[k].at;
    let i = 0;
    pts.forEach(([x, y], j) => {
      if ((x - cx) ** 2 + (y - cy) ** 2 < (pts[i][0] - cx) ** 2 + (pts[i][1] - cy) ** 2) i = j;
    });
    const [ax, ay] = at(pts[Math.max(0, i - 1)]);
    const [bx, by] = at(pts[Math.min(pts.length - 1, i + 1)]);
    return (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  };

  const head = (
    <>
      <p className="kicker">An example creek</p>
      <h2 id="choice-h">Replace two culverts.</h2>
    </>
  );

  return (
    <section id="choice" className="choice paper" aria-labelledby="choice-h" data-shape={tall ? "tall" : "wide"} data-done={done || undefined} data-missed={missed || undefined} data-best={best || undefined}>
      {tall && <div className="choice-head">{head}</div>}
      <div className="creek" ref={creek} style={{ aspectRatio: `${frame.w} / ${frame.h}` }}>
        {/* First in reading order, so the task is stated before the crossings; it is positioned over the map. */}
        <div className="ledger">
          {!tall && head}
          <div className="budget" role="img" aria-label={`${2 - fixed.length} ${2 - fixed.length === 1 ? "bridge" : "bridges"} left`}>
            {[1, 2].map((k) => (
              <svg key={k} viewBox="0 0 52 26" className={fixed.length < k ? "full" : ""} aria-hidden="true">
                <rect x="3" y="5" width="48" height="20" rx="2" className="deck-shadow" />
                <rect x="1" y="3" width="48" height="20" className="deck" />
                <path d="M1 4.5h48M1 21.5h48" className="rail" />
                <path d="M7 4.5v-3M19 4.5v-3M31 4.5v-3M43 4.5v-3M7 21.5v3M19 21.5v3M31 21.5v3M43 21.5v3" className="rail" />
              </svg>
            ))}
          </div>
          <strong className="gauge">
            {fmt(Math.round(shown * 10) / 10)}
            <small> mi</small>
            {missed && <span className="of"> / {BEST}</span>}
          </strong>
          <span className="gauge-label">of creek reopened</span>
          <p className="status" aria-live="polite">
            {status}
          </p>
          <button className="again" onClick={reset} hidden={!done}>
            <RotateCcw size={15} /> Again
          </button>
        </div>
        {/* The still ground (lake and forest) in its own layer, painted once with a brush-edge filter. */}
        <svg className="ground" viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden="true">
          <defs>
            <filter id="brush" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
          <path className="lake" d={paths.lake} />
          <path className="shore-line" d={paths.lake} />

          <g className="trees" filter="url(#brush)">
            {TREES.map((t, i) => {
              const [x, y] = at([t.x, t.y]);
              const [dark, light] = GREENS[Math.floor(t.tone * 3)];
              if (t.fir) {
                // Each crown drawn a little differently, as a hand would.
                const star = (r: number, dx = 0, dy = 0) =>
                  Array.from({ length: 18 }, (_, j) => {
                    const a = (j / 18) * Math.PI * 2 + t.tone * 3;
                    const rr = (j % 2 ? r * 0.7 : r) * (0.84 + hash(i * 37 + j) * 0.3);
                    return `${(x + dx + Math.cos(a) * rr).toFixed(1)},${(y + dy + Math.sin(a) * rr).toFixed(1)}`;
                  }).join(" ");
                return (
                  <g key={i}>
                    <polygon points={star(t.r, -t.r * 0.32, t.r * 0.36)} fill="#10251f" opacity="0.2" />
                    <polygon points={star(t.r)} fill={GREENS[0][0]} />
                    <polygon points={star(t.r * 0.55)} fill={dark} />
                    <circle cx={x} cy={y} r={t.r * 0.16} fill={light} />
                  </g>
                );
              }
              return (
                <g key={i}>
                  <circle cx={x - t.r * 0.3} cy={y + t.r * 0.34} r={t.r} fill="#10251f" opacity="0.18" />
                  {[0, 1, 2, 3, 4].map((j) => {
                    const a = j * 1.26 + t.tone * 6;
                    const d = j ? t.r * 0.42 : 0;
                    return <circle key={j} cx={x + Math.cos(a) * d} cy={y + Math.sin(a) * d} r={t.r * (j ? 0.62 + hash(i * 13 + j) * 0.18 : 0.72)} fill={GREENS[2][0]} />;
                  })}
                  <circle cx={x + t.r * 0.2} cy={y - t.r * 0.22} r={t.r * 0.55} fill={GREENS[2][1]} />
                  <circle cx={x + t.r * 0.34} cy={y - t.r * 0.38} r={t.r * 0.2} fill="#6f9a6a" />
                </g>
              );
            })}
          </g>
        </svg>
        <svg viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden="true">
          {(Object.keys(REACHES) as Reach[]).map((k) => {
            const isOpen = open.includes(k);
            return (
              <g key={k} className={"reach " + k + (isOpen ? " open" : "")}>
                <path className="bank" d={paths.reaches[k]} />
                <path className="dry" d={paths.reaches[k]} />
                <path className="wet" d={paths.reaches[k]} pathLength={1} />
                <path className="shine" d={paths.reaches[k]} />
              </g>
            );
          })}

          {(Object.keys(REDDS) as Reach[]).map((k) =>
            REDDS[k].map((p, j) => {
              const [x, y] = at(p);
              return <ellipse key={k + j} className={"redd" + (open.includes(k) ? " on" : "")} cx={x} cy={y} rx="5" ry="3.2" style={{ transitionDelay: 0.5 + j * 0.12 + "s" }} />;
            }),
          )}

          {!paused &&
            open.map((k) =>
              // A full run when the best pair is found.
              (best ? [0, 1, 2, 3] : [0, 1]).map((n) => (
                <g key={k + n + (best ? "b" : "")} className="swimmer">
                  <g transform={`scale(${tall ? 1.15 : 1.45})`}>
                    <path d="M-12 0 C-6 -4 5 -4.2 11 -1 C12.5 0 12.5 0 11 1 C5 4.2 -6 4 -12 0Z M-11 0 L-17 -4.5 L-15.5 0 L-17 4.5Z" />
                    <path className="back" d={BACK} />
                    <path className="head" d="M6 -3.4 C9 -2.6 11.5 -1.4 12 0 C11.5 1.4 9 2.6 6 3.4Z" />
                  </g>
                  <animateMotion
                    dur={(k === "base" ? 4 : 5.5) * (best ? 0.75 : 1) + (n % 2) * 1.3 + "s"}
                    begin={n * (best ? 0.9 : 1.7) + "s"}
                    repeatCount="indefinite"
                    rotate="auto"
                    path={paths.reaches[k].split(" M")[0]}
                  />
                </g>
              )),
            )}

          {PICKS.filter((id) => !fixed.includes(id) && open.includes(WAIT[id].below)).flatMap((id) =>
            WAIT[id].spots.map(({ p, q }, j) => {
              const [x, y] = at(p);
              const [qx, qy] = at(q);
              const deg = (Math.atan2(qy - y, qx - x) * 180) / Math.PI;
              return (
                <g key={id + j} transform={`translate(${x} ${y}) rotate(${deg})`}>
                  <g className={"waiter" + (id === "mill" && stranded ? " leap" : "")} style={{ animationDelay: j * 0.45 + "s" }}>
                    <g transform={`scale(${tall ? 1.15 : 1.45})`}>
                      <path d={FISH} />
                      <path className="back" d={BACK} />
                      <path className="head" d="M6 -3.4 C9 -2.6 11.5 -1.4 12 0 C11.5 1.4 9 2.6 6 3.4Z" />
                    </g>
                  </g>
                </g>
              );
            }),
          )}

          {(Object.keys(ROADS) as (keyof typeof ROADS)[]).map((k) => (
            <g key={k} className="road">
              <path className="asphalt" d={paths.roads[k]} />
              <path className="stripe" d={paths.roads[k]} />
            </g>
          ))}

          {(Object.keys(ROADS) as (keyof typeof ROADS)[]).map((k) => {
            const [x, y] = at(ROADS[k].at);
            const deg = angle(k);
            const bridged = k === "shore" || fixed.includes(k as Id);
            return (
              <g key={k} transform={`translate(${x} ${y}) rotate(${deg})`} className={"site" + (bridged ? " bridged" : " blocked") + (k === "mill" && !bridged && fixed.includes("ridge") ? " nudge" : "") + (k === cause ? " cause" : "")}>
                {bridged ? (
                  <g className="span">
                    <rect x="-26" y="-12" width="52" height="24" rx="2" className="deck-shadow" />
                    <rect x="-24" y="-11" width="48" height="22" className="deck" />
                    <path d="M-24 -10h48M-24 10h48" className="rail" />
                    <path d="M-18 -10v-2.5M-6 -10v-2.5M6 -10v-2.5M18 -10v-2.5M-18 10v2.5M-6 10v2.5M6 10v2.5M18 10v2.5" className="post" />
                  </g>
                ) : (
                  <g className="pipe">
                    <rect className="barrel" x="-6.5" y="-12" width="13" height="24" rx="2" />
                    <path className="ribs" d="M-6.5 -7h13M-6.5 -2.5h13M-6.5 2h13M-6.5 6.5h13" />
                    <ellipse cx="0" cy="-12" rx="7" ry="3.2" />
                    <ellipse cx="0" cy="12" rx="7" ry="3.2" />
                    <circle className="mark-ring" r="15" />
                    <circle className="ring" r="15" />
                  </g>
                )}
              </g>
            );
          })}

          {PICKS.map((k) => {
            const { p, q } = roadLabel(k);
            const [x, y] = at(p);
            const [qx, qy] = at(q);
            let deg = (Math.atan2(qy - y, qx - x) * 180) / Math.PI;
            if (deg > 90) deg -= 180;
            if (deg < -90) deg += 180;
            return (
              <text key={k} transform={`translate(${x} ${y}) rotate(${deg})`} className="road-name">
                {ROADS[k].name}
              </text>
            );
          })}
          {(Object.keys(REACHES) as Reach[])
            .filter((k) => k !== "base")
            .map((k) => {
              const [x, y] = at(REACHES[k].label);
              return (
                <text key={k} x={x} y={y} className={"miles" + (open.includes(k) ? " open" : "")}>
                  {fmt(REACHES[k].miles)} mi
                </text>
              );
            })}
        </svg>

        {PICKS.map((id) => {
          const fix = fixed.includes(id);
          return (
            <button
              key={id}
              className={"crossing" + (fix ? " fixed" : "")}
              style={pct(ROADS[id].at)}
              aria-pressed={fix}
              aria-disabled={done || undefined}
              aria-label={
                fix
                  ? `Bridge at ${ROADS[id].name}${done ? "" : ". Press to take it back"}`
                  : `Replace the culvert at ${ROADS[id].name}. ${fmt(above[id])} miles of creek above it`
              }
              onClick={(e) => pick(id, e.detail === 0)}
            />
          );
        })}


      </div>
    </section>
  );
}
