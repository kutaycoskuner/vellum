<!-- left toolbar above the bottom bar: one icon button per entry; hidden in print. On a template
     page (one that loads its document with $lib/documents/store) also upload, download and the
     documents saved in this browser; a file dropped on such a page opens it -->
<script lang="ts">
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import { hint } from '$lib/stores/hint';
	import { openDocument, uploadDocument, downloadDocument, openLocalFile } from '$lib/documents/store';
	import DocumentsPanel from './DocumentsPanel.svelte';
	import Editor from './Editor.svelte';
	import IconPdf from '$lib/icons/icon-pdf.svelte';
	import IconPencil from '$lib/icons/icon-pencil.svelte';
	import IconUpload from '$lib/icons/icon-upload.svelte';
	import IconDownload from '$lib/icons/icon-download.svelte';
	import IconStackedPages from '$lib/icons/icon-stacked-pages.svelte';

	let panelOpen = $state(false);
	let editing = $state(false);
	let dragging = $state(false);

	// the page shows a document that can be swapped: only then the document tools
	let doc = $derived($openDocument?.route === page.url.pathname ? $openDocument : null);

	// toolbar entries, top to bottom: data only (icon, hover hint, action); the template renders
	// them all the same way. `document`: shown on template pages only
	type Tool = { id: string; icon: Component; hint: () => string; action: () => void; document?: boolean };
	const tools: Tool[] = [
		// the print dialog with paper size, margins and colours preset by the page, so only Save is left
		{ id: 'pdf', icon: IconPdf, hint: () => 'save as PDF [Ctrl+P]', action: () => window.print() },
		{ id: 'edit', icon: IconPencil, hint: () => 'edit: source left, page right', action: () => ((panelOpen = false), (editing = true)), document: true },
		{ id: 'upload', icon: IconUpload, hint: () => `open a .${doc?.format} file instead (or drop it on the page)`, action: uploadDocument, document: true },
		{ id: 'download', icon: IconDownload, hint: () => `download the source as ${doc?.name}.${doc?.format}`, action: downloadDocument, document: true },
		{ id: 'documents', icon: IconStackedPages, hint: () => 'documents saved in this browser', action: () => (panelOpen = !panelOpen), document: true }
	];
	let shown = $derived(tools.filter((tool) => !tool.document || doc));

	// a file dragged over a template page: frame while over it, opened on drop
	const hasFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes('Files');
	function over(event: DragEvent) {
		if (!doc || editing || !hasFiles(event)) return;
		event.preventDefault();
		dragging = true;
	}
	function drop(event: DragEvent) {
		if (!doc || editing || !hasFiles(event)) return;
		event.preventDefault();
		dragging = false;
		const file = event.dataTransfer?.files[0];
		if (file) openLocalFile(file);
	}
</script>

<svelte:window ondragover={over} ondragleave={(event) => !event.relatedTarget && (dragging = false)} ondrop={drop} />

<div class="tools">
	{#each shown as tool (tool.id)}
		<button
			type="button"
			class:active={tool.id === 'documents' && panelOpen}
			aria-label={tool.hint()}
			onclick={tool.action}
			onmouseenter={() => hint.set(tool.hint())}
			onmouseleave={() => hint.set('')}
		>
			<tool.icon />
		</button>
	{/each}
</div>

{#if doc && panelOpen}
	<DocumentsPanel onclose={() => (panelOpen = false)} />
{/if}

{#if doc && editing}
	<Editor onclose={() => (editing = false)} />
{/if}

{#if dragging}
	<div class="drop">drop a .{doc?.format} file to show it instead</div>
{/if}

<style>
	.tools {
		position: fixed;
		bottom: 2.6rem;
		left: 0.5rem;
		z-index: 90;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	button {
		display: flex;
		width: 1.6rem;
		height: 1.6rem;
		padding: 0.2rem;
		justify-content: center;
		align-items: center;
		border: 0;
		border-radius: 4px;
		background: #333436;
		color: #fdfdfd;
		cursor: pointer;
	}

	button:hover,
	button.active {
		background: #3d3e40;
	}

	/* the icons are their own components (src/lib/icons), so their svg is styled globally */
	button :global(svg) {
		width: 100%;
		height: 100%;
		opacity: 0.8;
	}

	button:hover :global(svg),
	button.active :global(svg) {
		opacity: 1;
	}

	/* dashed frame over the whole window while a file is dragged over it */
	.drop {
		position: fixed;
		inset: 0.6rem;
		z-index: 100;
		display: flex;
		justify-content: center;
		align-items: center;
		border: 2px dashed #49bf9d;
		border-radius: 8px;
		background: rgba(36, 37, 38, 0.6);
		color: #e6e7e9;
		font-family: system-ui, sans-serif;
		pointer-events: none;
	}

	@media print {
		.tools,
		.drop {
			display: none;
		}
	}
</style>
