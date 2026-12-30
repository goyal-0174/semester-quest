import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import {
  assertCompleteExtraction,
  DEFAULT_PDF_EXTRACTION_LIMITS,
  extractPdf,
  PdfExtractionError,
} from '../src/pdf/extractor'

const FIXTURE_DIR = join(process.cwd(), 'worker/tests/fixtures')

async function fixture(name: string): Promise<Uint8Array> {
  const bytes = await readFile(join(FIXTURE_DIR, name))
  return new Uint8Array(bytes).slice()
}

async function expectCode(operation: Promise<unknown>, code: PdfExtractionError['code']): Promise<void> {
  await assert.rejects(operation, (error: unknown) => {
    assert.ok(error instanceof PdfExtractionError)
    assert.equal(error.code, code)
    return true
  })
}

test('extracts structured page-level content with deterministic numbering', async () => {
  const result = await extractPdf(await fixture('academic-multipage.pdf'))
  assert.equal(result.pageCount, 6)
  assert.equal(result.pages.length, 6)
  assert.deepEqual(result.pages.map((page) => page.pageNumber), [1, 2, 3, 4, 5, 6])
  assert.match(result.pages[0]?.text ?? '', /Introduction to Elasticity/)
  assert.match(result.pages[5]?.text ?? '', /Policy Applications/)
  assert.equal(result.textLength, result.pages.reduce((sum, page) => sum + page.textLength, 0))
  assert.equal(result.rawTextLength, result.pages.reduce((sum, page) => sum + page.rawTextLength, 0))
  assert.equal(result.inspectedTextLength, result.pages.reduce((sum, page) => sum + page.inspection.textLength, 0))
})

test('uses extracted non-whitespace text as the authoritative useful-text count', async () => {
  const result = await extractPdf(await fixture('valid-single-page.pdf'))
  assert.equal(result.textLength, result.pages[0]?.text.replace(/\s/g, '').length)
  assert.ok(result.rawTextLength > result.textLength)
  assert.notEqual(result.rawTextLength, result.inspectedTextLength)
})

test('does not reject a PDF that contains images and meaningful text', async () => {
  const result = await extractPdf(await fixture('mixed-image-and-text.pdf'))
  assert.equal(result.pageCount, 1)
  assert.ok(result.textLength >= DEFAULT_PDF_EXTRACTION_LIMITS.minUsefulText)
  assert.equal(result.pages[0]?.inspection.imageCount, 1)
  assert.ok((result.pages[0]?.inspection.imageCoverage ?? 0) > 0)
})

test('rejects invalid PDF signatures before parsing', async () => {
  await expectCode(extractPdf(new TextEncoder().encode('not a PDF')), 'INVALID_SIGNATURE')
})

test('rejects files above the configured byte limit', async () => {
  const bytes = await fixture('valid-single-page.pdf')
  await expectCode(extractPdf(bytes, { maxFileBytes: bytes.byteLength - 1 }), 'FILE_TOO_LARGE')
})

test('rejects documents above the configured page limit', async () => {
  await expectCode(extractPdf(await fixture('academic-multipage.pdf'), { maxPages: 5 }), 'PAGE_LIMIT_EXCEEDED')
})

test('rejects encrypted PDFs with a stable typed error', async () => {
  await expectCode(extractPdf(await fixture('encrypted.pdf')), 'ENCRYPTED_PDF')
})

test('rejects corrupted PDFs with a stable typed error', async () => {
  await expectCode(extractPdf(await fixture('corrupted-truncated.pdf')), 'CORRUPTED_PDF')
})

test('rejects scanned image-only PDFs distinctly from blank PDFs', async () => {
  await expectCode(extractPdf(await fixture('scanned-image-only.pdf')), 'SCANNED_IMAGE_ONLY')
  await expectCode(extractPdf(await fixture('empty-text.pdf')), 'EMPTY_TEXT')
})

test('rejects incomplete page extraction before returning content', () => {
  assert.throws(
    () => assertCompleteExtraction(['page one'], [], 2),
    (error: unknown) => error instanceof PdfExtractionError && error.code === 'INCOMPLETE_EXTRACTION',
  )
})

test('does not transfer or mutate caller bytes and returns deterministic output', async () => {
  const bytes = await fixture('valid-single-page.pdf')
  const original = bytes.slice()
  const first = await extractPdf(bytes)
  const second = await extractPdf(bytes)
  assert.deepEqual(bytes, original)
  assert.deepEqual(second, first)
})
