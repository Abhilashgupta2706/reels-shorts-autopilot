# Changelog

## 0.1.0 (unreleased)

- Daily loop with checkpoints: slot → analysis → spec → voice → build → render → audio → QC → review → approve → publish → post
- Brain chain: Claude Code (waits for usage resets and resumes the same session), Gemini free tier, Ollama, manual + backup queue
- Style packs: the engine has no look of its own; `styles/minimal` ships as a starter (docs/STYLES.md)
- Engine: frame capture of any canvas page, caption alignment, synthesized SFX and original beat, mix, metadata
- Voices: Piper (local), Edge (optional), placeholder test voice
- Publishing: Uplika REST API with an API key, YouTube Data API (audited projects only), Telegram hand-off (fails loudly if not delivered)
- Approval: the video arrives on Telegram with ✅ Schedule / ⏭ Skip (or reply yes/no); on timeout it publishes or skips, as configured
- Comments job: playlists, drafted or automatic answers to questions
