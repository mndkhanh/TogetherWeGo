// Builds slide/index.html: the CloudOps deck as one HyperFrames composition (a root clock, then one scene per
// slide), with the slideshow island, presenter notes from the content file, and the live-motion layer of
// slide-motions. Edit this file, slides.mjs and the content file; never the generated index.html.
//
// Each slide's motion is written as beats, one per click. Within a beat a tween has an offset `at`; at build time
// every beat after the first starts where the previous beat landed, and its hold is the end of its last tween plus
// 0.05 s. The holds and lengths are measured from the tweens, never typed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { slides } from "./slides.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const deck = path.resolve(here, "..");
const contentFile = path.resolve(deck, "../content/cloudops/enterprise.md");

// ---------- presenter notes: "### Slide N - title" sections of the content file ----------
const md = fs.readFileSync(contentFile, "utf8");
const script = md.split(/^## Script\s*$/m)[1]?.split(/^## /m)[0] ?? "";
const notes = {};
for (const part of script.split(/^### Slide /m).slice(1)) {
  const n = parseInt(part, 10);
  notes[n] = part.split("\n").slice(1).join("\n").trim().replace(/\s+/g, " ");
}

// ---------- timing ----------
const round = (x) => Math.round(x * 1000) / 1000;
const HEAD = (s) =>
  s.header === false
    ? []
    : [
        { sel: ".fcaj-kicker", from: { x: -24, opacity: 0 }, to: { x: 0, opacity: 1 }, d: 0.5, at: 0.15 },
        ...(s.title ? [{ sel: ".fcaj-title", from: { y: 24, opacity: 0 }, to: { y: 0, opacity: 1 }, d: 0.6, at: 0.3 }] : []),
      ];

function timeBeats(s) {
  const beats = s.beats.map((b, i) => (i === 0 ? [...HEAD(s), ...b] : b));
  const placed = [];
  const holds = [];
  let prev = 0;
  beats.forEach((beat, i) => {
    if (!beat.length) throw new Error(`${s.id}: beat ${i + 1} has no tween`);
    const first = i === 0 ? 0 : Math.min(...beat.map((t) => t.at ?? 0));
    let end = prev;
    for (const t of beat) {
      const start = round((i === 0 ? 0 : prev) + (t.at ?? 0) - first);
      const d = t.d ?? 0.5;
      placed.push({ ...t, start, d });
      end = Math.max(end, start + d);
    }
    prev = round(end + 0.05);
    holds.push(prev);
  });
  const duration = Math.ceil((prev + 0.4) * 8) / 8;
  return { placed, holds, duration };
}

let t0 = 0;
const built = slides.map((s, i) => {
  const { placed, holds, duration } = timeBeats(s);
  const b = { ...s, n: i + 1, start: t0, placed, holds, duration };
  t0 += duration;
  return b;
});
const total = t0;

// ---------- HTML ----------
const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const COPY = "Amazon Web Services, Inc. or its Affiliates.";
const foot = (s) =>
  `<footer class="fcaj-foot"><div class="fcaj-logo" role="img" aria-label="AWS First Cloud Journey AI"></div><p class="fcaj-copy">${COPY}</p>${s.page === false ? "" : `<p class="fcaj-page">${s.n}</p>`}</footer>`;

function sceneHtml(s) {
  const cls = ["fcaj", "scene", s.titleLines === 1 ? "fcaj--t1" : "fcaj--t2", s.dense ? "fcaj--dense" : "", s.footLow ? "fcaj--foot-low" : "", s.cls ?? ""]
    .filter(Boolean)
    .join(" ");
  const bg = `<div class="fcaj-bg tbg tbg--${s.bg ?? "plain"}" id="${s.id}-bg"></div>`;
  const head =
    s.header === false
      ? ""
      : `<header class="fcaj-head"><p class="fcaj-kicker">${esc(s.kicker)}</p>${
          s.title ? `<h1 class="fcaj-title${s.titleLines === 2 && s.longTitle ? " fcaj-title--long" : ""}">${s.title}</h1>` : ""
        }</header>`;
  const body = s.free ? s.html : `<div class="fcaj-body">${s.html}</div>`;
  return `<div id="${s.id}" class="${cls}" data-composition-id="${s.id}" data-start="${s.start}" data-duration="${s.duration}" data-label="${esc(s.label)}" data-width="1920" data-height="1080">
  ${bg}
  ${head}
  ${body}
  ${foot(s)}
</div>`;
}

const island = {
  slides: built.map((s) => ({
    sceneId: s.id,
    fragments: s.holds.map((h) => round(s.start + h)),
    notes: notes[s.n] ?? "",
  })),
};

const js = (v) => JSON.stringify(v);
function sceneScript(s) {
  const lines = [`(function () {`, `  var id = ${js(s.id)}, tl = gsap.timeline({ paused: true });`, `  tl.to({}, { duration: ${s.duration} }, 0);`];
  if (s.bg && s.bg !== "plain")
    lines.push(`  tl.fromTo("#${s.id}-bg", { scale: 1.05, xPercent: 1 }, { scale: 1, xPercent: 0, duration: ${s.duration}, ease: "sine.out" }, 0);`);
  for (const t of s.placed) {
    const sel = t.sel.split(",").map((x) => (x.trim().startsWith("#") ? x.trim() : `#${s.id} ${x.trim()}`)).join(", ");
    lines.push(`  tl.fromTo(${js(sel)}, ${js(t.from)}, ${js({ ...t.to, duration: t.d, ease: t.ease ?? "power3.out" })}, ${t.start});`);
  }
  lines.push(`  register(id, tl);`, `})();`);
  return lines.join("\n");
}

const ambient = built.filter((s) => s.ambient).map((s) => `  // ${s.id}\n${s.ambient.trim().replace(/^/gm, "  ")}`).join("\n");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>CloudOps: Enterprise in Action — From secure code to safe release</title>
<link rel="stylesheet" href="assets/fcaj/theme.css">
<link rel="stylesheet" href="assets/deck.css">
<script src="assets/vendor/gsap.min.js"></script>
</head>
<body>
<script type="application/hyperframes-slideshow+json">
${JSON.stringify(island, null, 2)}
</script>
<div id="root" data-composition-id="root" data-root="true" data-start="0" data-duration="${total}" data-width="1920" data-height="1080"></div>
${built.map(sceneHtml).join("\n")}
<script>
window.__timelines = window.__timelines || {};
// The root clock: the runtime takes the first composition as the deck and its length as the deck length.
window.__timelines["root"] = gsap.timeline({ paused: true }).to({}, { duration: ${total} });

// Live motion (slide-motions references/deck/live-motion.md): only in the presented deck, entrances play at real
// speed up to each hold and ambient loops run. Stills and checks see the plain seek-only composition.
var live = (function () {
  try { return window.top !== window && !!window.top.document.querySelector("hyperframes-slideshow"); } catch (e) { return false; }
})();
if (live) document.documentElement.classList.add("live");
var ENTRY_SPEED = 1, STEP_SPEED = 1.5;
function motionWindow(tl, from, t) {
  var a = t, b = from;
  tl.getChildren(false, true, true).forEach(function (c) {
    var s = c.startTime(), d = c.totalDuration(), e = s + d;
    if (s <= 0.001 && d >= tl.duration() * 0.9) return;
    if (e <= from || s >= t) return;
    a = Math.min(a, Math.max(s, from));
    b = Math.max(b, Math.min(e, t));
  });
  return a < b ? [a, b] : null;
}
var current = null;
window.__live = { tl: {}, current: function () { return current; } };
function follow(id, tl, t, dur) {
  if (t <= 0.0005 || t >= dur - 0.0005) { gsap.killTweensOf(tl); tl.time(t); return; }
  var entering = current !== id;
  var back = entering && current !== null &&
    +document.getElementById(id).dataset.start < +document.getElementById(current).dataset.start;
  current = id;
  gsap.killTweensOf(tl);
  var from = entering ? 0 : tl.time();
  if (back || t <= from) { tl.time(t); return; }
  var w = motionWindow(tl, from, t);
  if (!w) { tl.time(t); return; }
  tl.time(w[0]);
  gsap.to(tl, { time: w[1], duration: (w[1] - w[0]) / (entering ? ENTRY_SPEED : STEP_SPEED), ease: "none",
    onComplete: function () { tl.time(t); } });
}
function register(id, tl) {
  if (!live) { window.__timelines[id] = tl; return; }
  window.__live.tl[id] = tl;
  var clock = gsap.timeline({ paused: true });
  clock.to({}, { duration: +document.getElementById(id).dataset.duration });
  var seek = clock.totalTime;
  clock.totalTime = function (t) {
    var r = seek.apply(clock, arguments);
    if (arguments.length) follow(id, tl, clock.time(), clock.duration());
    return r;
  };
  window.__timelines[id] = clock;
}

${built.map(sceneScript).join("\n")}

// Ambient loops: started after this script returns, on properties no slide timeline touches.
if (live) setTimeout(function () {
  var forever = 9999;
${ambient}
}, 0);
</script>
<script src="assets/vendor/hyperframe.runtime.min.js"></script>
</body>
</html>
`;

fs.writeFileSync(path.join(deck, "index.html"), html);
fs.copyFileSync(path.join(here, "deck.css"), path.join(deck, "assets/deck.css"));
console.log(`built ${built.length} slides, ${total}s`);
for (const s of built) console.log(`  ${s.id}  ${s.label.padEnd(34)} ${String(s.duration).padStart(6)}s  holds ${s.holds.join(", ")}`);
