# Presentation format

`/presentation` turns one markdown file into slides: a cover, a contents slide, a divider at every section, the content slides and the references. The content is `.data/presentation.md`, or any other file in `.data/` with `/presentation?file=<path>`. The example in `data.example/presentation.md` uses every feature below.

The PDF button (or Ctrl+P) prints one slide per sheet, at the slide's own size.

## Frontmatter

```yaml
---
title: 'Public Squares as Shared Space'
subtitle: ''                          # optional second title line on the cover
header:                               # cover lines above the title, in small capitals
  - University Name
  - Department of Architecture
event: Master Thesis Defense          # cover, left of the rule
date: 2026-02-04                      # shown as 04 Feb 2026
author: First Author
byline:                               # cover lines under the author
  - 'Supervisor: Prof. Dr. Name Surname'
language: en                          # en | de | tr

aspect: '16:9'                        # 16:9 | 4:3 | 16:10 | wide (2.19:1) | any w:h | a number
theme: light                          # light | grey | sand | dark
colors:                               # optional, overrides single colours of the theme
  accent: '#d0221c'
titleStyle: line                      # line | band | side | plain
font: sans                            # sans | serif | mono
logo: images/logo.svg                 # optional, image in .data/, top right on every slide
contents: true                        # contents slide after the cover
sectionSlides: true                   # a divider slide at every section
---
```

- required: `title`; a red notice (screen only) names it when missing
- `language` sets the fixed words ("Slide 4 of 40", "Contents", "References") and the month names in dates; the language switcher, where there is one, overrides it
- quote values that contain `:` (`'16:9'`, `'Supervisor: ...'`), as YAML would read them otherwise

### Size

Every slide is 190.5 mm high (PowerPoint's 7.5 in); the width follows `aspect`: 338.7 mm for 16:9, 254 mm for 4:3, 417.2 mm for `wide`. Text sizes stay the same, so a wider slide has more room, not bigger letters. On screen the slides shrink to fit the window; print is always 1:1.

### Colours

| key          | used for                                           |
| ------------ | -------------------------------------------------- |
| `background` | the slide                                          |
| `text`       | titles and body text                               |
| `muted`      | subtitles, captions, footer, cover details         |
| `faint`      | rules, inactive sections on the divider slides     |
| `accent`     | `<mark>` phrases                                   |
| `band`       | the side band (`titleStyle: side`, references)     |
| `bandText`   | text on the side band                              |

The themes set all seven: `light` (white, grey text), `grey` (light grey paper), `sand` (warm beige), `dark` (near-black). `colors` changes any of them.

### Title styles

- `line`: title top left, a thin rule under it
- `band`: title in capitals on a band that fades out to the right
- `side`: dark band on the left edge, the title written upwards
- `plain`: title only

### Trying settings without editing the file

Add them to the address: `/presentation?aspect=wide&theme=sand&titles=band&font=serif`. They override the frontmatter for that view (and its PDF) only.

## Body

```markdown
# Introduction                        <- a section: divider slide, a group in the contents

## Why squares | the problem          <- a slide: title | subtitle

Text, lists, tables, $math$ ...

## Aims and method {.arrows}          <- slide classes in braces

### Hypothesis
text
                                      <- a blank line before ---
---

### Aims
text

# References                          <- the reference slides, not a section

- Author, Name. *Title*. Place: Publisher. 2020.
```

- `# ` starts a section. Its name goes into the contents and the divider slides, and its `## ` slides are listed under it.
- `## ` starts a slide. Text after ` | ` is the subtitle. The title also appears in the footer: "Title | Slide 4 of 40".
- Content before the first `## ` of a section gets a slide without a title.
- Without any `# `, the contents list every slide title.

### Inside a slide

- a line `---` (with blank lines around it) splits the slide into side-by-side columns; a `### ` heading at the top of a column is centred over a rule
- a paragraph made only of images, one per line, is a row of figures as tall as the slide allows; the image title is the caption: `![alt](images/photo.jpg "Caption, source, year.")`
- `<mark>phrase</mark>` colours a phrase in the accent colour
- `> quote` is set larger and lighter; put the source in the next paragraph
- `#### ` is a small capitals label, e.g. above a table
- tables, lists, code, inline and display math (`$ ... $`, `$$ ... $$`) work as in the other pages
- relative image paths point into `.data/`

### Slide classes

Written at the end of the `## ` line: `## The cases {.full}`, several as `{.top .invert}`.

| class     | effect                                                              |
| --------- | ------------------------------------------------------------------- |
| `.full`   | images edge to edge, no title area; captions and footer stay        |
| `.arrows` | chevrons between the columns: step 1 › step 2 › step 3              |
| `.center` | content centred                                                     |
| `.top`    | content from the top instead of centred                             |
| `.invert` | text and background colours swapped for this slide                  |

### References

`# References` (or Bibliography, Literatur, Kaynakça ...) collects the list after it. The items are set in two columns next to a side band; a long list continues on as many slides as it needs. A `-` list is set like a bibliography (hanging indent), a `1.` list as `[1]`, `[2]` ...

## Checks

- a slide whose content doesn't fit is outlined in red on screen and counted in the notice at the top; shorten it or split it into two slides
- the outline and the notice never print
