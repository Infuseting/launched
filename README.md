# Launched Site — Control Plane, Auth & Sync API

Full-stack web platform and control plane for **[Launched](https://github.com/Infuseting/launched)**, built with **Next.js 16**, **React 19**, **TypeScript**, **Prisma 6**, and **PostgreSQL**.

Handles Discord OAuth2 authentication, desktop launcher token exchange, role-based session collaboration, automated SFTP provisioning, and modpack manifest/file delivery.

---

## Architecture

```mermaid
flowchart LR
    Browser["Web Browser (FR / EN)"] -->|HTTPS| Next["Next.js 16 App Router"]
    Desktop["Launched Desktop (Tauri)"] -->|Bearer Token + Sync API| Next
    Creator["Session Creator (FileZilla / SFTP)"] -->|SSH / SFTP| SFTPGo["SFTPGo Storage"]

    Next -->|Prisma ORM| PG[("PostgreSQL")]
    Next -->|Read Session Files| SFTPGo
    Next -->|OAuth2| Discord["Discord OAuth2"]
```

---

## Key Engineering & Security Features

- **Authentication & Desktop Token Handshake (`src/lib/auth.ts`, `launcher-auth.ts`, `launcher-protocol.ts`)**
  - Web authentication via **Discord OAuth2** (`/api/auth/discord/*`) with HTTP-only session cookies.
  - Short-lived code exchange (`/api/auth/launcher/token`, `LauncherCode` → `LauncherToken`) for desktop deep-link login, plus per-token revocation (`/api/dashboard/me/tokens/[id]`).
- **Role-Based Access Control & Collaboration (`src/app/api/dashboard/sessions/`)**
  - Supports `Role` and `SessionRole` permissions, public/private session visibility (`SessionAccess`), collaborator management (`/collaborators`), and session ownership transfer (`/transfer`).
- **Automated SFTP Provisioning & Sync Delivery (`sftp-credentials.ts`, `/api/sessions/[slug]/sync/`)**
  - Serves session assets, mandatory/optional sync trees, and manifests directly to the Rust launcher.
- **Operational Hardening & Observability**
  - Route-level rate limiting (`src/lib/rate-limit.ts`), security HTTP headers (`src/lib/http-headers.ts`), and launch-funnel telemetry (`TelemetryLaunchFunnel`, `TelemetrySyncResult`, `TelemetryLauncherError`).
  - Full **French / English** i18n routing (`src/lib/i18n/`).

---

## Project Structure

```text
├── prisma/
│   └── schema.prisma           # Users, Sessions, LauncherTokens, Telemetry models
├── src/
│   ├── app/api/                # Auth, Admin, Dashboard, Sync & Telemetry route handlers
│   └── lib/                    # Auth, Prisma client, rate limiter, i18n, launcher protocol
├── tests/                      # Node.js unit & protocol tests
├── Dockerfile                  # Production container image
└── .github/workflows/          # Quality CI (Prettier, ESLint, tsc, node --test)
```

---

## Local Development & Verification

### Prerequisites
- **Node.js `>= 20.9.0`**
- **PostgreSQL** instance

### Commands

```bash
# Install dependencies
npm ci

# Generate Prisma client & push schema
npm run db:generate
npm run db:push

# Run full quality suite (Prettier, ESLint, TypeScript, Unit Tests)
npm run check

# Start development server
npm run dev
```
