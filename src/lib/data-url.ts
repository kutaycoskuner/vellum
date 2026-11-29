// where the pages read their documents and images: .data/ in `pnpm dev` (vite.config.ts), the
// copied data.example/ in a static build (scripts/build_static.py); under the site's base path,
// e.g. /vellum/data on GitHub Pages
import { base } from '$app/paths';

export const DATA = `${base}/data`;
