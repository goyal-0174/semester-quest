import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPrompt, callGemini, GeminiError } from '../src/gemini'

const input = {
  operation: 'tutor_response' as const,
  stage: 'teach_back' as const,
  message: 'My explanation',
  context: { previousAttempts: ['Earlier attempt'] },
  groundedChapter: { id: 'chapter-1', title: 'Elasticity', summary: 'Demand response', learningObjective: 'Explain elasticity', chunks: [{ pageStart: 2, pageEnd: 2, text: 'Elasticity measures responsiveness.' }] },
}

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const valid = {
  candidates: [{
    content: {
      parts: [{ text: JSON.stringify({
        text: 'Try comparing percentage changes.',
        evaluation: { stage: 'teach_back', status: 'pending', score: null, feedback: 'Keep explaining.', misconceptions: [], evidence: ['Learner supplied an explanation.'], confidence: 0.7 },
      }) }],
    },
  }],
}

test('calls Gemini with server-side auth, structured output, and grounded chapter content', async () => {
  let url = ''
  let request: RequestInit | undefined
  const result = await callGemini(input, 'server-secret', async (requestUrl, init) => { url = String(requestUrl); request = init; return response(valid) })
  assert.equal(result.text, 'Try comparing percentage changes.')
  assert.equal(result.evaluation.stage, 'teach_back')
  assert.equal((request?.headers as Record<string, string>)['x-goog-api-key'], 'server-secret')
  assert.match(url, /\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent$/)
  const body = JSON.parse(String(request?.body)) as { generationConfig: { responseMimeType: string }; contents: Array<{ parts: Array<{ text: string }> }> }
  assert.equal(body.generationConfig.responseMimeType, 'application/json')
  assert.match(body.contents[0].parts[0].text, /Elasticity measures responsiveness/)
  assert.match(body.contents[0].parts[0].text, /Earlier attempt/)
})

test('rejects a missing secret without making a request', async () => {
  await assert.rejects(() => callGemini(input, undefined), (error: unknown) => error instanceof GeminiError && error.code === 'MISSING_SECRET')
})

test('maps non-2xx upstream responses without exposing response content', async () => {
  let attempts = 0
  await assert.rejects(() => callGemini(input, 'secret', async () => { attempts += 1; return response({ secret: 'do not expose' }, 503) }), (error: unknown) => error instanceof GeminiError && error.code === 'UPSTREAM_ERROR' && !error.message.includes('do not expose'))
  assert.equal(attempts, 3)
})

test('rejects malformed structured output', async () => {
  await assert.rejects(() => callGemini(input, 'secret', async () => response({ candidates: [{ content: { parts: [{ text: '{bad json' }] } }] })), (error: unknown) => error instanceof GeminiError && error.code === 'MALFORMED_RESPONSE')
})

test('maps an aborted fetch to a timeout error', async () => {
  await assert.rejects(() => callGemini(input, 'secret', async () => { throw new DOMException('aborted', 'AbortError') }), (error: unknown) => error instanceof GeminiError && error.code === 'TIMEOUT')
})

test('instructs Gemini to score out of 100 and evaluate tutor responses instead of returning pending', () => {
  const prompt = buildPrompt(input)
  assert.match(prompt, /integer from 0 to 100/)
  assert.match(prompt, /Never use a 0-to-1 scale/)
  assert.match(prompt, /never return "pending" for tutor_response/)
  assert.match(prompt, /60 or higher means the learner met the stage goal/)
})

test('asks Gemini for a different explanation and a small checkpoint when the learner is stuck', () => {
  const prompt = buildPrompt({ ...input, operation: 'support_explanation', stage: 'recall', message: 'I am still stuck on this concept.', context: { previousAttempts: ['attempt 1', 'attempt 2'], adaptiveState: { supportAttempts: 1 } } })
  assert.match(prompt, /DIFFERENT way/)
  assert.match(prompt, /basic checkpoint question/)
  assert.match(prompt, /previousAttempts/)
  assert.match(prompt, /Elasticity measures responsiveness/)
})

test('keeps nextAction and revision concepts from Gemini structured output', async () => {
  const structured = {
    candidates: [{ content: { parts: [{ text: JSON.stringify({
      text: 'Try the smaller idea first.',
      strategy: 'numerical example',
      evaluation: { stage: 'recall', status: 'failed', score: 40, feedback: 'Compare percentage changes.', misconceptions: ['Slope confusion'], evidence: ['Attempt'], confidence: 0.6, nextAction: 'basic_checkpoint', revisionConcepts: ['percentage change'] },
    }) }] } }],
  }
  const result = await callGemini({ ...input, stage: 'recall' }, 'secret', async () => response(structured))
  assert.equal(result.strategy, 'numerical example')
  assert.equal(result.evaluation.nextAction, 'basic_checkpoint')
  assert.deepEqual(result.evaluation.revisionConcepts, ['percentage change'])
})

test('normalizes a checkpoint pass without a passing score to failed', async () => {
  const structured = {
    candidates: [{ content: { parts: [{ text: JSON.stringify({
      text: 'Not yet.',
      strategy: '',
      evaluation: { stage: 'recall', status: 'successful', score: 45, feedback: 'One more try.', misconceptions: [], evidence: [], confidence: 0.6, nextAction: 'continue', revisionConcepts: [] },
    }) }] } }],
  }
  const result = await callGemini({ ...input, operation: 'checkpoint', stage: 'recall', attempt: 'Price goes up.' }, 'secret', async () => response(structured))
  assert.equal(result.evaluation.status, 'failed')
  assert.equal(result.evaluation.nextAction, 'revise')
})
