<!-- edit mode over the whole window: the source with syntax colours on the left, the page as
     vellum renders it on the right. The preview is the page itself in a frame, loaded with the
     draft (?draft, see $lib/documents/store.ts): every template keeps its own engine. It reloads
     shortly after typing stops, into a second frame that is shown once it has laid itself out,
     so it never flickers and keeps its scroll position. Done keeps the text as the shown
     document; Discard drops it. Hidden in print -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { openDocument, writeDraft, finishEditing, downloadText } from '$lib/documents/store';
	import { highlightMarkdown, highlightJson } from '$lib/documents/highlight';
	import '@fontsource-variable/jetbrains-mono';

	let { onclose }: { onclose: () => void } = $props();

	const doc = $openDocument!; // the document as it was when edit mode opened
	const highlight = doc.format === 'json' ? highlightJson : highlightMarkdown;
	const INDENT = doc.format === 'json' ? '  ' : '    ';
	const DELAY = 500; // ms after the last key press before the preview reloads
	const SETTLE_STEP = 100; // ms between height checks of a loading preview
	const SETTLE_MAX = 60; // checks, at most 6 s

	// the text field turns Windows line ends (\r\n) into \n; its coloured copy must get the same
	// text, or every \r breaks a line a second time and the two drift apart
	const original = doc.text.replace(/\r\n?/g, '\n');
	let text = $state(original);
	// a trailing newline keeps the coloured copy as tall as the text field
	let html = $derived(highlight(text) + '\n');
	let changed = $derived(text !== original);
	let status = $state('');
	let frames: HTMLIFrameElement[] = $state([]);
	let front = $state(0); // the visible frame; the other one loads the next version
	let timer: ReturnType<typeof setTimeout> | undefined;
	let loading = false;
	let pending = false;
	let leaving = false;

	onMount(() => {
		refresh();
		return () => clearTimeout(timer);
	});

	function edited() {
		clearTimeout(timer);
		timer = setTimeout(refresh, DELAY);
	}

	// the page in the frame behind, with the draft; shown once it stopped growing
	async function refresh() {
		if (loading) {
			pending = true;
			return;
		}
		if (doc.format === 'json') {
			try {
				JSON.parse(text);
			} catch (error) {
				status = `JSON: ${(error as Error).message}. The preview shows the last valid version`;
				return;
			}
		}
		if (!writeDraft(doc.page, text)) {
			status = 'The browser refused to keep the draft (storage blocked or full): no preview';
			return;
		}
		loading = true;
		const back = frames[1 - front];
		const scroll = frames[front]?.contentWindow?.scrollY ?? 0;
		await load(back, previewUrl());
		await settle(back);
		fit(back);
		back.contentWindow?.scrollTo(0, scroll);
		front = 1 - front;
		status = '';
		loading = false;
		if (pending) {
			pending = false;
			refresh();
		}
	}

	// the page's own address (keeping ?file=) with ?draft; the number makes every load fresh
	function previewUrl(): string {
		const params = new URLSearchParams(location.search);
		params.set('draft', String(Date.now()));
		return `${doc.route}?${params}`;
	}

	function load(frame: HTMLIFrameElement, url: string): Promise<void> {
		return new Promise((resolve) => {
			frame.onload = () => resolve();
			frame.src = url;
		});
	}

	// a page lays itself out after loading (fonts, math, pagination): wait until its height
	// stays the same for a moment
	async function settle(frame: HTMLIFrameElement) {
		let last = -1;
		for (let i = 0, same = 0; i < SETTLE_MAX && same < 3; i++) {
			await new Promise((resolve) => setTimeout(resolve, SETTLE_STEP));
			const height = frame.contentDocument?.documentElement.scrollHeight ?? 0;
			same = height === last ? same + 1 : 0;
			last = height;
		}
	}

	// sheets wider than the pane shrink to fit it (an A4 page in half a window)
	function fit(frame: HTMLIFrameElement) {
		const root = frame.contentDocument?.documentElement;
		if (!root) return;
		const ratio = (root.clientWidth - 8) / root.scrollWidth;
		if (ratio < 1) root.style.zoom = String(ratio);
	}

	// Tab indents instead of leaving the field; through insertText, so Ctrl+Z still undoes it
	function keydown(event: KeyboardEvent) {
		if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		const field = event.currentTarget as HTMLTextAreaElement;
		if (!document.execCommand('insertText', false, INDENT)) {
			field.setRangeText(INDENT, field.selectionStart, field.selectionEnd, 'end');
			text = field.value;
			edited();
		}
	}

	function done() {
		leaving = true;
		finishEditing(text, changed); // a changed text reloads the page with it
		if (!changed) onclose();
	}

	function discard() {
		if (changed && !confirm('Discard the changes?')) return;
		finishEditing(text, false);
		onclose();
	}
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (changed && !leaving) event.preventDefault();
	}}
/>

<div class="editor" role="dialog" aria-label="Edit {doc.name}.{doc.format}">
	<header>
		<span class="name">Editing <strong>{doc.name}.{doc.format}</strong>{#if changed}<span class="dot" title="changed">•</span>{/if}</span>
		<span class="status">{status}</span>
		<button onclick={() => downloadText(text)} title="Download the text as it is now">Download</button>
		<button onclick={discard} title="Close without keeping the changes">Discard</button>
		<button class="primary" onclick={done} title="Show the edited text on the page (save it in the documents panel to keep it)">Done</button>
	</header>

	<div class="source">
		<div class="stack">
			<pre class="colours" aria-hidden="true">{@html html}</pre>
			<textarea bind:value={text} oninput={edited} onkeydown={keydown} spellcheck="false" autocomplete="off" aria-label="Source"></textarea>
		</div>
	</div>

	<div class="preview">
		{#each [0, 1] as n (n)}
			<iframe bind:this={frames[n]} class:front={n === front} title="Preview"></iframe>
		{/each}
	</div>
</div>

<style>
	.editor {
		position: fixed;
		inset: 0;
		z-index: 2000; /* over everything on the page, also local add-ons like a language switcher */
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
		background: #1e1f21;
		color: #d6d8db;
		font-family: system-ui, sans-serif;
	}

	header {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.4rem 0.8rem;
		border-bottom: 1px solid #3a3b3d;
		background: #2b2c2e;
		font-size: 0.8rem;
	}

	.name {
		white-space: nowrap;
	}

	.dot {
		margin-left: 0.3rem;
		color: #e5c07b;
	}

	.status {
		flex: 1;
		overflow: hidden;
		color: #e0855f;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	header button {
		padding: 0.2rem 0.7rem;
		border: 1px solid #4a4b4e;
		border-radius: 3px;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	header button:hover {
		border-color: #49bf9d;
		color: #49bf9d;
	}

	header .primary {
		border-color: #49bf9d;
		background: #49bf9d;
		color: #1e1f21;
	}

	header .primary:hover {
		background: #5fd1af;
		color: #1e1f21;
	}

	/* the text field lies transparent over its coloured copy in one grid cell: same font, box
	   and wrapping, and as tall as the copy, so only .source scrolls and the two never drift */
	.source {
		overflow-y: auto;
		border-right: 1px solid #3a3b3d;
	}

	.stack {
		display: grid;
		min-height: 100%;
	}

	.colours,
	textarea {
		grid-area: 1 / 1;
		min-width: 0;
		box-sizing: border-box;
		margin: 0;
		padding: 1rem 1.2rem 40vh;
		overflow: hidden;
		border: 0;
		font-family: 'JetBrains Mono Variable', Consolas, 'Liberation Mono', monospace;
		font-size: 13px;
		font-weight: 400;
		font-variant-ligatures: none; /* "->" stays two characters, as typed */
		line-height: 1.6;
		letter-spacing: 0;
		tab-size: 4;
		white-space: pre-wrap;
		overflow-wrap: break-word;
		word-break: normal;
	}

	textarea {
		resize: none;
		outline: none;
		background: transparent;
		color: transparent;
		caret-color: #e6e7e9;
	}

	textarea::selection {
		background: rgba(97, 175, 239, 0.3);
		color: transparent;
	}

	.colours {
		color: #d6d8db;
		pointer-events: none;
	}

	/* colours only, never weight or style: every character keeps its width */
	.colours :global(.hl-heading) {
		color: #e5c07b;
	}
	.colours :global(.hl-key) {
		color: #61afef;
	}
	.colours :global(.hl-string) {
		color: #98c379;
	}
	.colours :global(.hl-value) {
		color: #d19a66;
	}
	.colours :global(.hl-keyword) {
		color: #c678dd;
	}
	.colours :global(.hl-comment) {
		color: #7f848e;
	}
	.colours :global(.hl-punct) {
		color: #7f848e;
	}
	.colours :global(.hl-list),
	.colours :global(.hl-quote) {
		color: #e06c75;
	}
	.colours :global(.hl-code) {
		color: #98c379;
	}
	.colours :global(.hl-math) {
		color: #56b6c2;
	}
	.colours :global(.hl-strong) {
		color: #f0f1f3;
		text-decoration: underline 1px #5c6370;
		text-underline-offset: 3px;
	}
	.colours :global(.hl-em) {
		color: #c8ccd4;
		text-decoration: underline dotted 1px #5c6370;
		text-underline-offset: 3px;
	}
	.colours :global(.hl-link),
	.colours :global(.hl-image) {
		color: #61afef;
	}
	.colours :global(.hl-tag),
	.colours :global(.hl-class) {
		color: #c678dd;
	}

	/* two frames on top of each other; the one behind loads the next version */
	.preview {
		position: relative;
		background: #242526;
	}

	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		visibility: hidden;
	}

	iframe.front {
		visibility: visible;
	}

	@media print {
		.editor {
			display: none;
		}
	}
</style>
