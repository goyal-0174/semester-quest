import { extractText, getDocumentProxy, inspectPages } from 'unpdf'

export const DEFAULT_PDF_EXTRACTION_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxPages: 50,
  minUsefulText: 200,
} as const

export interface PdfExtractionLimits {
  maxFileBytes: number
  maxPages: number
  minUsefulText: number
}

export type PdfExtractionErrorCode =
  | 'INVALID_SIGNATURE'
  | 'FILE_TOO_LARGE'
  | 'PAGE_LIMIT_EXCEEDED'
  | 'ENCRYPTED_PDF'
  | 'CORRUPTED_PDF'
  | 'EMPTY_TEXT'
  | 'SCANNED_IMAGE_ONLY'
  | 'INCOMPLETE_EXTRACTION'

export class PdfExtractionError extends Error {
  readonly name = 'PdfExtractionError'

  constructor(
    readonly code: PdfExtractionErrorCode,
    message: string,
    readonly details: Record<string, number | string | boolean> = {},
  ) {
    super(message)
  }
}

export interface PdfPageInspection {
  textLength: number
  invisibleTextLength: number
  imageCount: number
  imageCoverage: number
}

export interface ExtractedPdfPage {
  pageNumber: number
  text: string
  /** Character count from the exact page-level text returned by unpdf. */
  rawTextLength: number
  /** Non-whitespace character count used for the useful-text decision. */
  textLength: number
  inspection: PdfPageInspection
}

export interface PdfExtractionResult {
  pageCount: number
  /** Authoritative useful-content count: non-whitespace characters in extracted page text. */
  textLength: number
  /** Exact character count in extracted page strings, including whitespace. */
  rawTextLength: number
  /** Sum of PDF.js visible-character diagnostics from inspectPages. */
  inspectedTextLength: number
  pages: ExtractedPdfPage[]
}

function hasPdfSignature(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
}

function nonWhitespaceLength(text: string): number {
  return text.replace(/\s/g, '').length
}

function parserErrorName(error: unknown): string {
  return error instanceof Error ? error.name : ''
}

function parserErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function mapParserError(error: unknown): PdfExtractionError {
  const name = parserErrorName(error)
  const message = parserErrorMessage(error)
  if (name === 'PasswordException') {
    return new PdfExtractionError('ENCRYPTED_PDF', 'The PDF is encrypted or password-protected.', { parserError: name })
  }
  return new PdfExtractionError('CORRUPTED_PDF', 'The PDF could not be parsed completely.', { parserError: name || 'UnknownError', parserMessage: message })
}

export function assertCompleteExtraction(
  pageTexts: string[],
  inspectedPages: PdfPageInspection[],
  pageCount: number,
): void {
  if (pageTexts.length !== pageCount || inspectedPages.length !== pageCount) {
    throw new PdfExtractionError('INCOMPLETE_EXTRACTION', 'The PDF parser did not return every page.', {
      pageCount,
      extractedPages: pageTexts.length,
      inspectedPages: inspectedPages.length,
    })
  }
  if (pageTexts.some((text) => typeof text !== 'string')) {
    throw new PdfExtractionError('INCOMPLETE_EXTRACTION', 'The PDF parser returned an incomplete page result.')
  }
}

function assertLimits(limits: PdfExtractionLimits): void {
  if (!Number.isInteger(limits.maxFileBytes) || limits.maxFileBytes <= 0) throw new Error('maxFileBytes must be a positive integer')
  if (!Number.isInteger(limits.maxPages) || limits.maxPages <= 0) throw new Error('maxPages must be a positive integer')
  if (!Number.isInteger(limits.minUsefulText) || limits.minUsefulText < 0) throw new Error('minUsefulText must be a non-negative integer')
}

export async function extractPdf(
  input: Uint8Array,
  configuredLimits: Partial<PdfExtractionLimits> = {},
): Promise<PdfExtractionResult> {
  const limits: PdfExtractionLimits = {
    maxFileBytes: configuredLimits.maxFileBytes ?? DEFAULT_PDF_EXTRACTION_LIMITS.maxFileBytes,
    maxPages: configuredLimits.maxPages ?? DEFAULT_PDF_EXTRACTION_LIMITS.maxPages,
    minUsefulText: configuredLimits.minUsefulText ?? DEFAULT_PDF_EXTRACTION_LIMITS.minUsefulText,
  }
  assertLimits(limits)

  if (input.byteLength > limits.maxFileBytes) {
    throw new PdfExtractionError('FILE_TOO_LARGE', 'The PDF exceeds the maximum supported file size.', {
      bytes: input.byteLength,
      maxFileBytes: limits.maxFileBytes,
    })
  }
  if (!hasPdfSignature(input)) {
    throw new PdfExtractionError('INVALID_SIGNATURE', 'The uploaded file is not a PDF.')
  }

  // PDF.js may transfer ownership of the input buffer. Keep the caller's bytes untouched.
  const bytes = input.slice()
  try {
    const document = await getDocumentProxy(bytes)
    if (document.numPages > limits.maxPages) {
      throw new PdfExtractionError('PAGE_LIMIT_EXCEEDED', 'The PDF exceeds the maximum supported page count.', {
        pages: document.numPages,
        maxPages: limits.maxPages,
      })
    }

    const [extracted, inspected] = await Promise.all([
      extractText(document),
      inspectPages(document),
    ])
    const pageTexts = Array.isArray(extracted.text) ? extracted.text : [extracted.text]
    assertCompleteExtraction(pageTexts, inspected.pages, document.numPages)

    const pages = pageTexts.map((text, index) => ({
      pageNumber: index + 1,
      text,
      rawTextLength: text.length,
      textLength: nonWhitespaceLength(text),
      inspection: inspected.pages[index],
    }))
    const textLength = pages.reduce((total, page) => total + page.textLength, 0)
    const rawTextLength = pages.reduce((total, page) => total + page.rawTextLength, 0)
    const inspectedTextLength = inspected.pages.reduce((total, page) => total + page.textLength, 0)
    const imageCount = inspected.pages.reduce((total, page) => total + page.imageCount, 0)

    if (textLength === 0) {
      if (imageCount > 0) {
        throw new PdfExtractionError('SCANNED_IMAGE_ONLY', 'The PDF contains images but no extractable text.', {
          pageCount: document.numPages,
          imageCount,
        })
      }
      throw new PdfExtractionError('EMPTY_TEXT', 'The PDF contains no extractable text.', { pageCount: document.numPages })
    }
    if (textLength < limits.minUsefulText) {
      throw new PdfExtractionError('EMPTY_TEXT', 'The PDF does not contain enough extractable text.', {
        textLength,
        minUsefulText: limits.minUsefulText,
      })
    }

    return {
      pageCount: document.numPages,
      textLength,
      rawTextLength,
      inspectedTextLength,
      pages,
    }
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error
    throw mapParserError(error)
  }
}
