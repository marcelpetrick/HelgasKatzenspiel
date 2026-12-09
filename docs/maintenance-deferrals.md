<!-- SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it> -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# Maintenance deferrals

## HK-DEP-01 · TypeScript 7

- **Status:** Open. Keep TypeScript 6.0.3 until the lint toolchain declares TypeScript 7 support.
- **Evidence:** TypeScript 7.0.2 is available. The runtime TypeScript peer range of
  `typescript-eslint` 8.75.0 is `>=4.8.4 <6.1.0`.
- **Impact:** Development tooling. Installing with a forced peer dependency could undermine
  type-aware linting. npm audit found no vulnerability in the retained compiler.
- **Next review:** Check the peer range at the next `typescript-eslint` release, then run the
  full pipeline before upgrading.

## HK-DEP-02 · TypeScript ESLint and Babylon.js materials

- **Status:** Open. Keep `typescript-eslint` 8.72.2 with the patched minimatch override.
- **Evidence:** Versions 8.73.0, 8.74.0, and 8.75.0 each reported 55
  `no-unsafe-class-instance-assignment` errors for Babylon.js materials. TypeScript accepts
  the assignments. The local factory calls Babylon.js material constructors.
- **Impact:** Development tooling. Forcing the update would break lint. The retained lint
  version keeps the rule enabled and npm audit passes with minimatch 11.0.12.
- **Next review:** Retest with the next lint or Babylon.js release and remove the override
  once the installed dependency tree resolves a patched minimatch without it.

## HK-DEP-03 · KaTeX in Markdown lint

- **Status:** Mitigated with a scoped override to KaTeX 0.19.1.
- **Evidence:** `micromark-extension-math` 3.1.0 declares `katex: ^0.16.0`. That range
  selects a version affected by [GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7).
  Markdown lint and npm audit pass with the patched version.
- **Impact:** Development tooling only. The override preserves current Markdown linting.
- **Next review:** Remove the override once `micromark-extension-math` allows a patched version
  and a fresh install and audit pass.
