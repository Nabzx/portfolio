# four worlds

A one-screen personal site. Five links in the middle, nothing else — and
behind them an ASCII world that changes every 20 seconds. The change arrives
as a tide: a wavy edge sweeps across the screen, the new world behind it, the
old one ahead, with a crest of dense glyphs breaking along the seam. The edge
steps cell by cell, so the two worlds always meet on the character grid.

The four worlds, in order:

| world        | what moves                                                  |
| ------------ | ----------------------------------------------------------- |
| `deep-field` | a freighter running from three interceptors, star lattice, two planet limbs |
| `greenwood`  | a lantern caravan walking a ridge path, birds lifting off, pollen |
| `noir-city`  | a caped figure gliding roof to roof, bats behind, rain, a searchlight |
| `sepia-room` | one long curl of cigar smoke, dust in a beam through venetian blinds |

All silhouettes are original. Nothing here reproduces a real film's ships,
logos or characters — each world is built from the genre's atmosphere.

## Running it

```bash
npm run dev     # http://localhost:3000
npm run build
```

## Before you ship

1. `lib/links.ts` — `HANDLE` is a guess from your email address. Set it to your
   real username and github / instagram / x all follow; LinkedIn has its own slug.
2. `app/layout.tsx` — set `SITE` to your domain.

## How it works

- **`lib/worlds.ts`** — the four worlds as data. Each is a palette pair
  (light + dark), six actor specs, an ambient particle spec, and a function
  that stamps its static layer.
- **`lib/engine.ts`** — the whole renderer. One canvas, one glyph atlas, one
  density buffer.

Every moving thing is the same object: a **spine**, a chain of joints that
follows its head with a sine swish running down it. A freighter, a caravan, a
gliding figure and a rising curl of smoke differ only in numbers — length,
speed, swish amplitude, body taper, buoyancy. That is why four worlds still
feel like one site.

Design decisions worth keeping if you change things:

- **8×12px cell.** The glyph grid, the graph-paper background and the type all
  sit on the same lattice (7×10 under 640px). Spacing is a multiple of the cell.
- **Fixed 30fps.** Steadier, cheaper, and it reads as hand-drawn rather than as
  a demo. The loop stops entirely on blur, tab-hide and offscreen.
- **The art never crosses the text.** The links row is marked `data-avoid`; the
  engine reads its rect and treats it as a repulsor. No safe-zone guesswork at
  any viewport.
- **Two themes, not an inversion.** Dark is the real night; light is the same
  world as a printed plate — ink on paper, `multiply` instead of `lighter`.
  Follows the OS; there is no toggle, because the page has no room for a button.
- **Seeded hashing, never `Math.random()`** for anything drawn, so the art is
  reproducible. Randomness is used in exactly two places: which world you land
  on, and which way the tide sweeps.
- **`prefers-reduced-motion`** freezes it on a single still world.

## Debug params

Handy for screenshots, and for recording a loop to turn into the OG GIF:

| param          | does                                          |
| -------------- | --------------------------------------------- |
| `?w=0..3`      | start on a specific world                     |
| `?hold=1`      | stay on it, never advance                     |
| `?theme=dark`  | force a theme, ignoring the OS                |
| `?still=1`     | draw a single frame and stop                  |

Combine them: `/?w=2&hold=1&theme=dark`.

## OG image

`app/opengraph-image.tsx` renders a static card at build time. If you want the
link preview to move, export a few seconds of the canvas as a 1200×630 GIF,
drop it at `public/og.gif`, delete `opengraph-image.tsx`, and add to the
`openGraph` block in `app/layout.tsx`:

```ts
images: [{ url: "/og.gif", width: 1200, height: 630, alt: "…" }]
```
