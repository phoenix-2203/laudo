# Laudo brand kit

The mark is two arcs, each the other turned half a circle: lavender for the client, sage for the freelancer.
They reach for each other but never touch; the settlement happens between them.

## Colours

| Name | Hex | Use |
|---|---|---|
| Night | `#18121F` | Background |
| Plum | `#2A2035` | Raised surfaces |
| Lavender | `#B9A6F2` | Client side, primary action (on dark) |
| Sage | `#8FD1AE` | Freelancer side, success (on dark) |
| Mist | `#F3EEF8` | Text on dark |
| Muted | `#A99FB5` | Secondary text |
| Deep lavender | `#4837A2` | Client side on light backgrounds |
| Deep sage | `#3B6E4D` | Freelancer side on light backgrounds |

## Type

- **Instrument Serif** for headlines, amounts and the wordmark. The second line of a headline may be set in italic lavender.
- **Inter Tight** for everything else.

## Files

| File | Size | For |
|---|---|---|
| `mark.svg`, `mark-1024.png` | vector | The mark on dark backgrounds |
| `mark-on-light.svg`, `mark-on-light-1024.png` | vector | The mark on light backgrounds |
| `mark-white.svg`, `mark-black.svg`, `mark-lavender.svg` | vector | One-colour uses |
| `wordmark-on-dark.svg/.png`, `wordmark-on-light.svg/.png` | vector, 1200 px | Mark and name; text converted to outlines |
| `favicon.svg`, `favicon.ico`, `favicon-16/32/48.png` | 16–48 px | Browser tab. Heavier strokes so the arcs survive at 16 px |
| `app-icon.svg`, `app-icon-1024/512/192.png` | 1024–192 px | App and hackathon logo (square) |
| `apple-touch-icon.png` | 180 px | iOS home screen |
| `avatar-400-x-github.png`, `avatar-640-telegram.png`, `avatar-1024-discord.png` | square | Profile pictures; the platform crops to a circle |
| `og-1200x630.png` | 1200 × 630 | Link previews and the hackathon cover image |
| `cover-1920x1080.png` | 1920 × 1080 | Banner and slides |
| `youtube-thumbnail-1280x720.jpg` | 1280 × 720, under 2 MB | Demo video thumbnail |

The cover and thumbnail use real screenshots of the live site.

## Regenerate

```sh
python3 scripts/brand/gen.py docs/brand apps/web/node_modules/@fontsource/instrument-serif/files
python3 scripts/brand/compose.py   # needs the site running on localhost:4173 for fresh screenshots (scripts/brand/shots.py)
```
