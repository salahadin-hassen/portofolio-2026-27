# Sahelion portfolio

Personal site for Salahadin Hassen: aerospace engineering student and software developer.

A static site with no build step and no dependencies: `index.html`, `styles.css`, and a few small scripts in `js/`.

## Run locally

```sh
python3 -m http.server 4173
```

Then open http://127.0.0.1:4173. A local server is needed (not `file://`) because the GitHub graph loads `data/contributions.json`.

## Deploy

The site is served at https://sahelyon.com by the Cloudflare Worker `sahelyon-website` (static assets, custom domain attached in Cloudflare). To publish:

```sh
npx wrangler deploy
```

That runs `scripts/build.sh`, which copies only the public files into `dist/`, and uploads `dist/`. To undo a bad deploy: `npx wrangler rollback`.

## What's where

| Path | Purpose |
| --- | --- |
| `js/pack.js` | Hanging starter-pack card: lanyard physics, drag, flip, keyboard |
| `js/banner.js` | Pixel-art scenes for the hero banner and project-card backdrops |
| `js/earth.js` | Footer horizon: rotating pixel Earth, stars, satellite, cursor-driven sun |
| `js/projects.js` | Project category tabs and the bottom-of-viewport blur |
| `js/activity.js` | GitHub contribution graph |
| `js/ui.js` | Sticky header, nav scrollspy, copy-email, project image parallax |
| `js/pronounce.js` | Name pronunciation button |
| `assets/projects/` | Project screenshots |

## Refresh the GitHub graph

The graph reads a snapshot, so visitors never call GitHub directly. To update it:

```sh
node scripts/fetch-contributions.mjs            # current year
node scripts/fetch-contributions.mjs <user> 2025
```

## Name pronunciation

The speaker button plays `assets/name-pronunciation.mp3` if it exists, and falls back to the browser's speech synthesis otherwise.
