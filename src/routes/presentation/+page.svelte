<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { renderMarkdown, splitFrontmatter, typesetMath, waitForImages } from '$lib/paged/markdown';
	import { formatDate } from '$lib/paged/format';
	import { pageLanguage } from '$lib/stores/language';
	import { loadDocument } from '$lib/documents/store';
	import { DATA } from '$lib/data-url';
	import '$lib/paged/cmu-serif.css';
	import '@fontsource-variable/source-sans-3';
	import '@fontsource-variable/source-sans-3/wght-italic.css';
	import '@fontsource-variable/jetbrains-mono';
	import './page.css';

	// slides from one markdown file: the frontmatter holds the cover and the settings (aspect
	// ratio, colours, title style, font), "# " starts a section, "## " a slide. Cover, contents,
	// section dividers and the reference slides are made from it. The file is
	// .data/presentation.md, or .data/<path> with /presentation?file=<path>. Format: guide/presentation.md
	interface Colors {
		background: string;
		text: string;
		muted: string; // secondary text: subtitles, footer, captions
		faint: string; // rules, inactive sections
		accent: string; // <mark> and highlights
		band: string; // side band (title style "side", references)
		bandText: string;
	}
	interface PresentationMeta {
		title: string;
		subtitle?: string;
		header?: string[]; // cover lines above the title: university, institute, department
		event?: string; // cover, left of the rule: "Master Thesis Defense"
		date?: string;
		author?: string;
		byline?: string[]; // cover lines under the author: "Supervisor: ..."
		language?: string;
		aspect?: string | number; // 16:9, 4:3, wide (2.19:1), any w:h, or a number
		theme?: string;
		colors?: Partial<Colors>; // overrides single colours of the theme
		titleStyle?: string;
		font?: string;
		logo?: string; // image in .data/, top right on every slide
		contents?: boolean;
		sectionSlides?: boolean;
	}
	type RefColumn = { start: number; items: string[] };
	type ContentSlide = { id: number; kind: 'content'; title: string; subtitle: string; classes: string[]; html: string };
	type ReferenceSlide = { id: number; kind: 'references'; title: string; ordered: boolean; items: string[]; columns: RefColumn[] | null };
	type Slide = { id: number; kind: 'cover' } | { id: number; kind: 'contents' } | { id: number; kind: 'section'; index: number } | ContentSlide | ReferenceSlide;
	type Section = { name: string; titles: string[] };

	const required = ['title'];

	// slide height as PowerPoint's (7.5 in); the width follows the aspect ratio
	const SLIDE_HEIGHT = 190.5;
	const MM = 96 / 25.4; // css px per mm
	const ASPECTS: Record<string, number> = { wide: 2.19 }; // named ratios besides w:h

	const THEMES: Record<string, Colors> = {
		light: { background: '#fdfdfd', text: '#2e2e2e', muted: '#9a9a9a', faint: '#d4d4d4', accent: '#d0221c', band: '#2a2a2a', bandText: '#fdfdfd' },
		grey: { background: '#ececec', text: '#262626', muted: '#7a7a7a', faint: '#c4c4c4', accent: '#c0141b', band: '#262626', bandText: '#ececec' },
		sand: { background: '#d9d6cc', text: '#3b3530', muted: '#857c72', faint: '#b9b4a8', accent: '#8c3a2b', band: '#3b3530', bandText: '#d9d6cc' },
		dark: { background: '#161718', text: '#e9e9e9', muted: '#8d8f92', faint: '#45474a', accent: '#e0313a', band: '#050505', bandText: '#e9e9e9' }
	};
	const FONTS: Record<string, string> = {
		sans: "'Source Sans 3 Variable', 'Source Sans Pro', Helvetica, sans-serif",
		serif: "'CMU Serif', 'Latin Modern Roman', Georgia, serif",
		mono: "'JetBrains Mono Variable', Consolas, 'Liberation Mono', monospace"
	};
	const TITLE_STYLES = ['line', 'band', 'side', 'plain'];

	// fixed words per language
	type Labels = { contents: string; references: string; slide: (n: number, total: number) => string };
	const labels: Record<string, Labels> = {
		en: { contents: 'Contents', references: 'References', slide: (n, total) => `Slide ${n} of ${total}` },
		de: { contents: 'Inhalt', references: 'Literatur', slide: (n, total) => `Folie ${n} von ${total}` },
		tr: { contents: 'İçindekiler', references: 'Kaynakça', slide: (n, total) => `Slayt ${n} / ${total}` }
	};
	// a "# " heading with one of these names holds the reference list, not a section
	const REFERENCES = ['references', 'bibliography', 'literatur', 'literaturverzeichnis', 'kaynaklar', 'kaynakça'];

	let meta: PresentationMeta | null = null;
	let slides: Slide[] = [];
	let sections: Section[] = [];
	let nextId = 0;
	let loading = true;
	let failed = '';
	let file = 'presentation.md';
	let pagesEl: HTMLDivElement;
	let viewport = 0;
	let tooFull = 0;

	onMount(async () => {
		// ?file= picks another markdown file in .data/; ?aspect=, ?theme=, ?titles=, ?font= try out
		// a setting without editing the file
		const params = new URLSearchParams(location.search);
		file = params.get('file')?.replace(/^\/+/, '') || 'presentation.md';
		const overrides = Object.fromEntries(
			[['aspect', 'aspect'], ['theme', 'theme'], ['titles', 'titleStyle'], ['font', 'font']]
				.filter(([param]) => params.get(param))
				.map(([param, key]) => [key, params.get(param)])
		);
		try {
			// an uploaded / saved presentation shown instead (toolbar) wins over the file
			const { meta: frontmatter, body } = splitFrontmatter(await loadDocument('presentation', file));
			meta = { ...frontmatter, ...overrides } as PresentationMeta;
			({ slides, sections } = build(dataPaths(renderMarkdown(body)), meta.contents !== false, meta.sectionSlides !== false));
			nextId = slides.length;
		} catch (error) {
			console.error('Failed to load presentation:', error);
			failed = `could not load .data/${file}`;
		} finally {
			loading = false;
		}

		// sizes are only right once math, images and fonts are in place
		await tick();
		if (!pagesEl) return;
		await typesetMath(pagesEl);
		await waitForImages(pagesEl);
		await document.fonts.ready;
		splitReferences();
		await tick();
		checkOverflow();
	});

	$: missing = meta ? required.filter((key) => !String((meta as any)[key] ?? '').trim()) : [];
	// a language picked in the browser wins over the frontmatter's
	$: language = $pageLanguage ?? meta?.language ?? 'en';
	$: label = labels[language] ?? labels.en;
	$: ratio = parseAspect(meta?.aspect ?? '16:9');
	$: width = SLIDE_HEIGHT * (ratio ?? 16 / 9);
	$: colors = { ...(THEMES[meta?.theme ?? 'light'] ?? THEMES.light), ...(meta?.colors ?? {}) };
	$: titleStyle = TITLE_STYLES.includes(meta?.titleStyle ?? '') ? meta!.titleStyle! : 'line';
	$: font = FONTS[meta?.font ?? 'sans'] ?? FONTS.sans;
	$: logo = meta?.logo ? dataPath(meta.logo) : '';
	$: vars = [
		`--w: ${width}mm`,
		`--h: ${SLIDE_HEIGHT}mm`,
		`--font: ${font}`,
		`--bg: ${colors.background}`,
		`--text: ${colors.text}`,
		`--muted: ${colors.muted}`,
		`--faint: ${colors.faint}`,
		`--accent: ${colors.accent}`,
		`--band: ${colors.band}`,
		`--band-text: ${colors.bandText}`
	].join('; ');
	// the print sheet is the slide; a <style> in the head, since @page can't take variables. The
	// sheet's background is the slide's, so rounding of the sheet size leaves no dark edge
	$: pageStyle = `<style>@page { size: ${width}mm ${SLIDE_HEIGHT}mm; margin: 0; } @media print { html, body { background: ${colors.background} !important; } }</style>`;
	// on screen the slides shrink to the window; print is always 1:1
	$: scale = viewport ? Math.min(1, (viewport - 80) / (width * MM)) : 1;
	$: contentTitles = slides.filter((slide): slide is ContentSlide => slide.kind === 'content' && !!slide.title).map((slide) => slide.title);
	// without "# " sections the contents list every slide title
	$: contents = sections.length ? sections : [{ name: '', titles: contentTitles }];

	// splits the rendered markdown into slides: "# " a section (or the references), "## " a slide
	function build(html: string, withContents: boolean, withSections: boolean): { slides: Slide[]; sections: Section[] } {
		const template = document.createElement('template');
		template.innerHTML = html;
		const found: Section[] = [];
		const list: Slide[] = [{ id: 0, kind: 'cover' }];
		const filled: { slide: ContentSlide; blocks: Element[] }[] = [];
		// set inside startSlide(), so TS must not narrow them to null
		let current = null as { slide: ContentSlide; blocks: Element[] } | null;
		let references = null as ReferenceSlide | null;

		const startSlide = (title = '', subtitle = '', classes: string[] = []) => {
			const slide: ContentSlide = { id: list.length, kind: 'content', title, subtitle, classes, html: '' };
			list.push(slide);
			current = { slide, blocks: [] };
			filled.push(current);
		};

		for (const block of [...template.content.children]) {
			if (block.tagName === 'H1') {
				const { text } = heading(block);
				current = null;
				references = null;
				if (REFERENCES.includes(text.toLowerCase())) {
					references = { id: list.length, kind: 'references', title: text, ordered: false, items: [], columns: null };
					list.push(references);
				} else {
					found.push({ name: text, titles: [] });
					if (withSections) list.push({ id: list.length, kind: 'section', index: found.length - 1 });
				}
				continue;
			}
			if (references) {
				// a markdown list, or one reference per paragraph
				if (block.tagName === 'OL' || block.tagName === 'UL') {
					references.ordered ||= block.tagName === 'OL';
					references.items.push(...[...block.children].map((item) => item.innerHTML));
				} else if (block.tagName === 'P') {
					references.items.push(block.innerHTML);
				}
				continue;
			}
			if (block.tagName === 'H2') {
				// "## Title | subtitle {.class .class}"
				const { text, classes } = heading(block);
				const [title, ...subtitle] = text.split(' | ');
				startSlide(title.trim(), subtitle.join(' | ').trim(), classes);
				found.at(-1)?.titles.push(title.trim());
				continue;
			}
			if (!current) startSlide(); // content before the first "## " gets a slide without title
			current!.blocks.push(block);
		}

		for (const { slide, blocks } of filled) slide.html = slideBody(blocks);
		if (withContents) list.splice(1, 0, { id: list.length, kind: 'contents' });
		return { slides: list, sections: found };
	}

	// heading text without its "{.class ...}" ending, and those classes
	function heading(el: Element): { text: string; classes: string[] } {
		const text = (el.textContent ?? '').trim();
		const match = text.match(/\s*\{([^}]*)\}$/);
		const classes = match ? match[1].split(/\s+/).filter((c) => c.startsWith('.')).map((c) => c.slice(1)) : [];
		return { text: match ? text.slice(0, match.index).trim() : text, classes };
	}

	// a "---" line splits a slide into side-by-side columns; a paragraph of images is a row of figures
	function slideBody(blocks: Element[]): string {
		const groups: Element[][] = [[]];
		for (const block of blocks) {
			if (block.tagName === 'HR') groups.push([]);
			else groups.at(-1)!.push(gallery(block) ?? block);
		}
		const join = (group: Element[]) => group.map((block) => block.outerHTML).join('');
		if (groups.length === 1) return join(groups[0]);
		return `<div class="sl-columns">${groups.map((group) => `<div class="sl-column">${join(group)}</div>`).join('')}</div>`;
	}

	// images side by side, each as tall as the slide allows; an image's title ("...") is its caption
	function gallery(block: Element): Element | null {
		const images = [...block.querySelectorAll('img')];
		if (block.tagName !== 'P' || !images.length || images.length !== block.children.length || block.textContent?.trim()) return null;
		const row = document.createElement('div');
		row.className = 'sl-gallery';
		for (const image of images) {
			const figure = document.createElement('figure');
			figure.append(image.cloneNode());
			const caption = image.getAttribute('title');
			if (caption) figure.append(Object.assign(document.createElement('figcaption'), { textContent: caption }));
			row.append(figure);
		}
		return row;
	}

	// relative image paths point into .data/
	function dataPaths(html: string): string {
		return html.replace(/(<img[^>]*?\ssrc=")(?!https?:|data:|\/)/g, `$1${DATA}/`);
	}

	function dataPath(path: string): string {
		return /^(https?:|data:|\/)/.test(path) ? path : `${DATA}/${path}`;
	}

	function parseAspect(value: unknown): number | null {
		const text = String(value).trim().toLowerCase();
		if (text in ASPECTS) return ASPECTS[text];
		const match = text.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/);
		const result = match ? Number(match[1]) / Number(match[2]) : Number(text);
		return result > 0.3 && result < 5 ? result : null;
	}

	// the reference list is first laid out in one column; it is then cut into columns that fit
	// the slide, two per slide, as many slides as needed
	function splitReferences() {
		const next: Slide[] = [];
		for (const slide of slides) {
			if (slide.kind !== 'references' || slide.columns) {
				next.push(slide);
				continue;
			}
			const list = pagesEl.querySelector<HTMLElement>(`[data-id="${slide.id}"] .sl-refs-measure`);
			const capacity = list?.parentElement?.clientHeight ?? 0;
			const columns = list && capacity ? pack([...list.children] as HTMLElement[], capacity) : [slide.items.map((_, i) => i)];
			for (let i = 0; i < columns.length; i += 2) {
				next.push({
					...slide,
					id: nextId++,
					columns: columns.slice(i, i + 2).map((column) => ({ start: column[0] + 1, items: column.map((n) => slide.items[n]) }))
				});
			}
		}
		slides = next;
	}

	// item numbers per column: a column ends where the next item would end below `capacity`
	function pack(items: HTMLElement[], capacity: number): number[][] {
		const columns: number[][] = [];
		let column: number[] = [];
		let top = items[0]?.offsetTop ?? 0;
		items.forEach((item, i) => {
			if (column.length && item.offsetTop + item.offsetHeight - top > capacity) {
				columns.push(column);
				column = [];
				top = item.offsetTop;
			}
			column.push(i);
		});
		if (column.length) columns.push(column);
		return columns;
	}

	// a slide whose content doesn't fit is outlined on screen and counted in the notice
	function checkOverflow() {
		let count = 0;
		for (const body of pagesEl.querySelectorAll<HTMLElement>('.sl-body')) {
			const over = body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;
			body.closest('.sl-slide')?.toggleAttribute('data-overflow', over);
			if (over) count++;
		}
		tooFull = count;
	}
</script>

<!-- --------------------------------------------------------------------------------- -->
<!-- 				Presentation (cover, contents, sections, slides, references)		   -->
<!-- --------------------------------------------------------------------------------- -->
<!-- tab title = default file name when saving as PDF -->
<svelte:head>
	<title>{meta?.title || 'presentation'}</title>
	{@html pageStyle}
</svelte:head>

<svelte:window bind:innerWidth={viewport} />

<div
	class="sl-doc"
	style={vars}
	data-titles={titleStyle}
	data-file={file}
	data-missing={missing.join(',')}
	data-overflow={tooFull || ''}
	data-pages={slides.length || ''}
>
	{#if loading}
		<p class="sl-status">Loading the presentation...</p>
	{:else if failed}
		<p class="sl-status">{failed}</p>
	{:else if meta}
		{#if missing.length || tooFull || !ratio}
			<div class="sl-notice">
				{#if missing.length}missing: {missing.join(', ')}{/if}
				{#if !ratio}aspect "{meta.aspect}" not understood, using 16:9{/if}
				{#if tooFull}overflow: {tooFull} slide(s) too full, outlined in red{/if}
			</div>
		{/if}

		<div class="sl-pages" bind:this={pagesEl} style:zoom={scale}>
			{#each slides as slide, i (slide.id)}
				<section class="sl-slide sl-{slide.kind} {slide.kind === 'content' ? slide.classes.join(' ') : ''}" data-id={slide.id} lang={language}>
					{#if logo}<img class="sl-logo" src={logo} alt="" />{/if}

					{#if slide.kind === 'cover'}
						<div class="sl-cover-block">
							{#if meta.header?.length}
								<div class="sl-cover-header">
									{#each meta.header as line, n (n)}<div>{line}</div>{/each}
								</div>
							{/if}
							<div class="sl-cover-main">
								<div class="sl-cover-event">
									{#if meta.event}<div>{meta.event}</div>{/if}
									{#if meta.date}<div>{formatDate(String(meta.date), language)}</div>{/if}
								</div>
								<div class="sl-cover-title">
									<h1>{meta.title}</h1>
									{#if meta.subtitle}<p class="sl-cover-subtitle">{meta.subtitle}</p>{/if}
									<div class="sl-cover-byline">
										{#if meta.author}<div>{meta.author}</div>{/if}
										{#each meta.byline ?? [] as line, n (n)}<div>{line}</div>{/each}
									</div>
								</div>
							</div>
						</div>
					{:else if slide.kind === 'contents'}
						<div class="sl-body">
							<div class="sl-toc">
								{#each contents as group, n (n)}
									<div class="sl-toc-group">
										<div class="sl-toc-name">{group.name}</div>
										<ul>
											{#each group.titles as title, m (m)}<li>{title}</li>{/each}
										</ul>
									</div>
								{/each}
							</div>
						</div>
					{:else if slide.kind === 'section'}
						<div class="sl-body">
							<div class="sl-tracker">
								{#each sections as section, n (n)}
									<span class:current={n === slide.index}>{section.name}</span>
								{/each}
							</div>
							{#if sections[slide.index].titles.length}
								<ol class="sl-timeline">
									{#each sections[slide.index].titles as title, m (m)}<li>{title}</li>{/each}
								</ol>
							{/if}
						</div>
					{:else if slide.kind === 'content'}
						{#if slide.title && titleStyle === 'side'}
							<div class="sl-side"><span>{slide.title}</span></div>
						{:else if slide.title}
							<header class="sl-title">
								<h2>{slide.title}</h2>
								{#if slide.subtitle}<p>{slide.subtitle}</p>{/if}
							</header>
						{/if}
						<div class="sl-body">{@html slide.html}</div>
						<footer class="sl-footer">
							{#if slide.title || meta.title}<span>{slide.title || meta.title}</span><span class="sl-sep">|</span>{/if}
							<span>{label.slide(i + 1, slides.length)}</span>
						</footer>
					{:else if slide.kind === 'references'}
						<div class="sl-side"><span>{slide.title || label.references}</span></div>
						<div class="sl-body">
							<div class="sl-refs-cols">
								{#if slide.columns}
									{#each slide.columns as column, n (n)}
										<svelte:element this={slide.ordered ? 'ol' : 'ul'} class="sl-refs" start={column.start}>
											{#each column.items as item, m (m)}<li>{@html item}</li>{/each}
										</svelte:element>
									{/each}
								{:else}
									<!-- measured once, then cut into the columns above -->
									<svelte:element this={slide.ordered ? 'ol' : 'ul'} class="sl-refs sl-refs-measure">
										{#each slide.items as item, m (m)}<li>{@html item}</li>{/each}
									</svelte:element>
								{/if}
							</div>
						</div>
						<footer class="sl-footer"><span>{label.slide(i + 1, slides.length)}</span></footer>
					{/if}
				</section>
			{/each}
		</div>
	{/if}
</div>
