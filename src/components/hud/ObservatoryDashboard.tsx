import {
  AlertTriangle,
  Cat,
  Crosshair,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  KNOWLEDGE_STATE_3D_META,
  STAGE_LABELS,
  hasDemonstratedEvidence,
  getSpotlightTarget,
} from '@/data/archipelagoData'
import type { ChapterBuilding, SubjectIsland } from '@/types/archipelago'
import { cn } from '@/utils/cn'

interface ObservatoryDashboardProps {
  island: SubjectIsland | null
  activeSpotlightId: string | null
  onClose: () => void
  onSelectChapter: (chapter: ChapterBuilding) => void
  onPointSpotlight: (chapterId: string) => void
}

/**
 * Subject-level intelligence and navigation centre opened from the corner Observatory.
 * Shows revision priorities, retention metrics, repeated mistakes, and live spotlight control.
 */
export function ObservatoryDashboard({
  island,
  activeSpotlightId,
  onClose,
  onSelectChapter,
  onPointSpotlight,
}: ObservatoryDashboardProps) {
  if (!island) return null

  const sortedByPriority = [...island.chapters].sort(
    (a, b) => b.revisionPriority - a.revisionPriority,
  )
  const eligibleIds = new Set(island.chapters.filter(hasDemonstratedEvidence).map((chapter) => chapter.id))
  const defaultPriority = getSpotlightTarget(island)
  const trackedId = eligibleIds.has(activeSpotlightId ?? '')
    ? activeSpotlightId
    : defaultPriority?.id ?? null
  const trackedChapter = island.chapters.find((chapter) => chapter.id === trackedId) ?? null

  return (
    <aside
      aria-label={`${island.name} Observatory Intelligence`}
      className="pointer-events-auto fixed bottom-3 right-3 top-24 z-30 flex w-[min(94vw,28rem)] flex-col overflow-hidden rounded-3xl border border-violet-300/60 bg-slate-950/88 text-white shadow-2xl backdrop-blur-lg sm:bottom-4 sm:right-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-white/15 bg-gradient-to-r from-violet-950/90 to-indigo-950/80 px-5 py-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
            <Cat className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Twin-Tailed Guardian · Observatory</span>
          </div>
          <h2 className="m-0 font-display text-xl font-semibold text-white">
            {island.name}
          </h2>
          <p className="m-0 text-xs text-slate-300">{island.discipline}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Observatory dashboard"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-slate-200 transition hover:bg-white/20"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Priority Summary */}
        <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Revision Priority Queue</span>
            </span>
            <span className="text-[10px] font-medium text-amber-200/80">
              Illustrative Demo Data
            </span>
          </div>
          <p className="m-0 mt-1 text-xs leading-relaxed text-slate-200">
            {trackedChapter
              ? `${activeSpotlightId === trackedId ? 'Spotlight directed to' : 'Priority spotlight on'} ${trackedChapter.name}: ${trackedChapter.attentionReason}`
              : 'No assessed chapters yet. Complete a baseline recall to establish the first evidence-based target.'}
          </p>
        </div>

        {/* All Chapters Analytics List */}
        <div className="space-y-2.5">
          {sortedByPriority.map((chapter) => {
            const meta = KNOWLEDGE_STATE_3D_META[chapter.state]
            const isTracked = trackedId === chapter.id
            const hasEvidence = hasDemonstratedEvidence(chapter)

            return (
              <div
                key={chapter.id}
                className={cn(
                  'rounded-2xl border p-3.5 transition',
                  isTracked
                    ? 'border-amber-400/70 bg-amber-500/10'
                    : 'border-white/15 bg-white/5 hover:border-white/30',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectChapter(chapter)}
                    className="text-left hover:underline"
                  >
                    <p className="m-0 text-sm font-semibold text-white">
                      {chapter.name}
                    </p>
                    <p className="m-0 text-[11px] text-slate-300">
                      {STAGE_LABELS[chapter.stage]} · Assessed {chapter.lastAssessed}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => hasEvidence && onPointSpotlight(chapter.id)}
                    disabled={!hasEvidence}
                    title={hasEvidence ? 'Aim Observatory telescope and golden spotlight at this building' : 'Complete an assessment before spotlighting this chapter'}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                      isTracked
                        ? 'border-amber-300 bg-amber-400 text-slate-950'
                        : 'border-white/25 bg-white/10 text-slate-100 hover:border-amber-300',
                    )}
                  >
                    <Crosshair className="h-3 w-3" aria-hidden="true" />
                    <span>{isTracked ? 'Lit' : hasEvidence ? 'Spotlight' : 'Needs evidence'}</span>
                  </button>
                </div>

                {/* Recall / Explanation / Application scores */}
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                  <div className="rounded-lg bg-black/25 px-2 py-1">
                    <span className="block text-[10px] text-slate-400">Recall</span>
                    <span className="font-semibold text-emerald-300">
                      {chapter.recallScore !== null ? `${chapter.recallScore}%` : '—'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-black/25 px-2 py-1">
                    <span className="block text-[10px] text-slate-400">Teach-Back</span>
                    <span className="font-semibold text-sky-300">
                      {chapter.explanationScore !== null
                        ? `${chapter.explanationScore}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-black/25 px-2 py-1">
                    <span className="block text-[10px] text-slate-400">Apply</span>
                    <span className="font-semibold text-amber-300">
                      {chapter.applicationScore !== null
                        ? `${chapter.applicationScore}%`
                        : '—'}
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.dotColor }}
                      aria-hidden="true"
                    />
                    {meta.label}{chapter.needsRevision && <span className="rounded-full bg-rose-400/20 px-1.5 py-0.5 text-[10px] text-rose-200">Needs Revision</span>}
                  </span>
                  <span className="inline-flex items-center gap-1 text-violet-200">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {chapter.recommendedActivity}
                  </span>
                </div>

                {chapter.repeatedMistakes.length > 0 && (
                  <div className="mt-2 rounded-xl bg-rose-500/15 px-2.5 py-1.5 text-[11px] text-rose-200">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      Repeated pitfall:
                    </span>{' '}
                    {chapter.repeatedMistakes[0]}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
