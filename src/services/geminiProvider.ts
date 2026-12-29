import type { LearningContext, LearningProvider } from './learningProvider'

/**
 * Browser-safe adapter: it only calls our own backend. GEMINI_API_KEY must live
 * in the server runtime, never in VITE_* variables or shipped client code.
 */
export function createGeminiProvider(endpoint = '/api/learning'): LearningProvider {
  const request = async (operation: string, payload: Record<string, unknown>) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation, ...payload }),
    })
    if (!response.ok) throw new Error(`Gemini provider request failed (${response.status})`)
    const data = await response.json() as { text?: string }
    if (!data.text) throw new Error('Gemini provider returned no text')
    return data.text
  }

  return {
    respondToStudent: (message, context) => request('tutor_response', { message, context }),
    getPrompt: (context) => request('generate_prompt', { context }),
    getProgressiveHint: (context, attempt) => request('progressive_hint', { context, attempt }),
  }
}

export type GeminiDocumentAnalysis = {
  title: string
  chapters: Array<{ id: string; title: string; summary: string; order: number }>
  sourceName: string
}

/** The backend endpoint for PDF/book analysis. The UI must show this list for confirmation. */
export async function analyzeMaterial(file: File, endpoint = '/api/analyze-material'): Promise<GeminiDocumentAnalysis> {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch(endpoint, { method: 'POST', body: form })
  if (!response.ok) throw new Error(`Material analysis failed (${response.status})`)
  return response.json() as Promise<GeminiDocumentAnalysis>
}

export function isGeminiProviderConfigured(): boolean {
  return Boolean(import.meta.env.VITE_GEMINI_BACKEND_URL)
}

export type { LearningContext }
