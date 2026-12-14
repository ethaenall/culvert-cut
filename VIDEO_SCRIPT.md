# Culvert Cut — video script

## Script for the redesigned story (to record)

About 3:00. Written to be read aloud by the entrant, over a screen recording of the story at http://localhost:5173. Scroll steadily; every number below appears on screen and comes from the bundled data or the committed evaluation.

Open with `docs/opener/culvert-cut-opener.mp4` (14 s, 1920x1080, silent): the title, the salmon failing at the pipe, the bridge going in, then "825 culverts east of Seattle are rated barriers to salmon." It is recorded from the live story; re-record it after any change with `node scripts/record_opener.mjs` while `npm run dev` is running.

| Time | Screen | Narration |
|---|---|---|
| 0:00–0:12 | Title, salmon swimming | This is a sockeye heading upstream to spawn. Every year, a lot of them around Seattle don't make it, and the reason is usually a road. |
| 0:12–0:35 | The culvert; the fish leaps and falls | Where a road crosses a creek, the water often runs through a pipe called a culvert. When the outlet hangs above the pool, the fish can't get in. Above the road, the creek is empty. |
| 0:35–0:50 | Press "Build a bridge" | Replace the pipe with a bridge, and the creek above is open again. That's the whole fix. |
| 0:50–1:20 | The count | That was one culvert. East of Seattle, the state has surveyed 1,366. 825 were rated barriers to fish. Most are on public roads, and only the state's 61 are under a court order to be fixed. The other 764 have no deadline. |
| 1:20–1:50 | The puzzle: Ridge Ln and Fern Way first, then Again, then Mill Rd and Ridge Ln | Fixing one isn't always enough. On this example creek I have two bridges. The obvious move is the two with the most creek above them, Ridge Lane and Fern Way. That opens only 3 miles: nothing gets past Mill Road below Ridge Lane. Fix Mill Road first, then Ridge Lane, and it's 8. The order matters more than the size. |
| 1:50–2:30 | The check: pick "Not established", answers appear | That leap, from "this crossing passes fish" to "the whole creek is open", is easy to make with real records too. So I trained a small model, Qwen 1.5B, on this basin's records to catch it. Here's a real record it never saw in training. Untrained, it says the claim is contradicted, with no source, even though its own reason says the record is silent. Trained, it says the claim is not established, and cites the site. Across 120 held-out checks it went from 40 right to 116, and all four misses are published. |
| 2:30–3:00 | The end; open "Find the ones near you" | 38 culvert fixes on record since 1986. 825 to go. This map shows the ones near you, with who owns the road, the official report, and a note you can send them. Culvert Cut: the roads that stop salmon. |

Recording tips: use a 1440×900 window, turn on the system's normal motion setting, and pause briefly after each click so the animation lands.

---

## Previous recording (lab-first version)

The recording below describes the earlier, lab-first version of the site. Keep it for reference or replace it with a recording of the script above.

Runtime: approximately 3:09 (within 2:45–3:15). This is an actual recording of the local app, with macOS Samantha synthesized narration. It is not presented as a student speaking. No generated video scenes or invented model responses are used.

The video distinguishes recorded held-out model trials from new live local inference. It includes the map, filters, twelve story cards, habitat and impairment overlays, labeled demo rain, and the citation-backed Ask flow. Headline numbers come from the committed final evaluation: 40/120 base verdicts and 116/120 specialist verdicts. The four specialist failures remain public.

[Watch the narrated demo](https://ethaenall.github.io/culvert-cut/demo.html)

| Time | Screen | Narration |
|---|---|---|
| 0:00–0:16 | Intro | An official record describes one crossing. Does that tell us whether fish can reach every spawning reach upstream? It is a tempting leap, but a different claim. Culvert Cut is a small, locally trained specialist that makes the gap between evidence and conclusion visible. |
| 0:16–0:33 | Claim | Here is a real record held out from training. The claim says this crossing guarantees an open route to every upstream spawning reach. Read the source beside it. Passage is recorded, but a verified upstream network assessment is missing. Make your own call before revealing either model. |
| 0:33–0:55 | Compare | The base model calls this contradicted. Our trained specialist says not established: the snapshot cannot answer the connectivity question. That distinction matters. Missing evidence is not the same as evidence of the opposite. Both responses are actual, unedited local generations, with identical instructions and context. You can inspect the raw output. |
| 0:55–1:16 | Metrics | Across one hundred twenty cases from forty unseen sites, the base produced forty correct verdicts. After training, that became one hundred sixteen: ninety-six point seven percent. Citation format is measured separately. This is a narrow, programmatically labeled benchmark, not a claim that the model understands every ecological question. |
| 1:16–1:29 | Failures | The four wrong verdicts are visible too. Here the specialist makes a mistake. We publish all prompts, records, and outputs so a judge can inspect the limits, rather than relying on a handpicked success. |
| 1:29–1:50 | Live | The public website replays recorded model trials. This local mode runs new claims through the actual adapter. Select a site, type a claim, and inspect the returned explanation beside its source. No external language model service receives the question. Citation checks still do not certify that every interpretation is correct. |
| 1:50–2:20 | Map | Behind the experiment is a working map of nineteen hundred thirty-one official fish-passage records in the Lake Washington, Cedar, and Sammamish basin. Filter crossings, compare total and partial barriers, and explore field notes from Zackuse Creek to the Sammamish River. The original report and a public-works briefing are one click away. |
| 2:20–2:42 | Layers | Pipes are only one pressure. King County habitat potential and Ecology water-quality assessments add context. The first-flush banner is a labeled demonstration, not a chemical sensor. We trained the one-point-five-billion-parameter model on this Mac using a small LoRA adapter, and included the weights, dataset, and reproducible evaluation. |
| 2:42–2:52 | Ask | Ask this basin also offers reliable, cited record summaries without loading a model. Follow a source, then copy a specific public-works question. |
| 2:52–3:09 | Close | Our lesson is that an environmental AI should show where its evidence ends. Culvert Cut combines local records, a measurable training result, and a practical way to question an unsupported conclusion. Follow one stream. Inspect one record. Ask a better question. |

The map scene includes a brief tour of all twelve field-note cards. The named-site contexts and inventory records remain distinguished in the UI; story locations do not manufacture barrier classifications.

## Reproduce the recording

With the local app and model API running (`npm run dev:local`):

```sh
python scripts/assemble_video.py audio
node scripts/record_demo.mjs
python scripts/assemble_video.py assemble
```

Requires macOS `say`, FFmpeg, and the Playwright Chromium browser. Narration lives in `scripts/video_segments.json`. Outputs are `public/demo.mp4`, `public/demo.vtt`, and the existing accessible player `public/demo.html`. No external speech or LLM service is used.

The entrant can re-record this script in their own voice. Devpost submission and any eligibility attestation remain the entrant's responsibility; AI-assisted implementation and synthetic narration are disclosed here.
