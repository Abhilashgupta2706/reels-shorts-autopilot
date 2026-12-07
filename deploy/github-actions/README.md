# Running on GitHub Actions instead of a server

Use two repos: this public engine, and a **private** repo of your own with your channel's settings and data:

```
my-channel/                      (private)
  config.yaml                    copy of config.example.yaml, edited
  themes/mine.json               your look (set `theme: themes/mine.json`)
  queue/                         spare specs for days nothing else works
  state/                         job state and ledger (written by the agent)
  .github/workflows/autopilot.yml   copy of the file next to this README
```

1. Copy `autopilot.yml` into your private repo's `.github/workflows/` and set `ENGINE_REPO` at the top if you use a fork.
2. Add your `.env` values as repository secrets. For Claude, run `claude setup-token` on your computer and save
   the result as `CLAUDE_CODE_OAUTH_TOKEN` (or set `ANTHROPIC_API_KEY`).
3. Push. The workflow checks out the engine next to your repo, runs it with `AGP_HOME` set to your repo, and
   commits `state/` back. Your repo must stay private: state includes Claude session files.

Budget: about 15 short check-ins a day plus one ~15-minute production run, roughly 900–1,000 of the
2,000 free private-repo minutes a month. An always-on free VM (see `deploy/setup.sh`) has no such limit and
renders faster, so prefer it if you can get one.
