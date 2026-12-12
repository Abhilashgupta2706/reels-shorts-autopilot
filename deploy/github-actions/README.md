# Running on GitHub Actions instead of a server

No server to look after: GitHub runs the daily job for you. Use two repos: this public engine, and a
**private** repo of your own with your channel's settings, style and data.

```
my-channel/                         (private)
  config.yaml                       copy of config.example.yaml, edited; set run.runner: actions
  styles/my-style/                  your style pack (optional; set `style:`)
  themes/mine.json                  your name, tagline, colours (set `theme:`)
  queue/                            spare specs for days nothing else works
  state/                            job state and ledger (written by the agent)
  .github/workflows/autopilot.yml   copy of the file next to this README
```

## 1. Set up the private repo

1. Create the private repo with the layout above.
2. Copy `autopilot.yml` into its `.github/workflows/`. If you use a fork of the engine, set `ENGINE_REPO` at the top.
3. In `config.yaml`, set `run.runner: actions`.
4. Push.

The repo **must stay private**: `state/` includes Claude session files.

## 2. Add the keys as repository secrets

Use the GitHub CLI (`gh auth login` once). `gh secret set` asks for each value at a hidden prompt, so keys never
land in your shell history. Replace `you/my-channel` with your private repo.

| Secret | Needed for | How to get it |
|---|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | the main brain (Claude subscription) | `npm install -g @anthropic-ai/claude-code`, then `claude setup-token` (valid 1 year) |
| `ANTHROPIC_API_KEY` | alternative to the above, pay per use | console.anthropic.com |
| `GEMINI_API_KEY` | free backup brain | aistudio.google.com/apikey → Create API key |
| `TELEGRAM_BOT_TOKEN` | alerts, and the finished video when nothing can post it | Telegram → @BotFather → `/newbot` |
| `TELEGRAM_CHAT_ID` | where the bot sends messages | see below |
| `UPLIKA_TOKEN` | scheduling through Uplika (YouTube Shorts and/or Instagram Reels, see `publish.platforms`), with one-tap approval and 🗑 Delete / ⏩ Delay on Telegram | Uplika → Dashboard → API Keys. Connect each platform in Uplika → Connections first (Instagram must be a Professional account) |
| `YOUTUBE_API_KEY` | reading channel stats | Google Cloud → YouTube Data API v3 → API key |
| `YOUTUBE_OAUTH_CLIENT` + `YOUTUBE_OAUTH_TOKEN` | playlists and comment replies | OAuth "Desktop app" client JSON; token from `npm run youtube-auth` |

```bash
gh secret set CLAUDE_CODE_OAUTH_TOKEN -R you/my-channel
gh secret set GEMINI_API_KEY -R you/my-channel        # the NAME goes in the command, the key at the prompt
gh secret set TELEGRAM_BOT_TOKEN -R you/my-channel
```

**Telegram chat id:** open your new bot, press **Start**, send `hi`, then run:

```bash
read -sp "Bot token: " T; echo; curl -s "https://api.telegram.org/bot$T/getUpdates" | head -c 300; echo
```

- If it prints `{"ok":true,"result":[]}`, the bot hasn't seen your message yet: send `hi` again.
- If it prints `401` or `404`, the token is wrong.
- Otherwise, copy the number after `"chat":{"id":` and save it:

```bash
echo -n "<chat id>" | gh secret set TELEGRAM_CHAT_ID -R you/my-channel
```

## 3. Turn it on and run it once

```bash
gh secret list -R you/my-channel
gh workflow enable autopilot -R you/my-channel
gh workflow run autopilot -R you/my-channel -f task=daily
sleep 10 && gh run watch -R you/my-channel
```

From then on, the schedule in `autopilot.yml` runs it by itself:

- hourly check-ins at :47 from 06:47 to 20:47 IST, plus extra ones at 07:17, 08:17 and 09:17, which start or continue
  the day's video;
- comments every 3 hours.

GitHub runs schedules "best effort": runs can start late or be dropped, most often at :00, so the template avoids
it. If a day is missed, start a run by hand (**Actions → autopilot → Run workflow**).

A check-in normally skips itself once the day's video is done or waiting. If Telegram has a tap or reply the engine
hasn't seen yet (✅ ⏭ 🗑 ⏩, `delete <ID>`, `delay <ID> 3`), it runs anyway, so your answer is applied within the hour.
**Updating from an older copy?** Copy `autopilot.yml` again: older copies don't have that check, and 🗑 / ⏩ taps
then wait until the next day. Pushing a workflow file needs the `workflow` scope: `gh auth refresh -s workflow`.

To stop it: `gh workflow disable autopilot -R you/my-channel`.

## Limits

- **Minutes:** the job takes about 15 short check-ins a day plus one ~15-minute production run. That's roughly
  900–1,000 of the 2,000 free private-repo minutes a month.
- **Waiting for a Claude reset:** a run can't wait hours inside itself for a usage reset; the next hourly run
  continues instead.
- An always-on free VM (see `deploy/setup.sh`) has neither limit and renders faster, so prefer it if you can
  get one.
