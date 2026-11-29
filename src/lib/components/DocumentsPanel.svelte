<!-- panel beside the toolbar: which document the page shows, saving it in this browser under a
     name, and the documents saved here (open / save over / rename / download / delete); after
     imge's saved layouts. Actions: $lib/documents/store.ts. Hidden in print -->
<script lang="ts">
	import {
		openDocument,
		savedDocuments,
		documentStatus,
		backToFile,
		saveShown,
		openSaved,
		saveOverSaved,
		renameSavedDocument,
		downloadSaved,
		deleteSaved
	} from '$lib/documents/store';
	import { sortedSaved, MAX_SAVED } from '$lib/documents/saved';

	let { onclose }: { onclose: () => void } = $props();

	// the name to save under: the shown document's until the user types another
	let typed = $state<string | null>(null);
	let name = $derived(typed ?? $openDocument?.name ?? '');

	let list = $derived(sortedSaved($savedDocuments));

	const ORIGIN = {
		file: (file: string) => `from .data/${file}`,
		upload: () => 'uploaded, not saved in this browser',
		edited: () => 'edited, not saved in this browser',
		saved: () => 'saved in this browser'
	};

	const DATE = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	const when = (iso: string) => (iso ? DATE.format(new Date(iso)) : '');
	const size = (text: string) => (text.length < 1024 ? `${text.length} B` : `${(text.length / 1024).toFixed(1)} KB`);

	// a row's actions: label, hover text, what it does
	const ACTIONS: { label: string; title: string; run: (id: string) => void }[] = [
		{ label: 'open', title: 'Show this document on the page', run: openSaved },
		{ label: 'save over', title: 'Save the shown document over this one', run: saveOverSaved },
		{ label: 'rename', title: 'Rename it', run: renameSavedDocument },
		{ label: 'download', title: 'Download it as a file, without opening it', run: downloadSaved },
		{ label: 'delete', title: 'Delete it from this browser', run: deleteSaved }
	];

	function save(event: SubmitEvent) {
		event.preventDefault();
		saveShown(name);
		typed = null;
	}
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onclose()} />

{#if $openDocument}
	{@const doc = $openDocument}
	<div class="panel" role="dialog" aria-label="Documents">
		<header>
			<span>Documents · {doc.page}</span>
			<button class="close" title="Close [Esc]" onclick={onclose}>×</button>
		</header>

		<section>
			<h3>Shown</h3>
			<p class="shown"><strong>{doc.name}.{doc.format}</strong> <span class="note">{ORIGIN[doc.origin](doc.file)}</span></p>
			{#if doc.origin !== 'file'}
				<button class="action" onclick={backToFile}>back to .data/{doc.file}</button>
			{/if}
		</section>

		<section>
			<h3>Save in this browser</h3>
			<form class="row" onsubmit={save}>
				<input aria-label="Name to save under" value={name} oninput={(event) => (typed = event.currentTarget.value)} maxlength="80" />
				<button class="action" type="submit">Save</button>
			</form>
		</section>

		<section>
			<h3>Saved here ({list.length}/{MAX_SAVED})</h3>
			{#if list.length}
				<ul>
					{#each list as entry (entry.id)}
						<li class:current={entry.id === doc.savedId}>
							<button class="entry" title="Show this document on the page" onclick={() => openSaved(entry.id)}>{entry.name}</button>
							<span class="note">{size(entry.text)} · saved {when(entry.savedAt)}{entry.id === doc.savedId ? ' · shown' : ''}</span>
							<div class="row">
								{#each ACTIONS as act (act.label)}
									<button class="small" class:danger={act.label === 'delete'} title={act.title} onclick={() => act.run(entry.id)}>{act.label}</button>
								{/each}
							</div>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="note">Nothing saved yet. Save the shown document above, or upload one first.</p>
			{/if}
		</section>

		<p class="note">
			Saved documents stay in this browser only (this device, this browser); clearing the site's data removes them. Download a
			document to keep it elsewhere. Images are still read from .data/.
		</p>

		{#if $documentStatus}<p class="status">{$documentStatus}</p>{/if}
	</div>
{/if}

<style>
	.panel {
		position: fixed;
		bottom: 2.6rem;
		left: 2.6rem;
		z-index: 95;
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		width: min(24rem, calc(100vw - 3.5rem));
		max-height: calc(100vh - 4rem);
		overflow-y: auto;
		box-sizing: border-box;
		padding: 0.8rem 1rem 1rem;
		border-radius: 6px;
		background: #2b2c2e;
		box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
		color: #e6e7e9;
		font-family: system-ui, sans-serif;
		font-size: 0.8rem;
		line-height: 1.4;
	}

	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-weight: 600;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	h3 {
		margin: 0;
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		opacity: 0.6;
	}

	p {
		margin: 0;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		align-items: center;
	}

	input {
		flex: 1;
		min-width: 0;
		padding: 0.25rem 0.5rem;
		border: 1px solid #4a4b4e;
		border-radius: 3px;
		background: #1f2022;
		color: inherit;
		font: inherit;
	}

	button {
		font: inherit;
		color: inherit;
		cursor: pointer;
	}

	.action,
	.small {
		align-self: flex-start;
		padding: 0.2rem 0.6rem;
		border: 1px solid #4a4b4e;
		border-radius: 3px;
		background: none;
	}

	.small {
		padding: 0.05rem 0.45rem;
		font-size: 0.72rem;
	}

	.action:hover,
	.small:hover,
	.entry:hover {
		border-color: #49bf9d;
		color: #49bf9d;
	}

	.small.danger:hover {
		border-color: #e0513a;
		color: #e0513a;
	}

	.close {
		padding: 0 0.3rem;
		border: 0;
		background: none;
		font-size: 1.1rem;
		line-height: 1;
		opacity: 0.7;
	}

	.close:hover {
		opacity: 1;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding-left: 0.5rem;
		border-left: 2px solid transparent;
	}

	li.current {
		border-left-color: #49bf9d;
	}

	.entry {
		align-self: flex-start;
		padding: 0;
		border: 0;
		background: none;
		font-weight: 600;
		text-align: left;
	}

	.note {
		font-size: 0.72rem;
		opacity: 0.6;
	}

	.status {
		padding-top: 0.4rem;
		border-top: 1px solid #3d3e40;
		font-size: 0.75rem;
	}

	@media print {
		.panel {
			display: none;
		}
	}
</style>
