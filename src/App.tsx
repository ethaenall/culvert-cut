import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Droplets,
  Fish,
  LocateFixed,
  Mail,
  Search,
  Upload,
  X,
} from "lucide-react";
import BasinMap, { Glyph } from "./Map";
import EvidenceLab from "./EvidenceLab";
import {
  answer,
  briefing,
  distance,
  recipient,
  filterSites,
  firstFlush,
  retrieve,
  type Site,
  type Collection,
  type Snippet,
  type Sentence,
} from "./domain";
type Story = {
  title: string;
  description: string;
  tag: string;
  siteId: string | null;
  coordinates: number[];
  illustrative: boolean;
  compareSiteId?: string;
};
type Bundle = {
  sites: Site[];
  stories: Story[];
  snippets: Snippet[];
  manifest: { retrievedAt: string };
};
type LayerName = "streams" | "lakes" | "coho" | "impaired";
const BASE = import.meta.env.BASE_URL;
const getJSON = (file: string) =>
  fetch(`${BASE}data/${file}`).then((r) => {
    if (!r.ok) throw Error(file);
    return r.json();
  });
const STATUSES = ["total", "partial", "passable", "unknown"] as const;
const labels: Record<string, string> = {
  total: "Blocked",
  partial: "Partly blocked",
  passable: "Open",
  unknown: "Not rated",
};
const layerNames: Record<LayerName, string> = {
  streams: "streams",
  lakes: "lakes",
  coho: "coho habitat",
  impaired: "polluted waters",
};
const fmt = (n: number) => n.toLocaleString("en-US");
const isCulvert = (s: Site) => s.properties.feature === "Culvert";
const isBarrier = (s: Site) =>
  s.properties.status === "total" || s.properties.status === "partial";
const publicOwners = new Set(["City", "County", "State", "Tribal"]);
function Toggle({
  label,
  checked,
  onChange,
  title,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
  title?: string;
}) {
  return (
    <label className="toggle-row" title={title}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}
/** WDFW writes "unnamed" for creeks without a name; say so in words. */
const streamName = (s: string) => (/^unnamed/i.test(s) ? "Unnamed stream" : s);
export default function App({ initialTab }: { initialTab: string }) {
  const params = useMemo(() => new URLSearchParams(location.search), []);
  const [data, setData] = useState<Bundle | null>(null),
    [layers, setLayers] = useState<Partial<Record<LayerName, Collection>>>(
      {},
    ),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<Site | null>(null),
    [focus, setFocus] = useState<number[] | null>(null),
    [story, setStory] = useState<Story | null>(null);
  const [barriers, setBarriers] = useState(params.get("barriers") === "1"),
    [fish, setFish] = useState(false),
    [culverts, setCulverts] = useState(params.get("culverts") === "1"),
    [near, setNear] = useState<number[] | null>(null),
    [search, setSearch] = useState(""),
    [showCoho, setShowCoho] = useState(false),
    [showImpaired, setShowImpaired] = useState(false),
    [rain, setRain] = useState(false),
    [showFlush, setShowFlush] = useState(false),
    // Set when location was refused and the search fell back to a landmark.
    [nearPlace, setNearPlace] = useState<string | null>(null),
    [tab, setTab] = useState(initialTab),
    [toast, setToast] = useState(""),
    [question, setQuestion] = useState(""),
    [response, setResponse] = useState<Sentence[]>([]),
    [asking, setAsking] = useState(false),
    [localModel, setLocalModel] = useState(false),
    [modelStatus, setModelStatus] = useState("template fallback"),
    [showSources, setShowSources] = useState(false),
    [listOpen, setListOpen] = useState(false),
    [photoCount, setPhotoCount] = useState(0);
  const requested = useRef(new Set<LayerName>()),
    autoNear = useRef(params.get("near") === "1");
  useEffect(() => {
    Promise.all(
      ["sites.geojson", "stories.json", "snippets.json", "manifest.json"].map(
        getJSON,
      ),
    )
      .then(([s, stories, snippets, manifest]) => {
        const id = params.get("site");
        const target = s.features.find(
          (item: Site) => item.properties.id === id,
        );
        if (target) choose(target);
        setData({ sites: s.features, stories, snippets, manifest });
      })
      .catch(() =>
        setError(
          "The bundled records could not be loaded. Reload the page, or run npm run dev from the project folder.",
        ),
      );
    try {
      setPhotoCount(
        JSON.parse(localStorage.getItem("culvert-reports") || "[]").length,
      );
    } catch {
      /* private storage unavailable */
    }
  }, []);
  // Heavy overlays load on demand: streams and lakes once the map is shown,
  // coho (9.5 MB) and polluted waters (3 MB) only when first switched on.
  const need = useCallback((name: LayerName) => {
    if (requested.current.has(name)) return;
    requested.current.add(name);
    getJSON(`${name}.geojson`)
      .then((c: Collection) => setLayers((l) => ({ ...l, [name]: c })))
      .catch(() => {
        requested.current.delete(name);
        if (name === "coho") setShowCoho(false);
        if (name === "impaired") setShowImpaired(false);
        setToast(
          `The ${layerNames[name]} layer didn’t load. Check your connection and switch it on again.`,
        );
      });
  }, []);
  useEffect(() => {
    if (tab !== "lab") {
      need("lakes");
      need("streams");
    }
  }, [tab, need]);
  useEffect(() => {
    if (showCoho) need("coho");
  }, [showCoho, need]);
  useEffect(() => {
    if (showImpaired) need("impaired");
  }, [showImpaired, need]);
  useEffect(() => {
    if (data && autoNear.current) {
      autoNear.current = false;
      locate();
    }
  }, [data]);
  // Keep the address bar in step with the view and its main filters so a
  // reload or a shared link opens the same map.
  useEffect(() => {
    if (!data) return;
    const q = new URLSearchParams(location.search);
    q.set("view", tab === "lab" ? "lab" : "map");
    const flag = (key: string, on: boolean) =>
      on ? q.set(key, "1") : q.delete(key);
    flag("culverts", tab !== "lab" && culverts);
    flag("barriers", tab !== "lab" && barriers);
    flag("near", tab !== "lab" && !!near);
    if (tab !== "lab" && selected) q.set("site", selected.properties.id);
    else q.delete("site");
    if (tab !== "lab") q.delete("case");
    const next = `?${q.toString().replaceAll("%2C", ",")}`;
    if (next !== location.search) history.replaceState(null, "", next);
  }, [data, tab, culverts, barriers, near, selected]);
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute("content");
    meta?.setAttribute("content", "#efe4c8");
    return () => {
      if (before) meta?.setAttribute("content", before);
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  // Keyboard focus follows the panels: into a drawer when it opens, back to what opened it when it closes.
  const listButton = useRef<HTMLButtonElement>(null),
    drawerClose = useRef<HTMLButtonElement>(null),
    opener = useRef<HTMLElement | null>(null);
  const drawerOpen = !!(selected || story);
  useEffect(() => {
    if (drawerOpen) {
      const a = document.activeElement as HTMLElement | null;
      if (!opener.current && a && a !== document.body && !a.closest(".drawer")) opener.current = a;
      drawerClose.current?.focus({ preventScroll: true });
      return;
    }
    const back = opener.current;
    opener.current = null;
    if (back?.isConnected) back.focus({ preventScroll: true });
  }, [drawerOpen, selected, story]);
  function closeDrawer() {
    setSelected(null);
    setStory(null);
  }
  function closeList() {
    setListOpen(false);
    listButton.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!showSources && !listOpen && !drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showSources) setShowSources(false);
      else if (drawerOpen) closeDrawer();
      else closeList();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [showSources, listOpen, drawerOpen]);
  useEffect(() => {
    if ((selected || story) && matchMedia("(max-width:760px), (max-height:560px)").matches) {
      document.querySelector(".map-area")?.scrollIntoView({ block: "start" });
    }
  }, [selected, story]);
  const base = useMemo(
    () =>
      filterSites(data?.sites || [], {
        barriers: false,
        fish,
        culverts: false,
        near,
        search,
      }),
    [data, fish, near, search],
  );
  // "Culverts only" means WDFW FeatureType "Culvert" exactly, and "Barriers
  // only" means rated total or partial — the same rules the story counts with.
  const pool = useMemo(
    () => (culverts ? base.filter(isCulvert) : base),
    [base, culverts],
  );
  const visible = useMemo(() => {
    const v = barriers ? pool.filter(isBarrier) : pool;
    // Near me: nearest first, so the records list starts with the closest crossing.
    return near
      ? [...v].sort(
          (a, b) =>
            distance(a.geometry.coordinates, near) -
            distance(b.geometry.coordinates, near),
        )
      : v;
  }, [pool, barriers, near]);
  function choose(s: Site) {
    // A row in the list unmounts when the list closes, so the way back is the list's own button.
    if (!opener.current) {
      const a = document.activeElement as HTMLElement | null;
      opener.current = a?.closest(".records-panel") ? listButton.current : a && a !== document.body ? a : null;
    }
    setSelected(s);
    setFocus(s.geometry.coordinates);
    setStory(null);
    setListOpen(false);
  }
  function locate() {
    if (near) {
      setNear(null);
      return;
    }
    const fallback = () => {
      setNear([-122.0356, 47.6163]);
      setFocus([-122.0356, 47.6163, 5]);
      setNearPlace("Sammamish City Hall");
      setToast(
        "Location unavailable. Showing 5 km around Sammamish City Hall instead.",
      );
    };
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const loc = [p.coords.longitude, p.coords.latitude];
        setNear(loc);
        setFocus([...loc, 5]);
        setNearPlace(null);
        setToast(
          "Showing records within 5 km. Your location stays in this tab.",
        );
      },
      fallback,
      { timeout: 6000 },
    );
  }
  async function ask(q = question) {
    if (!data || !q.trim()) return;
    setQuestion(q);
    setAsking(true);
    setModelStatus("template fallback");
    let result = answer(q, data.sites, data.snippets, selected);
    if (localModel) {
      try {
        const r = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: q,
            context: retrieve(q, data.sites, data.snippets, selected),
          }),
          signal: AbortSignal.timeout(60000),
        });
        if (!r.ok) throw Error();
        const body = await r.json();
        if (!Array.isArray(body.sentences)) throw Error();
        result = body.sentences;
        setModelStatus(body.mode);
      } catch {
        setToast("Local model unavailable, so the answer uses grounded templates.");
      }
    }
    setResponse(result);
    setAsking(false);
  }
  async function copy() {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(briefing(selected));
      setToast("Note copied. Paste it into an email.");
    } catch {
      setToast("Clipboard unavailable. The note is open below; select it and copy it by hand.");
      document.querySelector<HTMLDetailsElement>(".drawer details")?.setAttribute("open", "");
    }
  }
  async function photo(file?: File) {
    if (!file || !selected) return;
    if (!file.type.startsWith("image/")) {
      setToast("Choose an image file.");
      return;
    }
    if (file.size > 1500000) {
      setToast("Choose an image smaller than 1.5 MB for local storage.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const reports = JSON.parse(
          localStorage.getItem("culvert-reports") || "[]",
        );
        reports.push({
          siteId: selected.properties.id,
          createdAt: new Date().toISOString(),
          image: reader.result,
          status: "queued locally (mock)",
        });
        localStorage.setItem("culvert-reports", JSON.stringify(reports));
        setPhotoCount(reports.length);
        setToast("Photo queued on this device only. Nothing was submitted.");
      } catch {
        setToast("Local storage is unavailable or full, so the photo was not saved.");
      }
    };
    reader.readAsDataURL(file);
  }
  if (error)
    return (
      <main className="loading">
        <span className="wordmark" translate="no">
          Culvert Cut
        </span>
        <p role="alert">{error}</p>
        <button className="cta" onClick={() => location.reload()}>
          Reload
        </button>
        <a className="text-link" href={BASE}>
          Back to story
        </a>
      </main>
    );
  if (!data)
    return (
      <main className="loading">
        <span className="wordmark" translate="no">
          Culvert Cut
        </span>
        <p>Loading the basin’s official records…</p>
      </main>
    );
  const p = selected?.properties;
  const counts = Object.fromEntries(
    STATUSES.map((k) => [
      k,
      visible.filter((s) => s.properties.status === k).length,
    ]),
  ) as Record<(typeof STATUSES)[number], number>;
  const noun = culverts ? "culvert" : "crossing";
  const plural = (n: number) => (n === 1 ? noun : `${noun}s`);
  const scope = [
    near && "within 5 km",
    fish && "with fish use recorded",
    search.trim() && `matching “${search.trim()}”`,
  ]
    .filter(Boolean)
    .join(", ");
  const headline = barriers
    ? visible.length === 1
      ? `${noun} rated a barrier`
      : `${noun}s rated barriers`
    : `${plural(visible.length)} on record`;
  const sub = barriers
    ? `${fmt(counts.total)} blocked and ${fmt(counts.partial)} partly blocked, out of ${fmt(pool.length)} ${plural(pool.length)}${scope ? ` ${scope}` : ""}.`
    : `${fmt(counts.total)} blocked, ${fmt(counts.partial)} partly blocked, ${fmt(counts.passable)} open and ${fmt(counts.unknown)} not rated${scope ? `, ${scope}` : ""}.`;
  // The story counts culverts only; say why the unfiltered map shows more.
  const mix = culverts
    ? ""
    : `Crossings include ${fmt(data.sites.filter((s) => s.properties.feature === "Culvert").length)} culverts, plus dams, fishways and other structures.`;
  const viewButton = (id: string, label: string) => (
    <button
      className={tab === id ? "active" : ""}
      aria-pressed={tab === id}
      onClick={() => setTab(id)}
    >
      {label}
    </button>
  );
  return (
    <div className="app">
      <header className="topbar">
        <span className="wordmark" translate="no">
          Culvert Cut
        </span>
        <a className="back-link" href={BASE}>
          <ArrowLeft size={17} aria-hidden="true" />
          Back to story
        </a>
        <nav aria-label="Views">
          {viewButton("explore", "Explore the basin")}
          {viewButton("ask", "Ask this basin")}
          {viewButton("lab", "Evidence lab")}
        </nav>
      </header>
      {tab === "lab" ? (
        <EvidenceLab
          sites={data.sites}
          onExplore={(id) => {
            setTab("explore");
            if (id) {
              const s = data.sites.find((s) => s.properties.id === id);
              if (s) choose(s);
            }
          }}
        />
      ) : (
        <div className={`workspace ${tab}`}>
          {tab === "explore" && (
            <section className="tally-panel" aria-labelledby="count-heading">
              <p
                className="kicker"
                title="Washington’s Water Resource Inventory Area 8 (WRIA 8)"
              >
                Lake Washington area · WDFW records
              </p>
              <div aria-live="polite" aria-atomic="true">
                <h1 id="count-heading">
                  <span className="tally-num">{fmt(visible.length)}</span>{" "}
                  <span className="tally-words">{headline}</span>
                </h1>
                <p className="tally-sub">{sub}</p>
                {mix && <p className="tally-sub">{mix}</p>}
              </div>
              <ul className="legend" aria-label="Map key">
                {STATUSES.map((k) => (
                  <li key={k}>
                    <Glyph status={k} />
                    {labels[k]}
                  </li>
                ))}
              </ul>
              <button
                ref={listButton}
                className="list-button"
                aria-expanded={listOpen}
                onClick={() => setListOpen(!listOpen)}
              >
                Browse records <ChevronDown size={16} aria-hidden="true" />
              </button>
            </section>
          )}
          <aside className="sidebar">
            {tab === "explore" ? (
              <>
                <label className="search">
                  <Search size={17} aria-hidden="true" />
                  <input
                    type="search"
                    name="site-search"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="Search stream or Site ID"
                    placeholder="Stream, road or site ID…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                    >
                      <X size={16} />
                    </button>
                  )}
                </label>
                <h2 className="section-label">Filter</h2>
                <Toggle
                  label="Culverts only"
                  checked={culverts}
                  onChange={() => setCulverts(!culverts)}
                />
                <Toggle
                  label="Barriers only"
                  checked={barriers}
                  onChange={() => setBarriers(!barriers)}
                />
                <Toggle
                  label="Fish use recorded"
                  checked={fish}
                  onChange={() => setFish(!fish)}
                />
                <button
                  className={`near-button ${near ? "chosen" : ""}`}
                  aria-pressed={!!near}
                  onClick={locate}
                >
                  <LocateFixed size={17} aria-hidden="true" />
                  {near
                    ? `Within 5 km${nearPlace ? ` of ${nearPlace}` : ""} · clear`
                    : "Find crossings near me"}
                </button>
                <h2 className="section-label">Map layers</h2>
                <Toggle
                  label="Coho potential / access"
                  checked={showCoho}
                  onChange={() => setShowCoho(!showCoho)}
                />
                {showCoho && !layers.coho && (
                  <p className="layer-note">Loading coho habitat…</p>
                )}
                {showCoho && layers.coho && (
                  <p className="layer-note">
                    <i className="line accessible" /> reachable{" "}
                    <i className="line partial" /> partly reachable{" "}
                    <i className="line total" /> cut off. Thicker lines mean
                    more modeled coho habitat. Most access values in this
                    snapshot are missing, and potential is not observed fish.
                  </p>
                )}
                <Toggle
                  label="Polluted waters"
                  title="Washington Ecology’s 303(d) list of impaired waters"
                  checked={showImpaired}
                  onChange={() => setShowImpaired(!showImpaired)}
                />
                {showImpaired && (
                  <p className="layer-note">
                    {layers.impaired
                      ? "Ecology assessment areas, all listed pollutants. Open a water-quality field note or ask about temperature."
                      : "Loading polluted waters…"}
                  </p>
                )}
                <Toggle
                  label="Rain runoff reminder (demo)"
                  checked={showFlush}
                  onChange={() => setShowFlush(!showFlush)}
                />
                <div className="stories-heading">
                  <h2 className="section-label">Field notes</h2>
                  <span>12 places to start</span>
                </div>
                <div className="story-list">
                  {data.stories.map((s) => (
                    <button
                      key={s.title}
                      className="story-row"
                      onClick={() => {
                        setStory(s);
                        setSelected(
                          s.siteId
                            ? data.sites.find(
                                (x) => x.properties.id === s.siteId,
                              ) || null
                            : null,
                        );
                        setFocus(s.coordinates);
                        if (s.tag === "Water quality") setShowImpaired(true);
                      }}
                    >
                      <span>
                        <strong>{s.title}</strong>
                        <small>{s.tag}</small>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="ask-panel">
                <p className="kicker">
                  <span className="model-dot" /> {modelStatus}
                </p>
                <h1>Ask about a stream or site</h1>
                <p>
                  Ask about a stream, a site ID, or what an official record
                  means. Each answer cites the record it came from.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask();
                  }}
                >
                  <textarea
                    aria-label="Ask this basin"
                    name="question"
                    autoComplete="off"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="What do we know about Zackuse Creek?"
                    maxLength={1500}
                  />
                  <button
                    className="cta"
                    disabled={asking || !question.trim()}
                  >
                    {asking ? "Retrieving…" : "Ask the basin"}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </form>
                <div className="suggestions">
                  {[
                    "Explain Zackuse Creek",
                    "Sammamish River temperature",
                    "What is first flush?",
                  ].map((q) => (
                    <button key={q} onClick={() => ask(q)}>
                      {q}
                    </button>
                  ))}
                </div>
                <div className="ask-answer" aria-live="polite">
                  {response.map((r, i) => (
                    <p key={i}>
                      {r.text}{" "}
                      <a
                        className="citation"
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {r.cite} ↗
                      </a>
                    </p>
                  ))}
                </div>
                <Toggle
                  label="Use optional local model"
                  checked={localModel}
                  onChange={() => setLocalModel(!localModel)}
                />
                <p className="layer-note">
                  No external AI services. Each answer uses retrieved records,
                  and missing evidence stays unknown.
                </p>
              </div>
            )}
            <footer className="side-foot">
              <button onClick={() => setShowSources(true)}>
                Sources & limitations
              </button>
              <a href="https://birchenall.dev" target="_blank" rel="noopener">
                birchenall.dev ↗
              </a>
              <span>Built for NextStep Hacks 2026</span>
            </footer>
          </aside>
          <main className="map-area">
            <BasinMap
              sites={visible}
              streams={layers.streams || null}
              lakes={layers.lakes || null}
              coho={layers.coho || null}
              impaired={layers.impaired || null}
              showCoho={showCoho}
              showImpaired={showImpaired}
              selected={selected}
              onSelect={choose}
              focus={focus}
              drawerOpen={!!(selected || story)}
            />
            {showFlush && (
              <div className="map-top">
                <button
                  className={`demo-button ${rain ? "chosen" : ""}`}
                  aria-pressed={rain}
                  onClick={() => setRain(!rain)}
                >
                  <Droplets size={16} aria-hidden="true" /> Simulate rain
                  (demo)
                </button>
              </div>
            )}
            {showFlush && firstFlush(rain, 6) && (
              <div className="flush-banner" role="status">
                <Droplets size={20} aria-hidden="true" />
                <div>
                  <strong>
                    Rain runoff reminder <span className="demo-tag">Demo</span>
                  </strong>
                  <p>
                    The first rain after a dry spell washes street grime into
                    creeks. Don’t wash the car into the storm drain.
                  </p>
                  <small>
                    Shown because Simulate rain is on and 6 dry days are
                    assumed. Not a forecast or a sensor reading.
                  </small>
                </div>
              </div>
            )}
            {listOpen && (
              <section className="records-panel" aria-label="Crossing records">
                <div className="drawer-top">
                  <h2>Crossing records</h2>
                  <button
                    className="icon-button"
                    aria-label="Close crossing list"
                    onClick={closeList}
                  >
                    <X size={20} />
                  </button>
                </div>
                <p>
                  {fmt(visible.length)} matching records. Search a stream or
                  site ID to narrow the list.
                </p>
                {visible.length === 0 ? (
                  <p>No records match these filters.</p>
                ) : (
                  visible.slice(0, 150).map((s) => (
                    <button
                      className="record-row"
                      key={s.properties.id}
                      onClick={() => choose(s)}
                    >
                      <Glyph status={s.properties.status} />
                      <span>
                        {streamName(s.properties.stream)}
                        <small>
                          {s.properties.id} · {s.properties.road}
                        </small>
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ))
                )}
                {visible.length > 150 && (
                  <p>
                    Showing the first 150. Search to find any other record.
                  </p>
                )}
              </section>
            )}
            {(selected || story) && (
              <section className="drawer" aria-label="Crossing details">
                <div className="drawer-top">
                  <span className="kicker">
                    {story ? "Field note" : "State fish passage record"}
                  </span>
                  <button
                    className="icon-button"
                    ref={drawerClose}
                    aria-label="Close details"
                    onClick={closeDrawer}
                  >
                    <X size={20} />
                  </button>
                </div>
                {story && (
                  <div className="story-detail">
                    <span className="pill">{story.tag}</span>
                    <h2>{story.title}</h2>
                    <p>{story.description}</p>
                    {story.illustrative && (
                      <small>
                        Illustrative pin, not yet joined to a record. The
                        location is approximate.
                      </small>
                    )}
                    {story.compareSiteId && (
                      <button
                        className="outline"
                        onClick={() =>
                          choose(
                            data.sites.find(
                              (s) => s.properties.id === story.compareSiteId,
                            )!,
                          )
                        }
                      >
                        Compare City-owned crossing{" "}
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
                {p && selected && (
                  <>
                    <span className={`status-pill ${p.status}`}>
                      <Glyph status={p.status} />
                      {labels[p.status]}
                    </span>
                    <h2>{streamName(p.stream)}</h2>
                    <p className="road">{p.road}</p>
                    <div className="site-id">
                      Site {p.id}
                      <span>
                        {selected.geometry.coordinates[1].toFixed(5)},{" "}
                        {selected.geometry.coordinates[0].toFixed(5)}
                      </span>
                    </div>
                    <dl>
                      {[
                        ["Feature type", p.feature],
                        ["Area", "Lake Washington watershed"],
                        ["Fish use", p.fishUse],
                        ["Fish observed", "Not supplied"],
                        ["Potential species", p.PotentialSpecies || "Unknown"],
                        ["Creek above", "Not assessed in this record"],
                        ["Polluted waters", "Not checked for this site"],
                        ["Piped length", "Not supplied"],
                        ["Owner type", p.owner],
                        ["Survey date", p.survey || "Unknown"],
                        [
                          "Correction years",
                          p.BarrierCorrectionYearsText || "Not supplied",
                        ],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>
                            {k === "Owner type" &&
                              (publicOwners.has(String(v)) ||
                                v === "Private") && (
                                <i
                                  className={`owner-swatch ${v === "Private" ? "private" : "public"}`}
                                  aria-hidden="true"
                                />
                              )}
                            {String(v)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="detail-note">
                      <Fish size={19} aria-hidden="true" />
                      <p>
                        A passage record is one piece of the stream. Habitat
                        above this crossing needs a verified network assessment.
                      </p>
                    </div>
                    <button className="cta" onClick={copy}>
                      <Copy size={17} aria-hidden="true" />
                      Copy a note to {recipient(p.owner)}
                    </button>
                    <a
                      className="outline"
                      href={`mailto:?subject=${encodeURIComponent(`Fish passage at WDFW site ${p.id}`)}&body=${encodeURIComponent(briefing(selected))}`}
                    >
                      <Mail size={17} aria-hidden="true" /> Open it in your email
                    </a>
                    <details>
                      <summary>Preview the note</summary>
                      <p className="briefing">{briefing(selected)}</p>
                      <p className="briefing-tip">
                        Send it to the {p.owner === "Private" ? "landowner, or ask WDFW’s fish passage team who to contact" : `${recipient(p.owner)} office that maintains ${p.road && !/^unnamed/i.test(p.road) ? p.road : "this road"}`}. Their address is on their website.
                      </p>
                    </details>
                    <a
                      className="outline"
                      href={p.official}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open official record{" "}
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                    <label className="upload">
                      <Upload size={17} aria-hidden="true" /> Add a photo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          photo(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <small className="mock-note">
                      Photos stay on this device and are never sent · {photoCount} queued locally
                    </small>
                    {photoCount > 0 && (
                      <button
                        className="text-button"
                        onClick={() => {
                          localStorage.removeItem("culvert-reports");
                          setPhotoCount(0);
                          setToast("Local photo queue cleared.");
                        }}
                      >
                        Clear local queue
                      </button>
                    )}
                  </>
                )}
                {!p && (
                  <button
                    className="cta"
                    onClick={() => {
                      setTab("ask");
                      ask(
                        story?.tag === "Water quality"
                          ? "Sammamish River temperature"
                          : story?.title || "",
                      );
                    }}
                  >
                    Explore the source context{" "}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                )}
              </section>
            )}
          </main>
        </div>
      )}
      <div className="toast-region" aria-live="polite">
        {toast && (
          <div className="toast" role="status">
            <Check size={17} aria-hidden="true" />
            {toast}
          </div>
        )}
      </div>
      {showSources && (
        <div className="modal-backdrop" onClick={() => setShowSources(false)}>
          <section
            className="source-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Sources and limitations"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-top">
              <h2>Sources and limitations</h2>
              <button
                className="icon-button"
                aria-label="Close sources"
                autoFocus
                onClick={() => setShowSources(false)}
              >
                <X size={20} />
              </button>
            </div>
            <p>
              Official snapshots retrieved{" "}
              {new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(
                new Date(data.manifest.retrievedAt),
              )}
              . Site records are filtered to the Lake Washington area (WRIA 8);
              overlays use an Eastside bounding box and may extend outside it.
            </p>
            <p>
              Inventories can be incomplete or outdated. Coho intrinsic
              potential is modeled habitat, not a fish observation. No verified
              upstream-network or site-to-303(d) join is claimed. Photo reports
              and the rain reminder are local demonstrations.
            </p>
            <div className="riparian">
              <b>
                28.6 <span>/ 69 acres</span>
              </b>
              <div>
                <i />
              </div>
              <p>Sammamish River riparian planting · 41% of 2025 goal</p>
            </div>
            {data.snippets
              .filter((s) => !s.id.startsWith("303(d)"))
              .map((s) => (
                <a key={s.id} href={s.url} target="_blank" rel="noreferrer">
                  {s.id}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              ))}
            <a
              href="https://www5.kingcounty.gov/sdc?Layer=fp_cohointrinsicpotential_line"
              target="_blank"
              rel="noreferrer"
            >
              King County coho intrinsic potential{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a
              href="https://www5.kingcounty.gov/sdc?Layer=wtrcrs_line"
              target="_blank"
              rel="noreferrer"
            >
              King County streams <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a
              href="https://www5.kingcounty.gov/sdc?Layer=fp_fishpassagesites_point"
              target="_blank"
              rel="noreferrer"
            >
              King County fish passage sites{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a
              href="https://ecology.wa.gov/water-shorelines/water-quality/water-improvement/assessment-303d-list"
              target="_blank"
              rel="noreferrer"
            >
              Ecology water quality assessment / 303(d) list{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </section>
        </div>
      )}
    </div>
  );
}
