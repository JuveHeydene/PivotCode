# PivotCode — AI-native no-code / low-code platform

> Research Master's thesis, National Advanced School of Engineering of Yaoundé (ENSPY), 2025–2026.

**Research question:** can a non-technical user go from a plain-language description to a working, *maintainable* business application?

Most no-code tools trap users: when the application grows, it has to be rebuilt from scratch by developers. PivotCode avoids this lock-in with a single **pivot model**:

- **No-code for business users** — describe the application in plain language or draw it in the visual editor; it runs immediately.
- **Low-code for developers** — when the application grows, export clean, readable source code generated from the same model and keep working on it. No rewrite.

## How it works

```text
 Plain-language description ----> AI modelling assistant (LLM, schema-constrained)
                                           |
 Visual editor (drag, resize, pages) ----> |
                                           v
                              PIVOT MODEL  (JSON, validated by JSON Schema)
                       entities · relations · views · rules · pages · theme
                                           |
               +---------------------------+---------------------------+
               v                           v                           v
        Live renderer               React generator              Vue generator
     (run the app now)            (exported source code)      (exported source code)
```

The pivot model is technology-independent: every target (live rendering, React, Vue, and later a NestJS back end) is a separate generator reading the same model (Visitor pattern), so adding a target never touches the editor.

## Repository layout

| Package | Role |
|---|---|
| `packages/noyau` | Core: pivot model types and operations |
| `packages/schema-json` | JSON Schema of the pivot model and validation |
| `packages/format-imbrique` | Nested exchange format (import / export) |
| `packages/rendu-web` | Live web renderer |
| `packages/generateur-react` | React code generator |
| `packages/generateur-vue` | Vue code generator |
| `apps/editeur` | Visual editor (components, free placement, resize, pages, navigation, theme) |
| `docs/` | Analysis, design and one folder per development phase |

## Status

| Capability | Status |
|---|---|
| Pivot model + JSON Schema validation | Implemented |
| Visual editor: components, free zone, fine placement, resize | Implemented |
| Pages, navigation, themes | Implemented |
| React and Vue code export | Implemented |
| AI text-to-model (LLM with schema-constrained output + repair loop) | Thesis work — see [GUIDE.md](GUIDE.md), phase 5 |
| NestJS back-end generator + shared behaviour tests (interpreted vs. exported app) | Thesis work — see [GUIDE.md](GUIDE.md), phase 4 |

## Getting started

```bash
pnpm install
pnpm dev          # visual editor
pnpm test         # all packages
pnpm typecheck
```

Requires Node.js and pnpm (version pinned in `package.json`).

## Author

Adriel Juve SALONG — [github.com/JuveHeydene](https://github.com/JuveHeydene)
