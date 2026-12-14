// Records the ~12 s opener for the demo video from the live story, at 1920x1080.
// Usage: node scripts/record_opener.mjs [url] [out.mp4]
// Needs the dev server (npm run dev), system Chrome and ffmpeg.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const url = process.argv[2] || "http://localhost:5173/";
const out = resolve(process.argv[3] || "docs/opener/culvert-cut-opener.mp4");
const dir = mkdtempSync(join(tmpdir(), "opener-"));

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
// Recording only: hide the pause control and skip link; nothing here ships with the site.
await page.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = ".motion-btn,.skip{display:none!important}";
    document.head.append(s);
  });
});
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);

// Capture every painted frame with its timestamp.
const cdp = await page.context().newCDPSession(page);
const frames = [];
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  frames.push({ data, t: metadata.timestamp });
  await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
await page.evaluate(() => scrollTo(0, 0));
await page.reload({ waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });

const marks = [];
const mark = (n) => marks.push([n, Date.now() / 1000]);
const glide = (to, ms) =>
  page.evaluate(
    ([to, ms]) =>
      new Promise((done) => {
        const s = document.getElementById("river");
        const target = s.offsetTop + to * (s.offsetHeight - innerHeight);
        const from = scrollY, t0 = performance.now();
        const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
        (function step(now) {
          const p = Math.min(1, (now - t0) / ms);
          scrollTo(0, from + (target - from) * ease(p));
          p < 1 ? requestAnimationFrame(step) : done();
        })(performance.now());
      }),
    [to, ms],
  );

mark("start");
await page.waitForTimeout(2000); // title frame
mark("glide");
await glide(0.3, 3000); // down to the culvert
await page.waitForTimeout(2000); // the salmon tries the outlet and falls back
const build = page.getByRole("button", { name: /Build a bridge/ });
const box = await build.boundingBox();
mark("build");
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.move(1900, 1060);
await page.waitForTimeout(3400); // the culvert comes out, the bridge goes in, fish swim through

mark("card");
// End card: the stake, set in the story's own type.
await page.evaluate(() => {
  const d = document.createElement("div");
  d.innerHTML = `<h2>825 culverts east of Seattle</h2><p>are rated barriers to salmon.</p><span>Culvert Cut</span>`;
  d.style.cssText = `position:fixed;inset:0;z-index:99;display:grid;place-content:center;justify-items:center;gap:10px;text-align:center;
    background:#efdfb9 var(--grain);color:#0f2e2b;opacity:0;transition:opacity .7s cubic-bezier(.2,.7,.2,1)`;
  d.querySelector("h2").style.cssText = "margin:0;font:400 104px/1 var(--serif);letter-spacing:-.02em;font-variation-settings:'opsz' 72";
  d.querySelector("p").style.cssText = "margin:0;font:italic 400 46px/1.2 var(--serif);color:#1f3a35";
  d.querySelector("span").style.cssText = "margin-top:46px;font:500 15px var(--mono);letter-spacing:.16em;text-transform:uppercase;color:#475c56";
  document.body.append(d);
  requestAnimationFrame(() => requestAnimationFrame(() => (d.style.opacity = "1")));
});
await page.waitForTimeout(2600);
await cdp.send("Page.stopScreencast");
await browser.close();

// Frames arrive only when something paints; hold each one until the next, then resample to 30 fps.
const list = [];
frames.forEach((f, i) => {
  const name = `f${String(i).padStart(5, "0")}.jpg`;
  writeFileSync(join(dir, name), Buffer.from(f.data, "base64"));
  const next = frames[i + 1]?.t ?? f.t + 0.5;
  list.push(`file '${name}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`);
});
list.push(`file 'f${String(frames.length - 1).padStart(5, "0")}.jpg'`);
writeFileSync(join(dir, "list.txt"), list.join("\n"));
execFileSync("mkdir", ["-p", resolve(out, "..")]);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"),
  "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", out]);
rmSync(dir, { recursive: true });
console.log(`${frames.length} frames → ${out}`);
if (process.env.DEBUG) { const t0 = frames[0].t; console.log("marks", marks.map(([n, t]) => n + "@" + (t - t0).toFixed(2)).join(" "), "last frame @", (frames.at(-1).t - t0).toFixed(2)); }
