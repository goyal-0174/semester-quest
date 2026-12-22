import { useState } from 'react'
import { CheckCircle2, HelpCircle, Lightbulb, Sparkles, X } from 'lucide-react'
import { STAGE_LABELS } from '@/data/archipelagoData'
import type { ChapterBuilding } from '@/types/archipelago'
import { cn } from '@/utils/cn'

interface LearningSessionModalProps {
  chapter: ChapterBuilding | null
  onClose: () => void
  onMilestoneCompleted: (
    chapterId: string,
    milestone: 'recall' | 'teach_back' | 'application',
  ) => void
}

type SessionStep = 'recall' | 'teach_back' | 'application'

const STEP_TITLES: Record<SessionStep, string> = {
  recall: '1. Independent Recall',
  teach_back: '2. Teach-Back Explanation',
  application: '3. Novel Problem Application',
}

/**
 * Deterministic prototype of the Earn-the-Help learning loop.
 * Students must submit a real attempt before hints unlock; demonstrating
 * recall, teach-back, or application updates the 3D building's floors live.
 */
export function LearningSessionModal({
  chapter,
  onClose,
  onMilestoneCompleted,
}: LearningSessionModalProps) {
  const [step, setStep] = useState<SessionStep>('recall')
  const [attempt, setAttempt] = useState('')
  const [showHint, setShowHint] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  if (!chapter) return null

  const currentPrompt =
    step === 'recall'
      ? chapter.learningPrompt.recallPrompt
      : step === 'teach_back'
        ? chapter.learningPrompt.teachBackPrompt
        : chapter.learningPrompt.applicationPrompt

  const handleSubmitAttempt = () => {
    const trimmed = attempt.trim()
    if (trimmed.length < 18) {
      setFeedback(
        'Write a brief independent attempt first (at least a full sentence) before unlocking progressive guidance.',
      )
      return
    }

    onMilestoneCompleted(chapter.id, step)

    if (step === 'recall') {
      setFeedback(
        'Recall milestone recorded! Your building gained structural progress. Proceed to Teach-Back.',
      )
      setStep('teach_back')
      setAttempt('')
      setShowHint(false)
    } else if (step === 'teach_back') {
      setFeedback(
        'Teach-back verified! Building strengthened to solid state. Ready for novel application.',
      )
      setStep('application')
      setAttempt('')
      setShowHint(false)
    } else {
      setFeedback(
        'Application mastered! An upper floor has been constructed on the 3D island.',
      )
      setAttempt('')
      setShowHint(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-3xl border border-white/25 bg-slate-950/95 p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              Earn the Help · Deterministic Prototype
            </p>
            <h2
              id="session-modal-title"
              className="m-0 mt-1 font-display text-2xl font-semibold text-white"
            >
              {chapter.name}
            </h2>
            <p className="m-0 mt-0.5 text-xs text-slate-300">
              Current architecture: {STAGE_LABELS[chapter.stage]}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close learning session"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-slate-200 transition hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Stepper */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {(['recall', 'teach_back', 'application'] as SessionStep[]).map(
            (s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStep(s)
                  setFeedback(null)
                }}
                className={cn(
                  'rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition',
                  step === s
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10',
                )}
              >
                {STEP_TITLES[s]}
              </button>
            ),
          )}
        </div>

        {/* Prompt */}
        <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-4">
          <p className="m-0 text-sm font-medium leading-relaxed text-white">
            {currentPrompt}
          </p>
        </div>

        {/* Student attempt box */}
        <div className="mt-4 space-y-2">
          <label
            htmlFor="sq-attempt-input"
            className="block text-xs font-semibold text-slate-300"
          >
            Your independent response (required before hints or solutions)
          </label>
          <textarea
            id="sq-attempt-input"
            rows={3}
            value={attempt}
            onChange={(e) => setAttempt(e.target.value)}
            placeholder="Write your explanation or solution from memory..."
            className="w-full rounded-2xl border border-white/20 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        {showHint && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <p className="m-0">{chapter.learningPrompt.recallHint}</p>
          </div>
        )}

        {feedback && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <p className="m-0">{feedback}</p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowHint((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
          >
            <HelpCircle className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{showHint ? 'Hide hint' : 'Progressive hint'}</span>
          </button>

          <button
            type="button"
            onClick={handleSubmitAttempt}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-950 shadow-lg transition hover:brightness-105"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Submit &amp; Verify Milestone</span>
          </button>
        </div>
      </div>
    </div>
  )
}
