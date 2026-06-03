---
name: Supabase edge function deploy in Replit
description: How to deploy Supabase edge functions from Replit sandbox (Docker unavailable)
---

**Rule:** Always use `supabase functions deploy --use-api --no-verify-jwt` in this project.

**Why:** Replit sandbox blocks Docker networking. The default `--use-docker` flag (on by default) tries to bundle functions inside a Docker container that cannot reach `esm.sh` or any external URL. The `--use-api` flag routes bundling through the Supabase Management API instead, which works fine.

**How to apply:** Any time you deploy edge functions, use:
```bash
cd artifacts/marketplace && supabase functions deploy --use-api --no-verify-jwt
```
Or for a single function: `supabase functions deploy <name> --use-api --no-verify-jwt`
