import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BookOpen, Check, ChevronRight, Clock3, Lightbulb, Send, Sparkles, X } from 'lucide-react'
import { KNOWLEDGE_STATE_3D_META, STAGE_LABELS } from '@/data/archipelagoData'
import type { ChapterBuilding, SubjectIsland } from '@/types/archipelago'
import { createGeminiProvider, getSavedLearningSession } from '@/services/geminiProvider'
import { STAGE_ORDER } from '@/services/learningAssessment'
import { createLearningContext, type LearningEvaluation, type LearningMessage, type LearningStage } from '@/services/learningProvider'

interface Props {
  chapter: ChapterBuilding
  island: SubjectIsland
  onClose: () => void
  mode?: 'practice' | 'prove_it'
  onMilestoneCompleted: (chapterId: string, milestone: LearningStage | 'prove_it') => void
  onProgressSaved?: () => void
}

const STAGE_NAME: Record<LearningStage, string> = { recall: 'Recall', teach_back: 'Teach-back', application: 'Application' }
const stageFromActivity = (activity: string): LearningStage => activity === 'teach_back' || activity === 'application' ? activity : 'recall'

export function ChapterLearningWorkspace({ chapter, island, onClose, onMilestoneCompleted, onProgressSaved, mode = 'practice' }: Props) {
  const [stage, setStage] = useState<LearningStage>('recall')
  const [unlocked, setUnlocked] = useState<LearningStage[]>(['recall'])
  const [draft, setDraft] = useState('')
  const [attempts, setAttempts] = useState<string[]>([])
  const [hint, setHint] = useState<string | null>(null)
  const [assessment, setAssessment] = useState<LearningEvaluation | null>(null)
  const [messages, setMessages] = useState<LearningMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [loadingSaved, setLoadingSaved] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string | null>(null)
  const meta = KNOWLEDGE_STATE_3D_META[chapter.state]
  const context = useMemo(() => createLearningContext(island, chapter, stage, attempts), [island, chapter, stage, attempts])
  const provider = useMemo(() => createGeminiProvider('/api/learning', { mode, sessionId }), [mode, sessionId])
  const prompt = mode === 'prove_it' || stage === 'recall' ? chapter.learningPrompt.recallPrompt : stage === 'teach_back' ? chapter.learningPrompt.teachBackPrompt : chapter.learningPrompt.applicationPrompt

  useEffect(() => {
    let active = true
    setLoadingSaved(true)
    setError(null)
    void getSavedLearningSession(chapter.id, mode).then((saved) => {
      if (!active) return
      setSessionId(saved.sessionId)
      const restored: LearningMessage[] = []
      const restoredAttempts: string[] = []
      let highest = 0
      for (const turn of saved.turns) {
        const turnStage = stageFromActivity(turn.activity)
        const evaluation = turn.evaluation ?? undefined
        if (turn.studentText) {
          restoredAttempts.push(turn.studentText)
          restored.push({ id: `${turn.id}-student`, role: 'student', text: turn.studentText, stage: turnStage })
        }
        if (turn.assistantText) restored.push({ id: `${turn.id}-assistant`, role: 'assistant', text: turn.assistantText, stage: turnStage, evaluation })
        if (evaluation?.status === 'successful') highest = Math.max(highest, STAGE_ORDER.indexOf(turnStage) + 1)
      }
      setAttempts(restoredAttempts)
      setMessages(restored)
      setUnlocked(STAGE_ORDER.slice(0, Math.max(1, Math.min(STAGE_ORDER.length, highest + 1))))
      setStage(saved.currentActivity === 'completed' ? 'application' : stageFromActivity(saved.currentActivity))
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Saved learning progress could not be loaded.') }).finally(() => { if (active) setLoadingSaved(false) })
    return () => { active = false }
  }, [chapter.id, mode])

  const submit = async () => {
    const response = draft.trim()
    if (response.length < 12 || busy) return
    setBusy(true)
    setDraft('')
    setHint(null)
    setError(null)
    const idempotencyKey = pendingIdempotencyKey ?? crypto.randomUUID()
    setPendingIdempotencyKey(idempotencyKey)
    try {
      const result = await provider.respondToStudent(response, context, idempotencyKey)
      setSessionId(result.sessionId)
      setAssessment(result.evaluation)
      setMessages((current) => [...current, { id: `${result.turnId}-student`, role: 'student', text: response, stage }, { id: `${result.turnId}-assistant`, role: 'assistant', text: result.text, stage, evaluation: result.evaluation }])
      setAttempts((current) => [...current, response])
      onProgressSaved?.()
      if (result.evaluation.status === 'successful') {
        onMilestoneCompleted(chapter.id, mode === 'prove_it' ? 'prove_it' : stage)
        const nextIndex = STAGE_ORDER.indexOf(stage) + 1
        if (mode === 'practice' && nextIndex < STAGE_ORDER.length) setUnlocked((current) => current.includes(STAGE_ORDER[nextIndex]) ? current : [...current, STAGE_ORDER[nextIndex]])
      }
      setPendingIdempotencyKey(null)
    } catch (reason: unknown) {
      setDraft(response)
      setError(reason instanceof Error ? reason.message : 'Gemini could not respond. Your answer was not saved.')
    } finally { setBusy(false) }
  }

  const requestHint = async () => {
    const response = draft.trim() || attempts.at(-1) || ''
    if (!response || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await provider.getProgressiveHint(context, response)
      setSessionId(result.sessionId)
      setHint(result.text)
      setAssessment(result.evaluation)
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : 'Gemini could not provide a hint.') } finally { setBusy(false) }
  }

  return (
    <section aria-label={`${chapter.name} learning workspace`} className="fixed inset-0 z-40 overflow-y-auto bg-[#f6f8fb] text-slate-900">
      <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-7"><div className="flex min-w-0 items-center gap-3"><button onClick={onClose} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" aria-label="Return to the 3D island"><ArrowLeft className="h-4 w-4"/> <span className="hidden sm:inline">Return to world</span></button><span className="hidden h-7 w-px bg-slate-200 sm:block" /><div className="min-w-0"><p className="m-0 truncate text-xs font-semibold uppercase tracking-wider text-slate-500">{island.name} <ChevronRight className="inline h-3 w-3"/> {chapter.shortCode}</p><h1 className="m-0 truncate text-lg font-bold text-slate-900">{chapter.name}</h1></div></div><div className="flex shrink-0 items-center gap-2"><span className="hidden rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 md:inline">{STAGE_LABELS[chapter.stage]}</span><button onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Close workspace"><X className="h-5 w-5"/></button></div></header>
      <div className="mx-auto grid max-w-[1600px] gap-5 p-4 md:p-6 xl:grid-cols-[250px_minmax(420px,1fr)_290px]">
        <aside className="space-y-4"><div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="m-0 text-xs font-semibold uppercase tracking-widest text-slate-400">Chapter workspace</p><h2 className="mb-1 mt-2 text-base font-bold">{chapter.name}</h2><p className="m-0 text-sm leading-relaxed text-slate-600">{chapter.topicSummary}</p><div className="mt-4 rounded-xl bg-slate-50 p-3"><p className="m-0 text-xs font-semibold text-slate-500">KNOWLEDGE STATE</p><p className="m-0 mt-1 text-sm font-semibold" style={{ color: meta.dotColor }}>{meta.label}</p></div></div>{mode === 'practice' && <nav aria-label="Learning stages" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><h2 className="m-0 px-2 py-1 text-xs font-bold uppercase tracking-widest text-slate-400">Learning stages</h2>{STAGE_ORDER.map((item, index) => { const available = unlocked.includes(item); const complete = STAGE_ORDER.indexOf(item) < unlocked.length - 1; return <button key={item} disabled={!available} onClick={() => { setStage(item); setHint(null); setAssessment(null) }} className={`mt-1 flex w-full items-center gap-3 rounded-xl p-3 text-left ${stage === item ? 'bg-indigo-50 text-indigo-800' : available ? 'text-slate-700 hover:bg-slate-50' : 'cursor-not-allowed text-slate-300'}`}><span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${complete ? 'bg-emerald-100 text-emerald-700' : stage === item ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>{complete ? <Check className="h-4 w-4"/> : index + 1}</span><span className="text-sm font-semibold">{STAGE_NAME[item]}</span></button> })}</nav>}{mode === 'practice' && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="m-0 flex items-center gap-2 text-sm font-bold"><BookOpen className="h-4 w-4 text-indigo-600"/> Study notes & sources</h2><p className="mb-0 mt-2 text-sm text-slate-600">{chapter.recommendedActivity}</p><div className="mt-3 rounded-xl border border-dashed border-slate-200 p-3 text-xs leading-relaxed text-slate-500">Chapter-grounded source context is supplied to Gemini when this chapter exists in your saved course.</div></div>}<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="m-0 flex items-center gap-2 text-sm font-bold"><Clock3 className="h-4 w-4 text-indigo-600"/> Revision history</h2><p className="mb-0 mt-2 text-sm text-slate-600">Last assessed: {chapter.lastAssessed}</p><p className="mb-0 mt-1 text-sm text-slate-600">{chapter.attentionReason}</p></div></aside>
        <section className="flex min-h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><div className="flex items-center justify-between gap-3"><div><p className="m-0 text-xs font-semibold uppercase tracking-widest text-indigo-600">{mode === 'prove_it' ? 'Prove It · source-free delayed check' : `Learning companion · ${STAGE_NAME[stage]}`}</p><h2 className="m-0 mt-1 text-lg font-bold">{mode === 'prove_it' ? 'Recall it without your sources.' : 'Think it through, then explain'}</h2></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-800">Live Gemini</span></div><p className="mb-0 mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">{prompt}</p>{loadingSaved && <p className="mb-0 mt-2 text-xs text-slate-500">Restoring saved progress…</p>}</div><div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-5"><div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-indigo-50 p-4 text-sm leading-relaxed text-slate-700"><p className="m-0 font-semibold text-indigo-800">Learning companion</p><p className="mb-0 mt-1">Your response is sent to the server-side Gemini tutor, grounded with saved chapter material, and stored with its evaluation. No local mock fallback is used.</p></div>{messages.map((message) => <div key={message.id} className={`max-w-[90%] whitespace-pre-wrap rounded-2xl p-4 text-sm leading-relaxed ${message.role === 'student' ? 'ml-auto rounded-tr-sm bg-slate-100 text-slate-800' : 'rounded-tl-sm bg-indigo-50 text-slate-700'}`}><p className="m-0 mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{message.role === 'student' ? 'Your response' : 'Gemini companion'} · {STAGE_NAME[message.stage]}</p>{message.text}{message.evaluation && <div className="mt-3 border-t border-indigo-100 pt-2 text-xs text-slate-600"><b>Evaluation:</b> {message.evaluation.status}{message.evaluation.score === null ? '' : ` · ${message.evaluation.score}%`} · {message.evaluation.feedback}</div>}</div>)}{assessment && <div role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"><span className="font-semibold">Saved evaluation: </span>{assessment.status}{assessment.score === null ? '' : ` · ${assessment.score}%`} · {assessment.feedback}{assessment.misconceptions.length > 0 && <span> Misconceptions: {assessment.misconceptions.join('; ')}</span>}</div>}{hint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><span className="font-semibold">Progressive hint: </span>{hint}</div>}{error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}</div><div className="border-t border-slate-100 p-4"><label htmlFor="chapter-response" className="mb-2 block text-xs font-semibold text-slate-600">{mode === 'prove_it' ? 'Unaided response · keep notes closed' : 'Your response · hints unlock after an attempt'}</label><textarea id="chapter-response" rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit() }} placeholder="Explain the concept in your own words…" className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/><div className="mt-2 flex flex-wrap items-center justify-between gap-2">{mode === 'practice' && <button onClick={() => void requestHint()} disabled={!draft.trim() && !attempts.length || busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"><Lightbulb className="h-4 w-4 text-amber-600"/>Progressive hint</button>}<button onClick={() => void submit()} disabled={draft.trim().length < 12 || busy} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"><Send className="h-4 w-4"/>{busy ? 'Thinking…' : mode === 'prove_it' ? 'Submit unassisted check' : 'Send response'}</button></div><p className="mb-0 mt-2 text-[11px] text-slate-400">Live mode: Gemini feedback and evaluation are saved only after the Worker accepts the request.</p></div></section>
        <aside className="space-y-4"><div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="m-0 flex items-center gap-2 text-sm font-bold"><Sparkles className="h-4 w-4 text-indigo-600"/> Learning intelligence</h2><p className="mb-0 mt-1 text-xs text-slate-500">Saved evaluation signals</p><div className="mt-4 space-y-3">{[['Recall', chapter.recallScore, 'bg-emerald-500'], ['Explanation', chapter.explanationScore, 'bg-cyan-500'], ['Application', chapter.applicationScore, 'bg-violet-500']].map(([label, score, color]) => <div key={String(label)}><div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">{label}</span><span className="font-bold text-slate-800">{score === null ? 'Not assessed' : `${score}%`}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${score ?? 0}%` }}/></div></div>)}</div><div className="mt-4 border-t border-slate-100 pt-3"><p className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-400">Delayed retention</p><p className="mb-0 mt-1 text-sm font-semibold text-slate-700">{chapter.nextReassessment}</p></div></div><div className="rounded-2xl border border-rose-100 bg-white p-4"><h2 className="m-0 text-sm font-bold text-slate-800">Recurring friction</h2>{chapter.repeatedMistakes.length ? <ul className="mb-0 mt-2 space-y-2 pl-4 text-sm text-slate-600">{chapter.repeatedMistakes.map((mistake) => <li key={mistake}>{mistake}</li>)}</ul> : <p className="mb-0 mt-2 text-sm text-slate-500">No repeated mistakes recorded.</p>}</div><div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-4"><p className="m-0 text-xs font-bold uppercase tracking-widest text-indigo-600">Session</p><p className="mb-0 mt-2 text-sm font-semibold leading-relaxed text-slate-700">{sessionId ? 'Progress is saved to your authenticated learning session.' : 'A session will be created when you submit your first response.'}</p></div></aside>
      </div>
    </section>
  )
}
