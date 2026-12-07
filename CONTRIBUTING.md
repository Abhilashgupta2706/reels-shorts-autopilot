# Contributing

Thanks for helping. This project is small, so the process is short. Using an AI assistant? Have it read
[AGENTS.md](AGENTS.md) first.

## Set up

```bash
npm install
pip install playwright numpy scipy && python -m playwright install chromium
npm test        # must end with a final.mp4 in work/test-spec-example/
```

`npm test` uses a placeholder voice, so you need no keys. QC reports "placeholder test voice:
not publishable". That message is expected and not a failure.

```bash
npm run test:unit   # seconds; no keys, no network: fake Telegram + Uplika servers (test/fake.mjs)
```

The unit tests cover what can't be checked by watching a video: approvals (buttons, typed replies, stale
answers), scheduling (upload order, idempotency, errors), the Telegram fallback and your-idea-first. If you
touch `approve.js`, `uplika.js`, `publish.js`, `notify.js` or `brain.js`, add or update a test.

## What to work on

- Issues labelled `good first issue` are scoped and small.
- New **voices** go in `src/voice.js` (`VOICES`), **publishers** in `src/publish.js` (`ADAPTERS`), **brains**
  in `src/brain.js` (`PROVIDERS`). Each one is a single async function; follow the existing ones.
- New **style packs** go in `styles/<name>/` (see `docs/STYLES.md`). They must be original and drawn in code.
- A new **scheduler** goes in its own file (like `src/uplika.js`) and is added to `ADAPTERS` in `src/publish.js`.
  It must fail loudly: a post that wasn't confirmed is an error, never a success.
- Never put a real channel's branding or look in a pull request unless it is yours and you want it public.

## Rules

1. **Everything drawn in code.** No bundled images, clips, fonts, music or samples from third parties.
2. **No hidden network calls.** Anything that talks to a service must be optional, configured, and listed in the README.
3. **Secrets only from the environment.** Never commit `.env`, tokens, `state/` or `work/`.
4. **Keep checkpoints honest.** A stage must be safe to re-run after a crash.
5. **Small pull requests.** One change per PR; describe what you tested.
6. **Users first.** If your change adds a message, a setting, a step or a way to fail, update
   [docs/OPERATIONS.md](docs/OPERATIONS.md) (what they see and do) and
   [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) (what breaks and the fix) in the same PR.
7. **Every service is optional and documented.** A new account or key goes in the README's
   "Accounts and keys you need" table, `.env.example` and `deploy/github-actions/README.md`.

## Pull requests

- CI renders the example video on every PR. Attach the contact sheet artifact if you changed visuals.
- Use clear commit messages ("voice: add Kokoro provider"), not "fix".
- By contributing you agree your work is licensed under Apache-2.0.

## Code of conduct

Be kind and specific. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
