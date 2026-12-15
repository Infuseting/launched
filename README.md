# Launched — Desktop Runtime & Sync Engine

Cross-platform desktop launcher built with **Rust (Tauri v2)** and **React 19 / TypeScript**, designed for isolated modded Minecraft session management, OS-native secret storage, and deterministic file synchronization.

Companion web platform: **[launched-site](https://github.com/Infuseting/launched-site)**

---

## Architecture

```mermaid
flowchart LR
    UI["React 19 + TypeScript UI"] -->|Tauri IPC Commands| Core

    subgraph Core["Rust Core (src-tauri)"]
        Auth["Auth & Secrets (DPAPI / Keyring)"]
        Sync["Sync & Conflict Engine"]
        Install["Multi-Loader Installer (Mojang / Forge / NeoForge / Fabric)"]
        Launch["JVM / Classpath / Launch Builder"]
        RPC["Discord Rich Presence IPC"]
    end

    Auth -->|Deep-Link Token Exchange| Web["launched-site API"]
    Auth -->|Device / OAuth Flow| MS["Microsoft / Xbox Live"]
    Sync -->|Integrity-Checked Downloads| Web
    Install -->|SHA-1 / SHA-256 Verification| Mojang["Mojang & Maven Mirrors"]
```

---

## Key Engineering & Security Features

- **OS-Native Credential Storage (`src-tauri/src/auth/secure_storage.rs`, `secrets.rs`)**
  - **Windows:** encrypts tokens at rest using **Win32 DPAPI** (`windows-sys`).
  - **macOS / Linux:** stores credentials in the native **OS Keyring** (`apple-native` / `secret-service`).
- **Dual Authentication & Deep-Link Handshake (`auth/`, `tauri-plugin-deep-link`)**
  - Supports Microsoft/Minecraft OAuth and Discord-backed `launched-site` session exchange via custom URI deep links.
- **Multi-Loader Installation & Launch Engine (`core/install/`, `core/launch/`)**
  - Supports **Vanilla (Mojang)**, **Forge**, **NeoForge**, and **Fabric**.
  - Parallel download engine (`tokio` + `reqwest`) with `SHA-1` / `SHA-256` / `MD5` verification, file locking (`fs2`), Java runtime discovery, and JVM/classpath rule evaluation.
- **Deterministic Sync & Conflict Handling (`core/sync.rs`, `sync_conflicts.rs`, `optional_files.rs`)**
  - Synchronizes mandatory and optional mods/assets per session while detecting local overrides and conflicts.
- **Native Integrations & Auto-Update**
  - Discord Rich Presence IPC (`core/discord_presence/`), seasonal tray/icon theming, and signed updates via `tauri-plugin-updater`.

---

## Project Structure

```text
├── src/                        # React 19 + TypeScript + Tailwind CSS v4 frontend
├── tests/                      # Node.js unit tests (deep-links, controller, build-icon)
├── src-tauri/
│   ├── src/
│   │   ├── auth/               # Microsoft/Discord OAuth, DPAPI & OS Keyring storage
│   │   ├── commands/           # Tauri IPC command handlers
│   │   └── core/               # Download engine, mod-loader installers, JVM builder, sync, RPC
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
