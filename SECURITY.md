# Security

This tool holds tokens that can post to your YouTube channel. Treat your deployment like a server with your passwords on it.

- Keep `.env`, `state/youtube-token.json` and `state/` out of git (they are in `.gitignore`).
- If you use the GitHub Actions template, use a **private** repository: it commits job state and Claude sessions.
- Give OAuth only the scopes the README lists.

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's **private vulnerability reporting** (Security tab →
"Report a vulnerability"). You'll get an answer within 7 days.
