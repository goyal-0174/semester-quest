import type { GeminiProviderStatus } from '@/services/geminiProvider'

function MockProviderNote() {
  return <p className="provider-detail provider-mock-note"><b>Development mock provider:</b> not active. It is kept only for local tests and offline demos.</p>
}

export function ProviderStatusPanel({ status }: { status: GeminiProviderStatus | null }) {
  if (!status) {
    return <div role="status" className="provider-status provider-checking"><span className="status-dot" /> Checking the Gemini learning service…</div>
  }
  if (!status.reachable) {
    return <>
      <div role="status" className="provider-status provider-error"><span className="status-dot" /> Learning service unreachable</div>
      <p className="provider-detail">{status.message ?? 'The learning service could not be reached.'} Live answers cannot be evaluated right now.</p>
      <MockProviderNote />
    </>
  }
  if (!status.configured) {
    return <>
      <div role="status" className="provider-status provider-error"><span className="status-dot" /> Gemini provider not configured</div>
      <p className="provider-detail">The Worker is reachable, but its server-side Gemini key is not configured. Live answers cannot be evaluated until it is set.</p>
      <MockProviderNote />
    </>
  }
  return <>
    <div role="status" className="provider-status"><span className="status-dot" /> Gemini provider configured <span>Live workspace provider</span></div>
    <p className="provider-detail">The server reports that Gemini is configured{status.model ? ` (${status.model})` : ''}. Recall, teach-back, application, support, checkpoint and Prove It requests are evaluated by Gemini on the server.</p>
    <MockProviderNote />
  </>
}
