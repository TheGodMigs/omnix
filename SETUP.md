# OMNIX — M0 Setup

## Local toolchain (status 2026-12-11)

| Tool                   | Version | Status                                                              |
| ---------------------- | ------- | ------------------------------------------------------------------- |
| Node.js (LTS)          | 26.15.0 | Installed                                                           |
| npm                    | 11.21.3 | Installed                                                           |
| pnpm                   | 12.29.0 | Installed (global via npm)                                          |
| Git                    | 2.56.1  | Installed                                                           |
| Docker Desktop (WSL 2) | 29.9.3  | Installed, engine running                                           |
| Stripe CLI             | 1.56.1  | Installed                                                           |
| Supabase CLI           | —       | Installed per-project as a dev dependency in M1 (`pnpm supabase …`) |

Windows PowerShell blocks `.ps1` shims by default. Either call `pnpm.cmd` / `npm.cmd`, or allow local scripts for your user once:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

## Accounts the founder creates (and owns)

Use a company email, enable 2FA everywhere, and store recovery codes in a password manager. **Never paste secret keys into chat or commit them**; they go into `.env.local` (local) and Vercel environment variables (deployed).

| #   | Service           | What to create                                                                                   | Plan                               | Gives us                                   |
| --- | ----------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------- | ------------------------------------------ |
| 1   | GitHub            | Organization (e.g. `omnix-hq`) + private repo `omnix`                                            | Free                               | Source control, CI                         |
| 2   | Supabase          | Organization; projects `omnix-staging` and `omnix-prod` in region per F-13 (US East recommended) | Free now; Pro before launch        | `SUPABASE_URL`, anon key, service-role key |
| 3   | Stripe            | Account in **test mode**; business details can wait until live mode (M8)                         | Pay as you go                      | Publishable + secret test keys             |
| 4   | Vercel            | Team, connected to the GitHub org                                                                | Pro before launch (commercial use) | Hosting, preview deploys                   |
| 5   | Anthropic Console | Organization + API key with a monthly spend limit (e.g. $25)                                     | Pay as you go                      | `ANTHROPIC_API_KEY` (M7)                   |
| 6   | Upstash           | Redis database (same region as Supabase)                                                         | Free                               | Rate limiting (M2)                         |
| 7   | Resend            | Account; domain verification later                                                               | Free                               | Auth emails (M2/M8)                        |
| 8   | Sentry            | Organization + Next.js project                                                                   | Free                               | Error tracking (M8)                        |
| 9   | Domain registrar  | Register the OMNIX domain (F-1)                                                                  | ~$10–20/yr                         | Production URL, email domain               |

Only items 1–3 are needed to start M1/M2. The rest can wait until their milestone.

## After creating accounts

1. Local development uses the local Supabase stack: run `pnpm db:start`, then `pnpm env:local` to write `.env.local`. Hosted keys (staging, production) go into Vercel environment variables, never into files.
2. Run `stripe login` in a terminal (opens the browser to pair the CLI with the test-mode account).
3. Tell Claude which services are ready; Claude wires them in during the matching milestone.
