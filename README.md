<div align="center">

# 🎬 reels-shorts-autopilot

**A self-hosted AI agent that writes, animates, reviews and schedules one short vertical video every day, as a YouTube Short, an Instagram Reel, or both.**
You bring the look (a style pack); it does the rest, with a free fallback for every step.

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=for-the-badge)](LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/Abhilashgupta2706/reels-shorts-autopilot/ci.yml?branch=main&style=for-the-badge&label=CI)](../../actions/workflows/ci.yml)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=for-the-badge)](CONTRIBUTING.md)
<br/>
<img src="https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 20+" />
<img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.10+" />
<img src="https://img.shields.io/badge/ffmpeg-required-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="ffmpeg" />

[How it works](#-how-it-works) · [Quick start](#-quick-start) · [Accounts & keys](#-accounts-and-keys-you-need) · [Daily use](docs/OPERATIONS.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Style packs](#-style-packs-your-look-your-folder) · [Your channel, privately](#-keep-your-channel-private-the-engine-public) · [Contributing](#-contributing) · [Roadmap](#%EF%B8%8F-roadmap)

</div>

---

## ✨ What it does

Every morning, without you:

1. **Finds what works.** It ranks your categories by views per day (videos 2–45 days old, so new and old uploads are compared fairly).
2. **Picks a topic and writes the Short** in the shape your style asks for: hook, beats, script, title, description, tags.
3. **Records the voice locally** (Kokoro or Piper), with word-level timings for captions.
4. **Renders the animation frame by frame** in *your* style pack: any canvas page you write, captured in headless Chromium.
5. **Adds original sound:** synthesized effects and a beat timed to the cuts. No samples, no licensed music.
6. **Checks the result:** loudness, black or frozen frames, metadata limits, and a vision model reviewing a 12-frame contact sheet.
7. **Asks you on Telegram** (✅ Schedule / ⏭ Skip), or schedules straight away if you prefer, and then sends
   **🗑 Delete / ⏩ Delay** buttons until it goes out. It adds the video to the right playlist.
8. **Optional: picks topics from the audience** (`demand:`): comments, else search autocomplete, capped (see `docs/DEMAND.md`).
9. **Handles comments** every 3 hours: drafts or posts answers to real questions.

Want a say? Send the bot `idea: how DNS works` and that day's video is about your topic.

If the AI is out of quota, it waits for the reset and **continues the same session**. If no AI is available, it falls back
to a free one, then to you, then to a queue of spare scripts. Every stage saves a checkpoint, so a restart never redoes work.

## 🧠 How it works

```mermaid
flowchart LR
  A[analysis<br/>best category] --> B[spec<br/>idea + script as JSON]
  B --> C[voice<br/>Piper, local]
  C --> D[render<br/>canvas engine + Chromium]
  D --> E[audio<br/>SFX + beat + mix]
  E --> F[QC<br/>checks + contact sheet]
  F --> G[review<br/>vision model]
  G --> X[approve<br/>✅ / ⏭ on Telegram]
  X --> H[publish<br/>YouTube + Instagram<br/>via Uplika / API / you]
  H --> I[comments<br/>every 3 h]
```

The only creative step is the **spec**: one JSON file with the title, script, screens and metadata
([example](examples/spec-example.json)). Code does everything after it, using real word timings. The spec comes from the first
**brain** that works:

| Brain | Cost | Notes |
|---|---|---|
| `claude_code` | Claude plan or Anthropic API key | Best quality. One session per video; on a usage limit it waits for the reset and resumes the same session |
| `gemini` | free tier | Google AI Studio key, no card |
| `ollama` | free, local | Any open model on your own server |
| `manual` | free | Sends you a ready-made prompt to paste into any AI, then falls back to a queue of spare specs |

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## 🎨 Style packs: your look, your folder

The engine has **no look of its own**. How a video looks, and what shape its script takes, comes from a
**style pack**: a folder with a brief for the AI (`prompt.md`), a spec format (`schema.json`), and a `style.js` that
turns the spec plus real word timings into an animated page. Set `style:` in your config to use one.

- `styles/minimal`, the only style in this repo, is a plain starter: a flat background, one big headline per beat, word-by-word captions and an end card. Copy it and make it yours.
- Your real style can live in your own private repo (see below), so nobody else gets your look.
- How to write one: [docs/STYLES.md](docs/STYLES.md).

## 🚀 Quick start

**Requirements:** Linux or macOS, Node 20+, Python 3.10+, ffmpeg.

```bash
git clone https://github.com/Abhilashgupta2706/reels-shorts-autopilot && cd reels-shorts-autopilot
npm install
pip install playwright numpy scipy && python -m playwright install chromium
npm test   # renders examples/spec-example.json with a placeholder voice → work/test-spec-example/final.mp4
```

### Run it every day (free Ubuntu server, e.g. Oracle Cloud Always Free)

```bash
bash deploy/setup.sh   # ffmpeg, Chromium, Piper voice, Claude Code, systemd timers (06:30 daily, comments every 3 h)
```

Then:

1. `cp config.example.yaml config.yaml` and set your channel, posting times, platforms and brain order.
2. `cp themes/default.json themes/mine.json`, make it yours ([themes/README.md](themes/README.md)), and set `theme:` in the config.
3. `cp .env.example .env` and add the keys you have. Every key is optional; a missing one only switches off that feature.
4. Run `npm run youtube-auth` once if you want playlists and comment replies.

| Command | Does |
|---|---|
| `npm run daily` | today's Short, from wherever it stopped |
| `npm run comments` | playlists + comment answers |
| `npm run status` | today's stage and log |
| `npm run analyze` | which category is working best |
| `npm run produce -- my-spec.json [--track=name]` | render a spec without publishing (with a track's style and platforms) |
| `npm run probe-uplika` | check your Uplika API key and list connected accounts (YouTube, Instagram) |

## 🔑 Accounts and keys you need

Everything runs on **your own** accounts. Nothing is shared: clone the engine, make the accounts you want, and put
the keys in **your** private repo (as GitHub Actions secrets) or in **your** `.env` on a server. Only the first row is
needed to render a video; each other row switches on one feature.

| Service | Needed? | Cost | What it switches on | Where to get it | Key / secret name |
|---|---|---|---|---|---|
| GitHub | yes | free | your private settings repo; runs the daily job on GitHub Actions | github.com | none (uses `gh auth login`) |
| Claude (Claude Code) | recommended | Claude plan, or pay per use with an API key | writes each day's script and reviews the video | `claude setup-token`, or console.anthropic.com | `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` |
| Google AI Studio (Gemini) | recommended | free tier | backup brain when Claude is out of usage | aistudio.google.com/apikey | `GEMINI_API_KEY` |
| Telegram bot | recommended | free | alerts, one-tap ✅ Schedule / ⏭ Skip approval, 🗑 Delete / ⏩ Delay after scheduling, and the video sent to you when nothing can post it | Telegram → @BotFather → `/newbot`, then message your bot once | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| Uplika | for automatic posting | free plan + paid plans | uploads and schedules the video as a YouTube Short and/or an Instagram Reel | uplika.com → Connections: connect YouTube and/or Instagram (a Professional account) → Dashboard → API Keys (scopes `accounts:read`, `posts:write`) | `UPLIKA_TOKEN` |
| YouTube Data API (Google Cloud) | optional | free quota | channel stats to pick the best category; playlists and comment replies | console.cloud.google.com → enable YouTube Data API v3 → API key + OAuth "Desktop app" client | `YOUTUBE_API_KEY`, `YOUTUBE_OAUTH_CLIENT`, `YOUTUBE_OAUTH_TOKEN` |
| Ollama | optional | free, local | a local model as another backup brain (VM only) | ollama.com | none |
| Oracle Cloud Always Free | optional | free (card to verify) | an always-on VM instead of GitHub Actions | cloud.oracle.com | none |

How the pieces connect:

- **Script:** Claude writes it. If Claude isn't available, Gemini does, then Ollama. If none works, you get a prompt on
  Telegram, and after that the backup `queue/` is used.
- **Video:** made on GitHub Actions or your VM.
- **Approval:** you tap ✅ or ⏭ on Telegram (`approval.enabled: true`), or it schedules by itself (`false`).
- **Changing your mind:** 🗑 Delete or ⏩ +1 / +2 days on the `✅ Scheduled` message, or reply `delete <ID>` / `delay <ID> N` (every scheduled post has a short ID in each Telegram message; a command without one is refused).
- **Where:** `publish.platforms` in `config.yaml`: `[youtube]`, `[instagram]` or `[youtube, instagram]`. Instagram gets
  its own caption, the cover image and hashtags in the first comment.
- **Posting:** Uplika schedules the video on each platform. If Uplika isn't set up, the video is sent to you on Telegram to
  post yourself.

Check the free limits of each service yourself, because they change. For example, Uplika's YouTube posting has a daily
post cap per workspace.

### Posting to Instagram too (Reels)

1. Make the Instagram account **Professional** (Creator or Business): Instagram app → Settings → Account type.
2. In Uplika → **Connections**, connect it. Connecting through the Facebook Page it's linked to is best: only that
   kind of connection can delete a Reel that's already live.
3. Run `npm run probe-uplika` (with `UPLIKA_TOKEN` set). An `Instagram` line should appear.
4. In `config.yaml`, set `publish.platforms: [youtube, instagram]` (both) or `[instagram]` (Reels only). With more
   than one Instagram connection, put its id in `publish.uplika.accounts.instagram`.
5. Optional: in `publish.instagram`, turn off the cover image (`cover`), put hashtags in the caption instead of the
   first comment (`hashtags_in_first_comment: false`), or keep Reels off the profile grid (`share_to_feed: false`).

The same video goes to every platform at the same time. Instagram's caption comes from `spec.instagram.caption` if
your style's prompt asks the AI for one (see [docs/STYLES.md](docs/STYLES.md)); otherwise it's built from the title,
description and full list. If Instagram fails, the other platforms still post and Telegram says what went wrong.

## 📅 Day to day

Each morning the video arrives on Telegram with **✅ Schedule / ⏭ Skip**. Tap one; that's the whole job. Prefer no
question? Set `approval.enabled: false`: it schedules by itself and you only tap **🗑 Delete** or **⏩ Delay** if
you want to.

- [docs/OPERATIONS.md](docs/OPERATIONS.md) covers a normal day, every message the bot can send and what to do
  about it, how to give it your idea, and how to pause, skip or redo.
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) goes symptom → cause → fix, for Telegram, scheduling,
  Instagram, brains, rendering, GitHub Actions and WSL.

## 🔒 Keep your channel private, the engine public

Put your settings, style and data in a separate **private** repo or folder and point `AGP_HOME` at it. The engine reads
`config.yaml`, `.env`, your style pack and theme from there, writes jobs and state there, and falls back to its own
defaults for anything you don't override.

```
~/yt/reels-shorts-autopilot   ← this repo (public engine)
~/yt/my-channel         ← config.yaml, .env, styles/my-style/, themes/mine.json, queue/, state/   (private)

AGP_HOME=~/yt/my-channel node ~/yt/reels-shorts-autopilot/src/run.js daily
```

To run it on GitHub Actions from that private repo, see [deploy/github-actions](deploy/github-actions/README.md).

## 📤 Publishing

| Method | Use when |
|---|---|
| Uplika (REST API) | You have an Uplika API key. Posts to YouTube and/or Instagram (`publish.platforms`). With Telegram set up, you can approve each video first, or let it schedule and keep 🗑 / ⏩ |
| YouTube Data API | **Only if your Google Cloud project passed YouTube's API audit.** Uploads from unaudited projects are locked to private |
| `notify` (Telegram) | Works once Telegram is set up: the video, title, description and tags arrive as separate messages to post yourself |

## 🤝 Responsible use

Posting every day is easy with this tool. That doesn't make every video worth posting.

- **Keep the review window.** YouTube's and Instagram's rules on inauthentic, repetitive and mass-produced content apply to your accounts.
- **Check facts.** Specs are validated for structure, not truth.
- **Voices:** Kokoro-82M is released under Apache-2.0 (weights and voices), which allows monetised use; its phonemizer, espeak-ng, is GPL and is only called as a library. Piper voices have different licences; read the voice's `MODEL_CARD` before monetising.
- **Claude plans:** running a consumer plan unattended may not fit Anthropic's terms; use an API key beyond personal use.
- **Stay original:** the engine draws everything in code. Don't add third-party clips, logos or copied hooks.

## 🗂️ Project layout

```
engine/      frame capture, captions alignment, sound effects, beat, mix, metadata: no look of its own
styles/      style packs: how videos look and how their script is shaped (ships `minimal` only)
themes/      who videos are from: name, tagline, accent colours
src/         the agent: run · brain · spec · style · produce · voice · qc · approve · manage · publish · uplika · comments · analyze
docs/        OPERATIONS.md · TROUBLESHOOTING.md · ARCHITECTURE.md · STYLES.md · TRACKS.md
AGENTS.md    the map + rules for AI assistants (and humans) changing the engine
test/        unit tests with fake Telegram + Uplika (npm run test:unit)
deploy/      server setup, systemd timers, GitHub Actions template
```

## 🛣️ Roadmap

- [x] Uplika → YouTube Shorts on a live account
- [ ] Uplika → Instagram Reels on a live account (cover image, first comment)
- [ ] Instant ✅ / ⏭ on GitHub Actions through a Telegram webhook (today an answer waits for the next hourly run)
- [ ] CI runs `npm run test:unit` on every pull request
- [ ] `npm run doctor` setup check ([#1](../../issues/1))
- [x] Kokoro voice ([#4](../../issues/4)) and Hindi narration ([#5](../../issues/5))
- [ ] More community style packs
- [ ] Web panel (Firebase): paste specs, watch progress, cancel a post
- [ ] Long-form (16:9) chapters

## 💡 Contributing

Contributions are welcome, from typo fixes to new voices, publishers and style packs.

1. Pick an issue labelled [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or [`help wanted`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22), or open one first for bigger ideas.
2. Fork, branch, and make sure `npm run test:unit` passes and `npm test` still renders the example video.
3. Open a pull request. CI renders the example Short and attaches its contact sheet.

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues: [SECURITY.md](SECURITY.md).

**Working with an AI assistant?** Point it at [AGENTS.md](AGENTS.md) (Claude Code and Gemini CLI load it
automatically through `CLAUDE.md` / `GEMINI.md`). It has the map, the commands and the rules a change must follow.

## 👨‍💻 Maintainer

<table>
<tr>
<td>

**[Abhilash Gupta](https://abhilash-gupta.web.app/)**: Head of Cloud & Software Architecture, Full Stack Lead (Pune, India).
Builds scalable cloud, web and Industrial IoT systems with Node.js, Angular and Azure. Runs the
[AGorithm](https://youtube.com/@AGorithm2706) YouTube channel on this project (with its own private style pack).

<a href="https://abhilash-gupta.web.app/"><img src="https://img.shields.io/badge/Portfolio-000000?style=for-the-badge&logo=firefox&logoColor=white" alt="Portfolio" /></a>
<a href="https://www.linkedin.com/in/abhilash-gupta-8599b0203/"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
<a href="https://github.com/Abhilashgupta2706"><img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" /></a>
<a href="https://twitter.com/abhilashgupta27"><img src="https://img.shields.io/badge/X-000000?style=for-the-badge&logo=x&logoColor=white" alt="X" /></a>
<a href="https://youtube.com/@AGorithm2706"><img src="https://img.shields.io/badge/YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube" /></a>

</td>
</tr>
</table>

If this project helps you, a ⭐ helps others find it.

## 📄 License

[Apache-2.0](LICENSE) · see [NOTICE](NOTICE). Style packs you write are yours: keep them private or license them as you like.
