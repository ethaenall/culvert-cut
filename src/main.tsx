import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import Story from "./Story";
import "./style.css";
import "./story.css";
import "./explorer-skin.css";

const Explorer = lazy(() => import("./App"));
const view = new URLSearchParams(location.search).get("view");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {view === "map" || view === "lab" ? (
      <Suspense
        fallback={
          <main className="loading">
            <span className="wordmark" translate="no">
              Culvert Cut
            </span>
            <p>Opening the basin…</p>
          </main>
        }
      >
        <Explorer initialTab={view === "map" ? "explore" : "lab"} />
      </Suspense>
    ) : (
      <Story />
    )}
  </StrictMode>,
);
