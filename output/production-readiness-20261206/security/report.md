# Security Review: tercis-fix-tercis-published-client-feed

## Scope

Bounded offline source review of three core trust boundaries in baseline fca6ea1. Not a complete enterprise release audit.

- Scan mode: repository
- Target kind: git\_worktree
- Target ID: target\_sha256\_cce6abedf8e04c170edf6f6d222f3a759946e911cdb69d98938fe5584fa92cfb
- Revision: fca6ea155fa311d3f8667656a20d12f6aac44eae
- Snapshot digest: codex-security-snapshot/v1:sha256:aa7c55e6e098718a244a3a9c44cf2eced85b222a888e4ccb701b4a3d9574d085
- Included paths: .
- Excluded paths: none
- Artifacts reviewed: src/auth/MFAGate.tsx, supabase/functions/create-team-account/index.ts, supabase/functions/platform-readiness/index.ts, supabase/functions/operations-health/index.ts, supabase/functions/\_shared/bearer-auth.ts, supabase/functions/attachment-scan-worker/index.ts, scripts/clamav-gateway.mjs, supabase/functions/quote-email-worker/index.ts, supabase/functions/quote-email-webhook/index.ts, supabase/migrations/20261119122606\_platform\_owner\_and\_company\_managed\_accounts.sql, supabase/migrations/20261119124926\_protect\_platform\_owner\_profile.sql, supabase/migrations/20261205140153\_audit\_organization\_read\_authority.sql, supabase/migrations/20261117195000\_administrator\_mfa\_enforcement.sql, src/components/ProductDetails.tsx, src/components/ProductCard.tsx

Limitations and exclusions:
- No independent reviewer; current delegation constraint was respected.
- Not every executable function or file was reviewed.
- 59 SECURITY DEFINER advisories require full function-by-function classification.
- Hosted authorized-user Auth/MFA/Storage/Realtime and restoration remain unvalidated.
- Managed account email ownership and public endpoint resource limits require follow-up.
- Excluded .tools.local/\*\*: Excluded from review
- Excluded output/\*\*: Excluded from review
- Excluded .tools.local/\*\*: Excluded from review
- Excluded .tools.local/\*\*: Excluded from review
- Excluded output/\*\*: Excluded from review

### Scan Summary

| Field | Value |
| --- | --- |
| Scan outcome | completed |
| Reportable findings | 0 |
| Severity mix | none |
| Confidence mix | none |
| Validation mode | Static source-to-control inspection; local release-candidate PostgreSQL regressions are separately scoped, with synthetic Auth/Storage support. |

Canonical artifacts: `scan-manifest.json` and `findings.json`. This report is a deterministic projection of those files.

## Threat Model

TERCIS is a React SPA using Supabase Auth/PostgREST, tenant-scoped PostgreSQL RPCs and private Storage, with worker-only Edge Functions for email and quarantine scanning. Assets are immutable commercial proposals, supplier costs, private attachments, tenant directories and sessions. Untrusted tenants, clients, uploads and signed external events cross separate trust boundaries. Required invariants are database-owned authority, AAL2 privileged operations, no cross-company access or cost disclosure, immutable accepted snapshots, optimistic writes and trusted antivirus verdicts.

## Findings

### No findings

No findings were reported.
