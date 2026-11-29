// documents kept in this browser per page (after imge's saved keyboard layouts): the plain
// text of a .md or .json source under a name. Pure list rules only: reading the stored list
// (dropping broken entries), adding, saving over, renaming, removing, the order shown.
// Storing and the actions are in ./store.ts, the panel is components/DocumentsPanel.svelte

export interface SavedDocument {
	id: string;
	name: string; // without extension
	savedAt: string; // ISO date and time
	text: string; // the file content as it is
}

/** Most documents one page keeps; localStorage holds about 5 MB per site in all. */
export const MAX_SAVED = 30;

export function newId(now: number = Date.now()): string {
	return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** The stored list (JSON text) as documents; broken entries are left out, so one never hides
 *  the others. Empty or unreadable text gives []. */
export function readSavedList(text: string | null): SavedDocument[] {
	if (!text) return [];
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return [];
	}
	if (!Array.isArray(raw)) return [];
	return raw
		.filter((e) => typeof e?.id === 'string' && typeof e?.name === 'string' && typeof e?.text === 'string')
		.map((e) => ({ id: e.id, name: e.name, savedAt: typeof e.savedAt === 'string' ? e.savedAt : '', text: e.text }));
}

/** A name for a new entry: the wanted one, or "<name> (2)", "(3)" ... when it is taken. */
export function freeName(list: SavedDocument[], wanted: string): string {
	const base = wanted.trim() || 'document';
	const taken = new Set(list.map((s) => s.name.toLowerCase()));
	if (!taken.has(base.toLowerCase())) return base;
	for (let n = 2; ; n++) if (!taken.has(`${base} (${n})`.toLowerCase())) return `${base} (${n})`;
}

export function addSaved(list: SavedDocument[], name: string, text: string, now: Date = new Date()): SavedDocument[] {
	return [{ id: newId(now.getTime()), name: freeName(list, name), savedAt: now.toISOString(), text }, ...list];
}

export function overwriteSaved(list: SavedDocument[], id: string, text: string, now: Date = new Date()): SavedDocument[] {
	return list.map((s) => (s.id === id ? { ...s, text, savedAt: now.toISOString() } : s));
}

/** An empty name keeps the old one, a taken name gets a number. */
export function renameSaved(list: SavedDocument[], id: string, name: string): SavedDocument[] {
	const others = list.filter((s) => s.id !== id);
	return list.map((s) => (s.id === id && name.trim() ? { ...s, name: freeName(others, name) } : s));
}

export function removeSaved(list: SavedDocument[], id: string): SavedDocument[] {
	return list.filter((s) => s.id !== id);
}

/** The entry with this name (any case): saving under it offers to save over. */
export function savedByName(list: SavedDocument[], name: string): SavedDocument | undefined {
	return list.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
}

/** Last saved first. */
export function sortedSaved(list: SavedDocument[]): SavedDocument[] {
	return [...list].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
