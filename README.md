# Arcane Engine — website

Landing page for Arcane, a multiplayer backend for large game worlds. It shows what Arcane does, the measured load test, and where development stands.

Live at: https://brainy-bots.github.io/arcane-website

## Stack

[Astro](https://astro.build) + Tailwind CSS. Single page (`src/pages/index.astro`) composed from section components in `src/components/` (Hero, Features, Benchmark, Status, Team, Footer).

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
