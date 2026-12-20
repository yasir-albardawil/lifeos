# LifeOS

**Standalone native iPhone app (no server or subscription):** [LifeOS for iOS — build and install](ios-native/README.md). The original web and sync projects remain below.

An owner-only personal fitness tracker built on Laravel for Rust 0.4, Halogen 0.4.1 (React renderer), Inertia, React TypeScript, Tailwind CSS 4 and SQLite. No Herd or ServBay required.

## Features

- Owner-only access, using the Laravel/Halogen session authentication and policy stack.
- Log and edit walking, running and cycling sessions with date, distance in meters, duration in seconds, optional calories and heart-rate readings, perceived effort and notes.
- Track weight and optional waist measurements.
- Define flexible weekly activity-minute goals. If several goals are active, the latest one drives the dashboard.
- Last-seven-day activity, distance over the last 30 days, weighted walking pace and speed, latest weight, and goal progress.
- Distance, pace and weight charts. No medical score or predicted health outcomes.
- Responsive, bilingual (Arabic RTL and English) Tailwind workspace with custom login, overview, activity log, body metrics, goals and insights.
- Add, edit, and delete records through the existing Halogen resource actions, with convenient kilometers and minutes inputs.
- Filter activities, switch 7/30-day summaries, and export a JSON summary of displayed records. The original Halogen panel remains available for administration. The language button switches the custom workspace between English (LTR) and Arabic (RTL) and remembers the choice in the current browser; only the language preference is stored locally.

This is a single-owner local-first application. There is no public account registration or multi-tenant sharing. Records are intentionally not seeded with personal information.

## Installation on Intel macOS

Requirements: Intel-compatible macOS, Apple command-line tools, Rust 1.99+ (stable), Node 24 LTS, npm and Git. The following commands use native Intel-compatible tooling; an Intel Mac itself was not used to test them.

Install command-line tools if missing:

```sh
xcode-select --install
```

Install Rust from rustup if needed and the official Laravel CLI:

```sh
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup update stable
curl -fsSL https://laravel.com/install.sh | sh
export PATH="$HOME/.laravel/bin:$HOME/.cargo/bin:$PATH"
rustc --version
laravel --version
node --version
```

If you already have an older Herd or Composer installer, the new Laravel CLI must appear first in PATH. Download Node LTS for macOS x64 from https://nodejs.org/ if needed.

From the project directory:

```sh
npm ci
laravel key:generate
```

Edit the generated `.env` file. Set `LIFEOS_OWNER_EMAIL` to your own email address. Keep the generated APP_KEY private. SQLite is preconfigured with `DATABASE_URL=sqlite://storage/app/database.sqlite?mode=rwc`.

```sh
laravel migrate
laravel make:halogen-user --name "Owner" --email YOUR_EMAIL --verified
laravel dev
```

Enter a strong password when prompted. Open http://127.0.0.1:8000 and sign in to the Tailwind workspace. The original Halogen management panel is at http://127.0.0.1:8000/admin. The owner's verified email must match the configured value. No database server is required.

For an existing installation, do not regenerate APP_KEY or overwrite .env. Run migrations after updating.

## Development

```sh
cargo fmt --check
cargo check --locked
cargo test --locked
npm run types:check
npm run test:frontend
npm run build
```

`laravel dev` runs the backend, queue worker and frontend tooling with automatic rebuilding. The initial compilation can take several minutes, especially on older Intel hardware.

## Frontend architecture

The workspace uses the existing session-protected Halogen Inertia resource endpoints, with CSRF and version negotiation centralized in `resources/js/lifeos/panel.ts`. No database or authentication duplication is needed. The workspace loads record pages in memory, not persistent browser storage. Updating Halogen requires rerunning the frontend integration test because the adapter is tied to the tested 0.4.1 page contract.

To test real CRUD operations, provision a **separate disposable** LifeOS instance with an empty database and test owner, then set `LIFEOS_TEST_URL`, `LIFEOS_TEST_EMAIL`, and `LIFEOS_TEST_PASSWORD` in the terminal and run `npm run test:integration`. Never target your actual fitness database. The test includes authentication, validation, create/update/delete and logout for the three resource types.

## Privacy and backups

- Never commit `.env`, credentials, SQLite files or live fitness records.
- Health information is stored in a local SQLite file, not encrypted at rest by the application. Use macOS FileVault and secure your account.
- Stop the application before copying the database for backup; also preserve the encryption key securely, separately from the repository.
- Keep local-only use until TLS, secure cookies, verified ownership, backups and a full security review are in place. Do not expose the development server publicly.
- The charts are descriptive, not diagnostic; missing readings stay unknown.
- Frameworks are pre-1.0; Cargo.lock and package-lock.json pin dependency resolution.

References: [Laravel Rust installation](https://laravel.com/rust/docs/installation), [Halogen installation](https://halogenhq.dev/rust/docs/main/getting-started/installation).

## Apple Health integration

See [Apple Health setup (English and Arabic)](ios/README.md) for the free XML import, the native SwiftUI companion, signing limitations, and the private HTTPS sync API. The Apple Health tab keeps manual records, native samples and XML imports separate to avoid double-counting. No health information is included in this repository.

## Install the website on an iPhone (free)

Use the private HTTPS address of your running LifeOS server (not the GitHub repository URL and not localhost on the iPhone). Open it in Safari, tap Share → Add to Home Screen, enable Open as Web App if offered, and tap Add. The branded web app opens in standalone mode. It requires a connection to your server and intentionally does not cache private health data offline. Safari cannot access native HealthKit; use the SwiftUI companion or XML import instead. See [iOS setup](ios/README.md) for signing and private HTTPS configuration.

## Mobile quality checks

The Mobile and browser QA workflow uses a disposable synthetic SQLite database to exercise the HTTP CRUD integration, Chromium desktop and WebKit iPhone-sized views (English and Arabic), Apple Health import and replay, and the SwiftUI simulator build/tests. Inspect Actions for screenshots and results. Real iPhone signing, permission grants and background HealthKit delivery still require physical-device testing.
