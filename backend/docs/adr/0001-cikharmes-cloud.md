# ADR 0001: CikHarmes Vercel and Supabase architecture

- Status: accepted for the MVP backend slice
- Date: 2026-12-12

## Context

CikHarmes is a Windows desktop agent with local Browser, Terminal, MCP, and Computer Use execution. Multi-user accounts need identity, profile, usage, lesson sync, subscriptions, and remote-job coordination. The desktop must remain usable without a continuously operated private server.

## Decision

Use Supabase for identity and Postgres data. Use Vercel for short-lived APIs and webhooks. Use a queue/worker for long-running remote jobs that exceed serverless limits.

- Supabase Auth: Google OAuth and desktop PKCE sessions.
- Supabase Postgres: profiles, models, devices, usage, lessons, and remote jobs.
- Vercel: `/api/health`, `/api/me`, `/api/usage`, `/api/lessons`, future billing and remote-job APIs.
- Electron: local execution, OS-encrypted state, desktop secrets, and real-time Computer Use.
- Turso: optional lesson/tool mirror, not the authority for account or billing data.

## Alternatives

- Supabase Edge Functions only: valid, but Vercel is preferred for the public API and billing/webhook deployment in this repository.
- A self-managed VPS: more control, but adds operating, patching, uptime, and firewall work.
- A desktop-only database: sufficient for one user, but cannot isolate lessons or usage across multiple accounts/devices.

## Consequences

- Provider, Stripe, Turso, and Supabase service-role secrets stay server-only.
- Vercel API functions validate Supabase access tokens; RLS and ownership checks protect data.
- Desktop execution remains local, and a 24/7 agent needs explicit budgets and a cancellable remote-worker design.
- HWID is a device binding signal only. Permanent account bans require verified abuse evidence and admin review.
- Public billing/model access remains disabled until provider agreements, spending limits, abuse controls, and terms/privacy requirements are complete.

## Initial implementation

Apply the cloud foundation migration, then the agent-data migration. Deploy health/profile/usage/lesson routes to Vercel. Keep inference, billing, and remote desktop execution behind later authorization and queue slices.
