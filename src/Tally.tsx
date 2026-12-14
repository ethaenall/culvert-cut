import { useEffect, useRef, useState, type CSSProperties } from "react";

// [lon, lat, rating, owner] (scripts/story_data.py)
// rating: 0 total, 1 partial, 2 passable, 3 unknown. owner: 0 city, 1 county, 2 private, 3 state, 4 other.
type Point = [number, number, number, number];
export type TallyData = {
  culverts: Point[];
  context: [number, number][][];
  lakes?: [number, number][][];
  owners: [string, number][];
  fixed?: { count: number; first: number; last: number };
  date: string;
};
// Drawn on the river's paper: the same sockeye, apricot and jade.
const RATING = ["#d4432a", "#e59a35", "#4f9a88", "#7f8c95"];
const RATING_LABELS = ["Blocked", "Partly blocked", "Open", "Not rated"];
// Owners fold into two groups: public roads and private ones.
const PUBLIC = "#1d2b28",
  // Slate, and drawn as rings: clear of the blocked/partly-blocked reds and oranges, and readable without colour.
  PRIVATE = "#3f6487",
  OTHER = "#a39d8a";
const OWNER = [PUBLIC, PUBLIC, PRIVATE, PUBLIC, OTHER];
// Reference places, so the dots read as somewhere.
const PLACES: [string, number, number][] = [
  ["Kirkland", -122.205, 47.68],
  ["Redmond", -122.121, 47.674],
  ["Bellevue", -122.2, 47.61],
  ["Issaquah", -122.035, 47.53],
];
const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number) => Math.max(0, Math.min(1, k));
function hash(i: number) {
  const v = Math.sin(i * 91.7 + 7.3) * 43758.5453;
  return v - Math.floor(v);
}

function project(data: TallyData, w: number, h: number, narrow: boolean) {
  const lon = data.culverts.map((p) => p[0]),
    lat = data.culverts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)];
  const kx = Math.cos(((y0 + y1) / 2) * (Math.PI / 180));
  // Wide screens: centre the map in the space right of the copy column (story.css .tally-copy), so it sits between equal margins.
  const edge = Math.min(96, Math.max(22, w * 0.05)),
    copy = w <= 1180 ? w * 0.33 : Math.min(w * 0.36, 520),
    left = edge + copy + 48;
  const box = narrow ? { x: w * 0.12, y: h * 0.03, w: w * 0.84, h: h * 0.62 } : { x: left, y: h * 0.04, w: w - edge - left, h: h * 0.92 };
  const z = Math.min(box.w / ((x1 - x0) * kx), box.h / (y1 - y0)) * 0.94;
  const cx = box.x + box.w / 2,
    cy = box.y + box.h / 2;
  return {
    at: (x: number, y: number) => [cx + (x - (x0 + x1) / 2) * kx * z, cy - (y - (y0 + y1) / 2) * z],
    inside: (x: number, y: number) => x >= x0 - 0.02 && x <= x1 + 0.02 && y >= y0 - 0.02 && y <= y1 + 0.02,
  };
}

// One culvert, then all of them, then down to the barriers, then who owns them.
type Step = "one" | "reveal" | "all" | "down" | "barriers" | "owners";

export function Tally({ data, failed }: { data: TallyData | null; failed?: boolean }) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState<Step>("one");
  const n = data?.culverts.length ?? 1366;
  const blocked = data ? data.culverts.filter((c) => c[2] < 2).length : 825;
  const by = (o: number) => (data ? data.culverts.filter((c) => c[2] < 2 && c[3] === o).length : 0);
  const pub = by(0) + by(1) + by(3),
    priv = by(2);

  useEffect(() => {
    if (!data) return;
    const el = canvas.current!,
      sec = section.current!,
      ctx = el.getContext("2d")!;
    const pts = data.culverts;
    const n = pts.length;
    const xy = new Float32Array(n * 2);
    const sweep = new Float32Array(n);
    let w = 0,
      h = 0,
      frame = 0,
      shown = "",
      stepNow = "",
      first = 0,
      t0 = performance.now(),
      streams: Path2D | null = null,
      lakes: Path2D | null = null,
      places: { name: string; x: number; y: number }[] = [],
      lakeLabels: { name: string; x: number; y: number }[] = [],
      bounds = { top: 0, bottom: 0, right: 0 };
    function size() {
      const r = el.getBoundingClientRect();
      const d = Math.min(devicePixelRatio || 1, 2);
      w = r.width;
      h = r.height;
      el.width = w * d;
      el.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      const P = project(data!, w, h, w <= 820);
      let top = Infinity,
        bottom = -Infinity;
      pts.forEach((p, i) => {
        const [x, y] = P.at(p[0], p[1]);
        xy[i * 2] = x;
        xy[i * 2 + 1] = y;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      });
      // Colour sweeps north to south across the basin, a little ragged.
      for (let i = 0; i < n; i++) sweep[i] = ((xy[i * 2 + 1] - top) / Math.max(1, bottom - top)) * 0.86 + hash(i) * 0.1;
      const trace = (lines: [number, number][][], close: boolean, only: boolean) => {
        const path = new Path2D();
        for (const line of lines) {
          if (only && !line.some(([x, y]) => P.inside(x, y))) continue;
          line.forEach(([x, y], j) => {
            const [px, py] = P.at(x, y);
            if (j) path.lineTo(px, py);
            else path.moveTo(px, py);
          });
          if (close) path.closePath();
        }
        return path;
      };
      streams = trace(data!.context, false, true);
      lakes = trace(data!.lakes ?? [], true, false);
      // The first culvert shown alone: a full barrier near the middle of the basin.
      let best = Infinity;
      const mx = (Math.min(...Array.from(xy.filter((_, j) => j % 2 === 0))) + Math.max(...Array.from(xy.filter((_, j) => j % 2 === 0)))) / 2,
        my = (top + bottom) / 2;
      for (let i = 0; i < n; i++) {
        if (pts[i][2] !== 0) continue;
        const d = Math.hypot(xy[i * 2] - mx, xy[i * 2 + 1] - my);
        if (d < best) {
          best = d;
          first = i;
        }
      }
      let right = -Infinity;
      for (let i = 0; i < n; i++) right = Math.max(right, xy[i * 2]);
      bounds = { top, bottom, right };
      lakeLabels = (
        [
          ["Lake Washington", -122.255, 47.6],
          ["Lake Sammamish", -122.075, 47.56],
        ] as [string, number, number][]
      ).map(([name, x, y]) => {
        const [px, py] = P.at(x, y);
        return { name, x: px, y: py };
      });
      places = PLACES.map(([name, x, y]) => {
        const [px, py] = P.at(x, y);
        return { name, x: px, y: py };
      });
      shown = "";
    }
    function progress() {
      const r = sec.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, r.height - innerHeight));
    }
    function paint() {
      const p = progress();
      const reveal = clamp((p - 0.04) / 0.12);
      const color = clamp((p - 0.18) / 0.24) * 1.1;
      const focus = smooth(clamp((p - 0.44) / 0.12));
      const own = clamp((p - 0.64) / 0.2) * 1.1;
      const pulse = reveal < 1 ? ((performance.now() - t0) / 1400) % 1 : 0;
      const key = [reveal, color, focus, own, pulse].map((v) => v.toFixed(3)).join() + w;
      if (key === shown) return;
      shown = key;
      ctx.clearRect(0, 0, w, h);
      if (lakes) {
        ctx.fillStyle = "#8fc0b3";
        ctx.fill(lakes, "evenodd");
        ctx.strokeStyle = "#5f9a8c";
        ctx.lineWidth = 1;
        ctx.stroke(lakes);
      }
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = "#8fb4a8";
      ctx.lineWidth = 1;
      if (streams) ctx.stroke(streams);
      ctx.globalAlpha = 1;
      // Streams and lakes fade out past the surveyed area, so the basin has no hard edge.
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      const pad = 40;
      const top = ctx.createLinearGradient(0, bounds.top - pad, 0, bounds.top + 10);
      top.addColorStop(0, "#000");
      top.addColorStop(1, "#0000");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, bounds.top + 10);
      const bot = ctx.createLinearGradient(0, bounds.bottom - 10, 0, bounds.bottom + pad);
      bot.addColorStop(0, "#0000");
      bot.addColorStop(1, "#000");
      ctx.fillStyle = bot;
      ctx.fillRect(0, bounds.bottom - 10, w, h);
      const right = ctx.createLinearGradient(bounds.right - 10, 0, bounds.right + pad, 0);
      right.addColorStop(0, "#0000");
      right.addColorStop(1, "#000");
      ctx.fillStyle = right;
      ctx.fillRect(bounds.right - 10, 0, w, h);
      ctx.restore();
      const r = w <= 820 ? 2 : 2.7;
      for (let i = 0; i < n; i++) {
        const [, , s, o] = pts[i];
        // Dots arrive in a scattered order around the first one.
        const seen = i === first ? 1 : clamp((reveal - hash(i + 3) * 0.9) / 0.1);
        if (seen <= 0) continue;
        const ck = i === first ? 1 : smooth(clamp((color - sweep[i]) / 0.1));
        const bar = s < 2;
        let fill = ck < 1 ? mix("#b3ab92", RATING[s], ck) : RATING[s];
        let ring = 0;
        if (bar && own > 0) {
          const ok = smooth(clamp((own - sweep[i]) / 0.1));
          if (ok > 0) fill = mix(RATING[s], OWNER[o], ok);
          if (OWNER[o] === PRIVATE) ring = ok;
        }
        ctx.globalAlpha = (bar ? 1 : 1 - focus * 0.78) * seen;
        const rr = bar ? r * (1 + focus * 0.3) : r;
        ctx.beginPath();
        ctx.arc(xy[i * 2], xy[i * 2 + 1], rr, 0, Math.PI * 2);
        ctx.fillStyle = ring > 0 ? mix(RATING[s], "#efdfb9", ring) : fill;
        ctx.fill();
        if (ring > 0) {
          ctx.strokeStyle = PRIVATE;
          ctx.lineWidth = 1.6 * ring;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      if (reveal < 1) {
        // A ring on the first culvert while it is alone.
        const fx = xy[first * 2],
          fy = xy[first * 2 + 1];
        ctx.strokeStyle = RATING[0];
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = (1 - reveal) * (1 - pulse);
        ctx.beginPath();
        ctx.arc(fx, fy, 6 + pulse * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1 - reveal;
        ctx.beginPath();
        ctx.arc(fx, fy, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Lake names go over the dots, edged in the lake's own colour so they stay legible.
      ctx.font = `italic 400 ${w <= 820 ? 12 : 15}px News, Georgia, serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#8fc0b3";
      ctx.fillStyle = "#2f6d61";
      for (const lk of lakeLabels) {
        ctx.save();
        ctx.translate(lk.x, lk.y);
        ctx.rotate(-Math.PI / 2.3);
        ctx.strokeText(lk.name, 0, 0);
        ctx.fillText(lk.name, 0, 0);
        ctx.restore();
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `500 ${w <= 820 ? 9.5 : 11}px "IBM Plex Mono", monospace`;
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#efdfb9";
      ctx.fillStyle = "#2c4a44";
      for (const pl of places) {
        ctx.strokeText(pl.name.toUpperCase(), pl.x, pl.y);
        ctx.fillText(pl.name.toUpperCase(), pl.x, pl.y);
      }
      const total = pts.filter((c) => c[2] < 2).length;
      const shownCount = p < 0.04 ? 1 : reveal < 1 ? Math.max(1, Math.round(n * reveal)) : Math.round(n + (total - n) * focus);
      if (num.current) num.current.textContent = shownCount.toLocaleString("en-US");
      const st: Step = own > 0.15 ? "owners" : focus >= 1 ? "barriers" : focus > 0 ? "down" : p < 0.04 ? "one" : color <= 0 ? "reveal" : "all";
      if (st !== stepNow) {
        stepNow = st;
        setStep(st);
      }
    }
    function loop() {
      frame = requestAnimationFrame(loop);
      paint();
    }
    const ro = new ResizeObserver(() => {
      size();
      paint();
    });
    ro.observe(el);
    size();
    const io = new IntersectionObserver(([en]) => {
      cancelAnimationFrame(frame);
      if (en.isIntersecting) frame = requestAnimationFrame(loop);
      else paint();
    });
    io.observe(sec);
    document.fonts?.ready.then(() => {
      shown = "";
      paint();
    });
    return () => {
      ro.disconnect();
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [data]);

  return (
    <section id="count" ref={section} className={"tally paper" + (failed && !data ? " is-failed" : "")} data-step={step} aria-labelledby="count-sr">
      {/* The scroll steps change the visible copy; screen readers get every fact once, in order. */}
      <div className="sr-only">
        <h2 id="count-sr">Culverts east of Seattle</h2>
        {data && (
          <p>
            WDFW has surveyed {data.culverts.length.toLocaleString("en-US")} road culverts here. {blocked} were rated a total or partial barrier to
            fish. {pub} of those are on public roads (cities {by(0)}, the county {by(1)}, the state {by(3)}) and {priv} on private
            roads; {blocked - pub - priv} have another or no recorded owner. A 2013 federal court order sets deadlines only for state-owned
            culverts, like these {by(3)}. The other {blocked - by(3)} have none.
          </p>
        )}
      </div>
      <div className="tally-pin" aria-hidden={!failed || !!data}>
        <canvas
          ref={canvas}
        />
        {failed && !data && (
          <p className="tally-failed" role="status">
            The culvert map didn’t load.{" "}
            <button className="text-btn" onClick={() => location.reload()}>
              Reload the page
            </button>
          </p>
        )}
        <div className="tally-copy" hidden={failed && !data}>
          <div className="count-stage">
            <h2 id="count-h">
              <span className="count-num" ref={num}>
                {n.toLocaleString("en-US")}
              </span>
              <span className="count-label">
                <span className="when-one">
                  culvert like that one
                </span>
                <span className="when-all">
                  culverts east of Seattle
                </span>
                <span className="when-barriers">
                  of the {n.toLocaleString("en-US")} are rated barriers to fish
                </span>
              </span>
            </h2>
            <div className="tally-key" aria-hidden="true">
              {RATING_LABELS.map((l, i) => (
                <span key={l} className={i < 2 ? "is-barrier" : "rest"}>
                  <i style={{ background: RATING[i] }} />
                  {l}
                </span>
              ))}
            </div>
          </div>
          <div className="owner-stage">
            <dl className="owners">
              <div style={{ "--c": PUBLIC } as CSSProperties}>
                <dt>on public roads</dt>
                <dd>{pub}</dd>
              </div>
              <div style={{ "--c": PRIVATE } as CSSProperties}>
                <dt>on private roads</dt>
                <dd>{priv}</dd>
              </div>
            </dl>
            <p className="owners-why">
              A 2013 federal court order sets deadlines only for state-owned culverts, like these <b>{by(3)}</b>. The other {blocked - by(3)} have none.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function mix(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return "rgb(" + pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(",") + ")";
}
