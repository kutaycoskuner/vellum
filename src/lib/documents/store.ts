// the document a template page shows, and the user's own copies of it (after imge's graph
// file access and saved layouts):
// - loadDocument() is what a page calls instead of fetching its file: an uploaded or opened
//   document of that page (kept in localStorage until "back to the file") wins over the
//   .data/ file. Pages lay out their document once, so switching documents reloads the page.
// - upload (file dialog or a file dropped on the page), download of the shown source, and a
//   list of named documents per page kept in this browser as plain text.
// - edit mode: the draft is kept in localStorage for the preview frame, which loads the page
//   with ?draft (components/Editor.svelte); Done makes it the shown document ("edited").
// Only called from onMount and event handlers (localStorage, location), never in prerendering.
// Toolbar: components/PageTools.svelte, panel: components/DocumentsPanel.svelte
import { writable, get } from 'svelte/store';
import { DATA } from '$lib/data-url';
import { readSavedList, addSaved, overwriteSaved, renameSaved, removeSaved, savedByName, MAX_SAVED, type SavedDocument } from './saved';

export type Format = 'md' | 'json';

export interface OpenDocument {
	route: string; // the page's path, e.g. /homework: the toolbar shows the tools there only
	page: string; // storage name of the page, e.g. homework
	file: string; // the .data/ file it shows when nothing replaces it, e.g. homework.md
	format: Format;
	name: string; // shown and download name, without extension
	text: string; // the source as it is
	origin: 'file' | 'upload' | 'edited' | 'saved';
	savedId: string | null; // the saved document it is, if any
}

// uploaded or edited and not saved in this browser: replacing it asks first
export const unsaved = (doc: OpenDocument) => (doc.origin === 'upload' || doc.origin === 'edited') && !doc.savedId;

// what replaces the .data/ file of a page, in localStorage
type Override = Pick<OpenDocument, 'name' | 'text' | 'origin' | 'savedId'>;

export const openDocument = writable<OpenDocument | null>(null);
export const savedDocuments = writable<SavedDocument[]>([]);
export const documentStatus = writable(''); // last result or error, shown in the panel

const EXTENSIONS: Record<Format, string[]> = { md: ['.md', '.markdown', '.txt'], json: ['.json'] };
const key = (page: string, what: 'open' | 'saved' | 'draft') => `vellum.${page}.${what}`;
const stem = (fileName: string) => fileName.replace(/^.*\//, '').replace(/\.[^.]+$/, '');

/**
 * The text a page shows: its uploaded or opened document if there is one, else .data/<file>
 * (data.example/<file> as fallback, see vite.config.ts). Registers it for the toolbar.
 *
 * Raises:
 *     Error: the file couldn't be fetched.
 */
export async function loadDocument(page: string, file: string): Promise<string> {
	const format: Format = file.toLowerCase().endsWith('.json') ? 'json' : 'md';
	const base = { route: location.pathname, page, file, format };
	savedDocuments.set(readSavedList(read(key(page, 'saved'))));
	documentStatus.set('');

	// the editor's preview frame (?draft): the text being edited
	const draft = isPreview() ? read(key(page, 'draft')) : null;
	if (draft !== null) {
		openDocument.set({ ...base, name: 'draft', text: draft, origin: 'edited', savedId: null });
		return draft;
	}
	const override = readOverride(page);
	if (override) {
		openDocument.set({ ...base, ...override });
		return override.text;
	}
	// registered before fetching: without the file (a static site, a typo in ?file=) the
	// toolbar still offers upload and edit, so a document can be brought in by hand
	openDocument.set({ ...base, name: stem(file), text: '', origin: 'file', savedId: null });
	const response = await fetch(`${DATA}/${file}`);
	if (!response.ok) throw new Error(`HTTP Error! Status: ${response.status}`);
	const text = await response.text();
	openDocument.update((doc) => doc && { ...doc, text });
	return text;
}

// -----------------------------------------------------------------------------------------
// replacing the shown document
// -----------------------------------------------------------------------------------------
/**
 * Shows a file from the computer instead of the page's document (picked with uploadDocument
 * or dropped on the page). Asks first when an uploaded document that isn't saved would go.
 */
export async function openLocalFile(file: File): Promise<void> {
	const doc = get(openDocument);
	if (!doc) return;
	const lower = file.name.toLowerCase();
	if (!EXTENSIONS[doc.format].some((ext) => lower.endsWith(ext))) {
		return documentStatus.set(`${file.name}: this page reads ${EXTENSIONS[doc.format].join(' / ')} files`);
	}
	const text = await file.text();
	if (doc.format === 'json') {
		try {
			JSON.parse(text);
		} catch (error) {
			return documentStatus.set(`${file.name} is not valid JSON: ${(error as Error).message}`);
		}
	}
	if (unsaved(doc) && !confirm(`"${doc.name}" isn't saved in this browser. Replace it?`)) return;
	showInstead(doc.page, { name: stem(file.name), text, origin: 'upload', savedId: null });
}

/** File dialog for the page's format, then openLocalFile. */
export function uploadDocument(): void {
	const doc = get(openDocument);
	if (!doc) return;
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = EXTENSIONS[doc.format].join(',');
	input.onchange = () => {
		const file = input.files?.[0];
		if (file) openLocalFile(file);
	};
	input.click();
}

/** Shows the page's .data/ file again; the uploaded or opened document is dropped (saved ones stay). */
export function backToFile(): void {
	const doc = get(openDocument);
	if (!doc) return;
	if (unsaved(doc) && !confirm(`"${doc.name}" isn't saved in this browser. Drop it?`)) return;
	remove(key(doc.page, 'open'));
	location.reload();
}

/** Downloads the shown document's source as .md / .json, under its name. */
export function downloadDocument(): void {
	const doc = get(openDocument);
	if (doc) download(doc.name, doc.format, doc.text);
}

// the page lays out its document once, so another document means a reload
function showInstead(page: string, override: Override): void {
	if (write(key(page, 'open'), JSON.stringify(override))) location.reload();
}

function readOverride(page: string): Override | null {
	try {
		const o = JSON.parse(read(key(page, 'open')) ?? 'null');
		const origin = ['saved', 'edited'].includes(o?.origin) ? o.origin : 'upload';
		return typeof o?.text === 'string' && typeof o?.name === 'string' ? { name: o.name, text: o.text, origin, savedId: o.savedId ?? null } : null;
	} catch {
		return null;
	}
}

// -----------------------------------------------------------------------------------------
// edit mode: a draft next to a preview of the page (components/Editor.svelte)
// -----------------------------------------------------------------------------------------
/** True inside the editor's preview frame (the page loaded with ?draft). */
export function isPreview(): boolean {
	return new URLSearchParams(location.search).has('draft');
}

/** Stores the text being edited, for the preview frame to read; false when the browser refuses. */
export function writeDraft(page: string, text: string): boolean {
	return write(key(page, 'draft'), text);
}

/**
 * Ends edit mode. A changed text becomes the shown document ("edited", not saved in this
 * browser until saved in the documents panel) and the page reloads with it.
 */
export function finishEditing(text: string, keep: boolean): void {
	const doc = get(openDocument);
	if (!doc) return;
	remove(key(doc.page, 'draft'));
	if (!keep || text === doc.text) return;
	showInstead(doc.page, { name: doc.name, text, origin: 'edited', savedId: null });
}

/** Downloads the text being edited under the shown document's name. */
export function downloadText(text: string): void {
	const doc = get(openDocument);
	if (doc) download(doc.name, doc.format, text);
}

// -----------------------------------------------------------------------------------------
// documents saved in this browser
// -----------------------------------------------------------------------------------------
/** Saves the shown document under a name; a name already in the list offers to save over it. */
export function saveShown(name: string): void {
	const doc = get(openDocument);
	if (!doc) return;
	const list = get(savedDocuments);
	const existing = savedByName(list, name || doc.name);
	let next: SavedDocument[];
	if (existing) {
		if (!confirm(`"${existing.name}" is already saved. Save over it?`)) return;
		next = overwriteSaved(list, existing.id, doc.text);
	} else {
		if (list.length >= MAX_SAVED) return documentStatus.set(`${MAX_SAVED} documents saved already: delete one first`);
		next = addSaved(list, name || doc.name, doc.text);
	}
	if (!storeList(doc.page, next)) return;
	const saved = existing ?? next[0];
	// the shown document is now that saved one; a .data/ file stays shown as the file
	if (doc.origin !== 'file') {
		const shown: Override = { name: saved.name, text: doc.text, origin: 'saved', savedId: saved.id };
		write(key(doc.page, 'open'), JSON.stringify(shown));
		openDocument.set({ ...doc, ...shown });
	}
	documentStatus.set(`Saved "${saved.name}" in this browser`);
}

export function openSaved(id: string): void {
	const doc = get(openDocument);
	const saved = get(savedDocuments).find((s) => s.id === id);
	if (!doc || !saved) return;
	if (unsaved(doc) && !confirm(`"${doc.name}" isn't saved in this browser. Replace it?`)) return;
	showInstead(doc.page, { name: saved.name, text: saved.text, origin: 'saved', savedId: saved.id });
}

/** Saves the shown document over a saved one. */
export function saveOverSaved(id: string): void {
	const doc = get(openDocument);
	const saved = get(savedDocuments).find((s) => s.id === id);
	if (!doc || !saved || !confirm(`Save the shown document over "${saved.name}"?`)) return;
	if (storeList(doc.page, overwriteSaved(get(savedDocuments), id, doc.text))) documentStatus.set(`Saved over "${saved.name}"`);
}

export function renameSavedDocument(id: string): void {
	const doc = get(openDocument);
	const saved = get(savedDocuments).find((s) => s.id === id);
	if (!doc || !saved) return;
	const name = prompt('New name', saved.name);
	if (name === null) return;
	if (storeList(doc.page, renameSaved(get(savedDocuments), id, name))) documentStatus.set('Renamed');
}

export function downloadSaved(id: string): void {
	const doc = get(openDocument);
	const saved = get(savedDocuments).find((s) => s.id === id);
	if (doc && saved) download(saved.name, doc.format, saved.text);
}

export function deleteSaved(id: string): void {
	const doc = get(openDocument);
	const saved = get(savedDocuments).find((s) => s.id === id);
	if (!doc || !saved || !confirm(`Delete "${saved.name}" from this browser?`)) return;
	if (storeList(doc.page, removeSaved(get(savedDocuments), id))) documentStatus.set(`Deleted "${saved.name}"`);
}

function storeList(page: string, list: SavedDocument[]): boolean {
	if (!write(key(page, 'saved'), JSON.stringify(list))) return false;
	savedDocuments.set(list);
	return true;
}

// -----------------------------------------------------------------------------------------
// browser storage and downloads
// -----------------------------------------------------------------------------------------
function read(storageKey: string): string | null {
	try {
		return localStorage.getItem(storageKey);
	} catch {
		return null; // storage blocked (private window): nothing kept
	}
}

// false (with the reason in the panel) when the browser refuses: blocked or full
function write(storageKey: string, value: string): boolean {
	try {
		localStorage.setItem(storageKey, value);
		return true;
	} catch (error) {
		documentStatus.set(`The browser didn't keep it (storage blocked or full): ${(error as Error).message}`);
		return false;
	}
}

function remove(storageKey: string): void {
	try {
		localStorage.removeItem(storageKey);
	} catch {
		// storage blocked: there was nothing kept either
	}
}

function download(name: string, format: Format, text: string): void {
	const blob = new Blob([text], { type: format === 'json' ? 'application/json' : 'text/markdown' });
	const url = URL.createObjectURL(blob);
	const a = Object.assign(document.createElement('a'), { href: url, download: `${name}.${format}` });
	document.body.append(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
	documentStatus.set(`Downloaded ${name}.${format}`);
}
