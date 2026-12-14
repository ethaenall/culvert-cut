import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, MapPin, X } from "lucide-react";
import { River } from "./River";
import { Tally, type TallyData } from "./Tally";
import { Choice } from "./Choice";
import { Check } from "./Check";

const sources = [
  ["South Puget Sound Salmon Enhancement Group", "https://spsseg.org/fish-passage-projects/", "How culverts can block fish passage"],
  ["NOAA Fisheries", "https://www.fisheries.noaa.gov/species/sockeye-salmon", "Sockeye migration and spawning"],
  [
    "Washington Department of Fish and Wildlife",
    "https://geodataservices.wdfw.wa.gov/arcgis/rest/services/ApplicationServices/FP_Sites/MapServer",
    "Fish passage site inventory",
  ],
  [
    "King County",
    "https://services.arcgis.com/Ej0PsM5Aw677QF1W/arcgis/rest/services/WTRCRS_LINE_176/FeatureServer/0",
    "Stream centerlines",
  ],
  [
    "Washington State Legislature",
    "https://leg.wa.gov/media/jycnp0ub/1fishinjunction.pdf",
    "Chronology of the 2013 federal culvert injunction, which covers state-owned culverts",
  ],
  ["OpenStreetMap contributors (ODbL)", "https://www.openstreetmap.org/relation/2793848", "Lake Washington and Lake Sammamish outlines"],
];
function About({ date }: { date?: string }) {
  const day = new Date((date ?? "2026-09-19") + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return (
    <>
      <div className="plate">About Culvert Cut</div>
      <h2>
        Where this <em>comes from.</em>
      </h2>
      <p>
        An independent project by Ethan Birchenall. The map, counts, owners and fixes use a {day} snapshot of WDFW fish
        passage sites in the part of the Lake Washington, Cedar and Sammamish basin (WRIA 8) east of Seattle, between
        Renton and Woodinville. Survey dates vary, so a rating describes a culvert when it was surveyed. A barrier is a
        culvert rated a total or partial barrier to fish. “Fixed” counts culverts with a recorded correction year that are
        now rated passable; repairs without a recorded year are not counted, so it is a floor. The court order is the 2013 federal injunction in United States v. Washington, which requires
        state agencies, not cities, counties or private owners, to correct barrier culverts by a deadline.
      </p>
      <p>The river at the top and the example creek are illustrations; their distances are invented.</p>
      <h3>Sources</h3>
      {sources.map(([name, url, detail]) => (
        <a className="source" key={detail} href={url} target="_blank" rel="noreferrer">
          <span>
            {name}
            <small>{detail}</small>
          </span>
          <ArrowUpRight size={18} />
        </a>
      ))}
    </>
  );
}

// The river's skyline, closing the page: ridges and firs in the scene's own colours.
function hash(i: number) {
  const v = Math.sin(i * 91.7 + 7.3) * 43758.5453;
  return v - Math.floor(v);
}
function ridge(base: number, amp: number, seed: number) {
  let d = `M0 260 L0 ${base}`;
  for (let x = 0; x <= 1440; x += 40) d += ` L${x} ${(base - Math.sin(x / 210 + seed) * amp - Math.sin(x / 77 + seed * 3) * amp * 0.35).toFixed(1)}`;
  return d + " L1440 260 Z";
}
// Firs drawn the way the river canvas draws them: seven drooping tiers and a trunk.
function firs(count: number, base: number, min: number, max: number, seed: number) {
  let d = "";
  const f = (v: number) => v.toFixed(1);
  for (let i = 0; i < count; i++) {
    const x = hash(i + seed) * 1440,
      h = min + hash(i * 3 + seed) * (max - min),
      tiers = 7;
    for (let b = 0; b < tiers; b++) {
      const top = base - h + (b * h) / (tiers + 0.6);
      const w = h * (0.09 + b * 0.035) * (0.9 + hash(i * 17 + b) * 0.2);
      d += `M${f(x)} ${f(top)} L${f(x - w)} ${f(top + h * 0.26)} L${f(x - w * 0.35)} ${f(top + h * 0.22)} L${f(x + w * 0.35)} ${f(top + h * 0.22)} L${f(x + w)} ${f(top + h * 0.26)} Z `;
    }
    d += `M${f(x - h * 0.012)} ${f(base - h * 0.2)} h${f(h * 0.024)} v${f(h * 0.22)} h${f(-h * 0.024)} Z `;
  }
  return d;
}
// A run of sockeye under the closing horizon.
const RUN = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ y: 286 + hash(i + 70) * 30, s: 0.8 + hash(i + 80) * 0.35, d: 16 + hash(i + 90) * 10, o: hash(i + 99) * 26, x: 80 + i * 200 + hash(i + 60) * 80 }));
const HORIZON = {
  far: ridge(150, 26, 1),
  mid: ridge(178, 18, 4),
  trees: firs(46, 224, 50, 110, 11),
  near: ridge(212, 8, 7),
  front: firs(12, 262, 110, 190, 31),
};
function Horizon() {
  return (
    <svg className="horizon" viewBox="0 0 1440 330" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {/* The river's palette: haze between the ridges, a lit water column, grain over all of it. */}
      <defs>
        <linearGradient id="hz-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#efdfb9" stopOpacity="0" />
          <stop offset="1" stopColor="#efdfb9" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="hz-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f8f80" />
          <stop offset="1" stopColor="#1d4d45" />
        </linearGradient>
        <linearGradient id="hz-fade-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.25" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id="hz-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="1440" height="330">
          <rect width="1440" height="330" fill="url(#hz-fade-g)" />
        </mask>
        <filter id="hz-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0.22 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <path d={HORIZON.far} fill="#a7bba9" />
      <rect y="120" width="1440" height="110" fill="url(#hz-haze)" />
      <path d={HORIZON.mid} fill="#86a395" />
      <rect y="170" width="1440" height="80" fill="url(#hz-haze)" />
      <path d={HORIZON.trees} fill="#2e5249" />
      <path d={HORIZON.near} fill="#2e5249" />
      <path d={HORIZON.front} fill="#17342e" />
      <rect y="250" width="1440" height="80" fill="#17342e" />
      <path d="M0 268 Q360 262 720 268 T1440 268 V330 H0Z" fill="url(#hz-water)" />
      <path d="M0 268 Q360 262 720 268 T1440 268" fill="none" stroke="#bfe3d6" strokeWidth="1.5" opacity="0.7" />
      {/* Grain fades in below the top edge, so there is no seam against the paper above. */}
      <rect width="1440" height="330" filter="url(#hz-grain)" opacity="0.9" mask="url(#hz-fade)" style={{ mixBlendMode: "multiply" }} />
      {RUN.map((f, i) => (
        <g key={i} className="run-fish" style={{ animationDuration: f.d + "s", animationDelay: -f.o + "s", "--x": f.x + "px" } as CSSProperties}>
          <g transform={`translate(0 ${f.y}) scale(${f.s})`}>
            <path d="M-26 1 C-16 -6 -4 -11 8 -9 C15 -8 21 -4 25 0 C21 4 14 6 6 6.5 C-6 7 -16 5 -26 1Z" fill="#e5533a" />
            <path d="M-24 1 L-36 -7 L-32 1 L-36 9Z" fill="#c4442a" />
            <path d="M-6 -10 L2 -15 L4 -9Z" fill="#c4442a" />
            <path d="M10 -8.6 C17 -7 22 -3.5 25 0 C22 3.5 17 5.5 10 6.2 C8 2 8 -4 10 -8.6Z" fill="#4d6b3a" />
            <path d="M-20 3 C-8 5.5 4 6 16 4" stroke="#ffd9c2" strokeWidth="1" fill="none" opacity="0.5" />
            <circle cx="18" cy="-2.5" r="1.2" fill="#10201c" />
          </g>
        </g>
      ))}
    </svg>
  );
}

export default function Story() {
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [data, setData] = useState<TallyData | null>(null);
  const [failed, setFailed] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const fixed = data?.fixed ?? { count: 38, first: 1986, last: 2025 };
  const toGo = data ? data.culverts.filter((c) => c[2] < 2).length : 825;
  function about() {
    modal.current?.showModal();
    modal.current!.scrollTop = 0;
  }
  useEffect(() => {
    const ac = new AbortController();
    fetch("./data/story.json", { signal: ac.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(setData)
      .catch(() => {
        if (!ac.signal.aborted) setFailed(true);
      });
    return () => ac.abort();
  }, []);
  useEffect(() => {
    const id = location.hash.slice(1);
    const anchor = id && document.getElementById(id);
    if (anchor && scrollY === 0) anchor.scrollIntoView({ behavior: "instant" });
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setPaused(motion.matches);
    motion.addEventListener("change", change);
    return () => motion.removeEventListener("change", change);
  }, []);
  return (
    <div className={"river-story" + (paused ? " still" : "")}>
      <a className="skip" href="#count">
        Skip the animation
      </a>
      <main>
        <River paused={paused} onToggle={() => setPaused(!paused)} />
        <Tally data={data} failed={failed} />
        <Choice paused={paused} />
        <Check />
        <section id="end" className="end paper" aria-labelledby="end-h">
          <div className="end-body">
            <h2 id="end-h">
              {fixed.count} fixes on record since {fixed.first}.
              <br />
              {toGo} to go.
            </h2>
            <p className="end-where">Culverts east of Seattle · fixes recorded by WDFW, {fixed.first}–{fixed.last}</p>
            <div className="end-actions">
              <a className="cta" href="?view=map&culverts=1&barriers=1&near=1">
                <MapPin size={18} /> Find the ones near you
              </a>
              <a className="cta ghost" href="?view=map&culverts=1&barriers=1">
                See all {toGo}
              </a>
            </div>
            <p className="end-note">Each record names who owns the road and drafts a note you can send them.</p>
          </div>
          <Horizon />
          <footer className="story-foot">
            <span className="wordmark">Culvert Cut</span>
            <button onClick={about}>Sources</button>
            <a href="?view=lab">Evidence lab</a>
            <a href="https://birchenall.dev" target="_blank" rel="noopener">
              birchenall.dev ↗
            </a>
            <a href="#river">Back to top</a>
          </footer>
        </section>
      </main>
      <dialog
        ref={modal}
        className="story-modal"
        aria-label="About and sources"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div>
          <button className="close-modal" aria-label="Close" onClick={() => modal.current?.close()}>
            <X size={20} />
          </button>
          <About date={data?.date} />
        </div>
      </dialog>
      {/* A dog-eared corner of the page: peel it to reach the maker's other work. */}
      <a className="fold" href="https://birchenall.dev" target="_blank" rel="noopener" aria-label="More work by the maker, at birchenall.dev (opens in a new tab)">
        <span aria-hidden="true">birchenall.dev ↗</span>
      </a>
    </div>
  );
}
