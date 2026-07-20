# Bug Reproducer

## ✅ FIX_PROVEN — Bug reproduced and fix proven

> The same four focused tests changed from failing to passing; the full unit, type, build, production, and browser checks passed.

**Project:** Tempo piano performance analysis MVP  
**Bug:** Gemini quota exhaustion stalls and exposes a generic fallback

**Environment:** Windows, Node.js 24.11.1, React 19.2.7, Google GenAI SDK 2.12.0, Vitest 4.1.10, Playwright 1.61.1, Railway production

**Generated:** 2026-07-20

## Original report

The user observed a generic AI Coach result labeled as Tempo prepared coach notes and asked whether the product had returned a normal summary. Public diagnostics repeatedly returned fallback only after 25.5 seconds.

| Contract | Expected | Actual |
|---|---|---|
| Observed behavior | Gemini remains the primary provider, but quota failure yields a specific useful prepared report promptly and the product UI does not expose implementation labels. | The exhausted Gemini free-tier quota triggered SDK retries until the 25-second service timeout, then displayed generic fallback copy with a prepared-notes implementation label. |

## Minimal reproduction

Two public POST requests each took about 25.5 seconds and returned source fallback. A direct SDK diagnostic reported 429 RESOURCE_EXHAUSTED for the 20-request free-tier quota; configuring one HTTP attempt returned the same 429 in 397 ms. Four focused tests then asserted fail-fast request configuration, detailed server and browser fallback facts, and absence of implementation copy.

**Confirming signal:** The approved focused command failed four tests for the exact predicted missing configuration, generic fallback, and visible implementation label.

### Reproduction files approved at Gate 1

- [gemini-feedback-provider.test.ts](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/server/services/gemini-feedback-provider.test.ts:19>) — Requires one SDK HTTP attempt.
- [FinalReport.test.tsx](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/client/components/FinalReport.test.tsx:26>) — Requires a clean fallback presentation without implementation labels.
- [feedback-api.test.ts](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/client/api/feedback-api.test.ts:13>) — Requires the detailed prepared browser fallback.
- [session-schema.test.ts](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/shared/session-schema.test.ts:100>) — Requires committed fallback grounding in exact demo facts.
- [demo.spec.ts](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/tests/e2e/demo.spec.ts:3>) — Covers the detailed fallback and clean presentation in Chromium.

## Red to green evidence

| Evidence | Before fix | After fix |
|---|---:|---:|
| Exit code | 1 | 0 |
| Timed out | False | False |
| Duration | 9,800 ms | 7,100 ms |
| Same command | — | True |
| Broader suite | — | passed |

### Before — failing evidence

```text
Four test files failed: the Gemini request lacked one-attempt HTTP retry configuration, fallback implementation copy remained visible, the browser fallback used a generic headline, and the committed fallback omitted exact 94.4%, 96.1%, 93.7%, measure 28, D#2, and B2 facts. 4 failed, 25 passed.
```

### After — fixed evidence

```text
All 4 focused test files passed; 29 tests passed.
```

## Root cause

The Gemini free-tier request quota was exhausted. Google GenAI SDK 2.12.0 retries 429 responses by default, so the service did not reach its fallback until cancellation at 25 seconds. Both prepared fallback copies were intentionally safe but too generic for the demo, and FinalReport exposed their implementation source.

## Approved fix

Configured one SDK HTTP attempt, replaced both prepared fallback copies with validated coaching grounded in the immutable demo metrics and error facts, and removed provider/fallback implementation labels from FinalReport while preserving source fallback in the API contract.

**Why this is causal:** A one-attempt diagnostic returned the real 429 in 397 ms, and the built production service returned the new detailed fallback in 466 ms under the same exhausted quota. The new content and presentation directly replace the generic visible result.

### Production files approved at Gate 2

- [gemini-feedback-provider.ts](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/server/services/gemini-feedback-provider.ts:58>) — Disables repeated SDK attempts for the structured Gemini request.
- [fallback-feedback.json](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/data/demo-session/fallback-feedback.json:1>) — Provides detailed validated prepared coaching for the demo session.
- [feedback-api.ts](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/client/api/feedback-api.ts:3>) — Provides the matching detailed last-resort browser fallback.
- [FinalReport.tsx](<C:/Users/Денис/Desktop/Всякое вайбкодинг/Тестовое задание музыкальное/client/components/FinalReport.tsx:23>) — Renders coaching without provider or fallback implementation labels.

## Verification

| Check | Status | Evidence |
|---|---|---|
| Focused regression | ✅ passed | Same command: 4 failed and 25 passed before; all 29 passed after. |
| Vitest | ✅ passed | 74 tests in 11 files passed. |
| TypeScript | ✅ passed | pnpm typecheck passed. |
| Production build | ✅ passed | pnpm build passed; client bundle index-DftarTsr.js generated. |
| Quota-path production smoke | ✅ passed | Real exhausted quota returned detailed fallback in 466 ms with three focus areas. |
| Playwright | ✅ passed | Prepared correction, completion, detailed fallback, and clean presentation passed in 3.4 seconds. |

## Reproduce

```bash
pnpm vitest run server/services/gemini-feedback-provider.test.ts client/components/FinalReport.test.tsx client/api/feedback-api.test.ts shared/session-schema.test.ts
```
```bash
pnpm test
```
```bash
pnpm typecheck
```
```bash
pnpm build
```
```bash
$env:GEMINI_API_KEY=' '; pnpm test:e2e
```

## Limitations

- The external Gemini free-tier quota remains exhausted; live Gemini responses resume only after quota recovery or billing changes.
- The prepared fallback is intentionally specific to this accepted one-video MVP.

## Residual risks

- Gemini latency and availability remain external dependencies, but they no longer block a specific usable demo report.
- A future arbitrary-upload product must generate session-specific fallback content instead of using this prepared copy.

## Notes

- Gemini remains the primary provider and validated Gemini responses continue to be cached in memory.
- The API still reports source fallback honestly; only internal implementation labels were removed from the user interface.
- No deterministic metrics, correction events, analysis artifacts, or secrets changed.

---

Generated by `$bug-reproducer`. A fix is proven only by the same red-to-green reproducer plus relevant broader checks.
