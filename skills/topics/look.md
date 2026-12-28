# Look

Every color has a job. Use the job, never a fixed color such as `bg-white` or `#111`. Light and dark then work without extra classes.

## Colors

| Class | Job |
| --- | --- |
| `bg-canvas` | The page behind everything |
| `bg-bg` | A plain page or panel |
| `bg-surface` | Cards |
| `bg-raised` | Menus, dialogs and anything that floats |
| `bg-subtle`, `bg-muted` | Quiet fills and rows under the pointer |
| `bg-track`, `bg-track-strong` | Slider tracks, empty bars, lines in charts |
| `text-fg` | Main text |
| `text-fg-muted` | Supporting text |
| `text-fg-subtle` | Labels and hints |
| `border-border` | Hairlines |
| `bg-select`, `bg-select-soft`, `text-select-text` | The accent: selected, active, focused |
| `bg-inverse` with `text-inverse-fg` | The opposite of the page |
| `success`, `warning`, `danger` | Each has a plain, `-soft` and `-text` version |

Colored text goes on its own soft fill: `bg-danger-soft text-danger-text`.

Three helper classes come with the stylesheet: `surface-card`, `btn-primary-readyish` and `btn-secondary-readyish`.

## Light and dark

Dark mode is the class `dark` on the `html` element. Readyish does not follow the system by itself.

## Looks and accents

Both are attributes on the `html` element.

- `data-look="glass"` or `data-look="studio"`. Leave it out for the standard look.
- `data-accent="violet"`, `teal`, `orange`, `rose` or `graphite`. Leave it out for blue.

For a brand color, set four variables after both imports, once in `:root` and once in `.dark`: `--select`, `--select-soft`, `--select-text` and `--series-1`. The page https://readyish.dev/theming writes them for you and checks the contrast.

## Shape

- Large surfaces have large corners, and what sits inside has smaller ones. Inner radius = outer radius minus the padding.
- One accent per screen. If everything is colored, nothing is selected.
- Cards get their edge from a shadow, not from a thick border.
