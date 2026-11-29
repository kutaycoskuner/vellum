// syntax colours for the editor (components/Editor.svelte): the source as HTML with <span
// class="hl-…"> around its parts. Every character stays in place and nothing changes width,
// since the coloured copy lies exactly under the transparent text field. Markdown by line
// (frontmatter, code fences, headings, lists, quotes) and inside a line (code, math, bold,
// italics, links, images, tags); JSON by token

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls: string, text: string) => `<span class="hl-${cls}">${escape(text)}</span>`;

// inside a markdown line, in order of precedence: code spans and math first, so their
// contents aren't read as emphasis
const INLINE: [RegExp, string][] = [
	[/`[^`\n]+`/y, 'code'],
	[/\$\$[^$\n]+\$\$|(?<!\\)\$[^$\n]+?\$/y, 'math'],
	[/!\[[^\]\n]*\]\([^)\n]*\)/y, 'image'],
	[/\[[^\]\n]*\]\([^)\n]*\)/y, 'link'],
	[/<\/?[a-zA-Z][^>\n]*>/y, 'tag'],
	[/\*\*[^*\n]+\*\*|__[^_\n]+__/y, 'strong'],
	[/(?<![\w*])\*[^*\s][^*\n]*\*|(?<!\w)_[^_\s][^_\n]*_(?!\w)/y, 'em'],
	[/\{[.#][^}\n]*\}\s*$/y, 'class'] // "{.full}" ending a heading or slide title
];

function inline(line: string): string {
	let html = '';
	let plain = '';
	for (let i = 0; i < line.length; ) {
		let matched = false;
		for (const [pattern, cls] of INLINE) {
			pattern.lastIndex = i;
			const match = pattern.exec(line);
			if (match) {
				html += escape(plain) + span(cls, match[0]);
				plain = '';
				i += match[0].length;
				matched = true;
				break;
			}
		}
		if (!matched) plain += line[i++];
	}
	return html + escape(plain);
}

// a YAML frontmatter line: key, value (quoted strings coloured), trailing comment
function yamlLine(line: string): string {
	if (/^\s*#/.test(line)) return span('comment', line);
	const match = line.match(/^(\s*-?\s*)([\w.-]+)(:)(.*)$/);
	const value = (rest: string) => {
		const comment = rest.match(/^(.*?)(\s+#.*)$/);
		const [body, tail] = comment ? [comment[1], comment[2]] : [rest, ''];
		return body.replace(/^(\s*)(.*)$/, (_, space: string, text: string) => escape(space) + (text ? span(/^['"]/.test(text) ? 'string' : 'value', text) : '')) + (tail ? span('comment', tail) : '');
	};
	if (match) return escape(match[1]) + span('key', match[2]) + span('punct', match[3]) + value(match[4]);
	const item = line.match(/^(\s*-\s)(.*)$/);
	return item ? span('list', item[1]) + value(item[2]) : escape(line);
}

export function highlightMarkdown(text: string): string {
	const lines = text.split('\n');
	let frontmatter = lines[0]?.trim() === '---';
	let fence = '';
	return lines
		.map((line, n) => {
			if (frontmatter) {
				if (n > 0 && line.trim() === '---') frontmatter = false;
				return line.trim() === '---' ? span('punct', line) : yamlLine(line);
			}
			const opens = line.match(/^\s*(```|~~~)/);
			if (fence || opens) {
				if (!fence) fence = opens![1];
				else if (line.trim().startsWith(fence)) fence = '';
				return span('code', line);
			}
			if (/^#{1,6}\s/.test(line)) return `<span class="hl-heading">${inline(line)}</span>`;
			if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return span('punct', line); // --- rule / columns
			if (/^\s*\\newpage\s*$/.test(line)) return span('keyword', line);
			const marker = line.match(/^(\s*(?:[-*+]|\d+\.)\s|\s*>\s?)(.*)$/);
			if (marker) return span(marker[1].trim().startsWith('>') ? 'quote' : 'list', marker[1]) + inline(marker[2]);
			return inline(line);
		})
		.join('\n');
}

export function highlightJson(text: string): string {
	return text.replace(
		/("(?:[^"\\\n]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])|([^"\d{}[\],tfn-]+|.)/g,
		(all, str, colon, num, word, punct) => {
			if (str) return colon ? span('key', str) + escape(colon) : span('string', str);
			if (num) return span('value', num);
			if (word) return span('keyword', word);
			if (punct) return span('punct', punct);
			return escape(all);
		}
	);
}
