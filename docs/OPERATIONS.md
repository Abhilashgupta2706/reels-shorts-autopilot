# Running it day to day

This guide covers what happens each day, what you'll see, what to do, and how to take control. If something
looks wrong, see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## A normal day

The times below are for `runner: actions` (GitHub Actions). The workflow's cron makes hourly check-ins from
06:30 to 20:30 IST. On a VM, the same steps run inside one long process, so answers are picked up within
`run.poll_minutes`.

| When | What happens | What you see |
|---|---|---|
| 06:30 | Picks the next free posting slot, at least `run.lead_hours` ahead, then a category, then writes the script | `💡 Got it…` if you sent an idea; otherwise nothing yet |
| ~06:40 | Voice, render, sound, QC, AI review of 12 frames | `👀 Review found issues…`, but only when the review flags something |
| ~06:45 | Uploads the video to your scheduler (Uplika) and **asks you** | the video, with **✅ Schedule / ⏭ Skip** |
| next check-in after you answer | Schedules the post, or skips the day | `👍 Scheduling…`, then `✅ Scheduled "…" for …` |
| slot time | Uplika makes the video public on YouTube | the Short is live |
| every 3 h | Comments job: playlists, and replies or drafts | `💬 Comments for you (n)` when it drafted answers |

A tap is **not instant** on GitHub Actions. No server is listening, so your answer is read at the next hourly
check-in. To apply it right away, start a run (see [Take control](#take-control)).

## Every message the bot can send

| Message | Meaning | What to do |
|---|---|---|
| 🎬 video + ✅ / ⏭ | Today's Short is ready and uploaded, but not scheduled yet | Watch it. Tap ✅ to schedule it or ⏭ to skip the day. Typing `yes` / `no` works too. |
| 👍 Scheduling "…" | Your ✅ was read | Nothing |
| ✅ Scheduled "…" for … via uplika | The post exists in Uplika, private until the slot | Optional: check Uplika → Scheduled |
| ⏭ Skipped "…" | Your ⏭ was read. Nothing will be posted for that slot. | Nothing |
| ⏰ No answer, so "…" is being scheduled | The deadline passed (`approval.hours_before_slot` before the slot, at the latest `approval.latest`) and `on_timeout: publish` | Cancel it in Uplika if you don't want it |
| 👀 Review found issues in "…" | The AI reviewer flagged something in the contact sheet. It's advice; scheduling still waits for your ✅. | Look at the frames it names before you tap ✅ |
| 💡 Got it: today's video will be about "…" | Your idea was found and used as the topic | Nothing |
| 🎬 Ready to post · … followed by title / description / tags | It couldn't schedule automatically (Uplika not set up or failing), so it sent you everything to post by hand | Post it yourself, then check [TROUBLESHOOTING](TROUBLESHOOTING.md#nothing-gets-scheduled-in-uplika) |
| ✍️ No AI available today… | Claude, Gemini and Ollama all failed | Paste the attached prompt into any AI and save its JSON as `inbox/<date>.json`, or wait: at `brain.manual.wait_until` it uses the backup queue |
| Using backup spec … (n left) | A spare script from `queue/` was used | Add more spare scripts when `n` gets low |
| ❌ Today's Short stopped: … | The day failed or was skipped. The reason is in the message. | Look it up in [TROUBLESHOOTING](TROUBLESHOOTING.md) |
| 💬 Comments for you (n) | Draft answers to viewer questions (`comments.questions: draft`) | Reply on YouTube yourself, or set `questions: auto` |

**Silence is a signal too.** If you've had no video by ~08:00 on a posting day, something stopped before the
first message. See [TROUBLESHOOTING → No message at all](TROUBLESHOOTING.md#no-message-at-all).

## Give it your idea

Your input always wins over the AI's choice. Use any of these (newest first):

| How | What it does |
|---|---|
| Send the bot `idea: how DNS works`, or `/idea how DNS works`, before 06:30 | The next video is about that topic. The AI still writes the script in your style. |
| `inbox/next.txt` containing the topic, committed to your private repo | Used once, by the next run, then renamed to `next.<date>.used` |
| `inbox/<YYYY-MM-DD>.txt` | The topic for that specific day |
| `inbox/<YYYY-MM-DD>.json` (a full spec) | Used as-is; no AI is called. Check it first with `npm run produce -- inbox/<date>.json`. |

## Take control

Run these from your private repo folder. `you/my-channel` is your private repo.

| I want to… | Do this |
|---|---|
| Apply my ✅ / ⏭ now instead of waiting | `gh workflow run autopilot -R you/my-channel -f task=daily` (or **Actions → autopilot → Run workflow** on your phone) |
| Watch a run | `gh run watch -R you/my-channel` |
| See today's progress | on GitHub, open `state/jobs/<today>.json`; or `git pull` and run `bash run.sh status` |
| Skip tomorrow | Tap ⏭ when the video arrives, or remove that weekday from `schedule:` in `config.yaml` |
| Pause everything | `gh workflow disable autopilot -R you/my-channel` (turn it back on with `enable`) |
| Redo today from scratch | Delete `state/jobs/<today>.json` in your private repo, then start a run |
| Cancel a scheduled post | Uplika → Scheduled → delete it (it's still private, so nothing went out) |
| Change posting times | Edit `schedule:` in `config.yaml` |
| Never wait for my OK | `approval.enabled: false` (it schedules right after QC and review) |
| Skip when I don't answer | `approval.on_timeout: skip` |
| Make a video without posting | `bash run.sh produce my-spec.json` on your computer |

## Where the truth lives

| Thing | Where |
|---|---|
| Today's job, every step with a timestamp | `state/jobs/<date>.json` → `log` |
| Every video made (slot, title, post id) | `state/ledger.json`. It prevents double posts and repeated topics. |
| Each run's console output | GitHub → **Actions** → the run → **Run** step |
| Settings | `config.yaml` (no secrets) |
| Keys | GitHub → Settings → Secrets and variables → Actions (or `.env` on a VM) |

## Costs and limits to keep in mind

- **GitHub Actions:** private repos get 2,000 free minutes a month. This uses roughly 900–1,000.
  Check usage under GitHub → Settings → Billing.
- **Claude token** (`claude setup-token`): valid for 1 year. Put a reminder in your calendar to renew it.
- **Gemini free tier:** a daily quota. If it runs out, the manual path and then the backup queue take over.
- **Uplika:** YouTube posting has a per-workspace daily cap, and the API is subject to your plan.
- **Shorts thumbnails:** schedulers can't set a custom thumbnail on a Short. YouTube picks a frame, so styles
  put a strong frame early (`cover_time`). You can pick a frame in the YouTube app afterwards.
