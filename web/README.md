# ShipPipe — marine piping system designer (v2)

Static Astro site for Cloudflare Pages, served at **pipe.sujikumar.com**. Replaces the Streamlit app (v1, still in the parent folder until it is retired).

- 12 system designers (`/systems/<name>/`): band-aware pipe sizing (ASME B36.10M), Darcy–Weisbach + Colebrook losses, fittings by equivalent length, pump head and IEC motor, NPSH, MAWP check, weight, BOM with CSV export, live schematic in ISO 14726 colours.
- 9 calculators (`/tools/<name>/`): pipe sizing, pressure drop, pump head & power, NPSH, wall thickness (ASME B31.3), thermal expansion, water hammer, compressed air, bilge main.
- Project overview (`/project/`): all systems side by side from the values saved in the browser, combined BOM.
- Reference guide (`/guide/`).

## Develop

```bash
npm ci
npm run dev        # http://localhost:4321
npm test           # calculation tests
npm run build      # astro check + build + dist/_headers (CSP) + sitemap
```

## Cloudflare Pages

- Root directory: `web`
- Build command: `npm run build`
- Output directory: `dist`
- Node: 22 (set `NODE_VERSION=22` if the default is older)

Calculations live in `src/lib/` (pure functions, unit tested); each page is a spec in `src/calculators/`.
