# Arcane Engine — website

Landing page for Arcane, a multiplayer backend for large game worlds. It shows what Arcane does and where development stands.

Live at: https://brainy-bots.github.io/arcane-website

## Stack

[Astro](https://astro.build), plain CSS in `src/styles/global.css` (on top of Tailwind's reset) and canvas animations in TypeScript. No other libraries. The page (`src/pages/index.astro`) is composed from the components in `src/components/`.

| Where | What |
|---|---|
| `src/data/` | headline, mail addresses, people, order of the numbered sections |
| `src/split/` | the picture cut by a diagonal line: dragging, keyboard, timing, pausing out of view |
| `src/scenes/` | what every such picture shares; a scene implements `src/split/scene.ts` |
| `src/vision/` | one castle as rough blocks and painted, next to the plans; a style is an entry in `styles.ts` and a `look` in `shaders/` |
| `src/places/` | the places the page opens with, one file each, and in `world/` the renderer that draws any of them |
| `src/hero/` | the opening of the page: scrolling moves the line, the slider adds players, "New world" changes the place |
| `src/demos/` | the two demos below the opening; the wall is remembered in the visitor's own browser |

## Places

The first visit opens with the castle, every load after that with another place than the last one. Only that name is remembered, in the visitor's own browser. To look at one on purpose: `?place=castle`, `harbour`, `pass` or `desert`, and if you like `&mood=night`, `dawn`, `fog` or `snow`.

A new place describes its land, its buildings, where people gather and the camera (`src/places/world/types.ts`), and gets one line in `src/places/index.ts`.

## Address

The page is built for one address, set in `astro.config.mjs`. `SITE_URL` replaces it for one build:

```sh
SITE_URL=https://example.org npm run build
```

A build for the company's own domain stops until every mail address is marked as confirmed in `src/data/contact.js`. `PREVIEW=1` builds it anyway, to look at it locally.

## Develop

```sh
npm install
npm run dev        # local dev server
npm run build      # production build to ./dist/
npm run preview    # preview the production build
```

## Content rules

- Only what works today is described as working. What is being built or missing goes into the Status section.
- Only measured numbers, with the date and what the test leaves out.
- No links to private repositories.
- No infrastructure cost figures.
