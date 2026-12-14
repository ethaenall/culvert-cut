import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
maplibregl.setWorkerUrl(workerUrl);
import type { GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Site, Collection } from "./domain";

/* Rating colours match the story. The fill amount is the colour-free cue:
   blocked = full dot, partly blocked = half dot, open = ring, not rated =
   small grey dot. */
const PAPER = "#efe4c8";
const INK = "#10302c";
export const RATING: Record<string, string> = {
  total: "#d4432a",
  partial: "#e59a35",
  passable: "#4f9a88",
  unknown: "#7f8c95",
};
const empty: Collection = { type: "FeatureCollection", features: [] };

/** Draws a rating glyph centred in a box of `size` units. */
function drawGlyph(c: CanvasRenderingContext2D, status: string, size: number) {
  const mid = size / 2,
    r = size * 0.36,
    line = size * 0.065;
  const colour = RATING[status] || RATING.unknown;
  c.lineWidth = line;
  c.strokeStyle = "rgba(16,48,44,0.6)";
  if (status === "unknown") {
    c.beginPath();
    c.arc(mid, mid, r * 0.55, 0, Math.PI * 2);
    c.fillStyle = colour;
    c.fill();
    c.stroke();
    return;
  }
  c.beginPath();
  c.arc(mid, mid, r, 0, Math.PI * 2);
  c.fillStyle = status === "total" ? colour : PAPER;
  c.fill();
  if (status === "partial") {
    c.beginPath();
    c.arc(mid, mid, r, 0, Math.PI);
    c.closePath();
    c.fillStyle = colour;
    c.fill();
  }
  if (status === "passable") {
    c.beginPath();
    c.arc(mid, mid, r - size * 0.09, 0, Math.PI * 2);
    c.lineWidth = size * 0.15;
    c.strokeStyle = colour;
    c.stroke();
    c.lineWidth = line;
    c.strokeStyle = "rgba(16,48,44,0.6)";
  }
  c.beginPath();
  c.arc(mid, mid, r, 0, Math.PI * 2);
  c.stroke();
}

/** The same glyph as inline SVG, for the legend, list and drawer. */
export function Glyph({ status, size = 16 }: { status: string; size?: number }) {
  const colour = RATING[status] || RATING.unknown;
  const edge = { stroke: "rgba(16,48,44,0.6)", strokeWidth: 1.1 };
  return (
    <svg
      className="glyph"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      {status === "unknown" || !RATING[status] ? (
        <circle cx="8" cy="8" r="3.2" fill={colour} {...edge} />
      ) : status === "total" ? (
        <circle cx="8" cy="8" r="5.8" fill={colour} {...edge} />
      ) : status === "partial" ? (
        <>
          <circle cx="8" cy="8" r="5.8" fill={PAPER} />
          <path d="M2.2 8a5.8 5.8 0 0 0 11.6 0z" fill={colour} />
          <circle cx="8" cy="8" r="5.8" fill="none" {...edge} />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="4.6" fill={PAPER} stroke={colour} strokeWidth="2.4" />
          <circle cx="8" cy="8" r="5.8" fill="none" {...edge} />
        </>
      )}
    </svg>
  );
}

export default function BasinMap({
  sites,
  streams,
  lakes,
  coho,
  impaired,
  showCoho,
  showImpaired,
  selected,
  onSelect,
  focus,
  drawerOpen,
}: {
  sites: Site[];
  streams: Collection | null;
  lakes: Collection | null;
  coho: Collection | null;
  impaired: Collection | null;
  showCoho: boolean;
  showImpaired: boolean;
  selected: Site | null;
  onSelect: (s: Site) => void;
  focus: number[] | null;
  drawerOpen: boolean;
}) {
  const container = useRef<HTMLDivElement>(null),
    map = useRef<maplibregl.Map | null>(null),
    callback = useRef(onSelect),
    siteRef = useRef(sites);
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  callback.current = onSelect;
  siteRef.current = sites;
  useEffect(() => {
    if (!container.current) return;
    let m: maplibregl.Map;
    try {
      m = new maplibregl.Map({
        container: container.current,
        center: [-122.135, 47.625],
        zoom: 10.4,
        // On phones the map sits in a scrolling page: one finger scrolls the page, two move the map.
        cooperativeGestures: innerWidth < 760,
        attributionControl: { compact: false },
        style: {
          version: 8,
          sources: {
            basemap: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: "© OpenStreetMap contributors",
            },
          },
          layers: [
            {
              id: "background",
              type: "background",
              paint: { "background-color": PAPER },
            },
            {
              // OSM tinted toward paper so it sits under the flat UI.
              id: "basemap",
              type: "raster",
              source: "basemap",
              paint: {
                "raster-opacity": 0.45,
                "raster-saturation": -0.6,
                "raster-contrast": -0.1,
                "raster-brightness-min": 0.15,
              },
            },
          ],
        },
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = m;
    m.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "bottom-right",
    );
    m.on("error", () => setFailed(true));
    m.once("style.load", () => {
      for (const name of [
        "lakes",
        "streams",
        "coho",
        "impaired",
        "sites",
        "selected",
      ])
        m.addSource(name, { type: "geojson", data: empty });
      (m.getSource("sites") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: siteRef.current,
      });
      m.addLayer({
        id: "lakes",
        type: "fill",
        source: "lakes",
        paint: { "fill-color": "#8fc0b3", "fill-opacity": 0.92 },
      });
      m.addLayer({
        id: "lake-shore",
        type: "line",
        source: "lakes",
        paint: { "line-color": "#5f9a8c", "line-width": 1.2 },
      });
      m.addLayer({
        id: "waterways",
        type: "line",
        source: "streams",
        paint: {
          "line-color": "#8fb4a8",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 14, 1.8],
          "line-opacity": 0.95,
        },
      });
      m.addLayer({
        id: "impaired-fill",
        type: "fill",
        source: "impaired",
        layout: { visibility: "none" },
        paint: { "fill-color": "#7d4f78", "fill-opacity": 0.12 },
      });
      m.addLayer({
        id: "impaired",
        type: "line",
        source: "impaired",
        layout: { visibility: "none" },
        paint: {
          "line-color": "#7d4f78",
          "line-width": 2.6,
          "line-opacity": 0.8,
        },
      });
      m.addLayer({
        id: "coho",
        type: "line",
        source: "coho",
        layout: { visibility: "none" },
        paint: {
          "line-color": [
            "match",
            ["get", "CurrentAnadromousAccess"],
            "Accessible",
            RATING.passable,
            "Partially accessible",
            RATING.partial,
            "Inaccessible",
            RATING.total,
            "No salmon habitat",
            "#9aa39f",
            "#a9b3b0",
          ],
          "line-width": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "SCORE_02CF"], 0],
            0,
            1,
            1,
            5,
          ],
          "line-opacity": 0.85,
        },
      });
      for (const status of Object.keys(RATING)) {
        const size = 40,
          canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const c = canvas.getContext("2d")!;
        drawGlyph(c, status, size);
        m.addImage(status, c.getImageData(0, 0, size, size), {
          pixelRatio: 2,
        });
      }
      m.addLayer({
        id: "selected-halo",
        type: "circle",
        source: "selected",
        paint: {
          "circle-radius": 15,
          "circle-color": PAPER,
          "circle-opacity": 0.55,
          "circle-stroke-width": 2.5,
          "circle-stroke-color": INK,
        },
      });
      m.addLayer({
        id: "sites",
        type: "symbol",
        source: "sites",
        layout: {
          "icon-image": ["get", "status"],
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            9,
            0.6,
            13,
            1,
            16,
            1.25,
          ],
          "icon-allow-overlap": true,
          "symbol-sort-key": [
            "match",
            ["get", "status"],
            "total",
            4,
            "partial",
            3,
            "passable",
            2,
            1,
          ],
        },
      });
      m.on("idle", () => {
        if (container.current)
          container.current.dataset.rendered = String(
            m.queryRenderedFeatures({ layers: ["sites"] }).length,
          );
      });
      m.on("click", "sites", (e) => {
        const id = e.features?.[0]?.properties?.id;
        const s = siteRef.current.find((x) => x.properties.id === id);
        if (s) callback.current(s);
      });
      m.on(
        "mouseenter",
        "sites",
        () => (m.getCanvas().style.cursor = "pointer"),
      );
      m.on("mouseleave", "sites", () => (m.getCanvas().style.cursor = ""));
      setReady(true);
      if (container.current) container.current.dataset.ready = "true";
    });
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (ready)
      (map.current?.getSource("sites") as GeoJSONSource)?.setData({
        type: "FeatureCollection",
        features: sites,
      });
  }, [sites, ready]);
  // Overlays arrive after first paint; hand each to its source once loaded.
  useEffect(() => {
    if (!ready) return;
    for (const [name, value] of Object.entries({
      streams,
      lakes,
      coho,
      impaired,
    }))
      if (value) (map.current?.getSource(name) as GeoJSONSource)?.setData(value);
  }, [ready, streams, lakes, coho, impaired]);
  useEffect(() => {
    if (!ready) return;
    for (const id of ["impaired", "impaired-fill"])
      map.current?.setLayoutProperty(
        id,
        "visibility",
        showImpaired ? "visible" : "none",
      );
    map.current?.setLayoutProperty(
      "coho",
      "visibility",
      showCoho ? "visible" : "none",
    );
  }, [ready, showCoho, showImpaired]);
  useEffect(() => {
    if (ready)
      (map.current?.getSource("selected") as GeoJSONSource)?.setData({
        type: "FeatureCollection",
        features: selected ? [selected] : [],
      });
  }, [ready, selected]);
  useEffect(() => {
    if (!focus || !ready) return;
    const duration = matchMedia("(prefers-reduced-motion:reduce)").matches
      ? 0
      : 900;
    // A third value is a radius in km (the near-me search): frame the whole circle.
    if (focus[2]) {
      const dLat = focus[2] / 111,
        dLon = dLat / Math.cos((focus[1] * Math.PI) / 180);
      map.current?.fitBounds(
        [
          [focus[0] - dLon, focus[1] - dLat],
          [focus[0] + dLon, focus[1] + dLat],
        ],
        { padding: 24, duration },
      );
      return;
    }
    map.current?.flyTo({
      center: [focus[0], focus[1]],
      zoom: 13,
      duration,
      offset: [innerWidth > 760 && drawerOpen ? -190 : 0, 0],
    });
  }, [focus, ready]);
  return (
    <>
      <div
        className="map"
        ref={container}
        role="region"
        aria-label="Interactive map of fish-passage sites"
      />
      {failed && (
        <div className="map-notice" role="status">
          Some map tiles are unavailable. The records, counts and list still
          work.
        </div>
      )}
    </>
  );
}
