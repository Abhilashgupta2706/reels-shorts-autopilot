# Running it day to day

This guide covers what happens each day, what you'll see, what to do, and how to take control. If something
looks wrong, see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## A normal day

The times below are for `runner: actions` (GitHub Actions). The workflow's cron makes hourly check-ins from
06:47 to 20:47 IST (plus 07:17, 08:17, 09:17). GitHub runs schedules "best effort", so a check-in can start late
or be skipped. On a VM, the same steps run inside one long process, so answers are picked up within
`run.poll_minutes`.

| When | What happens | What you see |
|---|---|---|
| ~06:47 | Picks the next free posting slot, at least `run.lead_hours` ahead, then a category, then writes the script | `💡 Got it…` if you sent an idea; otherwise nothing yet |
| ~07:00 | Voice, render, sound, QC, AI review of 12 frames | `👀 Review found issues…`, but only when the review flags something |
| ~07:05 | Uploads the video to your scheduler (Uplika) and **asks you** (`approval.enabled: true`) | the video, with **✅ Schedule / ⏭ Skip** |
| next check-in after you answer | Schedules the post in Uplika, or skips the day | `👍 Scheduling…`, then `✅ Scheduled "…"` with **🗑 Delete / ⏩ +1 day / ⏩ +2 days** |
| until the slot | You can still delete or move it | `🗑 Deleted…` / `⏩ Moved to…` after your tap |
| slot time | Uplika sends it out, public | the Short / Reel is live |
| every 3 h | Comments job: playlists, and replies or drafts | `💬 Comments for you (n)` when it drafted answers |

With `approval.enabled: false` there's no question: it schedules straight away and sends: the cover, the details
per platform (YouTube: title, description, tags; Instagram: caption and first comment) and the video with the
`✅ Scheduled` caption and 🗑 / ⏩ buttons. With `publish.platforms: [youtube, instagram]` it's one video posted to
both at the same time, and 🗑 / ⏩ act on both. Do nothing and it goes out; tap 🗑 to cancel or ⏩ to move it.

A tap is **not instant** on GitHub Actions. No server is listening, so a tap (✅ ⏭ 🗑 ⏩) or a reply is read at the
next hourly check-in; the button's spinner stops by itself in the meantime, and the bot confirms once it's applied.
On Actions, taps are also picked up by the comments run (every 3 hours, day and night), so a 🗑 sent late
in the evening is still applied before an overnight slot. To apply it right away, start a run (see [Take control](#take-control)).

## Every message the bot can send

| Message | Meaning | What to do |
|---|---|---|
| 🎬 video + ✅ / ⏭ | Today's video is ready and uploaded, but not scheduled yet | Watch it. Tap ✅ to schedule it or ⏭ to skip the day. Typing `yes` / `no` works too. |
| 👍 Scheduling "…" | Your ✅ was read | Nothing |
| ⏭ Skipped "…" | Your ⏭ was read. Nothing will be posted for that slot. | Nothing |
| 📱 *Platform* version of "…" (styles with per-platform videos only) | The video made for another platform; sent before the main video, no buttons | Watch it if you like. 🗑 / ⏩ on the main video act on every platform |
| 🖼 Cover, then 📋 YouTube… / 📋 Instagram… (one per platform), then 🎬 the video + ✅ Scheduled "…" on YouTube + Instagram + 🗑 / ⏩ buttons | It's in Uplika → Scheduled and goes out at that time, exactly as described. Instagram uses the cover as the Reel cover; on Shorts YouTube picks the frame (you can change it in the YouTube app). If the video is over Telegram's 50 MB limit (every long video), the contact sheet comes instead. A long video's first message is its 🖼 Thumbnail (set on the video by the engine once it is live; if that fails, upload it in YouTube Studio). | Nothing, or tap 🗑 Delete / ⏩ +1 day / ⏩ +2 days, or reply `delete <ID>` / `delay <ID> 5` (the ID is in the message) |
| 🗑 Deleted "…" (ID …) | Your delete was applied on every platform. Nothing was posted. The slot is free again. | Nothing |
| ⏩ Moved "…" (ID …) to … | Your delay was applied (same time, N days later, every platform) | Nothing. If it says another video is also then, delay one of them again. |
| "… is already live on … Reply "delete confirm"…" | You tapped 🗑 after it went out | Reply `delete <ID> confirm` to remove it there, or ignore |
| ✅ Scheduled … with "⚠️ Not scheduled on Instagram: …" | One platform failed; the others are scheduled | See TROUBLESHOOTING → Instagram. Post that one by hand if you want it today. |
| ⚠️ Couldn't delete / delay it | Uplika refused (the reason follows) | Do it in Uplika → Scheduled; see TROUBLESHOOTING |
| ⏰ No answer, so "…" is being scheduled | The deadline passed (`approval.hours_before_slot` before the slot, at the latest `approval.latest`) and `on_timeout: publish` | Tap 🗑 on the `✅ Scheduled` message that follows if you don't want it |
| 👀 Review found issues in "…" | The AI reviewer flagged something in 12 frames of the video. It's advice: with approval on, scheduling still waits for your ✅; with approval off, it's scheduled anyway. | Watch the video that follows. Tap ⏭ (approval on) or 🗑 Delete (approval off) if you agree. |
| 💡 Got it: today's video will be about "…" | Your idea was found and used as the topic | Nothing |
| 🎬 Ready to post · … followed by title / description / tags | It couldn't schedule automatically (Uplika not set up or failing), so it sent you everything to post by hand | Post it yourself, then check [TROUBLESHOOTING](TROUBLESHOOTING.md#nothing-gets-scheduled-in-uplika) |
| ✍️ No AI available today… | Claude, Gemini and Ollama all failed | Paste the attached prompt into any AI and save its JSON as `inbox/<date>.json`, or wait: at `brain.manual.wait_until` it uses the backup queue |
| Using backup spec … (n left) | A spare script from `queue/` was used | Add more spare scripts when `n` gets low |
| ❌ Today's Short stopped: … | The day failed or was skipped. The reason is in the message. | Look it up in [TROUBLESHOOTING](TROUBLESHOOTING.md) |
| 💬 Comments for you (n) | Draft answers to viewer questions (`comments.questions: draft`) | Reply on YouTube yourself, or set `questions: auto` |

**Silence is a signal too.** If you've had no video by ~09:30 on a posting day, something stopped before the
first message. See [TROUBLESHOOTING → No message at all](TROUBLESHOOTING.md#no-message-at-all).

## Give it your idea

Your input always wins over the AI's choice. Use any of these (newest first):

| How | What it does |
|---|---|
| Send the bot `idea: how DNS works`, or `/idea how DNS works`, before 06:30 | The next video is about that topic. The AI still writes the script in your style. |
| `inbox/next.txt` containing the topic, committed to your private repo | Used once, by the next run, then renamed to `next.<date>.used` |
| `inbox/<YYYY-MM-DD>.txt` | The topic for that specific day |
| `stock/<track>/*.json` (ready specs, with `stock` in `brain.order`) | The first one that passes today's check is used and renamed `.used`; the rest stay. A topic you or your viewers (comments) asked for goes to the writers first; the stock is used only if they all fail. A search-autocomplete topic never blocks the stock, and none is picked while a stock spec fits. Empty or nothing fits: the next brain writes. |
| `inbox/<YYYY-MM-DD>.json` (a full spec) | Used as-is; no AI is called. Check it first with `npm run produce -- inbox/<date>.json`. |

## Take control

Run these from your private repo folder. `you/my-channel` is your private repo.

| I want to… | Do this |
|---|---|
| Apply my ✅ / ⏭ / 🗑 / ⏩ now instead of waiting | `gh workflow run autopilot -R you/my-channel -f task=daily` (or **Actions → autopilot → Run workflow** on your phone) |
| Watch a run | `gh run watch -R you/my-channel` |
| See today's progress | on GitHub, open `state/jobs/<today>.json`; or `git pull` and run `bash run.sh status` |
| Skip tomorrow | Tap ⏭ when the video arrives, or remove that weekday from `schedule:` in `config.yaml` |
| Cancel a scheduled video | Tap 🗑 Delete on its `✅ Scheduled` message, or reply `delete <ID>` |
| Post it later | Tap ⏩ +1 day / +2 days, or reply `delay <ID> 5` for any number of days (same time of day) |
| Remove one that's already live | Reply `delete <ID> confirm` |
| Schedule without asking me | `approval.enabled: false` (you still get 🗑 / ⏩ afterwards) |
| Post Shorts only / Reels only / both | `publish.platforms: [youtube]` / `[instagram]` / `[youtube, instagram]` in `config.yaml` |
| Pause everything | `gh workflow disable autopilot -R you/my-channel` (turn it back on with `enable`) |
| Redo today from scratch | Delete `state/jobs/<today>.json` in your private repo, then start a run |
| Change posting times | Edit `schedule:` in `config.yaml` |
| Skip when I don't answer | `approval.on_timeout: skip` |
| Make a video without posting | `bash run.sh produce my-spec.json` on your computer (`--track=instagram` renders with that track's style; `--voice=test` is a fast placeholder voice) |

## Where the truth lives

| Thing | Where |
|---|---|
| Today's job, every step with a timestamp | `state/jobs/<date>.json` → `log` |
| Every video made (slot, title, post ids per platform) | `state/ledger.json`. It prevents double posts and repeated topics. |
| Each run's console output | GitHub → **Actions** → the run → **Run** step |
| Settings | `config.yaml` (no secrets) |
| Keys | GitHub → Settings → Secrets and variables → Actions (or `.env` on a VM) |

## Costs and limits to keep in mind

- **GitHub Actions:** private repos get 2,000 free minutes a month. This uses roughly 900–1,000.
  Check usage under GitHub → Settings → Billing.
- **Claude token** (`claude setup-token`): valid for 1 year. Put a reminder in your calendar to renew it.
- **Gemini free tier:** a daily quota. If it runs out, the manual path and then the backup queue take over.
- **Uplika:** YouTube posting has a per-workspace daily cap; Instagram allows 100 posts per 24 h. The API is subject to
  your plan.
- **Shorts thumbnails:** schedulers can't set a custom thumbnail on a Short. YouTube picks a frame, so styles
  put a strong frame early (`cover_time`). You can pick a frame in the YouTube app afterwards. Instagram Reels do get
  the cover image.

## Deleting a scheduled post from a command line

`node src/run.js delete <job name>` (for example `2026-12-12-long-1`) does what the Telegram 🗑 button does for that one job: it deletes the post on every platform in Uplika and marks the ledger row deleted. It refuses a post that is already live (use `delete confirm` in Telegram for that). Needs `UPLIKA_TOKEN`; the confirmation goes to Telegram. In a private channel repo's workflow this can be run as a manual dispatch.

## Link to a video too big for Telegram

Telegram bots can send files up to 50 MB only, so a long video arrives as a contact sheet. With the environment variable `AGP_WATCH_LINK=1` on GitHub Actions, the "✅ Scheduled" message of such a video also says where to watch it: this run's page (`.../actions/runs/<id>`). A workflow step has to attach the file as an artifact for the download to exist; the private repo's workflow does that. The link needs a GitHub login with access to the repo, so it stays private. Off by default.

## IDs: every scheduled post has one (acting on the wrong post is not possible)

Each scheduled post gets a short unique ID such as `K7B4` (consonants and digits 2-9, so it never spells a word). It is in **every** Telegram message about the post: the 🖼 cover or thumbnail, the 📋 YouTube / Instagram details, the `✅ Scheduled` message, and the confirmations (`🗑 Deleted … (ID K7B4)`). The 🗑 / ⏩ buttons carry it, and typed commands must name it:

| You send | What happens |
|---|---|
| `delete K7B4` | deletes that post (before it goes out) |
| `delete K7B4 confirm` | removes it even if it is already live |
| `delay K7B4 3` (or `delay K7B4` = 1 day) | moves it 3 days, same time |
| `list` | lists the upcoming posts with their IDs |
| `delete`, `delay 3`, an unknown ID, or a button from an old message that has only a job name | **refused**: nothing is changed, you get the list of IDs |

Why: a job name such as `2026-12-12-long-1` is reused when a video is re-made, and "the next upcoming post" is a guess, so neither may decide what gets deleted. Taps and typed commands are applied at the next run (the hourly trigger when something new is waiting, up to an hour), then answered with a message; a tap on a message made before this feature is refused. `node src/run.js list` (a manual run with `task=list`) sends the same list and also checks each post still exists in Uplika (`getPost`).

**Tap-to-send shortcuts.** An inline 🗑 button is only seen by the bot, which can't answer until its next run, so a tap looks like nothing happened. So after each scheduled post (and after each delete, delay or `list`) the bot sends a `⌨️ Shortcuts` message with a keyboard at the bottom of the chat: per upcoming post a `delete <ID>` and a `delay <ID> 1` button, plus `list`. Tapping one sends that text as **your own message**, so you see at once it was sent; the bot replies when it next runs. With nothing upcoming the keyboard is removed.

Several commands waiting at once are applied deletes first, so `delete` always beats `delay` for the same ID. A command for an already-deleted ID gets `ℹ️ … is already deleted` and changes nothing. If Uplika no longer has the post (404), `delete` still marks it deleted and tells you.
