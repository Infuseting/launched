# Launched — Desktop Runtime & Sync Engine

Cross-platform desktop launcher built with **Rust (Tauri v2)** and **React 19 / TypeScript**, designed for isolated modded Minecraft session management, OS-native secret storage, OAuth2 PKCE authentication, and deterministic file synchronization.

Companion web platform: **[launched-site](https://github.com/Infuseting/launched-site)**

---

## Architecture

```mermaid
flowchart LR
    UI["React 19 + TypeScript UI"] -->|Tauri IPC Commands| Core

    subgraph Core["Rust Core (src-tauri)"]
        Auth["Auth (Microsoft PKCE + Loopback / Discord) & DPAPI / Keyring"]
        Sync["Sync & Conflict Engine"]
        Install["Multi-Loader Installer (Mojang / Forge / NeoForge / Fabric)"]
        Launch["JVM / Classpath / Launch Builder"]
        Skin["Skin & Cape Studio + Telemetry (Opt-Out)"]
        RPC["Discord Rich Presence IPC"]
    end

    Auth -->|Deep-Link Token Exchange| Web["launched-site API"]
    Auth -->|OAuth2 PKCE + Loopback Callback| MS["Microsoft / Xbox Live"]
    Sync -->|Integrity-Checked Downloads| Web
    Install -->|SHA-1 / SHA-256 Verification| Mojang["Mojang & Maven Mirrors"]
```

---

## Key Engineering & Security Features

- **OS-Native Credential Storage (`src-tauri/src/auth/secure_storage.rs`, `secrets.rs`)**
  - **Windows:** encrypts tokens at rest using **Win32 DPAPI** (`windows-sys`).
  - **macOS / Linux:** stores credentials in the native **OS Keyring** (`apple-native` / `secret-service`).
- **OAuth2 PKCE + Loopback & Deep-Link Auth (`auth/microsoft.rs`, `auth/loopback.rs`, `auth/discord.rs`)**
  - **Microsoft / Xbox Live:** browser OAuth2 with **PKCE (`S256`)** and a local ephemeral **loopback HTTP listener** (`loopback.rs`), with manual OAuth link copy fallback (`OAuthUrlActions.tsx`).
  - **Discord / Launched Account:** deep-link session token exchange (`tauri-plugin-deep-link`) with multi-account switching (`AccountSwitcher.tsx`).
- **Multi-Loader Installation & Launch Engine (`core/install/`, `core/launch/`)**
  - Supports **Vanilla (Mojang)**, **Forge**, **NeoForge**, and **Fabric**.
  - Parallel download engine (`tokio` + `reqwest`) with `SHA-1` / `SHA-256` / `MD5` verification, file locking (`fs2`), Java runtime discovery, and JVM/classpath rule evaluation.
- **Deterministic Sync & Conflict Handling (`core/sync.rs`, `sync_conflicts.rs`, `optional_files.rs`)**
  - Synchronizes mandatory and optional mods/assets per session while detecting local overrides and conflicts.
- **3D Skin & Cape Studio, Presence & Opt-Out Telemetry**
  - Interactive 3D skin/cape wardrobe (`src/components/skin/`, `core/skin.rs`), Discord Rich Presence IPC (`core/discord_presence/`), anonymous aggregated telemetry with user opt-out (`core/telemetry.rs`), and signed updates via `tauri-plugin-updater`.

---

## Project Structure

```text
├── src/
│   ├── components/             # React 19 UI, auth modals, settings, 3D skin/cape studio
│   └── lib/                    # Seasonal theming & frontend helpers
├── tests/                      # Node.js unit tests (deep-links, controller, build-icon)
├── src-tauri/
│   ├── src/
│   │   ├── auth/               # Microsoft PKCE + loopback, Discord OAuth, DPAPI & Keyring
│   │   ├── commands/           # Tauri IPC command handlers
│   │   └── core/               # Download engine, mod-loader installers, JVM, sync, skin, telemetry, RPC
│   └── tests/                  # Rust integration & smoke tests
└── .github/workflows/          # Quality (lint, tsc, clippy, rustfmt, tests) & Release CI
```

---

## Local Development & Verification

### Prerequisites
- **Node.js** + **npm**
- **Rust toolchain** (`1.77.2+`, with `rustfmt` and `clippy`)
- **Java 21** (for launch smoke tests)

### Commands

```bash
# Install frontend dependencies
npm ci

# Run frontend checks (Prettier, ESLint, TypeScript, Node tests, Vite build)
npm run check

# Run Rust checks & integration tests
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
cargo test --manifest-path src-tauri/Cargo.toml

# Start Tauri desktop app in dev mode
npm run dev:app
```
