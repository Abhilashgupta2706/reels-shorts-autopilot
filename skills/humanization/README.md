# humanization (bundled Agent Skill)

Helps write, rewrite and review text and voice-over scripts so they sound like a person made them. The engine uses it twice:
`references/voiceover.md` is added to the script prompt, and `scripts/check_tells.py` counts machine-writing habits in each
narration (`src/humanize.js`). It also works on its own in Claude Code or any agent that reads `SKILL.md` (copy this folder to `.claude/skills/`).

Licence: same as this repository (Apache-2.0). Contains no private or channel-specific data.
