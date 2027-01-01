# Troubleshooting

Find the symptom, read the likely cause, apply the fix. Most answers are in today's job log:
`state/jobs/<date>.json` → `log`, in your private repo. If your problem isn't here, open an issue with that log
(remove anything private) and add the fix to this page in your pull request.

## QC says "black bars" but the video looks full

Check `ffprobe -show_entries stream=color_range` on `silent.mp4`. It must say `tv`: `engine/encode_video.sh` converts to it. A style with its own encoder must do the same (FFmpeg 7+ otherwise keeps JPEG full range and dark backgrounds read as black).

## Quick checks (2 minutes)

```bash
gh secret list -R you/my-channel                     # are all keys there? names spelled exactly?
gh run list -R you/my-channel --limit 5              # did runs happen, and did they pass?
gh run view --log-failed -R you/my-channel | tail -40   # why the last failed run failed
```

## Telegram

### I tapped ✅ and nothing happened
- **Cause:** on GitHub Actions nothing is listening between runs. Your tap is stored by Telegram and read at
  the next hourly check-in (the workflow runs even while the job is "waiting" when Telegram has something new).
- **Fix:** wait for the next check-in, or start a run (Actions → autopilot → Run workflow). Typing `yes`
  works the same way. The button's spinner stopping without a message is normal; the confirmation comes from the run.

### No message at all
1. Check whether the run happened: `gh run list`. If there were no runs, the workflow is disabled (**Actions**
   tab → enable it), or Actions minutes are used up. If there were only a few short ✓ runs all day, GitHub dropped
   the scheduled ones: start a run by hand, and make sure your workflow is the current template (off-:00 times).
2. If the run passed but nothing arrived, `TELEGRAM_CHAT_ID` is missing or wrong. A run can render a video
   without it. You must also have pressed **Start** in the bot and sent it a message once.
3. Find your chat id again: see [deploy/github-actions](../deploy/github-actions/README.md) (the `getUpdates`
   command). `{"ok":true,"result":[]}` means the bot hasn't seen a message from you yet.

### `telegram sendVideo: Bad Request: chat not found`
The chat id is wrong, or you never pressed **Start** in the bot.

### `401 Unauthorized` from Telegram
The bot token is wrong or was revoked in @BotFather. Set `TELEGRAM_BOT_TOKEN` again.

### I tapped 🗑 / ⏩ (or replied "delete <ID>" / "delay <ID> 3") and nothing happened
- **Cause:** same as above. It's applied at the next hourly check-in, and confirmed with `🗑 Deleted… (ID …)` or `⏩ Moved…`. The button's spinner stops by itself and means nothing: only the reply message does. **Do not type `delete` again meanwhile**: a typed command needs the ID and a bare `delete` is refused (`🛑 … needs the ID`), so it cannot hit another post.
- A `🛑` reply means nothing was changed (no ID, an unknown ID, or a button from a message made before IDs existed): type `delete <ID>` with an ID from the list it shows, or send `list`.
- Still nothing after an hour: open the run's log and look for `manage: Telegram returned N update(s) …` and `manage: update <id> … →`. They show what Telegram handed over and what each update was taken for. If your tap is not among the updates, something else read it first (another program polling the same bot with `getUpdates`; only one reader may use a bot token).
- If an hour passed with no answer: your workflow's "Skip if …" step must be the version that checks Telegram for new
  input (compare with [deploy/github-actions/autopilot.yml](../deploy/github-actions/autopilot.yml)). An older copy
  skips every run once the day is done, so taps wait until the next day.
- `⚠️ Couldn't delete it: … 404` → it was already deleted in Uplika. `… 409/422` → it's already being sent or the
  new time is under 10 minutes away. Do it in Uplika → Scheduled.

## Scheduling (Uplika)

### Nothing gets scheduled in Uplika
Read the job log for `publish uplika failed: …`:

| Log says | Fix |
|---|---|
| `no UPLIKA_TOKEN` | Add the secret: Uplika → Dashboard → API Keys |
| `→ 401` | The key is wrong or revoked. Make a new one. |
| `/media/presign → 524` (or any 5xx) | Uplika/Cloudflare timed out. The upload is retried 4 times automatically; if it still fails the job ends as "Ready to post" with no scheduled post, so delete that ledger row and re-make the job. |
| `→ 403` | The key lacks `posts:write`, or doesn't cover the workspace that holds the connection |
| `no YouTube account found` | Connect YouTube in Uplika → Connections. If there are several, set `publish.uplika.accounts.youtube` (`npm run probe-uplika` lists them). |
| `media_not_uploaded` / `presign` errors | A temporary upload problem. The next run retries. If it keeps failing, delete `uplikaMedia` from the job file. |
| `uplika post failed: …` | Uplika or the platform refused the post: a quota (posts per day), or the title or description. The text after `failed:` says which. |

Scheduled posts wait in Uplika → **Scheduled** until their time (`scheduledAt`), then go out. Also check that
the state shows `approval.decision: "yes"`, `"timeout"` or `"not asked"` (`approval.enabled: false`). If the job is still at `stage:
approve`, it hasn't been answered yet.

### It posted twice
It shouldn't: the job stores `uplikaPosts`, and each post carries an `Idempotency-Key`. If it happened, the job
file was deleted after a successful post and the day was run again. Delete the duplicate in Uplika.

### Test your key without posting
```bash
read -sp "Uplika key: " UPLIKA_TOKEN && export UPLIKA_TOKEN && echo && bash run.sh probe-uplika; unset UPLIKA_TOKEN
```

### Instagram

| Log or message says | Fix |
|---|---|
| `no Instagram account found in Uplika` | Connect the account in Uplika → Connections (it must be a Professional account: Creator or Business). If you have several, set `publish.uplika.accounts.instagram` (`npm run probe-uplika` lists them). |
| `publish uplika instagram failed: … 4xx` | Uplika or Instagram refused the Reel (often the caption over 2,200 characters, or a permission on the connection). Reconnect the account in Uplika and check the message after `failed:`. |
| `instagram cover upload failed` | Only the cover: the Reel still goes out, with the frame at `cover_time` as its cover. |
| `⚠️ Couldn't delete it: Instagram: …` | Deleting an Instagram post that's already live only works for accounts connected through Facebook. A scheduled one can always be removed in Uplika → Scheduled. |

## The script (brains)

| Log says | Cause | Fix |
|---|---|---|
| `claude CLI not installed or not logged in` | No `CLAUDE_CODE_OAUTH_TOKEN` (Actions), or not logged in (VM) | `claude setup-token`, then set the secret; on a VM, run `claude` once |
| `claude failed: … 401` / `invalid token` | The token expired (1 year) or was revoked | Make a new one with `claude setup-token` |
| `⏸ … limit` then `Claude limit resets too late → next brain` | Out of Claude usage | Nothing to do: Gemini takes over |
| `Gemini free quota used up` | Gemini's daily free limit | Nothing to do: the manual path, then the queue, takes over |
| `every brain failed today` | All brains failed and the queue is empty | Add spare specs to `queue/`, or answer the ✍️ message |
| `spec still invalid after 2 fixes` | The AI kept breaking the style's format | Usually a one-off. If it repeats, tighten the style's `prompt.md`. |

## Making the video

| Log says | Cause | Fix |
|---|---|---|
| `voice model missing` | The Piper model wasn't downloaded | VM: `bash deploy/setup.sh`. Actions: the workflow downloads it; re-run. |
| `kokoro files missing` | `voices/kokoro-v1.0.onnx` or `voices/voices-v1.0.bin` isn't there, or `pip install kokoro-onnx soundfile` wasn't run | VM: `bash deploy/setup.sh`. Actions: the workflow downloads them; re-run. The run falls to the next voice in `voice.order`. |
| `sounds machine-written (N tells…)` | The script has a cluster of AI-writing habits | The brain rewrites it automatically. If it keeps failing, raise `brain.humanize.max_tells` or set `brain.humanize: false`. |
| `renderer page failed` | The style's page threw a JS error | Run `npm run produce -- spec.json` locally and read the error. If a custom scene broke it, the engine retries without it. |
| `qc failed: … black frames / frozen / loudness` | A broken render or silent audio | Re-run. If it repeats, render the same spec locally and watch `final.mp4`. |
| `qc warnings: duration 75 s` | Only a warning: the script is longer than the target | Lower `words` in the style's `style.json` |
| `youtube: …` / `instagram: …` in the QC errors | The style makes one video per platform (`outputs`); that platform's file failed the check | Open `work/<date>/<platform>/final.mp4` and `contact.jpg` |
| `variants: axis "…" has no value for …` | A per-platform axis in `variants.json` has no value allowed for that platform | Add a value, or remove the `platforms` limit |
| `unknown track` / `kind must be short or long` | A typo in `tracks:` | Check docs/TRACKS.md |
| `enough posts already queued, not making another yet` | The track has `max_queued` posts scheduled ahead already (normal when its schedule skips days) | Raise `max_queued` or add slots; nothing is wrong |
| A track never starts | It is `waiting` (limit or your answer), or `posts_per_day` posts already exist for today | `node src/run.js status` lists today's jobs |
| `work files missing on this machine` | A fresh CI machine. The video is rebuilt from the saved spec. | Nothing; this is expected on Actions |

### A long video: `thumbnail failed` in the comments job
Setting a custom thumbnail needs the YouTube OAuth token (`youtube-auth`) and a channel that YouTube has verified (phone) for custom thumbnails; it also only
works once the video exists, so a scheduled video is tried again at each comments run (three times). If it keeps failing, upload `thumbnail.jpg` (it was sent on
Telegram, and is in `state/thumbnails/`) in YouTube Studio → Content → the video → Thumbnail.

### A long video stops in the render stage
Re-run: finished 1,800-frame chunks are kept as `seg_NNN.mp4` in the job's `work/` folder and skipped, so it continues where it stopped. On GitHub Actions `work/`
is not kept between runs, so a run that hits the 120 minute job limit starts the render again: shorten the video, or raise `timeout-minutes` in the workflow.

## Timing and slots

| Symptom | Cause | Fix |
|---|---|---|
| The video was made in the middle of the night | A scheduled run that GitHub delayed by hours. Since `run.start_after` (default 06:00) a scheduled run won't start a new day before then. | Nothing. A manual **Run workflow** still starts it any time. |
| The video was made in the evening, or not at all | GitHub dropped the morning scheduled runs | Start a run by hand. The current workflow template avoids :00 and adds morning check-ins. |
| I got a picture (contact sheet) instead of the video | The video was over Telegram's 50 MB bot limit, or Telegram refused it | Watch it in Uplika → Scheduled. If it keeps happening, the renders are too long or too high-bitrate. |
| The video is for tomorrow, not today | Today's slot was already taken (in the ledger) or less than `lead_hours` away | Expected. Lower `run.lead_hours` if you want same-day posts closer to the slot. |
| `no free slot in the next 9 days` | Every slot in the ledger is taken, or `schedule:` is empty | Check `schedule:`. Remove stale rows from `state/ledger.json` if you reset things. |
| `still waiting at the 21:00 cut-off` | It waited all day (usage limit or manual spec) | The day is skipped. Tomorrow starts fresh. |
| `failed earlier: …` and nothing runs | The day already failed. Each day gets one job. | Delete `state/jobs/<today>.json` to retry today |

## GitHub Actions

| Symptom | Fix |
|---|---|
| Runs don't start at all | **Actions** tab → is the `autopilot` workflow enabled? Is the repo out of minutes (Settings → Billing)? |
| `Save state` fails with `rejected` | Two runs overlapped. The next run pulls and retries. If it repeats, `git pull` the repo once and check for conflicts. |
| A secret isn't seen | Names are case-sensitive and must match exactly (`GEMINI_API_KEY`, not the key itself) |

## Laptop (WSL)

| Symptom | Fix |
|---|---|
| `The token '&&' is not a valid statement separator` | You're in PowerShell. Open **Ubuntu** (`wsl -d Ubuntu-24.04`). |
| `Author identity unknown` on commit | `git config --global user.name "…"` and `user.email "…"` once |
| `explorer.exe` opens the wrong folder | The folder doesn't exist yet. Run `ls work` to see the real name. |
| `piper: command not found` | Activate the venv: `source ~/yt/reels-shorts-autopilot/.venv/bin/activate` |

## Start over cleanly

```bash
# in your private repo: forget all jobs and the list of past videos (the engine and settings stay)
git rm -r -q --ignore-unmatch state/jobs state/ledger.json state/claude-projects && git commit -m "state: start fresh" && git push
```

This also forgets which topics were used, so they may repeat.

## Uplika answers `422 idempotency_key_reused`

The post's key is built from the day, platform, slot and a hash of the video and text. The error means the same key came back
with a different body, for example after a job was reset and its video made again. The engine retries once with a fresh key. If you
still see it, the first post probably exists in Uplika (Dashboard → Scheduled): delete it there, then run the job again.

### `demand`: the topic was not picked from comments or search
Read the job's log: `no demand topic (…)` says why. "no AI available to label comments": add `gemini` (key) or `ollama` to `brain.order`. "no usable comments": too few or only links. "weekly cap reached": expected (`demand.max_per_week`). Search found nothing: every engine failed (the log lists `<engine> failed`) or no phrase fit a category, so add `niche_terms`. See `docs/DEMAND.md`.
