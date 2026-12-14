# Culvert Cut

**The roads that stop salmon: a scroll story through 825 barrier culverts east of Seattle, and a small locally trained model that checks what their records can and cannot prove.**

## Inspiration

“This culvert is passable” sounds reassuring. “Fish can reach every upstream spawning reach” sounds like the next logical sentence. But one official crossing record does not establish connectivity through an entire stream network. That small leap between a fact and a conclusion became our focus.

Around Lake Sammamish, culverts, warm water, and runoff affect the same connected habitat. The historical 2017–18 kokanee return of fewer than twenty adults makes the stakes tangible. We wanted an Earth Forward project that helps residents read local evidence carefully and ask a useful question about restoration, while giving judges a real machine-learning experiment they can inspect.

## What it does

Culvert Cut is a short scroll story that ends in a working tool.

1. **One culvert.** A sockeye swims upstream under an old road bridge to a road culvert whose outlet hangs above the pool. It leaps and falls back; the creek above the road is grey and empty. The visitor replaces the culvert with a bridge: the fill drops away, the abutments rise, the deck settles, and the creek floods with colour as salmon reach the spawning gravel. It is an illustration, not a hydraulic model.
2. **All of them.** That one culvert becomes 1,366: every WDFW-surveyed road culvert in our map area east of Seattle, between Renton and Woodinville. 825 were rated a total or partial barrier to fish when surveyed. Then the barriers recolour by owner: 630 on public roads, 170 on private ones. The 2013 federal court order sets deadlines only for state-owned barrier culverts (61 here, most of them WSDOT's, and subject to the order's habitat threshold); the other 764 have no court deadline.
3. **The order matters.** On an example creek, the visitor has two bridges for three culverts. A bridge upstream of a blocked pipe opens nothing, and the fish below it keep jumping. The best pair reopens 8 miles; the others leave miles stranded. The creek and its distances are invented.
4. **The model check.** The same idea in a real record: Kelsey Creek at 118th Ave is rated passable, and the claim says that proves every spawning ground upstream is reachable. The visitor makes a call, then sees two actual, unedited outputs from the same 1.5B model. Untrained, it answers "contradicted" with no citation. Trained on this basin's records, it answers "not established" and cites the site. Across 120 held-out checks from 40 unseen sites, correct verdicts went from 40 to 116; all four misses are public in the Evidence lab. On this case the untrained model's reason is right but its verdict is not: it says the record is silent, then calls the claim contradicted.
5. **The end.** 38 culvert fixes on record since 1986 (culverts with a recorded correction year that are now rated passable; undocumented repairs are not counted, so it is a floor), 825 to go. "Find the ones near you" opens the basin map on the barrier culverts nearest the visitor, where each record links to its official WDFW report, shows the owner type, and drafts a short note to the city, county, state agency or landowner.

The Evidence lab keeps every test case, including the specialist's failures, with raw outputs, citations and downloadable evidence briefs. A local mode runs new claims against any bundled site using the trained adapter, without an external language-model API. Its outputs remain interpretations of inventory evidence, not agency determinations.

The basin map contains 1,931 real WDFW records, of which 1,366 are culverts. Residents can filter barriers, recorded fish use, culverts and nearby crossings; open original reports; copy a public-works briefing; and explore twelve field notes. Habitat and water-quality overlays show why one crossing is only part of the picture. Photo queuing stays on the device, and the rain-runoff reminder is labelled as a demo.

Note for judges: the narrated demo video was recorded on the earlier, lab-first version of the site. The story described above is the current version.

## How we built it

The story is drawn in the browser: a layered canvas for the river, a canvas map of every surveyed culvert for the count, and an SVG creek for the puzzle, all in one paper-and-gouache palette with no image downloads. A standard-library Python script (`scripts/story_data.py`) reduces the WDFW inventory to the story's counts, so every number on screen is regenerated from the bundled records. The application uses Vite, React, TypeScript, and MapLibre GL. A reproducible Python pipeline downloads official ArcGIS records into bundled GeoJSON. Sources include WDFW fish-passage sites, Ecology's 303(d) assessment areas, and King County's `wtrcrs_line`, `fp_cohointrinsicpotential_line`, and `fp_fishpassagesites_point` layers.

The WDFW Fish Passage Inventory, Assessment, and Prioritization Manual, published in 2019, supplies assessment context. We preserve distinctions between fish use and observation, habitat potential and occupancy, and individual passability and network access.

We fine-tuned Qwen2.5-1.5B-Instruct locally on an Apple M5 Pro using MLX. The rank-sixteen LoRA run completed 770 steps over a 3,078-example training set, with approximately 11.1 gigabytes of peak memory. The adapter is included in the repository. A separate CUDA PEFT and TRL training path is also supplied.

## Challenges

The central challenge was proving that training changed model behavior instead of merely adding a badge. We reserved forty unseen Site IDs for 120 claim-audit cases and another twenty sites for validation. Both models received identical context and instructions. We retained one raw greedy generation per case, without template repair or retries contributing to the score.

Citation formatting was another lesson. The base model returned empty arrays or source URLs instead of the requested Site ID strings. We report that as a format failure, separately from verdict correctness; it would be misleading to say those outputs contained no citations.

An earlier half-billion-parameter experiment exposed weak explanations. We revised the training wording and used a 1.5B base, excluding the original test sites and reserving forty fresh sites for the final evaluation.

Data gaps also mattered. We could not establish a verified upstream-network or site-to-303(d) join from the available snapshot. Those gaps remain visible rather than becoming confident model claims.

## Accomplishments

On our narrow, rule-labeled benchmark, correct verdicts increased from 40 of 120 for the base model to 116 of 120 after training: 33.3 percent to 96.7 percent. That baseline is weak, and we say so: the untrained model called almost every claim supported, so its 40 correct answers are the 40 cases whose answer really is "supported." Because the reference labels come from rules, a rule-based checker would score 100 percent on this set; what the benchmark shows is that a 1.5B model learned to apply those rules to free-form claims and explain itself with a citation, not that it beats a hand-written checker. A few-shot prompted base model and person-checked free-text claims are the next comparisons we want. The adapter followed the required citation-array format in all 120 cases. All four wrong verdicts are public, and visitors can filter directly to them; all four are "contradicted" claims the specialist called "not established." The benchmark is narrow in a second way too: the 120 cases are 10 claim wordings (from 6 templates) applied across the 40 held-out sites, training used close paraphrases of those wordings, and the model's input includes the snapshot's explicit "unknown" fields, such as "Upstream access: Unknown — no network join."

A separate forty-site explainer check found no invented Site IDs or missing expected citations. This is an identifier result, not proof that every generated explanation is correct. The working product combines those measured outcomes with official evidence, an accessible map, and a practical resident briefing.

## What we learned

Small models can learn useful evidence-handling behavior, but a compelling score needs a precise definition. Our examples and reference labels are programmatic, not expert annotations, and held-out wording still belongs to related task families. Publishing the context and mistakes makes those limits easier to understand.

This was a new, AI-assisted build. We also learned that “no CUDA” does not mean “no GPU”: using Apple silicon made actual local training possible.

## What's next

Next steps are independent practitioner review, more varied claim benchmarks, verified spatial and stream-network joins, and evaluation of explanation correctness beyond labels. Our immediate invitation is simpler: inspect one crossing, challenge one conclusion, and follow the evidence before acting.
