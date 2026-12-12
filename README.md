# Atlas

Your portfolio drawn as a 3D landscape from your real GitHub history. January 2027 site in the monthly award pipeline.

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

Without `data/contributions.json` the kit check shows a flat plain instead of made-up numbers.

## January schedule

- 4 to 10 Jan: terrain flight prototype with your real data; pass is 60 fps on a mid-range Android phone
- 11 to 17 Jan: opening, flight, peaks and case studies on desktop
- 18 to 24 Jan: phone contour map, keyboard, focus, reduced motion; Lighthouse 90+
- 25 to 29 Jan: loader, cursor, 404, share image, meta tags; launch Friday 29 Jan
