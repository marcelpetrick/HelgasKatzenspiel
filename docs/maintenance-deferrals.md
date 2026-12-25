<!-- SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it> -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# Maintenance deferrals

## HK-DEP-01 · TypeScript 7

- **Status:** Open. Keep TypeScript 6.0.3 until the lint toolchain declares TypeScript 7 support.
- **Evidence:** Rechecked on 2026-12-25. TypeScript 7.1.2 is available. The runtime TypeScript peer
  range of `typescript-eslint` 8.77.0, the newest release, is still `>=4.8.4 <6.1.0`.
- **Impact:** Development tooling. Installing with a forced peer dependency could undermine
  type-aware linting. npm audit found no vulnerability in the retained compiler.
- **Next review:** Check the peer range at the next `typescript-eslint` release, then run the
  full pipeline before upgrading.

## HK-DEP-02 · TypeScript ESLint and Babylon.js materials

- **Status:** Open. Keep `typescript-eslint` 8.72.2 with the patched minimatch override.
- **Evidence:** Versions 8.73.0, 8.74.0, and 8.75.0 each reported 55
  `no-unsafe-class-instance-assignment` errors for Babylon.js materials. Rechecked on 2026-12-25:
  8.77.0 with Babylon.js 9.40.0 still reports the same 55, plus one `no-unnecessary-type-assertion`
  in `src/core/game.ts`. TypeScript accepts the assignments, and the local factory calls Babylon.js
  material constructors. Likely cause: Babylon.js declares `StandardMaterial` on top of a mixin whose
  type is an intersection, and the rule looks for the base class `Material` only through classes and
  interfaces.
- **Impact:** Development tooling. Forcing the update would break lint. The retained lint
  version keeps the rule enabled and npm audit passes with minimatch 11.0.23. Without the override,
  8.72.2 resolves the vulnerable minimatch 10.2.6.
- **Next review:** Retest with the next lint or Babylon.js release and remove the override
  once the installed dependency tree resolves a patched minimatch without it.

## HK-DEP-03 · KaTeX in Markdown lint

- **Status:** Mitigated with a scoped override to KaTeX 0.19.1.
- **Evidence:** `micromark-extension-math` 3.1.0 declares `katex: ^0.16.0`. That range
  selects a version affected by [GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7).
  Markdown lint and npm audit pass with the patched version. Rechecked on 2026-12-25:
  `micromark-extension-math` 3.1.0 is still the newest release and `markdownlint-cli2` 0.25.0 still
  uses it. Without the override a fresh install resolves the affected KaTeX 0.16.47.
- **Impact:** Development tooling only. The override preserves current Markdown linting.
- **Next review:** Remove the override once `micromark-extension-math` allows a patched version
  and a fresh install and audit pass.

## HK-DEP-04 · Stryker dependencies

- **Status:** Mitigated with scoped overrides to minimatch 11.0.23 and qs 6.17.2.
- **Evidence:** `@stryker-mutator/core` 10.2.0, the newest release, uses minimatch `~10.2.4`, affected by
  [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and
  [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4). Its `typed-rest-client` 2.3.1
  pins qs 6.15.1, affected by [GHSA-q8mj-m7cp-5q26](https://github.com/advisories/GHSA-q8mj-m7cp-5q26) and
  three more advisories. npm audit passes with the overrides.
- **Impact:** Development tooling only; the game does not contain these packages.
- **Next review:** Remove the overrides once a Stryker release resolves patched versions by itself.

## HK-BROWSER-05 · Missing ground and houses in Chromium 161

- **Status:** Open. No change in the game; wait for a fix in Chromium or Babylon.js.
- **Evidence:** Seen on 2026-12-25 on Linux with an Intel Iris Xe and OpenGL (`--use-angle=gl`). Chromium
  161.0.8219.4, which Playwright 1.66.1 installs, refuses the shadow shader of Babylon.js 9.40.0 and 9.39.0 with
  "sampler count is above the per-stage limit". The named parameter is a list of 64 vectors, not a sampler, and
  renaming it changes nothing. The ground, the bushes and the houses are then not drawn. The same Chromium
  draws everything with Vulkan and in software, and so does Google Chrome 159.0.8154.112 with OpenGL.
- **Impact:** None in Chrome 159. If Chrome 161 is released with this fault, players whose browser uses OpenGL
  see a garden without ground and houses. The automated tests draw in software and do not notice it.
- **Alternatives:** Replace the unused part of the shadow shader in the game. That would depend on the inner
  text of Babylon.js and could break with every update.
- **Next review:** At the next Babylon.js or Playwright update, and at the latest when Chrome 161 is released:
  start the game in that browser with a real graphics card. If the ground is missing, use the alternative.
