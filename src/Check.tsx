import { useState } from "react";
import { ArrowUpRight, Check as Tick, X } from "lucide-react";

// One real held-out test case, audit-015 in public/data/model-evaluation.json:
// the record, the claim, and both models' raw verdicts, unedited.
const CASE = {
  id: "audit-015",
  site: "08.0259 0.00", // WDFW site ID with its stream mile, as the model received and cited it
  stream: "Kelsey Creek",
  road: "118th Ave",
  place: "Bellevue",
  feature: "Fishway and culvert",
  survey: "2015",
  claim: "From this record alone, we know all upstream spawning grounds are accessible.",
  base: { verdict: "contradicted", reason: "The inventory snapshot does not provide information about upstream spawning grounds, only the passage capability of the culvert." },
  adapter: { verdict: "insufficient", reason: "The snapshot has no verified upstream connectivity assessment.", cites: "08.0259 0.00" },
};
type Verdict = "supported" | "contradicted" | "insufficient";
// The same three verdicts the models were asked for, in the words the Evidence lab uses.
const WORDS: Record<Verdict, string> = { supported: "Supported", contradicted: "Contradicted", insufficient: "Not established" };
const RIGHT: Verdict = "insufficient";

export function Check() {
  const [pick, setPick] = useState<Verdict | null>(null);
  return (
    <section id="check" className="check paper" aria-labelledby="check-h" data-picked={pick ? "" : undefined}>
      <div className="check-body">
        <p className="lead">People and AI models both make this leap. Try it on a real record.</p>
        <figure className="record" aria-label={`WDFW record ${CASE.site}`}>
          <p className="record-src">WDFW record · {CASE.site}</p>
          <p className="record-name">
            {CASE.stream} <span>at {CASE.road}</span>
          </p>
          <p className="record-status">
            <i /> Passable
          </p>
          <p className="record-meta">
            {CASE.feature} · {CASE.place} · surveyed {CASE.survey}
          </p>
        </figure>

        <h2 id="check-h" className="claim">
          “{CASE.claim}”
        </h2>

        <p className="ask" id="check-ask">
          What does the record establish?
        </p>
        <div className="verdicts" role="group" aria-labelledby="check-ask">
          {(Object.keys(WORDS) as Verdict[]).map((v) => (
            <button
              key={v}
              className={"verdict" + (pick === v ? (v === RIGHT ? " on" : " wrong") : "") + (pick && v === RIGHT ? " right" : "")} aria-pressed={pick === v} onClick={() => setPick(v)}>
              {WORDS[v]}
            </button>
          ))}
        </div>

        <div className="answers" aria-live="polite">
          {pick && (
            <>
              <div className="answer wrong">
                <p className="who">A general model</p>
                <p className="said">
                  <X size={18} aria-hidden="true" /> {WORDS[CASE.base.verdict as Verdict]}
                </p>
                <p className="why">“{CASE.base.reason}”</p>
                <p className="cite">Its own reason says the record is silent, then calls the claim contradicted. No source cited.</p>
              </div>
              <div className="answer right">
                <p className="who">Culvert Cut’s specialist</p>
                <p className="said">
                  <Tick size={18} aria-hidden="true" /> {WORDS[CASE.adapter.verdict as Verdict]}
                </p>
                <p className="why">“{CASE.adapter.reason}”</p>
                <p className="cite">Cites {CASE.adapter.cites}</p>
              </div>
              {pick !== RIGHT && (
                <p className="you">The record shows this crossing passes fish. It says nothing about the creek above it.</p>
              )}
              <p className="score">
                Same 1.5B model, before and after training on this basin’s records: <b>40</b> → <b>116</b> of 120 unseen checks right.
              </p>
              <a className="lab-link" href={`?view=lab&case=${CASE.id}`}>
                See all 120, misses included <ArrowUpRight size={16} />
              </a>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
