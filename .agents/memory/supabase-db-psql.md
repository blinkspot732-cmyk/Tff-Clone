---
name: Supabase DB migrations via direct psql
description: How to apply DB migrations when supabase db push fails with password prompt
---

**Rule:** Use `PGPASSWORD='...' psql "postgresql://..."` to run migrations directly.

**Why:** `supabase db push` requires an interactive password prompt and fails non-interactively. Direct psql with `PGPASSWORD` env var works reliably in Replit bash.

**How to apply:**
```bash
PGPASSWORD='<db-password>' psql "postgresql://postgres.<project-ref>:<db-password>@aws-1-eu-central-1.pooler.supabase.com:5432/postgres" -f path/to/migration.sql
```

**Project ref for this project:** `citwhkieppxzgiwoktbt`
**Pooler host:** `aws-1-eu-central-1.pooler.supabase.com`
