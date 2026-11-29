<h1 align="center">vellum</h1>

<p align="center">
    Print-ready documents and slides from plain JSON and markdown files.<br>
    Write the content, open the page, print to PDF.
</p>

<p align="center">
    <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/vellum-dark.png">
        <img alt="vellum: a folded paper plane" src="docs/images/vellum-light.png" width="240">
    </picture>
</p>

------------------------------------------------------------------------------------------

## What it makes

| Page | Document | Content from |
|---|---|---|
| `/letter` | single-page formal letter | `.data/letter.json` |
| `/homework` | assignment sheet with TeX math, as many pages as needed | `.data/homework.md` |
| `/report` | company report: order sheet, contents, numbered sections, company footer | `.data/report.md` |
| `/article` | scientific article in two columns: authors, abstract, figures, charts, tables, references | `.data/article.md` |
| `/presentation` | slides: cover, contents, section dividers, references; any aspect ratio, colour theme and title style | `.data/presentation.md` |

Every page is laid out as real sheets on screen (A4, or the slide size for `/presentation`), so what you see is what prints.

------------------------------------------------------------------------------------------

## Quick start

- **Node.js 20+**: [nodejs.org](https://nodejs.org/)
- **pnpm 9**: [pnpm.io/installation](https://pnpm.io/installation)
- **Python 3.10+**, only for `pnpm data`

```bash
pnpm install
pnpm dev            # http://localhost:5173 shows the five examples
pnpm data           # optional: creates .data/ from the examples, so you can write your own
```

To get a PDF, click the PDF icon at the bottom left (or press Ctrl+P) and choose Save as PDF. Paper size, margins and background colours are already set by the page, and the file name comes from the document's title.

------------------------------------------------------------------------------------------

## Your data

- `data.example/` holds committed placeholders; `.data/` holds your own files and is gitignored
- each page reads `.data/<file>` when it exists, otherwise `data.example/<file>`
    - a fresh clone shows the examples; nothing is created until you ask for it
- `pnpm data` (`python scripts/sync_data.py --run`) is the only thing that writes to `.data/`
    - copies the example files you don't have yet, after one confirmation
    - compares the keys of your files with the examples (JSON keys, YAML keys, markdown frontmatter); when an example gained or lost a key, it lists them and asks per file
        - `r` replace: fresh copy of the example, your old file kept as `<file>.bak`
        - `u` update: adds the missing keys with the example's values; your values and comments stay
        - `l` leave: changes nothing, asks again next time
    - `--dry-run` shows what would happen; without `--run` it only prints its help
- images and other files go in `.data/` too (e.g. `.data/images/logo.png`); paths in your files are relative to `.data/`
- `.data/` is served in `pnpm dev` only and never published; the static site (below) carries `data.example/` instead

### Other documents, without touching `.data/`

On every template page the toolbar at the bottom left has, under the PDF button:

- **edit**: the source on the left with syntax colours, the page as vellum renders it on the right, updated half a second after you stop typing (in place, keeping the scroll position). **Done** shows the edited text on the page ("edited", until saved in the documents panel), **Discard** drops it, **Download** saves the text as a file. Tab indents; invalid JSON in the letter keeps the last valid preview and says why
- **upload**: shows a `.md` file (`.json` for the letter) from anywhere instead of the page's file; dropping the file on the page does the same. It stays shown, also after a reload, until "back to the file" in the documents panel
- **download**: the shown document's source as `.md` / `.json`
- **documents**: a panel with what is shown and where it comes from, **Save** under a name in this browser, and the documents saved here (open, save over, rename, download, delete; up to 30 per page)

Saved documents are plain text in the browser's `localStorage` (`vellum.<page>.saved`, the shown one in `vellum.<page>.open`, the text being edited in `vellum.<page>.draft`): this browser on this device only, removed when the site's data is cleared. Images in them are still read from `.data/`. The PDF button prints whatever is shown.

------------------------------------------------------------------------------------------

## Static site

`python scripts/build_static.py --run` builds the site into `build/`, ready to upload to any static host:

- built from a clean copy of what git would publish (tracked files plus untracked ones that aren't ignored), so `.data/`, the `(-private)` pages and everything else gitignored stay out
- `data.example/` is copied in as `/data`: every page shows its example, and visitors open or edit their own documents with the toolbar (upload, edit, saved in their browser)
- checked before it counts as done: the pages and `data/` are there, no local-only page was built, and no email address or phone number from your `.data/` files appears anywhere in it; otherwise it says what and where, and exits with an error
- `--base /vellum` for a site under a sub-path, e.g. GitHub Pages at `https://<user>.github.io/vellum/`; without it, for a domain's root
- `--dry-run` lists what would be published; it also names files not committed yet, which are published too
- adds `.nojekyll`, so GitHub Pages serves the `_app/` folder
- preview a build made without `--base`: `python -m http.server 8080 -d build`, then http://localhost:8080
- needs `@sveltejs/adapter-static` (`pnpm add -D @sveltejs/adapter-static`)

------------------------------------------------------------------------------------------

## Letter

- one A4 page: recipient, title and date, body, name with signature, phone and email
- `language` (`en`, `de`, `tr`) sets the fixed words; the heading word before the subject is `Letter` / `Brief` / `Mektup`, or whatever `title` says (e.g. `Cover Letter`)
- `signatureImage` points to an image in `.data/` (e.g. `images/signature.png`); until it exists a dashed placeholder shows on screen and prints as empty space
- `' -- '` prints as an en dash
- a red notice (screen only) lists missing required fields, or how many mm of text don't fit on the page

------------------------------------------------------------------------------------------

## Homework

- after a LaTeX homework template: centred title block, lecture, university, due date, lecturer / tutor / student table
- frontmatter holds the title block; the markdown below it is the content
- `language` (`en`, `de`, `tr`) sets the labels, e.g. `Due:` / `Abgabe:`
- set in Computer Modern, the LaTeX default (self-hosted, SIL Open Font License)
- with more than one page, each gets a faint `Page i of n` at the bottom right

------------------------------------------------------------------------------------------

## Report

One markdown file per report: the frontmatter holds who sends it and for whom, the body holds the content. `data.example/report.md` shows and explains every key.

- `ci`: the company identity, the same in every report: `logo`, `accent`, `font` + `fontUrl`, footer `label` and `footer` lines (`**bold**` allowed), extra `status` words
- `customer`: `name`, `contact`, `address`, `email`, `phone`
- `order`: `product`, `file`, `number`, `date`, `parameters`, `nomenclature`
    - `parameters` and `nomenclature` are lists of `- name: value` lines
- `language`, `title`, `subtitle`, `date`, `toc`, `numbered`

Layout:

- page 1: title, customer and order side by side, parameters, nomenclature, contents with page numbers
- from page 2: `##` sections numbered 1. 2. 3., `###` sub-sections listed in the contents
- every page: logo top right, footer with the document name, company lines and `Page x of y`
- tables: number columns right-aligned, file names and codes in mono, status words (`OK`, `WARN`, `FAIL` …) in colour, a bold line right after a table set as its total
- open another file with `/report?file=<path in .data/>`, e.g. `/report?file=reports/shelf.md`
- without a `title`, a leading `#` heading is the title and the line after it the subtitle, so generated markdown works as it is

------------------------------------------------------------------------------------------

## Article

A journal-style article: title block across page 1, then the text in two columns. The full format is in [docs/article.md](docs/article.md).

- frontmatter: `title`, `shortTitle`, `authors` (with `affiliations` numbers, `email`, `corresponding`), `affiliations`, `journal`, `volume`, `issue`, `year`, `doi`, `received` / `accepted` / `published`, `abstract`, `keywords`, `language`
- body: numbered sections, numbered display equations, figures from images with captions, charts from a ` ```chart ` block, `Table:` captions, booktabs tables, indented blocks, `[n]` references
- classes for what markdown can't say: `box`, `center`, `small`, `noindent`
- running head with authors and short title from page 2, page numbers centred
- open another file with `/article?file=<path in .data/>`

------------------------------------------------------------------------------------------

## Presentation

Slides from one markdown file, after the layout of academic defence talks. The full format is in [docs/presentation.md](docs/presentation.md).

- frontmatter: the cover (`title`, `subtitle`, `header` lines, `event`, `date`, `author`, `byline` lines) and the settings
    - `aspect`: `16:9`, `4:3`, `16:10`, `wide` (2.19:1) or any `w:h`; slides are 190.5 mm high, the width follows
    - `theme` (`light`, `grey`, `sand`, `dark`) and single `colors`; `titleStyle` (`line`, `band`, `side`, `plain`); `font` (`sans`, `serif`, `mono`); `logo`
- body: `#` sections, `##` slides (`## Title | subtitle`), `---` for columns, a paragraph of images for a row of captioned figures, `<mark>` for accent colour
- made for you: cover, contents (sections with their slides), a divider per section, "Title | Slide n of N" in every footer, reference slides in two columns that continue as needed
- slide classes: `{.full}` edge-to-edge images, `{.arrows}` steps between columns, `{.center}`, `{.top}`, `{.invert}`
- try settings in the address without editing: `/presentation?aspect=wide&theme=sand&titles=band`
- one slide per PDF page at the slide's size; slides that don't fit are outlined in red on screen

------------------------------------------------------------------------------------------

## Markdown pages

`/homework`, `/report` and `/article` share the same rendering (`/presentation` uses the same markdown and math, but lays out slides instead of pages):

- TeX math with MathJax: inline `$ ... $`, display `$$ ... $$`; `\$` is a plain dollar sign
- a line reading `\newpage` starts a new page
- pages fill block by block; lists and tables continue on the next page with at least two rows on each side (numbering continues, table header repeats), and a heading always stays with what follows it
- a block taller than a whole page is cut at the bottom; a red notice (screen only) says so
- the page box carries `data-pages`, `data-overflow` and `data-missing` for scripted printing

------------------------------------------------------------------------------------------

## Folders

```text
vellum/
├── .data/                 # your own documents, gitignored (made by `pnpm data`)
├── data.example/          # committed examples, shown wherever .data/ has no file
├── docs/                  # article.md, presentation.md: the formats; images/: README artwork
├── scripts/sync_data.py   # creates .data/ and keeps its keys in step with the examples
├── scripts/build_static.py # static site from the public files, examples as /data, checked
├── src/
│   ├── lib/components/    # navigation, bottom bar, page toolbar, documents panel
│   ├── lib/documents/     # which document a page shows: upload, download, saved in the browser
│   ├── lib/icons/         # one svelte component per icon
│   ├── lib/paged/         # markdown, math, charts, dates and A4 pagination (1 or 2 columns)
│   └── routes/<page>/     # one folder per page: +page.svelte and page.css
├── static/fonts/          # Computer Modern for /homework and /article
└── vite.config.ts         # dev plugin that serves .data/ with data.example/ as fallback
```

------------------------------------------------------------------------------------------

## Fonts and licenses

- code: MIT, see [LICENSE](LICENSE)
- Computer Modern (CMU Serif), in `static/fonts/cmu-serif/`: SIL Open Font License
- Source Sans 3, from npm (`@fontsource-variable/source-sans-3`): SIL Open Font License
- JetBrains Mono, from npm (`@fontsource-variable/jetbrains-mono`): SIL Open Font License
