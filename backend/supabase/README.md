# Cik Hermes Cloud

Cloud foundation for multi-user accounts. The desktop agent and its computer-control tools remain local to each user's device.

## Current slice

- Supabase project **CikHermes** is provisioned in Singapore (`twwcpxhkubcxuafnldmk`).
- The foundation schema, cloud agent tables and profile backfill are live. The agent data and backfill SQL ran in the production SQL Editor. The verification query returned four cloud tables with RLS and zero Auth users missing a profile.
- Supabase Auth Google provider is enabled for the desktop client.
- `cikharmes://auth/callback` is in the hosted redirect allowlist.
- Google OAuth consent was configured in Testing mode for the registered test users.
- A signed-in user can read only their own profile.
- New accounts enter `waitlist` until an operator grants access.
- Model catalog rows are disabled by default; no inference or billing endpoint is enabled yet.
- No provider API key belongs in the desktop app or database tables.

## Desktop login

The desktop app uses the project's publishable Supabase key from the local `.env` file (see `.env.example`). This key is public and is safe to include in the client when RLS is enabled. The Google OAuth client secret is stored only in Supabase Auth and must never be copied into the repository or desktop app. Electron stores the user's Supabase session with OS encryption.

Google Cloud remains in Testing status, so only listed test users can sign in. Complete the app's branding, privacy-policy, and verification requirements before publishing it to general users. A Cik Hermes Google login creates a Cik Hermes profile; it does not create model-provider API keys or transfer ChatGPT, Claude, Gemini, DeepSeek, or Groq plans.

The desktop uses the production Vercel API for its cloud profile. The Supabase Edge Functions are optional. Before a future CLI migration, compare the hosted migration history with the SQL applied in the SQL Editor.

## Public service gate

Do not open signups or enable a model until Cik Hermes has an upstream provider agreement/account, per-user rate and spend limits, an abuse response, and a clear free/paid usage policy. The desktop app must never receive an upstream provider key or Supabase secret key.
