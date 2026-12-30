# Semester Quest Phase 2, Step 1: PDF parser compatibility spike

**Status:** Complete
**Branch:** `main`
**Date:** 2026-12-30
**Scope:** Parser comparison only. No R2, D1 schema, frontend, Gemini, or deployment changes.

## Decision

Use **`unpdf` 3.1.1** for the first PDF-ingestion implementation. Both candidates executed successfully inside the local Wrangler Worker runtime and passed the requested fixture tests. `unpdf` is the better fit because it provides direct text extraction, page-level text results, and built-in page inspection with `textLength`, `imageCount`, and `imageCoverage`. Those inspection fields make scanned/image-only rejection straightforward without adding a second PDF inspection path.

`pdfjs-serverless` 2.1.2 is a viable fallback. It extracted the same readable fixtures and returned the same parser errors, but its lower-level API requires manual page iteration and custom operator inspection for image-only detection. It also emitted `UnknownErrorException: Ensure that the standardFontDataUrl API parameter is provided` warnings in the local Worker harness for text PDFs.

## Test environment and fixtures

The test used the repository’s existing Node test command and Wrangler 4.177.0. The runtime checks used `wrangler dev --local`, which executes the bundled Worker in Wrangler’s local Worker runtime without deploying.

The committed fixtures are:

| Fixture | Content | Size |
|---|---|---:|
| `valid-single-page.pdf` | One-page text PDF with headings and prose | 1,730 bytes |
| `academic-multipage.pdf` | Six-page academic-style text PDF with ordered sections | 5,045 bytes |
| `encrypted.pdf` | Password-protected copy of the valid text PDF | 1,640 bytes |
| `corrupted-truncated.pdf` | Truncated multi-page PDF | 1,681 bytes |
| `scanned-image-only.pdf` | One-page image-only PDF with no text layer | 18,507 bytes |

The fixtures were generated locally with ReportLab and Pillow, and the encrypted fixture was produced with pypdf. The application does not depend on those Python tools.

## Comparison table

| Area | `unpdf` 3.1.1 | `pdfjs-serverless` 2.1.2 | Result |
|---|---|---|---|
| Wrangler bundle | 3,385.91 KiB upload; 674.85 KiB gzip | 2,322.85 KiB upload; 576.76 KiB gzip | `pdfjs-serverless` is about 1,063 KiB smaller uncompressed and 98 KiB smaller gzip. |
| Package tarball | 784,925 bytes compressed; 2,543,939 unpacked | 930,631 bytes compressed; 3,110,613 unpacked | `unpdf` is smaller as a published package. |
| Local Worker import/execution | Passed | Passed | Both are compatible with the tested Wrangler Worker build. |
| Single-page extraction | Passed; preserved line breaks | Passed; returned ordered text with spaces between items | `unpdf` output is easier to normalize into paragraphs. |
| Six-page academic extraction | Passed; six ordered page strings | Passed; six ordered page strings | Both preserve page ordering and page boundaries. |
| Encrypted PDF | `PasswordException: No password given` | `PasswordException: No password given` | Both support explicit rejection. |
| Truncated PDF | `InvalidPDFException: Invalid PDF structure.` | `InvalidPDFException: Invalid PDF structure.` | Both fail closed with a typed parser error. |
| Scanned/image-only detection | Built-in `inspectPages`: zero text, one image, 100% image coverage | Text is empty; image detection requires custom PDF.js operator inspection | `unpdf` is simpler and less error-prone for the required initial policy. |
| Page-level diagnostics | `inspectPages` returns text length, invisible text length, image count, and coverage | Requires manual `getTextContent` and operator-list analysis | `unpdf` is preferred. |
| Worker warnings | No standard-font warning in the tested local path | Standard-font warnings appeared for readable PDFs | `unpdf` has the cleaner tested runtime behavior. |
| API complexity | High-level `getDocumentProxy`, `extractText`, `inspectPages` | Lower-level `resolvePDFJS`, `getDocument`, `getPage`, `getTextContent` | `unpdf` reduces ingestion code. |

The bundle measurements came from isolated temporary Worker entrypoints through Wrangler’s dry-run bundler. They do not change `worker/wrangler.toml` and do not represent a deployment.

## Actual fixture results

The focused test ran all five fixtures through both libraries. All 10 parser/fixture cases passed, along with the existing five security tests, for **16 passing tests and 0 failures**.

### `unpdf`

- Single page: one page, 274 extracted characters, 229 characters reported by page inspection, expected title present.
- Academic PDF: six pages in order, page text lengths of 229, 236, 217, 187, 220, and 208 characters.
- Encrypted PDF: rejected with `PasswordException`.
- Corrupted PDF: rejected with `InvalidPDFException`.
- Scanned PDF: one page, zero extracted text characters, one image, and 100% image coverage.

The Node harness measured approximately 10–12 ms for the single-page extraction after module loading and 47–52 ms for the six-page extraction across repeated runs. RSS deltas were approximately 0.1–3.2 MiB for those individual operations. These are process-level measurements, not Cloudflare memory quotas.

### `pdfjs-serverless`

- Single page: one page, 275 extracted characters, expected title present.
- Academic PDF: six pages in order, page text lengths of 266, 275, 251, 219, 257, and 246 characters.
- Encrypted PDF: rejected with `PasswordException`.
- Corrupted PDF: rejected with `InvalidPDFException`.
- Scanned PDF: one page and zero extracted text characters. The test identified the image page using PDF.js image paint operators.

The Node harness measured approximately 10–11 ms for the single-page extraction after module loading and 32–38 ms for the six-page extraction across repeated runs. RSS deltas were approximately 0.1–5.1 MiB for those individual operations. These are process-level measurements, not Cloudflare memory quotas.

### Local Worker runtime results

Both isolated parser endpoints were started with Wrangler local mode and received the actual fixture bytes through HTTP POST requests.

- `unpdf` returned successful JSON extraction for the valid, academic, and scanned fixtures.
- `unpdf` returned `PasswordException` for the encrypted fixture and `InvalidPDFException` for the truncated fixture.
- `pdfjs-serverless` returned successful JSON extraction for the valid and academic fixtures and an empty text page for the scanned fixture.
- `pdfjs-serverless` returned `PasswordException` for the encrypted fixture and `InvalidPDFException` for the truncated fixture.
- Neither parser required Node-only APIs in the tested bundled Worker path.

This is a runtime compatibility result from the repository environment. It is not a production deployment result.

## Safe initial limits

The fixtures prove compatibility and failure handling. They do not establish a maximum safe PDF size or maximum page count because the test set contains only six pages and files below 20 KiB. The first implementation should therefore use conservative guardrails and add larger stress fixtures before raising them.

Recommended initial limits:

| Limit | Initial value | Basis |
|---|---:|---|
| Maximum upload size | 5 MiB | Conservative bound for synchronous multipart buffering and parser work while the Worker path is still unmeasured on large files. |
| Maximum page count | 50 pages | Keeps synchronous extraction bounded until a larger academic-PDF stress test is available. |
| Minimum useful text | 200 non-whitespace characters per document | The scanned fixture produced zero text and was identified as image-only. |
| Page-level empty-text policy | Reject when all pages have no meaningful text | Prevents scanned PDFs from becoming falsely ready. |
| Per-page extraction failure | Fail the document | Avoids silently persisting incomplete learning material. |

These are release guardrails, not measured platform maxima. The next parser implementation should benchmark a 50-page and near-limit-size text PDF in local Wrangler before finalizing production limits. A queue or asynchronous processor should be considered if realistic course PDFs exceed the synchronous CPU budget.

## Files changed

### Added

- `worker/tests/pdf-parser-spike.test.ts`
- `worker/tests/fixtures/valid-single-page.pdf`
- `worker/tests/fixtures/academic-multipage.pdf`
- `worker/tests/fixtures/encrypted.pdf`
- `worker/tests/fixtures/corrupted-truncated.pdf`
- `worker/tests/fixtures/scanned-image-only.pdf`
- `docs/phase2-pdf-parser-spike.md`

### Dependency files changed

- `package.json`: added `unpdf` 3.1.1 and `pdfjs-serverless` 2.1.2 for the comparison spike.
- `package-lock.json`: locked both parser packages.

### Explicitly unchanged

- `worker/wrangler.toml`
- `worker/migrations/0001_initial.sql`
- D1 schema and database configuration
- Frontend source and behavior
- Gemini configuration and secrets
- Production deployments
- R2 resources

## Verification commands and results

| Command | Result |
|---|---|
| `npm run worker:typecheck` | Passed |
| `npm run worker:test` | Passed: 16 tests, 0 failures |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; Vite production build completed in 8.85 seconds |
| Wrangler dry-run bundle for `unpdf` | Passed; 3,385.91 KiB upload, 674.85 KiB gzip |
| Wrangler dry-run bundle for `pdfjs-serverless` | Passed; 2,322.85 KiB upload, 576.76 KiB gzip |
| Wrangler local runtime for `unpdf` | Passed all five fixture request paths |
| Wrangler local runtime for `pdfjs-serverless` | Passed all five fixture request paths |

The Vite build retained its existing large-chunk warning for Three.js-related frontend assets. No frontend source changed in this spike.

## Implementation consequence

The next step can add `unpdf` behind a small Worker extraction adapter. The adapter should call `getDocumentProxy`, `extractText`, and `inspectPages` on a fresh byte copy, reject encrypted or malformed documents, reject documents whose extracted text is empty, and persist page-level diagnostics for chunking decisions. It should not add R2, modify D1, connect Gemini, or change the frontend until the adapter tests are integrated with the existing Worker code.
