# Themes

A theme says **who** a video is from. A style pack (see `docs/STYLES.md`) says **how** it looks.
Every style reads the fields it understands and ignores the rest.

| Key | Used for |
|---|---|
| `name` | channel name: on screen (corner, end card), file metadata, prompts |
| `handle`, `url` | file metadata (ownership proof) and prompts |
| `tagline` | the line under the name on the end card; also `{{tagline}}` in prompts |
| `accents` | colour names the agent rotates through, one per video (never the same twice in a row) |
| `colors` | hex overrides for the style's palette, e.g. `{ "bg": "#0B1020", "blue": "#4F7CFF" }` |
| anything else | free for your style: every text field is also available in prompts as `{{field}}` |

Copy `default.json` to your own folder (see `AGP_HOME` in the README), edit it, and point `theme:` in `config.yaml` at it.
