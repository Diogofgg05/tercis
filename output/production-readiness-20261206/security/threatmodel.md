# Threat Model

TERCIS is a React SPA using Supabase Auth/PostgREST, tenant-scoped PostgreSQL RPCs and private Storage, with worker-only Edge Functions for email and quarantine scanning. Assets are immutable commercial proposals, supplier costs, private attachments, tenant directories and sessions. Untrusted tenants, clients, uploads and signed external events cross separate trust boundaries. Required invariants are database-owned authority, AAL2 privileged operations, no cross-company access or cost disclosure, immutable accepted snapshots, optimistic writes and trusted antivirus verdicts.

---

## Saved Model Context

- Source: scan
- Scan: 7ccb109b-3dbd-4e13-8fa0-71924cede2d1
- Target: tercis-fix-tercis-published-client-feed
- Revision: fca6ea155fa311d3f8667656a20d12f6aac44eae
- Snapshot: codex-security-snapshot/v1:sha256:aa7c55e6e098718a244a3a9c44cf2eced85b222a888e4ccb701b4a3d9574d085
- Result status: completed
- Model origin: not recorded
- Model scope: not recorded
- Scan scope: .
- Scan scope description: Bounded offline source review of three core trust boundaries in baseline fca6ea1. Not a complete enterprise release audit.
