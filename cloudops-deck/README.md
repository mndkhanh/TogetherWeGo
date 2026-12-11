# CloudOps: Enterprise in Action

An animated HyperFrames slideshow for the FCAJ CloudOps workshop, built with [slide-motions](https://github.com/the-khiem7/slide-motions). Run every command below from this `cloudops-deck/` folder.

## Setup

Node.js 22 or later. From this folder:

```sh
npm install
```

## Deck

| Topic | Folder | Engine | Content | Slides | Talk | Status |
|---|---|---|---|---|---|---|
| CloudOps: From secure code to safe release | `slide/` | HyperFrames 0.10.35 | [content/cloudops/enterprise.md](content/cloudops/enterprise.md) | 26 (9 quizzes) | ~20–25 min | Built and checked |

```sh
npm run build      # node slide/src/build.mjs: writes slide/index.html
npm run check      # npx hyperframes check slide --json
npm run present    # npx hyperframes present slide --port 4400
```

## Editing

Edit `slide/src/slides.mjs` (slide content and motion), `slide/src/deck.css` (styles) and the content file (presenter notes are read from its "Script" section), then run `npm run build`. Never edit `slide/index.html` by hand: the next build overwrites it.

## Presenting

Run `npm run present`, open the address it prints, then click Present or press P to open the audience tab. Arrow keys or clicks move through each slide's steps. In Google Meet, share the audience tab. In Zoom, drag the audience tab into its own window and share that window.

## Online (GitHub Pages)

Published at https://mndkhanh.github.io/TogetherWeGo/ by the workflow `.github/workflows/pages-cloudops-deck.yml` at the root of this repository. It runs on every push to `main` that touches `cloudops-deck/`: it rebuilds the deck (and fails if the committed `slide/index.html` doesn't match its sources), lints it, builds the static site with `npm run site` (`scripts/build-pages.mjs`, output in `_site/`) and deploys it.

One-time setup: Settings → Pages → Source: "GitHub Actions". On the site, press P to open the audience tab, the same as with `npm run present`.
