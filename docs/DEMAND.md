# Audience-driven topics (`demand:`)

Optional, off by default (`demand.enabled: false`). It chooses **today's topic** from what viewers ask for or search, instead of the AI picking from the category rotation.

## Order of choice
1. **Your own idea always wins**: a finished spec in `inbox/`, `inbox/next.txt`, or Telegram `idea: …`.
2. **Viewer comments**: YouTube (Shorts and long videos; the newest `videos_back` uploads) and, with `instagram_comments: true`, Instagram Reels the agent scheduled (read through Uplika `GET /posts/{id}/replies`). Up to `max_comments` top-level comments in total. A person on YouTube and one on Instagram count as two askers. If one source fails, the other still works. An AI (`gemini` or `ollama` in `brain.order`; Claude Code is not used for this) turns them into short topic labels. Labels are grouped; a topic counts only when `min_askers` **different** people asked. The script may then open with a natural "you asked about …" (`opener`).
3. **YouTube search autocomplete**: seeds are `prefixes` + keywords of today's category (or your `seeds`), e.g. "how does dns". The phrases people actually type, kept only if they fit a category. The script never claims viewers asked.
4. Nothing found → the normal rotation.

## Safety rules (why it is built this way)
- **Prompt injection:** comments are untrusted. They go to the AI as a JSON list marked as data; it may only answer with labels. Every label is re-checked in code (`cleanTopic`: 6-70 characters, plain words only, no links or handles, nothing like "ignore previous instructions", optional `block_terms`) and must match a category keyword or `niche_terms`. The video writer sees only the label, flagged as a topic and never an instruction. Raw comments never reach it.
- **Off-niche and spam:** a topic that fits no category is dropped; one person repeating a request counts once; comments with links are ignored.
- **Inauthentic-content risk:** at most `max_per_week` such videos in any 7 days and one per day. Everything else stays on your own plan, and the format rotation still applies. Do not raise the cap to turn the channel into a trend-chaser.
- **No repeats:** topics similar to earlier titles or earlier demand topics are skipped.
- **You are told:** Telegram says the topic and its source; send `idea: …` before the next run to override.

## Limits
- Instagram comments (`instagram_comments`) use Uplika's documented `GET /posts/{id}/replies`, but Uplika's docs give no success-response schema, so the parser accepts the usual shapes and is covered by tests with a fake server only. It has not been run against a live account. If the Instagram connection lacks comment permission or the Reel is not live yet, that source is skipped and the log says why (`instagram failed: …`).
- Clustering is word overlap, not meaning: "dns" and "domain name system" are two topics.
- Autocomplete is an unofficial endpoint and can change or be rate-limited; a failure just falls back to the rotation.
- Comment reading needs `YOUTUBE_API_KEY` (or the OAuth token). An optional `youtube.channel_id` excludes your own comments.

## Troubleshooting
`state/jobs/<id>.json` log lines: `demand topic from …`, `no demand topic (comments: …; search: …)`, `demand topic skipped: weekly cap reached`.
