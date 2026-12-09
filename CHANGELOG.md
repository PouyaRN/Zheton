# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [1.4.0] - 2026-12-10

### Added

- Safari iOS PWA infrastructure (`IosInstallBanner.tsx`, `useVisualViewport.ts`, `persistenceGuard.ts`, `idbStateStore.ts`, `opfsMirror.ts`) with automatic IndexedDB + OPFS durable state hydration, 16px+ input zoom prevention, and `viewport-fit=cover` safe-area layout.
- Full Android-to-Web domain parity (`holdingPnl.ts` FIFO cost-basis & unrealized P&L, `reminderPlanner.ts` due-date & quiet-hours scheduling) and dual-format AES-256-GCM backup interoperability reading/writing both Android `MTBK` (`.mtbackup`) and Web `ZHTN` (`.zheton`) encrypted containers (`backupService.ts`).
- Apple Shortcuts `?sms=` bank SMS ingestion bridge (`smsBridge.ts`) with automatic URL scrubbing, native `<dialog>` E2EE Family Sync modal with offline SVG QR pairing (`#url=...` fragment), and 12-word recovery code Cloud Vault backup/restore (`FamilySyncModal.tsx`, `syncClient.ts`, `vaultClient.ts`).
- Local PBKDF2-SHA256 PIN & WebAuthn (`Face ID` / `Touch ID`) app lock with exponential lockout and background privacy curtain (`appLock.ts`, `AppLockGate.tsx`, `LockScreen.tsx`), dedicated RTL A4 print stylesheet (`PrintReport.tsx`), pure-TS `CompressionStream('deflate-raw')` `.xlsx` & UTF-8 BOM `.csv` workbook exports (`xlsxWriter.ts`, `exportService.ts`), and RFC 5545 `.ics` commitment reminders (`calendarIcs.ts`).
- Playwright WebKit (`iPhone 14` / `Safari iOS`) E2E matrix (`pwa/e2e-webkit/ios-safari.spec.ts`, `pwa-webkit` CI job) alongside 21 Vitest suites (118 tests) and 17 Cypress E2E specs.

### Changed

- Modularized `pwa/src/App.tsx` (from 3,432 lines to 622 lines) into cohesive feature modules under `pwa/src/features/` (`shared/`, `dashboard/`, `analytics/`, `commitments/`, `goals/`, `quickAdd/`), enforced by `appModularity.test.ts`.
- Compacted mobile `AppHeader` controls to fit 390px iPhone viewports with zero horizontal overflow.

### Fixed

- Split `rates-live.yml` and `rates-daily.yml` into separate `build` and `deploy` jobs (`needs: build`) to eliminate GitHub Pages artifact metadata race conditions.

### Security

- Upgraded `cypress` to `16.5.1` to remove vulnerable transitive `extract-zip` development dependencies.

## [1.3.1] - 2026-12-05

### Fixed

- Replaced placeholder text/dot symbols (`⌂`, `◔`, `•`, `◎`, `⌗`, `≡`, `▲`, `Au`) across Android Compose screens (`LitheShell.kt`, `ReportsUi.kt`, `UiIntelligence.kt`) with 12 bundled offline `VectorDrawable` icons (`ic_nav_*`, `ic_action_*`, `ic_ui_*`) and asset vector badges in Market Pulse.
- Fixed live Emami Coin rate lookup (`coin_emami`) and ETF rate keys (`etf_ayar`, `etf_afra`) in Android `LitheShell.kt` Market Pulse.
- Fixed GitHub Pages blank white screen on `https://pouyarn.github.io/Zheton/` by configuring relative `base: './'` in `pwa/vite.config.ts`, bundling `modam.woff2` relative to CSS, making `manifest.webmanifest` and `sw.js` (`zheton-shell-v2`) subpath-safe, and supporting `/Zheton/tools/*` in the calculators router.
- Filtered non-ASCII and non-alphanumeric upstream coin IDs (`VALID_COIN_ID_RE`) in `rates-pipeline` to prevent CoinGecko meme coins from breaking scheduled rate updates, and advanced `updatedAt` whenever core fiat/gold/USDT rates are fresh.
- Replaced CSP-blocked external Mascot image in PWA Analytics with an offline SVG icon and recaptured all 7 README screenshots at 2x resolution without cropping.

### Security

- Patched critical and high transitive npm vulnerabilities (`cross-spawn`, `ws`, `qs`, `uuid`) via workspace `overrides` in root `package.json`, eliminating all critical and production Dependabot alerts.

## [1.3.0] - 2026-11-18

### Added

- Cycle-aware `GoalKind.CAP` caps and `startsOn` in Android (`Goals.kt`, `Derived.kt`, `MainActivity.kt`) and `cycleWindow.ts` in PWA so monthly budgets align with payday anchors.
- Neobank Dark Mode with WCAG AA contrast and persistent theme toggle in the PWA (`index.css`, `tailwind.config.js`, `App.tsx`).
- Portable AES-256-GCM + PBKDF2 (600k iterations, AAD header, SHA-256) encrypted offline `.zheton` backup/restore in PWA (`backupService.ts`, `BackupModal.tsx`).
- Extended bank SMS parser support for `POL` instant transfer rail (`Channel.POL`), `PAYA`/`SATNA`, explicit fee separation, and purchase refunds (`Sms.kt`, `smsParser.ts`).
- Automated Android Lint gate (`app/lint.xml`, `./gradlew lintDebug`) and R8 minification/resource shrinking (`isMinifyEnabled = true`, `isShrinkResources = true`) with hardened ProGuard keep rules.
- Modularized `UiBankLogos.kt`, `MarketDrawer.tsx`, and `BackupModal.tsx`, plus 3 new Vitest files and 3 new Cypress E2E specs (`rates-refresh`, `theme-toggle`, `backup-export-import`).

### Changed

- Updated `SITE_ORIGIN`, `canonical`, `robots.txt`, and `sitemap.xml` URLs to `https://pouyarn.github.io/Zheton`.
- Patched Node dependencies (`vite` 7.3.8, `vitest` 4.1.12, `undici` 7.30.1, `sharp` 0.35.5, `source-map-js` 1.2.2) across workspace lockfiles to eliminate Dependabot security advisories.
- Bumped `kotlin` to `2.2.21`, `kotlinx-serialization-json` to `1.8.1`, and `zxing-core` to `3.5.4`.

## [1.2.0] - 2026-11-10

### Added

- Offline SVG icon system (`iconMap.ts`, 14 Android `VectorDrawable`s) with zero external font CDNs and zero Unicode emojis.
- Cryptographically signed live market rates pipeline (`rates-pipeline/`) using ECDSA P-256 (`SHA-256` IEEE-P1363) verified by both Android (`RatesSignatureVerifier`) and PWA (`WebCrypto`).
- Headless Electron Cypress E2E test suite (11 specs) and Android security hardening tests (`SecurityHardeningTest.kt`).

## [1.1.0] - 2026-10-30

### Added

- Monthly budget and daily share: Home shows how much is safe to spend today. (#3)
- Category suggestion in quick add, learned from the ledger history. (#5)
- Per-bank SMS freshness and 30-day in/out flow on the Accounts screen. (#8)
- Purchase lots for holdings, with cost basis, profit/loss and stored daily rate history. (#10)
- Per-asset price alerts, checked in the background and delivered as notifications. (#11)
- Month-over-month report data. (#14)
- Search, category chips, bubble gauge and arbitrage radar on the full rate list.
- SMS ledger with a durable message store and re-derivation on parser updates, manual entries,
  filters and bulk edits, goals, commitments (BNPL, installments, Sayad checks).
- Two editions from one source: `full` and `lite` (assets only), installable side by side.
- Optional end-to-end encrypted family sync and encrypted backup vault (`sync/`), browser
  companion (`pwa/`), PDF/Excel report export, reminders, home-screen widgets and a quick-add
  tile.

### Changed

- New design: the canvas design system, with shared tokens and components (`CanvasKit`), a
  five-tab floating nav, and rebuilt Home (dark and light), Ledger, Assets, Asset detail,
  Accounts, Quick add and Report screens. (#2, #4, #6, #7, #9, #12, #13, #15, #16)
- Product renamed to Andis.
- `versionCode` is now `2_000_001_000 + commit count`, above every APK already shipped.

### Fixed

- Backups now include purchase lots, budget, price alerts and daily rates (backup schema 2). (#17)
- Day change is no longer shown when only cash is priced.
- Readable contrast in every theme palette.

## [1.0.4] - 2026-08-04

### Changed

- The in-app update downloads the APK directly instead of linking to github.com.
- Better Refah Bank detection.

### Fixed

- Release builds hardened; untrusted data is validated.
- Coin letters no longer show through transparent logos while scrolling.

## [1.0.3] - 2026-08-04

### Fixed

- 1.0.2 crashed on start because R8 removed a constructor WorkManager needs.
- Bank inbox is read off the UI thread, one scan at a time.
- Confirming a bank's new sender no longer drops hand-set balances.
- Typed input survives rotation and theme changes.

### Added

- The release workflow launches the APK on an emulator before publishing.

## [1.0.2] - 2026-08-03

### Added

- Tehran Stock Exchange symbols priced from TSETMC.
- Silver, and سکه پارسیان by size.
- Home-screen widget with its own lock, and a daily background snapshot of the total.
- Mellat, Resalat banks; crypto network icons; a `dev` build type.

### Changed

- Rates served from `rates.muchtoman.com`, since `workers.dev` is filtered in Iran.

## [1.0.1] - 2026-08-01

### Added

- Balances from public wallet addresses, and custom labels for holdings.
- Lettered SMS sender ids, more banks and their logos.

### Changed

- Redesigned UI, set in the Modam variable font.

## [1.0.0] - 2026-07-27

Initial release.

[1.3.0]: https://github.com/PouyaRN/Zheton/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/PouyaRN/Zheton/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/PouyaRN/Zheton/compare/v1.0.4...v1.1.0
[1.0.4]: https://github.com/PouyaRN/Zheton/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/PouyaRN/Zheton/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/PouyaRN/Zheton/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/PouyaRN/Zheton/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/PouyaRN/Zheton/releases/tag/v1.0.0
