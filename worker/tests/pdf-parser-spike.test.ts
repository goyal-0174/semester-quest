import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'

const FIXTURE_DIR = join(process.cwd(), 'worker/tests/fixtures')
const FIXTURES = {
  single: 'valid-single-page.pdf',
  academic: 'academic-multipage.pdf',
  encrypted: 'encrypted.pdf',
  corrupted: 'corrupted-truncated.pdf',
  scanned: 'scanned-image-only.pdf',
} as const

type FixtureName = keyof typeof FIXTURES
type ParserName = 'unpdf' | 'pdfjs-serverless'

interface ParserResult {
  parser: ParserName
  fixture: FixtureName
  pages: number | null
  pageTexts: string[]
  textLength: number
  pageTextLengths: number[]
  imagePages: number[]
  durationMs: number
  rssDeltaMiB: number
  errorName?: string
  errorMessage?: string
}

async function fixtureBytes(fixture: FixtureName): Promise<Uint8Array> {
  const bytes = await readFile(join(FIXTURE_DIR, FIXTURES[fixture]))
  return new Uint8Array(bytes).slice()
}

function measure<T>(fn: () => Promise<T>): Promise<{ value: T; durationMs: number; rssDeltaMiB: number }> {
  const start = performance.now()
  const startRss = process.memoryUsage().rss
  return fn().then((value) => ({
    value,
    durationMs: Number((performance.now() - start).toFixed(2)),
    rssDeltaMiB: Number(((process.memoryUsage().rss - startRss) / 1024 / 1024).toFixed(2)),
  }))
}

async function runUnpdf(fixture: FixtureName): Promise<ParserResult> {
  const { extractText, getDocumentProxy, inspectPages } = await import('unpdf')
  const bytes = await fixtureBytes(fixture)
  try {
    const measured = await measure(async () => {
      const document = await getDocumentProxy(bytes)
      const [extracted, inspected] = await Promise.all([
        extractText(document),
        inspectPages(document),
      ])
      const pageTexts = Array.isArray(extracted.text) ? extracted.text : [extracted.text]
      return {
        pages: extracted.totalPages,
        pageTexts,
        pageTextLengths: inspected.pages.map((page) => page.textLength),
        imagePages: inspected.pages.flatMap((page, index) => page.imageCount > 0 ? [index + 1] : []),
      }
    })
    return {
      parser: 'unpdf',
      fixture,
      ...measured.value,
      textLength: measured.value.pageTexts.join('').length,
      durationMs: measured.durationMs,
      rssDeltaMiB: measured.rssDeltaMiB,
    }
  } catch (error) {
    const measuredError = error instanceof Error ? error : new Error(String(error))
    return {
      parser: 'unpdf',
      fixture,
      pages: null,
      pageTexts: [],
      textLength: 0,
      pageTextLengths: [],
      imagePages: [],
      durationMs: 0,
      rssDeltaMiB: 0,
      errorName: measuredError.name,
      errorMessage: measuredError.message,
    }
  }
}

async function runPdfjsServerless(fixture: FixtureName): Promise<ParserResult> {
  const { resolvePDFJS } = await import('pdfjs-serverless')
  const bytes = await fixtureBytes(fixture)
  try {
    const measured = await measure(async () => {
      const pdfjs = await resolvePDFJS()
      const document = await pdfjs.getDocument({ data: bytes }).promise
      const pageTexts: string[] = []
      const pageTextLengths: number[] = []
      const imagePages: number[] = []
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber)
        const content = await page.getTextContent()
        const text = content.items.map((item) => 'str' in item ? item.str : '').join(' ').trim()
        pageTexts.push(text)
        pageTextLengths.push(text.length)
        const operatorList = await page.getOperatorList()
        const imageOperators = new Set([83, 84, 85, 86, 87, 88, 89, 90])
        if (operatorList.fnArray.some((fn) => imageOperators.has(fn))) imagePages.push(pageNumber)
      }
      return {
        pages: document.numPages,
        pageTexts,
        pageTextLengths,
        imagePages,
      }
    })
    return {
      parser: 'pdfjs-serverless',
      fixture,
      ...measured.value,
      textLength: measured.value.pageTexts.join('').length,
      durationMs: measured.durationMs,
      rssDeltaMiB: measured.rssDeltaMiB,
    }
  } catch (error) {
    const measuredError = error instanceof Error ? error : new Error(String(error))
    return {
      parser: 'pdfjs-serverless',
      fixture,
      pages: null,
      pageTexts: [],
      textLength: 0,
      pageTextLengths: [],
      imagePages: [],
      durationMs: 0,
      rssDeltaMiB: 0,
      errorName: measuredError.name,
      errorMessage: measuredError.message,
    }
  }
}

async function run(parser: ParserName, fixture: FixtureName): Promise<ParserResult> {
  return parser === 'unpdf' ? runUnpdf(fixture) : runPdfjsServerless(fixture)
}

for (const parser of ['unpdf', 'pdfjs-serverless'] as const) {
  test(`${parser} extracts the single-page text fixture`, async () => {
    const result = await run(parser, 'single')
    assert.equal(result.pages, 1)
    assert.match(result.pageTexts[0] ?? '', /Microeconomics: Supply and Demand/)
    assert.ok(result.textLength > 200)
    assert.deepEqual(result.pageTextLengths.length, 1)
  })

  test(`${parser} preserves academic page order and page-level text`, async () => {
    const result = await run(parser, 'academic')
    assert.equal(result.pages, 6)
    assert.equal(result.pageTextLengths.length, 6)
    assert.match(result.pageTexts[0] ?? '', /Introduction to Elasticity/)
    assert.match(result.pageTexts[5] ?? '', /Policy Applications/)
    assert.ok(result.pageTextLengths.every((length) => length > 40))
  })

  test(`${parser} reports encrypted PDFs as an explicit parser error`, async () => {
    const result = await run(parser, 'encrypted')
    assert.equal(result.pages, null)
    assert.equal(result.errorName, 'PasswordException')
  })

  test(`${parser} reports truncated PDFs as an explicit parser error`, async () => {
    const result = await run(parser, 'corrupted')
    assert.equal(result.pages, null)
    assert.ok(result.errorName === 'InvalidPDFException' || /Invalid PDF|PDF structure/i.test(result.errorMessage ?? ''))
  })

  test(`${parser} identifies image-only PDFs without text`, async () => {
    const result = await run(parser, 'scanned')
    assert.equal(result.pages, 1)
    assert.equal(result.textLength, 0)
    assert.equal(result.pageTextLengths[0], 0)
    assert.deepEqual(result.imagePages, [1])
  })
}

test('prints compatibility results for the parser decision record', async () => {
  const results: ParserResult[] = []
  for (const parser of ['unpdf', 'pdfjs-serverless'] as const) {
    for (const fixture of Object.keys(FIXTURES) as FixtureName[]) {
      results.push(await run(parser, fixture))
    }
  }
  console.log(`PARSER_SPIKE_RESULTS ${JSON.stringify(results)}`)
  assert.equal(results.length, 10)
})
