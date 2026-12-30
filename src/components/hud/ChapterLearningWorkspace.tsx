import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronRight, Lightbulb, RefreshCw, Send, Sparkles, X } from 'lucide-react'
import { KNOWLEDGE_STATE_3D_META, STAGE_LABELS } from '@/data/archipelagoData'
import type { ChapterBuilding, SubjectIsland } from '@/types/archipelago'
import { createGeminiProvider, EMPTY_ADAPTIVE_STATE, getSavedLearningSession, type AdaptiveLearningProvider, type AdaptiveState, type LearningEvaluation } from '@/services/geminiProvider'
import { STAGE_ORDER } from '@/services/learningAssessment'
import { createLearningContext, type LearningMessage, type LearningStage } from '@/services/learningProvider'
import { CelebrationOverlay, type CelebrationContent } from '@/components/hud/CelebrationOverlay'

interface Props {
  chapter: ChapterBuilding
  island: SubjectIsland
  onClose: () => void
  mode?: 'practice' | 'prove_it'
  onMilestoneCompleted: (chapterId: string, milestone: LearningStage | 'prove_it') => void
  onProgressSaved?: () => void
}

type AiActivity = {
  state: 'idle' | 'sending' | 'processing' | 'saved' | 'error'
  label: string
}

const STAGE_NAME: Record<LearningStage, string> = { recall: 'Recall', teach_back: 'Teach-back', application: 'Application' }
const stageFromActivity = (activity: string): LearningStage => activity === 'teach_back' || activity === 'application' ? activity : 'recall'
const nextStageOf = (stage: LearningStage): LearningStage | null => {
  const index = STAGE_ORDER.indexOf(stage)
  return index >= 0 && index + 1 < STAGE_ORDER.length ? STAGE_ORDER[index + 1] : null
}
const nextActivityLabel = (stage: LearningStage, mode: 'practice' | 'prove_it') => {
  if (mode === 'prove_it') return 'mastery check'
  const next = nextStageOf(stage)
  return next ? STAGE_NAME[next] : 'delayed retention check'
}
const initialAdaptive = (chapter: ChapterBuilding): AdaptiveState => ({
  ...EMPTY_ADAPTIVE_STATE,
  completionStatus: chapter.completionStatus ?? 'not_started',
  foundational: chapter.foundational ?? false,
  masteryStatus: chapter.masteryStatus ?? 'not_mastered',
  supportAttempts: chapter.supportAttempts ?? 0,
  checkpointPassed: chapter.checkpointPassed ?? false,
  lastNextAction: chapter.nextAction ?? 'continue',
  misconceptions: chapter.misconception ? [chapter.misconception] : [],
})

const AI_COPY: Record<AiActivity['state'], { label: string; className: string }> = {
  idle: { label: 'Powered by Gemini · ready', className: 'bg-indigo-50 text-indigo-800 border-indigo-100' },
  sending: { label: 'Request initiated · sending to Gemini…', className: 'bg-amber-50 text-amber-900 border-amber-200' },
  processing: { label: 'Gemini is analysing your response…', className: 'bg-amber-50 text-amber-900 border-amber-200' },
  saved: { label: 'Response received · saved to your progress', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  error: { label: 'Gemini request failed · nothing was saved', className: 'bg-rose-50 text-rose-800 border-rose-200' },
}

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
  const [ai, setAi] = useState<AiActivity>({ state: 'idle', label: AI_COPY.idle.label })
  const [adaptive, setAdaptive] = useState<AdaptiveState>(() => initialAdaptive(chapter))
  const [failedStreak, setFailedStreak] = useState(0)
  const [autoSupport, setAutoSupport] = useState(false)
  const [support, setSupport] = useState<{ text: string; strategy: string } | null>(null)
  const [checkpointDraft, setCheckpointDraft] = useState('')
  const [celebration, setCelebration] = useState<CelebrationContent | null>(null)
  const [pendingCheckpointKey, setPendingCheckpointKey] = useState<string | null>(null)
  const activeStageRef = useRef<LearningStage>('recall')
  activeStageRef.current = stage
  const meta = KNOWLEDGE_STATE_3D_META[chapter.state]
  const provider: AdaptiveLearningProvider = useMemo(() => createGeminiProvider('/api/learning', { mode, sessionId }), [mode, sessionId])
  const prompt = mode === 'prove_it' || stage === 'recall' ? chapter.learningPrompt.recallPrompt : stage === 'teach_back' ? chapter.learningPrompt.teachBackPrompt : chapter.learningPrompt.applicationPrompt
  const checkpointOpen = Boolean(support || adaptive.lastNextAction === 'basic_checkpoint')
  const aiCopy = AI_COPY[ai.state]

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
      let lastSupport: { text: string; strategy: string } | null = null
      for (const turn of saved.turns) {
        const kind: 'tutor' | 'support' | 'checkpoint' = turn.activity === 'support_explanation' ? 'support' : turn.activity === 'checkpoint' ? 'checkpoint' : 'tutor'
        const turnStage = stageFromActivity(turn.evaluation?.stage ?? (kind === 'tutor' ? turn.activity : 'recall'))
        const evaluation = turn.evaluation ?? undefined
        if (turn.studentText) {
          if (kind === 'tutor') restoredAttempts.push(turn.studentText)
          restored.push({ id: `${turn.id}-student`, role: 'student', text: turn.studentText, stage: turnStage, kind })
        }
        if (turn.assistantText) {
          restored.push({ id: `${turn.id}-assistant`, role: 'assistant', text: turn.assistantText, stage: turnStage, kind, evaluation })
          if (kind === 'support') lastSupport = { text: turn.assistantText, strategy: '' }
        }
        if (kind !== 'support' && evaluation?.status === 'successful') highest = Math.max(highest, STAGE_ORDER.indexOf(turnStage) + 1)
      }
      setAttempts(restoredAttempts)
      setMessages(restored)
      setSupport(lastSupport)
      setUnlocked(STAGE_ORDER.slice(0, Math.max(1, Math.min(STAGE_ORDER.length, highest + 1))))
      const restoredStage = saved.currentActivity === 'completed' ? 'application' : stageFromActivity(saved.currentActivity)
      setStage(restoredStage)
      activeStageRef.current = restoredStage
      const savedAdaptive = saved.adaptive ?? initialAdaptive(chapter)
      setAdaptive(savedAdaptive)
      if (savedAdaptive.lastNextAction === 'basic_checkpoint' && !savedAdaptive.checkpointPassed) setFailedStreak(2)
    }).catch((reason: unknown) => {
      if (active) {
        setError(reason instanceof Error ? reason.message : 'Saved learning progress could not be loaded.')
        setAi({ state: 'error', label: 'Saved progress could not be loaded' })
      }
    }).finally(() => { if (active) setLoadingSaved(false) })
    return () => { active = false }
    // Restore only when the chapter or mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id, mode])

  const noteMisconception = (evaluation: LearningEvaluation) => {
    if (evaluation.misconceptions[0]) {
      setAdaptive((prev) => ({ ...prev, misconceptions: [evaluation.misconceptions[0], ...prev.misconceptions.filter((item) => item !== evaluation.misconceptions[0])].slice(0, 5) }))
    }
  }

  const submit = async () => {
    const response = draft.trim()
    if (response.length < 12 || busy) return
    setBusy(true)
    setDraft('')
    setHint(null)
    setError(null)
    setAi({ state: 'sending', label: AI_COPY.sending.label })
    const timer = window.setTimeout(() => setAi({ state: 'processing', label: AI_COPY.processing.label }), 450)
    const idempotencyKey = pendingIdempotencyKey ?? crypto.randomUUID()
    setPendingIdempotencyKey(idempotencyKey)
    try {
      const workingContext = createLearningContext(island, chapter, stage, attempts)
      const result = await provider.respondToStudent(response, workingContext, idempotencyKey)
      window.clearTimeout(timer)
      setSessionId(result.sessionId)
      setAssessment(result.evaluation)
      setAi({ state: 'saved', label: 'Response received · Gemini evaluation saved' })
      setMessages((current) => [
        ...current,
        { id: `${result.turnId}-student`, role: 'student', text: response, stage, kind: 'tutor' },
        { id: `${result.turnId}-assistant`, role: 'assistant', text: result.text, stage, kind: 'tutor', evaluation: result.evaluation },
      ])
      setAttempts((current) => [...current, response])
      noteMisconception(result.evaluation)
      onProgressSaved?.()
      if (result.evaluation.status === 'successful') {
        setFailedStreak(0)
        onMilestoneCompleted(chapter.id, mode === 'prove_it' ? 'prove_it' : stage)
        const next = nextStageOf(stage)
        if (mode === 'practice' && next) setUnlocked((current) => current.includes(next) ? current : [...current, next])
        setAdaptive((prev) => ({
          ...prev,
          foundational: true,
          completionStatus: mode === 'prove_it' || stage === 'application' ? 'completed' : 'in_progress',
          masteryStatus: mode === 'prove_it' ? 'mastered' : prev.masteryStatus === 'mastered' ? 'mastered' : 'not_mastered',
          lastNextAction: result.evaluation.nextAction ?? 'continue',
        }))
        if (mode === 'prove_it') {
          setCelebration({
            eyebrow: 'RETENTION CONFIRMED',
            title: 'Mastery confirmed!',
            detail: `You recalled ${chapter.name} without your sources after a delay. This building reached its mastery state.`,
            nextStep: 'Return to your island and see the building change.',
          })
        } else if (stage === 'recall') {
          setCelebration({
            eyebrow: 'MILESTONE · RECALL',
            title: 'Level cleared! Recall demonstrated.',
            detail: `You retrieved the key ideas of ${chapter.name} without notes. The first structure is now standing.`,
            nextStep: 'Next: explain the concept in your own words in Teach-back.',
          })
        } else if (stage === 'teach_back') {
          setCelebration({
            eyebrow: 'MILESTONE · TEACH-BACK',
            title: 'Concept explained clearly.',
            detail: `Gemini confirmed that your explanation of ${chapter.name} shows real conceptual understanding.`,
            nextStep: 'Next: apply the idea to a new problem in Application.',
          })
        } else {
          setCelebration({
            eyebrow: 'MILESTONE · APPLICATION',
            title: 'Level cleared! Application demonstrated.',
            detail: `You applied ${chapter.name} to a new problem. Retention is not confirmed yet: a later source-free Prove It check is still needed before mastery.`,
            nextStep: 'Next: come back for a delayed Prove It check.',
          })
        }
      } else if (result.evaluation.status === 'failed') {
        const nextFailures = failedStreak + 1
        setFailedStreak(nextFailures)
        setAdaptive((prev) => ({
          ...prev,
          masteryStatus: 'needs_revision',
          completionStatus: prev.completionStatus === 'not_started' ? 'in_progress' : prev.completionStatus,
          lastNextAction: result.evaluation.nextAction ?? 'revise',
        }))
        if (nextFailures >= 2) setAutoSupport(true)
      }
      setPendingIdempotencyKey(null)
    } catch (reason: unknown) {
      window.clearTimeout(timer)
      setDraft(response)
      setAi({ state: 'error', label: 'Gemini request failed · nothing was saved' })
      setError(reason instanceof Error ? reason.message : 'Gemini could not respond. Your answer was not saved.')
    } finally { setBusy(false) }
  }

  const requestSupport = async (extraAttempts?: string[]) => {
    if (busy) return
    setBusy(true)
    setError(null)
    setAi({ state: 'sending', label: 'Request initiated · asking Gemini for a different explanation…' })
    const timer = window.setTimeout(() => setAi({ state: 'processing', label: 'Gemini is preparing an alternative explanation and checkpoint…' }), 450)
    try {
      const workingContext = createLearningContext(island, chapter, stage, extraAttempts ?? attempts)
      const result = await provider.getSupportExplanation(workingContext, crypto.randomUUID())
      window.clearTimeout(timer)
      setSessionId(result.sessionId)
      setSupport({ text: result.text, strategy: result.strategy ?? '' })
      setMessages((current) => [...current, { id: `${result.turnId}-assistant`, role: 'assistant', text: result.text, stage, kind: 'support', evaluation: result.evaluation }])
      setAdaptive((prev) => ({ ...prev, supportAttempts: prev.supportAttempts + 1, lastNextAction: 'basic_checkpoint', completionStatus: prev.completionStatus === 'not_started' ? 'in_progress' : prev.completionStatus }))
      setFailedStreak(0)
      setAi({ state: 'saved', label: 'Response received · alternative explanation and checkpoint saved' })
      onProgressSaved?.()
    } catch (reason: unknown) {
      window.clearTimeout(timer)
      setAi({ state: 'error', label: 'Gemini request failed · nothing was saved' })
      setError(reason instanceof Error ? reason.message : 'Gemini could not prepare an alternative explanation. Please try again.')
    } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!autoSupport || busy || loadingSaved) return
    setAutoSupport(false)
    void requestSupport()
    // requestSupport is stable enough for this trigger; it reads current stage and attempts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSupport, busy, loadingSaved])

  const submitCheckpoint = async () => {
    const answer = checkpointDraft.trim()
    if (answer.length < 2 || busy) return
    setBusy(true)
    setError(null)
    setAi({ state: 'sending', label: 'Request initiated · sending checkpoint answer to Gemini…' })
    const timer = window.setTimeout(() => setAi({ state: 'processing', label: 'Gemini is evaluating your basic checkpoint…' }), 450)
    const key = pendingCheckpointKey ?? crypto.randomUUID()
    setPendingCheckpointKey(key)
    try {
      const workingContext = createLearningContext(island, chapter, stage, attempts)
      const result = await provider.submitCheckpoint(workingContext, answer, key)
      window.clearTimeout(timer)
      setSessionId(result.sessionId)
      setAssessment(result.evaluation)
      setMessages((current) => [
        ...current,
        { id: `${result.turnId}-student`, role: 'student', text: answer, stage, kind: 'checkpoint' },
        { id: `${result.turnId}-assistant`, role: 'assistant', text: result.text, stage, kind: 'checkpoint', evaluation: result.evaluation },
      ])
      noteMisconception(result.evaluation)
      setCheckpointDraft('')
      setAi({ state: 'saved', label: 'Response received · checkpoint result saved' })
      onProgressSaved?.()
      if (result.evaluation.status === 'successful') {
        const next = nextStageOf(stage)
        const nextName = nextActivityLabel(stage, mode)
        setAdaptive((prev) => ({
          ...prev,
          foundational: true,
          checkpointAttempts: prev.checkpointAttempts + 1,
          checkpointPassed: true,
          completionStatus: next ? prev.completionStatus === 'completed' ? 'completed' : 'in_progress' : 'completed',
          masteryStatus: prev.masteryStatus === 'mastered' ? 'mastered' : 'needs_revision',
          lastNextAction: 'continue',
        }))
        if (mode === 'practice' && next) setUnlocked((current) => current.includes(next) ? current : [...current, next])
        setCelebration({
          eyebrow: 'FOUNDATIONAL CHECKPOINT',
          title: 'Basic checkpoint passed.',
          detail: `You showed the smallest core idea in ${chapter.name}. You can move forward. This concept stays flagged for revision.`,
          nextStep: `Next: continue to ${nextName}. Your revision flag stays visible.`,
        })
      } else {
        setAdaptive((prev) => ({ ...prev, checkpointAttempts: prev.checkpointAttempts + 1, masteryStatus: prev.masteryStatus === 'mastered' ? 'mastered' : 'needs_revision', lastNextAction: 'revise' }))
      }
      setPendingCheckpointKey(null)
    } catch (reason: unknown) {
      window.clearTimeout(timer)
      setAi({ state: 'error', label: 'Gemini request failed · nothing was saved' })
      setError(reason instanceof Error ? reason.message : 'Gemini could not evaluate the checkpoint. Your answer was not saved.')
    } finally { setBusy(false) }
  }

  const requestHint = async () => {
    const response = draft.trim() || attempts.at(-1) || ''
    if (!response || busy) return
    setBusy(true)
    setError(null)
    setAi({ state: 'sending', label: 'Request initiated · asking Gemini for a hint…' })
    const timer = window.setTimeout(() => setAi({ state: 'processing', label: 'Gemini is choosing a progressive hint…' }), 450)
    try {
      const workingContext = createLearningContext(island, chapter, stage, attempts)
      const result = await provider.getProgressiveHint(workingContext, response)
      window.clearTimeout(timer)
      setSessionId(result.sessionId)
      setHint(result.text)
      setAssessment(result.evaluation)
      setAi({ state: 'saved', label: 'Response received · hint saved' })
    } catch (reason: unknown) {
      window.clearTimeout(timer)
      setAi({ state: 'error', label: 'Gemini request failed' })
      setError(reason instanceof Error ? reason.message : 'Gemini could not provide a hint.')
    } finally { setBusy(false) }
  }

  const goToStage = (next: LearningStage) => {
    setStage(next)
    activeStageRef.current = next
    setHint(null)
    setAssessment(null)
    setSupport(null)
    setFailedStreak(0)
  }

  const nextStage = nextStageOf(stage)
  const showNextStep = assessment?.status === 'successful' && !checkpointOpen

  return (
    <section aria-label={`${chapter.name} learning workspace`} className="fixed inset-0 z-40 overflow-y-auto bg-[#f6f8fb] text-slate-900">
      {celebration && <CelebrationOverlay celebration={celebration} onDismiss={() => setCelebration(null)} />}
      <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={onClose} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" aria-label="Return to the 3D island">
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Return to world</span>
          </button>
          <span className="hidden h-7 w-px bg-slate-200 sm:block" />
          <div className="min-w-0">
            <p className="m-0 truncate text-xs font-semibold uppercase tracking-wider text-slate-500">{island.name} <ChevronRight className="inline h-3 w-3" /> {chapter.shortCode}</p>
            <h1 className="m-0 truncate text-lg font-bold text-slate-900">{chapter.name}</h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white md:inline-flex md:items-center md:gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Powered by Gemini</span>
          <span className="hidden rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 lg:inline">{STAGE_LABELS[chapter.stage]}</span>
          <button onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Close workspace"><X className="h-5 w-5" /></button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1600px] gap-5 p-4 md:p-6 xl:grid-cols-[250px_minmax(420px,1fr)_290px]">
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="m-0 text-xs font-semibold uppercase tracking-widest text-slate-400">Chapter workspace</p>
            <h2 className="mb-1 mt-2 text-base font-bold">{chapter.name}</h2>
            <p className="m-0 text-sm leading-relaxed text-slate-600">{chapter.topicSummary}</p>
            <div className="mt-4 rounded-xl bg-slate-50 p-3">
              <p className="m-0 text-xs font-semibold text-slate-500">KNOWLEDGE STATE</p>
              <p className="m-0 mt-1 text-sm font-semibold" style={{ color: meta.dotColor }}>{meta.label}</p>
            </div>
          </div>

          {mode === 'practice' && <nav aria-label="Learning stages" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="m-0 px-2 py-1 text-xs font-bold uppercase tracking-widest text-slate-400">Learning stages</h2>
            {STAGE_ORDER.map((item, index) => {
              const available = unlocked.includes(item)
              const complete = STAGE_ORDER.indexOf(item) < unlocked.length - 1
              return <button key={item} disabled={!available} onClick={() => goToStage(item)} className={`mt-1 flex w-full items-center gap-3 rounded-xl p-3 text-left ${stage === item ? 'bg-indigo-50 text-indigo-800' : available ? 'text-slate-700 hover:bg-slate-50' : 'cursor-not-allowed text-slate-300'}`}>
                <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${complete ? 'bg-emerald-100 text-emerald-700' : stage === item ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>{complete ? <Check className="h-4 w-4" /> : index + 1}</span>
                <span className="text-sm font-semibold">{STAGE_NAME[item]}</span>
              </button>
            })}
          </nav>}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="m-0 text-sm font-bold">Completion and mastery</h2>
            <p className="mb-0 mt-1 text-xs text-slate-500">Two separate records, updated from saved evidence.</p>
            <dl className="m-0 mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Activity</dt><dd className="m-0 font-bold text-slate-800">{adaptive.completionStatus === 'not_started' ? 'Not started' : adaptive.completionStatus === 'in_progress' ? 'In progress' : 'Completed'}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Foundational understanding</dt><dd className="m-0 font-bold text-slate-800">{adaptive.foundational ? 'Demonstrated' : 'Not yet'}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Mastery</dt><dd className={`m-0 font-bold ${adaptive.masteryStatus === 'mastered' ? 'text-emerald-700' : adaptive.masteryStatus === 'needs_revision' ? 'text-rose-700' : 'text-slate-700'}`}>{adaptive.masteryStatus === 'mastered' ? 'Mastered · retention confirmed' : adaptive.masteryStatus === 'needs_revision' ? 'Needs revision' : 'Not mastered yet'}</dd></div>
            </dl>
            {adaptive.completionStatus === 'completed' && adaptive.masteryStatus !== 'mastered' && <p className="mb-0 mt-3 rounded-lg bg-amber-50 p-2 text-xs leading-relaxed text-amber-900">Activity completed. Retention is not confirmed yet. A later Prove It check is still needed.</p>}
            {(chapter.needsRevision || adaptive.masteryStatus === 'needs_revision') && <p className="mb-0 mt-2 rounded-lg bg-rose-50 p-2 text-xs font-semibold leading-relaxed text-rose-800">Revision flag open for this chapter.</p>}
          </div>

          {mode === 'practice' && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="m-0 flex items-center gap-2 text-sm font-bold"><BookOpen className="h-4 w-4 text-indigo-600" /> Study notes & sources</h2>
            <p className="mb-0 mt-2 text-sm text-slate-600">{chapter.recommendedActivity}</p>
            <p className="mb-0 mt-3 text-xs leading-relaxed text-slate-500">Questions are grounded in your uploaded PDF chapter material on the server. Hints unlock after an attempt.</p>
          </div>}
        </aside>

        <section className="flex min-h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="m-0 text-xs font-semibold uppercase tracking-widest text-indigo-600">{mode === 'prove_it' ? 'Prove It · source-free delayed check' : `Learning companion · ${STAGE_NAME[stage]}`}</p>
                <h2 className="m-0 mt-1 text-lg font-bold">{mode === 'prove_it' ? 'Recall it without your sources.' : 'Think it through, then explain'}</h2>
              </div>
              <span role="status" aria-live="polite" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${aiCopy.className}`}>
                <Sparkles className={`h-3.5 w-3.5 ${ai.state === 'sending' || ai.state === 'processing' ? 'animate-pulse' : ''}`} /> {ai.state === 'idle' ? aiCopy.label : ai.label}
              </span>
            </div>
            <p className="mb-0 mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">{prompt}</p>
            {loadingSaved && <p className="mb-0 mt-2 text-xs text-slate-500">Restoring saved progress…</p>}
          </div>

          <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-5" data-testid="learning-messages">
            <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-indigo-50 p-4 text-sm leading-relaxed text-slate-700">
              <p className="m-0 font-semibold text-indigo-800">Gemini learning companion</p>
              <p className="mb-0 mt-1">Your answer is sent to the server-side Gemini tutor with your saved chapter material. Gemini evaluates it and the server stores the result. No local mock fallback is used.</p>
            </div>
            {messages.map((message) => {
              const evaluation = message.evaluation
              const showEvaluation = evaluation && evaluation.status !== 'pending'
              return <div key={message.id} className={`max-w-[92%] whitespace-pre-wrap rounded-2xl p-4 text-sm leading-relaxed ${message.role === 'student' ? 'ml-auto rounded-tr-sm bg-slate-100 text-slate-800' : message.kind === 'support' ? 'rounded-tl-sm border border-amber-200 bg-amber-50 text-slate-800' : message.kind === 'checkpoint' ? 'rounded-tl-sm border border-emerald-200 bg-emerald-50 text-slate-800' : 'rounded-tl-sm bg-indigo-50 text-slate-700'}`}>
                <p className="m-0 mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {message.role === 'student' ? (message.kind === 'checkpoint' ? 'Your checkpoint answer' : 'Your response') : message.kind === 'support' ? 'Gemini · alternative explanation' : message.kind === 'checkpoint' ? 'Gemini · checkpoint feedback' : 'Gemini companion'} · {STAGE_NAME[message.stage]}
                </p>
                {message.text}
                {showEvaluation && <div className="mt-3 border-t border-black/10 pt-2 text-xs text-slate-700">
                  <p className="m-0"><b>Gemini evaluation:</b> {evaluation.status === 'successful' ? 'Demonstrated' : 'Needs another attempt'}{evaluation.score !== null ? ` · ${evaluation.score}%` : ''}</p>
                  {evaluation.feedback && <p className="mb-0 mt-1"><b>Feedback:</b> {evaluation.feedback}</p>}
                  {evaluation.misconceptions.length > 0 && <p className="mb-0 mt-1"><b>Misconception to watch:</b> {evaluation.misconceptions.join('; ')}</p>}
                  {evaluation.revisionConcepts && evaluation.revisionConcepts.length > 0 && <p className="mb-0 mt-1"><b>Review later:</b> {evaluation.revisionConcepts.join(', ')}</p>}
                </div>}
              </div>
            })}
            {busy && <div className="max-w-[90%] rounded-2xl rounded-tl-sm border border-indigo-100 bg-indigo-50/70 p-4 text-sm text-indigo-800" role="status"><Sparkles className="mr-1.5 inline h-4 w-4 animate-pulse" />{ai.label}</div>}
          </div>

          {checkpointOpen && <div className="mx-5 mb-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="m-0 text-xs font-bold uppercase tracking-widest text-amber-800">Basic checkpoint · one small idea</p>
            {adaptive.checkpointPassed ? <>
              <p className="mb-0 mt-2 text-sm leading-relaxed text-emerald-900"><CheckCircle2 className="mr-1.5 inline h-4 w-4" /> Foundational understanding demonstrated. You can move forward. This concept stays flagged for revision.</p>
              <button type="button" onClick={() => { if (mode === 'practice' && nextStageOf(stage)) goToStage(nextStageOf(stage)!); else onClose() }} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">{mode === 'practice' && nextStageOf(stage) ? `Continue to ${STAGE_NAME[nextStageOf(stage)!]}` : 'Return to island'} <ArrowRight className="h-3.5 w-3.5" /></button>
            </> : <>
              <p className="mb-0 mt-1 text-sm leading-relaxed text-slate-700">Answer the small checkpoint question from Gemini above in one or two sentences. Passing it lets you move on, but it does not mark the concept as mastered.</p>
              <label htmlFor="sq-checkpoint-input" className="mt-3 block text-xs font-semibold text-slate-600">Your checkpoint answer</label>
              <textarea id="sq-checkpoint-input" rows={2} value={checkpointDraft} disabled={busy} onChange={(event) => setCheckpointDraft(event.target.value)} placeholder="Write your answer to the small checkpoint question…" className="mt-1 w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-amber-500" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-xs text-slate-500">{checkpointDraft.trim().length < 2 ? 'Write at least a few words first.' : adaptive.checkpointAttempts > 0 ? 'Try again when ready. Gemini will give new feedback.' : 'Gemini will evaluate the checkpoint when you submit.'}</p>
                <button type="button" onClick={() => void submitCheckpoint()} disabled={busy || checkpointDraft.trim().length < 2} className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40">
                  {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Submit basic checkpoint
                </button>
              </div>
            </>}
          </div>}

          <div className="border-t border-slate-100 p-4 md:p-5">
            {error && <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{error}</p>}
            {hint && <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0" /><p className="m-0">{hint}</p></div>}
            <label htmlFor="sq-learning-answer" className="block text-xs font-semibold text-slate-600">Your answer</label>
            <textarea id="sq-learning-answer" rows={4} value={draft} disabled={busy} onChange={(event) => setDraft(event.target.value)} placeholder={stage === 'recall' ? 'Write what you remember without looking at your sources…' : stage === 'teach_back' ? 'Explain the idea in your own words, as if teaching a peer…' : 'Work through the new problem and explain your reasoning…'} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400 focus:bg-white" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void requestHint()} disabled={busy || (!draft.trim() && attempts.length === 0)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><Lightbulb className="h-3.5 w-3.5 text-amber-600" /> Progressive hint</button>
                <button type="button" onClick={() => void requestSupport()} disabled={busy || loadingSaved} className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"><RefreshCw className="h-3.5 w-3.5" /> Stuck? Explain it another way</button>
              </div>
              <button type="button" onClick={() => void submit()} disabled={busy || draft.trim().length < 12} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40">
                {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} {busy ? 'Waiting for Gemini…' : 'Submit to Gemini'}
              </button>
            </div>
            {draft.trim().length > 0 && draft.trim().length < 12 && <p className="mb-0 mt-2 text-xs text-slate-500">Add a little more detail (at least 12 characters) so Gemini can evaluate your reasoning.</p>}
            {showNextStep && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="m-0 text-xs font-semibold text-emerald-900">Saved. Suggested next step: {adaptive.lastNextAction === 'continue' ? nextActivityLabel(stage, mode) : adaptive.lastNextAction === 'basic_checkpoint' ? 'try the basic checkpoint' : 'review the feedback and revise'}.</p>
              {mode === 'prove_it' ? <button type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">Return to island <ArrowRight className="h-3.5 w-3.5" /></button>
                : nextStage ? <button type="button" onClick={() => goToStage(nextStage)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">Continue to {STAGE_NAME[nextStage]} <ArrowRight className="h-3.5 w-3.5" /></button>
                  : <button type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">Return to island <ArrowRight className="h-3.5 w-3.5" /></button>}
            </div>}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="m-0 flex items-center gap-2 text-sm font-bold"><Sparkles className="h-4 w-4 text-indigo-600" /> Learning intelligence</h2>
            <p className="mb-0 mt-1 text-xs text-slate-500">Saved Gemini evaluation signals</p>
            <div className="mt-4 space-y-3">
              {([['Recall', chapter.recallScore, 'bg-emerald-500'], ['Explanation', chapter.explanationScore, 'bg-cyan-500'], ['Application', chapter.applicationScore, 'bg-violet-500']] as const).map(([label, score, color]) => <div key={label}>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">{label}</span><span className="font-bold text-slate-800">{score === null ? 'Not assessed' : `${score}%`}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${score ?? 0}%` }} /></div>
              </div>)}
            </div>
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-400">Delayed retention</p>
              <p className="mb-0 mt-1 text-sm font-semibold text-slate-700">{chapter.nextReassessment}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-rose-100 bg-white p-4">
            <h2 className="m-0 text-sm font-bold text-slate-800">Recurring friction</h2>
            {adaptive.misconceptions.length || chapter.repeatedMistakes.length ? <ul className="mb-0 mt-2 space-y-2 pl-4 text-sm text-slate-600">{[...new Set([...adaptive.misconceptions, ...chapter.repeatedMistakes])].slice(0, 5).map((mistake) => <li key={mistake}>{mistake}</li>)}</ul> : <p className="mb-0 mt-2 text-sm text-slate-500">No repeated misconception recorded yet.</p>}
            <p className="mb-0 mt-3 text-xs text-slate-500">Support explanations requested: {adaptive.supportAttempts} · Checkpoints attempted: {adaptive.checkpointAttempts}</p>
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-4">
            <p className="m-0 text-xs font-bold uppercase tracking-widest text-indigo-600">Session</p>
            <p className="mb-0 mt-2 text-sm font-semibold leading-relaxed text-slate-700">{sessionId ? 'Progress is saved to your authenticated learning session.' : 'A session will be created when you submit your first answer.'}</p>
          </div>
        </aside>
      </div>
    </section>
  )
}
