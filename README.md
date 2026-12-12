# Atlas

Your portfolio drawn as a 3D landscape from your real GitHub history. January 2027 site in the monthly award pipeline.

## Pages (first pass, 12 Dec 2026)

| Part | Where |
| --- | --- |
| Loader, opening, the flight, peaks, work list, about, contact | `index.html`, `src/main.ts` |
| Terrain with project peaks and contour lines | `src/scenes/terrain.ts` |
| Flat contour map for phones and reduced motion | `src/scenes/map.ts` |
| Case study page, one per peak (`project.html?p=slug`) | `project.html`, `src/project.ts` |
| Off-the-map page | `public/404.html` |
| Look: dawn palette, Instrument Serif, Inter Tight, JetBrains Mono | `src/styles/atlas.css` |
| Sky, glow, grain and vignette | `src/scenes/atmosphere.ts` |

### Your content goes in one file

Every word a visitor reads is in `src/content.ts`. Anything in [square brackets] is a placeholder. Run `npm run dev` and the browser console lists how many are left. Put screenshots and recordings in `public/work/<slug>/` and list them in that project's `media`. Set each project's `date` and its peak rises on the day it shipped.

Until `data/contributions.json` exists, the landscape is drawn from a made-up sample year and a yellow "Sample data" badge shows in the corner.

## Base kit (built 12 Dec 2026)

The kit is code only. Every site gets its own fonts, colours and look.

| Part | File | What it does |
| --- | --- | --- |
| Smooth scroll and reveals | `src/kit/motion.ts` | Lenis synced to GSAP ScrollTrigger; SplitText line reveals; both off under reduced motion |
| Loader | `src/kit/loader.ts` | Counts up to a real number, never longer than 2 seconds |
| Cursor | `src/kit/cursor.ts` | Ring with hover state and a label slot; fine pointers only |
| 3D stage | `src/kit/stage.ts` | Three.js WebGPU renderer (falls back to WebGL 2), pixel ratio capped at 2 (1.5 on touch), paused when hidden or off screen |
| Frame-rate check | `src/kit/fps.ts` | Add `?fps` to the address to see frames per second on a phone |
| Base styles | `src/styles/base.css` | Fluid type, focus styles, skip link, reduced motion |
| Data | `scripts/fetch-github.mjs` | Saves your contribution calendar to `data/contributions.json` at build time |

`index.html` already has `lang`, the meta and share-image tags (fill them in before launch), a skip link and a noscript note. `public/404.html` is the off-the-map page.

## Run it

```bash
npm install
cp .env.example .env   # add a read-only GitHub token and your login
npm run data           # writes data/contributions.json
npm run dev            # then open the address it prints; add ?fps on your phone
```

Without `data/contributions.json` the site draws a labelled sample year.

## January schedule

- 4 to 10 Jan: terrain flight prototype with your real data; pass is 60 fps on a mid-range Android phone
- 11 to 17 Jan: opening, flight, peaks and case studies on desktop
- 18 to 24 Jan: phone contour map, keyboard, focus, reduced motion; Lighthouse 90+
- 25 to 29 Jan: loader, cursor, 404, share image, meta tags; launch Friday 29 Jan
