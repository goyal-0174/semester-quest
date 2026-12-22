import {
  ArrowRight,
  Building2,
  CalendarClock,
  Sparkles,
  X,
} from 'lucide-react'
import { KNOWLEDGE_STATE_3D_META, STAGE_LABELS } from '@/data/archipelagoData'
import type { ChapterBuilding, SubjectIsland } from '@/types/archipelago'

interface ChapterDetailPanelProps {
  chapter: ChapterBuilding | null
  island: SubjectIsland | null
  onClose: () => void
  onEnterSession: (chapter: ChapterBuilding) => void
}

/**
 * Unobtrusive floating chapter inspection card showing demonstrated learning scores,
 * building growth stage, revision urgency, and the ENTER LEARNING SESSION action.
 */
export function ChapterDetailPanel({
  chapter,
  island,
  onClose,
  onEnterSession,
}: ChapterDetailPanelProps) {
  if (!chapter || !island) return null

  const meta = KNOWLEDGE_STATE_3D_META[chapter.state]

  return (
    <aside
      aria-label={`${chapter.name} chapter details`}
      className="pointer-events-auto absolute bottom-3 left-3 z-30 w-[min(94vw,24.5rem)] rounded-3xl border border-white/25 bg-slate-950/88 p-5 text-white shadow-2xl backdrop-blur-lg sm:bottom-4 sm:left-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            {island.name} · {chapter.shortCode}
          </p>
          <h2 className="m-0 mt-0.5 font-display text-2xl font-semibold text-white">
            {chapter.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close chapter panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-slate-200 transition hover:bg-white/20"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-white">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: meta.dotColor }}
            aria-hidden="true"
          />
          {meta.label}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
          <Building2 className="h-3 w-3" aria-hidden="true" />
          {STAGE_LABELS[chapter.stage]}
        </span>
      </div>

      <p className="m-0 mt-3 text-xs leading-relaxed text-slate-300">
        {chapter.topicSummary}
      </p>

      {/* Recall / Explanation / Application scores */}
      <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-2">
          <span className="block text-[10px] uppercase tracking-wide text-slate-400">
            Recall
          </span>
          <span className="text-base font-bold text-emerald-300">
            {chapter.recallScore !== null ? `${chapter.recallScore}%` : '—'}
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-2">
          <span className="block text-[10px] uppercase tracking-wide text-slate-400">
            Explanation
          </span>
          <span className="text-base font-bold text-sky-300">
            {chapter.explanationScore !== null
              ? `${chapter.explanationScore}%`
              : '—'}
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-2">
          <span className="block text-[10px] uppercase tracking-wide text-slate-400">
            Application
          </span>
          <span className="text-base font-bold text-amber-300">
            {chapter.applicationScore !== null
              ? `${chapter.applicationScore}%`
              : '—'}
          </span>
        </div>
      </div>

      <dl className="m-0 mt-3.5 space-y-1.5 border-t border-white/15 pt-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="inline-flex items-center gap-1.5 text-slate-400">
            <CalendarClock className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            Last assessed
          </dt>
          <dd className="m-0 font-medium text-white">{chapter.lastAssessed}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="inline-flex items-center gap-1.5 text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            Next check
          </dt>
          <dd className="m-0 font-medium text-amber-200">
            {chapter.nextReassessment}
          </dd>
        </div>
      </dl>

      <div className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200">
        <strong className="text-amber-300">Status note:</strong>{' '}
        {chapter.attentionReason}
      </div>

      <button
        type="button"
        onClick={() => onEnterSession(chapter)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-300 px-4 py-3 text-sm font-bold tracking-wide text-slate-950 shadow-lg transition hover:brightness-105"
      >
        <span>ENTER LEARNING SESSION</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </aside>
  )
}
