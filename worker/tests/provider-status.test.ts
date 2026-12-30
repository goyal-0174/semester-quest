import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../src/index'
import { GEMINI_MODEL } from '../src/gemini'

async function statusResponse(env: Record<string, unknown>) {
  const response = await worker.fetch(new Request('https://api.test/api/provider/status', {
    headers: { Origin: 'https://front.test' },
  }), env as never)
  return { response, body: await response.json() as { provider: string; configured: boolean; model: string } }
}

test('provider status reports whether the server-side Gemini key is configured without exposing it', async () => {
  const secret = 'server-secret-value-never-exposed'
  const configured = await statusResponse({ GEMINI_API_KEY: secret, FRONTEND_ORIGIN: 'https://front.test' })
  assert.equal(configured.response.status, 200)
  assert.equal(configured.body.provider, 'gemini')
  assert.equal(configured.body.configured, true)
  assert.equal(configured.body.model, GEMINI_MODEL)
  assert.equal(JSON.stringify(configured.body).includes(secret), false)
  assert.equal(configured.response.headers.get('Access-Control-Allow-Origin'), 'https://front.test')

  const missing = await statusResponse({ FRONTEND_ORIGIN: 'https://front.test' })
  assert.equal(missing.body.configured, false)
})
