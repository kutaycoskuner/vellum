import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// a static site: every page is prerendered (src/routes/+layout.server.ts). Build it with
		// scripts/build_static.py, which leaves the private parts out and adds the examples as /data
		adapter: adapter({ pages: 'build', assets: 'build', strict: true }),
		// the sub-path the site lives under, e.g. /vellum on GitHub Pages; set by
		// build_static.py --base, empty in `pnpm dev`
		paths: { base: process.env.BASE_PATH ?? '' }
	}
};

export default config;
