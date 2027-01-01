# Audience-driven topics (`demand:`)

Optional, off by default (`demand.enabled: false`). It chooses **today's topic** from what viewers ask for or search, instead of the AI picking from the category rotation.

## Order of choice (comments, then search, then a popular topic)
1. **Your own idea always wins**: a finished spec in `inbox/`, `inbox/next.txt`, or Telegram `idea: …`.
2. **Viewer comments**: YouTube (Shorts and long videos; the newest `videos_back` uploads) and, with `instagram_comments: true`, Instagram Reels the agent scheduled (read through Uplika `GET /posts/{id}/replies`). Up to `max_comments` top-level comments in total. The AI keeps only real topic requests or "how / why does this work" questions (not praise or chat) and gives each a short label. A second AI step then groups the labels **by meaning**, so "dns", "how DNS works" and "domain name system explained" count as one topic, and the number of **different people** behind a group must reach `min_askers`. The most-asked group wins. The script may open with a natural "you asked about …" (`opener`). A person on YouTube and one on Instagram count as two askers. If one source fails, the other still works.
3. **What people search for**, when no comment topic qualifies (and, with `stock` in `brain.order`, only while no ready stock spec fits): autocomplete suggestions (the phrases most typed, most popular first) from YouTube, Google, Bing and DuckDuckGo (`search_engines`), for seeds = `prefixes` + keywords of today's category (or your `seeds`). A phrase several engines suggest ranks higher. It is re-read on every run, so the pick follows the day's demand and changes from day to day. Only phrases that fit a category are kept. The script never claims viewers asked. Applies to Shorts, Reels and long videos alike.
4. **Nothing found, or the weekly cap is reached:** the normal flow. The writer is told to choose the topic with the biggest proven audience in the category (a widely searched, evergreen "how does it work" question), and Claude Code also checks what is trending.

## Safety rules (why it is built this way)
- **Prompt injection:** comments are untrusted. They go to the AI as a JSON list marked as data; it may only answer with labels. Every label is re-checked in code (`cleanTopic`: 6-70 characters, plain words only, no links or handles, nothing like "ignore previous instructions", optional `block_terms`) and must match a category keyword or `niche_terms`. The video writer sees only the label, flagged as a topic and never an instruction. Raw comments never reach it.
- **Off-niche and spam:** a topic that fits no category is dropped; one person repeating a request counts once; comments with links are ignored.
- **Inauthentic-content risk:** at most `max_per_week` such videos in any 7 days and one per day. Everything else stays on your own plan, and the format rotation still applies. Do not raise the cap to turn the channel into a trend-chaser.
- **No repeats:** topics similar to earlier titles or earlier demand topics are skipped.
- **You are told:** Telegram says the topic and its source; send `idea: …` before the next run to override.

## Limits
- Instagram comments (`instagram_comments`) use Uplika's documented `GET /posts/{id}/replies`, but Uplika's docs give no success-response schema, so the parser accepts the usual shapes and is covered by tests with a fake server only. It has not been run against a live account. If the Instagram connection lacks comment permission or the Reel is not live yet, that source is skipped and the log says why (`instagram failed: …`).
- Grouping is done by the AI on labels. If that call fails or returns junk, it falls back to word overlap (plurals folded), which misses synonyms like "dns" / "domain name system".
- Autocomplete endpoints are unofficial and can change or be rate-limited; an engine that fails is skipped (the log says which), and if all fail the run falls back to step 4. Autocomplete shows what people type, not exact search volume.
- Comment reading needs `YOUTUBE_API_KEY` (or the OAuth token). An optional `youtube.channel_id` excludes your own comments.

## Troubleshooting
`state/jobs/<id>.json` log lines: `demand topic from …`, `no demand topic (comments: …; search: …)`, `demand topic skipped: weekly cap reached`.
