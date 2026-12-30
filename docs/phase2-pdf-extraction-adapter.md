# Semester Quest Phase 2, Step 2: PDF extraction adapter

**Status:** Complete
**Branch:** `main`
**Date:** 2026-12-30
**Scope:** Worker extraction adapter only. No R2, D1, routes, frontend, authentication, Gemini, or deployment changes.

## Implementation decision

The Worker now has a reusable `unpdf`-based extraction adapter at `worker/src/pdf/extractor.ts`. It converts validated PDF bytes into deterministic page-level records and diagnostics. It does not import `pdfjs-serverless`, and no Worker request handler imports the adapter yet.

The adapter uses the configured initial limits:

- Maximum file size: 5 MiB.
- Maximum pages: 50.
- Minimum useful text: 200 non-whitespace characters.

These limits are configurable per call through a partial limits object. Explicitly undefined values fall back to the defaults.

## Adapter interface

The main entry point is:

```ts
extractPdf(
  input: Uint8Array,
  configuredLimits?: Partial<PdfExtractionLimits>,
): Promise<PdfExtractionResult>
```

The result contains:

```ts
interface PdfExtractionResult {
  pageCount: number
  textLength: number
  rawTextLength: number
  inspectedTextLength: number
  pages: ExtractedPdfPage[]
}

interface ExtractedPdfPage {
  pageNumber: number
  text: string
  rawTextLength: number
  textLength: number
  inspection: {
    textLength: number
    invisibleTextLength: number
    imageCount: number
    imageCoverage: number
  }
}
```

`pageNumber` is assigned from the ordered `extractText` page array starting at 1. The page text is kept as returned by `unpdf`, including its page-level line breaks. The adapter does not reorder, merge, or silently omit pages.

Before parsing, it checks the `%PDF-` signature and byte limit. After document loading, it checks the page limit. It then calls `extractText` and `inspectPages` on the same document proxy and requires both results to contain every page.

The input is copied with `input.slice()` before passing it to PDF.js. This protects callers from the parser runtime’s buffer-transfer behavior and lets callers retry with the original bytes.

## Stable typed errors

`PdfExtractionError` exposes a stable `code` field:

| Code | Condition |
|---|---|
| `INVALID_SIGNATURE` | First five bytes are not `%PDF-`. |
| `FILE_TOO_LARGE` | Input exceeds the configured byte limit. |
| `PAGE_LIMIT_EXCEEDED` | Parsed document exceeds the configured page limit. |
| `ENCRYPTED_PDF` | `unpdf` reports `PasswordException`. |
| `CORRUPTED_PDF` | The parser reports an invalid or otherwise unreadable PDF. |
| `EMPTY_TEXT` | No text exists or useful text is below the configured threshold. |
| `SCANNED_IMAGE_ONLY` | The document has images but no extractable text. |
| `INCOMPLETE_EXTRACTION` | Page text and page inspection results do not cover every page. |

A parser exception is mapped to a stable application error instead of leaking parser-specific messages as the primary classification. Parser details remain available in the error details for controlled logging.

A document containing images is accepted when it also contains enough meaningful text. The mixed image/text fixture passed. Only image-only content is classified as `SCANNED_IMAGE_ONLY`.

## Character-count decision

Step 1 observed a discrepancy between `unpdf.extractText` and `inspectPages`. For the single-page fixture, the extracted page string contained 274 characters, while `inspectPages` reported 229 visible characters. The difference comes from formatting whitespace in the extracted page string, such as line breaks, while `inspectPages` counts visible page characters without whitespace.

The adapter uses **non-whitespace characters in the extracted page text** as the authoritative `textLength`. This count drives the 200-character useful-text rule because it measures the actual text that the ingestion pipeline will retain. `rawTextLength` preserves the exact extracted-string count for diagnostics. `inspectedTextLength` preserves the PDF.js page-inspection count for comparison and scanned-document analysis.

For the tested valid fixture:

- `rawTextLength`: 274.
- `textLength`: 229.
- `inspectedTextLength`: 229.

The authoritative count is therefore stable for chunking and minimum-content validation while still retaining both parser diagnostics.

## Test coverage

The adapter test file is `worker/tests/pdf-extraction-adapter.test.ts`. It covers:

- Valid single-page extraction.
- Six-page academic extraction.
- Page ordering and numbering from 1 through 6.
- Invalid PDF signature.
- 5 MiB size-limit behavior through a reduced test limit.
- 50-page limit behavior through a reduced test limit.
- Encrypted PDF classification.
- Corrupted/truncated PDF classification.
- Empty text PDF classification.
- Scanned/image-only PDF classification.
- Image-plus-meaningful-text acceptance.
- Incomplete extraction classification.
- Caller-byte preservation.
- Deterministic repeated output.
- Authoritative versus diagnostic character counts.

The existing Step 1 parser comparison test and all five original fixtures remain intact. The two additional fixtures are `empty-text.pdf` and `mixed-image-and-text.pdf`.

## Local Wrangler runtime verification

The adapter was executed through a temporary Worker entrypoint with `wrangler dev --local`. The temporary entrypoint imported the committed adapter and received real fixture bytes over HTTP. It was not added to the production Worker and was terminated after testing.

The runtime returned:

| Case | Result |
|---|---|
| Valid single-page PDF | `200`, structured page result, page count 1 |
| Six-page academic PDF | `200`, six ordered pages |
| Mixed image and text | `200`, image diagnostics retained |
| Scanned/image-only PDF | `SCANNED_IMAGE_ONLY` |
| Empty PDF | `EMPTY_TEXT` |
| Encrypted PDF | `ENCRYPTED_PDF` |
| Corrupted/truncated PDF | `CORRUPTED_PDF` |
| Invalid signature | `INVALID_SIGNATURE` |
| Six-page PDF with five-page test limit | `PAGE_LIMIT_EXCEEDED` |

This is actual local Wrangler Worker runtime evidence. No production Worker was deployed.

## Bundle impact and import isolation

An isolated Wrangler dry-run bundle importing only `worker/src/pdf/extractor.ts` measured:

- Total upload: 3,391.13 KiB.
- Gzip upload: 676.16 KiB.

The bundle metafile contained no `pdfjs-serverless` reference. The comparison package remains a development dependency for the Step 1 tests and is not imported by the adapter.

The current production Worker entrypoint still does not import the adapter because upload routes are intentionally out of scope for this step. The measured isolated bundle confirms that adding the adapter’s import path does not pull the unselected comparison library into the Worker bundle.

## Verification results

| Command | Result |
|---|---|
| `npm run worker:typecheck` | Passed |
| `npm run worker:test` | Passed: 27 tests, 0 failures |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; Vite production build completed in 8.62 seconds |
| Wrangler local adapter runtime matrix | Passed for all success and failure cases listed above |
| Wrangler adapter dry-run bundle | Passed; no `pdfjs-serverless` reference |

The frontend build retains the existing warning about large Three.js-related chunks. No frontend source changed.

## Changed files

### Added

- `worker/src/pdf/extractor.ts`
- `worker/tests/pdf-extraction-adapter.test.ts`
- `worker/tests/fixtures/empty-text.pdf`
- `worker/tests/fixtures/mixed-image-and-text.pdf`
- `docs/phase2-pdf-extraction-adapter.md`

### Unchanged by design

- `worker/src/index.ts`
- `worker/wrangler.toml`
- `worker/migrations/0001_initial.sql`
- D1 configuration and schema
- R2 resources and configuration
- Frontend source and behavior
- Authentication and sessions
- Gemini secrets, routes, and tutoring logic
- Production deployments

## Unresolved limitations

The adapter does not perform OCR. Image-only PDFs are rejected clearly.

The adapter loads the PDF and checks its page count before returning a page-limit error. A later upload route should enforce the byte limit before invoking this module and should keep the Worker request body bounded.

The adapter is synchronous. The tests use small fixtures and do not establish the maximum CPU or memory envelope for near-5 MiB or near-50-page academic PDFs. A later step should stress-test realistic large PDFs before enabling production uploads. If those files exceed the synchronous Worker budget, the existing typed errors and result shape can remain while processing moves behind a queue.

The adapter is not wired to a route, R2, D1, course ownership, or frontend state. Those integrations are intentionally reserved for later Phase 2 steps.
