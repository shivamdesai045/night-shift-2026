# Dependency Night Watch

Dependency Night Watch is a TypeScript Omega crew for cautious npm dependency maintenance. It uses four Omega agents:

- **Scout** discovers outdated npm packages and orders patch, minor, then major updates.
- **Guard** evaluates vulnerabilities, typosquatting, package age, maintainer changes, install scripts, URLs, domains, and untrusted text.
- **Updater** handles one `SAFE` package at a time on a local Git branch and invokes `tirion --prompt`.
- **Gatekeeper** requires tests and the SonarQube quality gate before an explicitly enabled PR operation.

Only `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory` are used. No `@omega/*` package is installed.

## Prerequisites

- Node.js 22.18+
- npm and Git
- Tirion CLI
- SonarQube and `sonar-scanner` for real quality gates
- GitHub CLI (`gh`) for explicitly enabled production PR creation

## Setup

```powershell
npm install
Copy-Item .env.example .env
notepad .env
npm run typecheck
npm test
npm run test:coverage
```

`.env` is ignored. Never put real tokens in `.env.example`, source files, tests, or `runs/`. Every run log and report is redacted before it is written.

The default Guard allowlist is:

```text
registry.npmjs.org,api.osv.dev,github.com
```

Override it with `GUARD_DOMAIN_ALLOWLIST`; use `GUARD_DOMAIN_BLOCKLIST` for explicit denials. Any unavailable Guard check produces `CAUTION`, never `SAFE`. Changelogs, READMEs, and other fetched text are treated as untrusted data, and AI-directed instructions are flagged.

## Commands

```powershell
npm run start -- run
npm run start -- resume
npm run start -- resume --run-id <run-id>
npm run start -- continuous
npm run start -- continuous --max-cycles 3
npm run start -- rescout
npm run start -- status
npm run start -- report
```

Continuous mode uses `CYCLE_INTERVAL_MS` and can run for six hours or more. It rescans each cycle, persists Omega checkpoints and memory, writes redacted timestamps beneath tracked `runs/`, and locally commits run evidence. `runs/` is intentionally tracked; `state/` and `coverage/` are ignored.

## Safety and side effects

The recovery source of truth is Omega's workflow checkpoint API plus `@future-agi/omega-memory`. The JSONL audit log is supplementary. The package stages are:

```text
queued -> guard_cleared -> branch_made -> tirion_done -> tests_passed -> sonar_passed -> pr_opened
```

Build and test mode never pushes to GitHub and never opens a real PR. Keep this setting disabled while developing:

```powershell
$env:ALLOW_EXTERNAL_SIDE_EFFECTS="false"
npm test
```

A production operator must explicitly opt in before a branch push or `gh pr create`:

```powershell
$env:ALLOW_EXTERNAL_SIDE_EFFECTS="true"
npm run start -- run
```

## Folder structure

```text
dependency-night-watch/
├── .env.example
├── .gitignore
├── README.md
├── package.json
├── package-lock.json
├── sonar-project.properties
├── src/
│   ├── agents/               # Scout, Guard, Updater, Gatekeeper
│   ├── integrations/         # Git, npm, Tirion, SonarQube, GitHub boundaries
│   ├── logging/              # redacted events and reports
│   ├── orchestration/        # Omega crew and continuous runner
│   ├── policies/             # queue ordering
│   ├── safety/               # Guard checks
│   └── state/                # Omega checkpoint/memory adapter and audit seam
├── test/
├── runs/                     # tracked redacted evidence and morning reports
├── state/                    # ignored runtime state
└── coverage/                 # ignored LCOV and coverage output
```

## Verification

`npm run test:coverage` writes `coverage/lcov.info`, and `sonar-project.properties` points SonarQube to it. Milestones are committed locally after typecheck and tests. No build step pushes or creates a real PR.
