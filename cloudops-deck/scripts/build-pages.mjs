// slide-motions site v3
// Builds the static site in _site/ for GitHub Pages in a repository that holds ONE deck: the deck's presenter page
// (the page `hyperframes present` serves) is the site root, so there is no homepage, no slide/site.json and no
// decks.mjs. View, Present (P) and ?mode=audience work from a static host without a server.
// Usage: npm run site   (or: node scripts/build-pages.mjs [deck-folder])
// The deck is the argument, else slide/ when slide/index.html carries a slideshow island, else the only
// slide/<topic>/<variant>/ that does. More than one deck is an error: use build-site.mjs for a repository of decks.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "_site");
const bin = path.join(root, "node_modules/hyperframes/bin/hyperframes.mjs");
const island = /<script type="application\/hyperframes-slideshow\+json">/i;

const isDeck = (dir) => fs.existsSync(path.join(dir, "index.html")) && island.test(fs.readFileSync(path.join(dir, "index.html"), "utf8"));
const dirs = (p) => (fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(p, e.name)) : []);

function findDeck() {
  if (process.argv[2]) return path.resolve(root, process.argv[2]);
  const slide = path.join(root, "slide");
  if (isDeck(slide)) return slide;
  const found = dirs(slide).flatMap((topic) => dirs(topic)).filter(isDeck);
  if (found.length !== 1) throw new Error(`expected exactly one deck under slide/, found ${found.length}; pass the deck folder, or use build-site.mjs for several decks`);
  return found[0];
}
const deck = findDeck();
if (!isDeck(deck)) throw new Error(`${deck} has no index.html with a slideshow island`);

// `present` builds its page in memory and serves it at "/" with root-absolute routes, written plain or as /
// depending on the HyperFrames version. Pages serves the site under /<repo>/, so each route becomes relative to the
// page. The counts pin the page of the installed hyperframes: when an upgrade changes them the build stops instead
// of shipping a page with paths that 404.
const rewrites = [
  { from: ['"/player.js"', '"\\u002fplayer.js"'], to: '"hf/player.js"', count: 1 },
  { from: ['"/slideshow.js"', '"\\u002fslideshow.js"'], to: '"hf/slideshow.js"', count: 1 },
  { from: ['"/composition/'], to: '"composition/', count: 5 },
];

function startPresent() {
  return new Promise((resolve, reject) => {
    // Port 0 is not accepted, so start high; `present` moves to the next free port and prints the one it took.
    const child = spawn(process.execPath, [bin, "present", deck, "--no-open", "--port", "4310"], { stdio: ["ignore", "pipe", "pipe"] });
    let log = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error(`present did not start\n${log}`)); }, 30000);
    const onData = (buf) => {
      log += buf;
      const m = log.match(/http:\/\/localhost:(\d+)/);
      if (m) { clearTimeout(timer); resolve({ child, base: `http://localhost:${m[1]}` }); }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => { clearTimeout(timer); reject(new Error(`present exited with ${code}\n${log}`)); });
  });
}

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

function relativize(page) {
  for (const r of rewrites) {
    const found = r.from.reduce((n, f) => n + page.split(f).length - 1, 0);
    if (found !== r.count) throw new Error(`expected ${r.count} x ${r.from[0]} in the present page, found ${found}; check the hyperframes upgrade`);
    for (const f of r.from) page = page.replaceAll(f, r.to);
  }
  const leftover = page.match(/["'(](\/|\\u002f)[a-z_]/i);
  if (leftover) throw new Error(`absolute path left in the present page near ${JSON.stringify(page.slice(leftover.index, leftover.index + 40))}`);
  return page;
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "hf"), { recursive: true });
fs.mkdirSync(path.join(out, "composition"), { recursive: true });

const { child, base } = await startPresent();
try {
  fs.writeFileSync(path.join(out, "index.html"), relativize(await get(`${base}/`)));
  fs.writeFileSync(path.join(out, "hf", "player.js"), await get(`${base}/player.js`));
  fs.writeFileSync(path.join(out, "hf", "slideshow.js"), await get(`${base}/slideshow.js`));
} finally {
  child.kill();
}

// Only what the composition loads at run time; src/ holds the generator and stays in the repository.
fs.copyFileSync(path.join(deck, "index.html"), path.join(out, "composition", "index.html"));
fs.cpSync(path.join(deck, "assets"), path.join(out, "composition", "assets"), { recursive: true });
console.log(`_site/index.html  deck ${path.relative(root, deck) || "."}`);
