import {
  Compass,
  Eye,
  Globe2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { KNOWLEDGE_STATE_3D_META } from '@/data/archipelagoData'
import type {
  CameraFocusTarget,
  KnowledgeState3D,
  SubjectId,
  SubjectIsland,
} from '@/types/archipelago'
import { cn } from '@/utils/cn'

interface WorldHudProps {
  islands: SubjectIsland[]
  focusTarget: CameraFocusTarget
  stateFilter: KnowledgeState3D | 'all'
  motionPaused: boolean
  onSelectArchipelago: () => void
  onSelectIsland: (subjectId: SubjectId) => void
  onOpenObservatory: (subjectId: SubjectId) => void
  onFilterChange: (filter: KnowledgeState3D | 'all') => void
  onToggleMotion: () => void
}

const FILTER_STATES: KnowledgeState3D[] = [
  'solid',
  'fading',
  'under_construction',
  'dashed_ghost',
]

/**
 * Unobtrusive floating HUD anchored around the 3D world edges.
 * Keeps the 3D floating islands as the centerpiece while giving instant
 * subject navigation, state filtering, Observatory shortcut, and motion control.
 */
export function WorldHud({
  islands,
  focusTarget,
  stateFilter,
  motionPaused,
  onSelectArchipelago,
  onSelectIsland,
  onOpenObservatory,
  onFilterChange,
  onToggleMotion,
}: WorldHudProps) {
  const activeSubjectId: SubjectId =
    focusTarget.kind === 'archipelago' ? 'econometrics' : focusTarget.subjectId

  const urgentCount = islands.reduce(
    (sum, isl) =>
      sum +
      isl.chapters.filter(
        (c) => c.state === 'fading' || c.state === 'under_construction',
      ).length,
    0,
  )

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2.5 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Brand & Subject Island Switcher */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/65 bg-slate-950/75 p-1.5 text-white shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2 px-2.5 py-1">
            <Compass className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span className="font-display text-sm font-semibold tracking-wide text-white">
              Semester Quest
            </span>
            <span className="hidden rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-sky-200 sm:inline">
              Fall 2026
            </span>
          </div>

          <span className="h-5 w-px bg-white/20" aria-hidden="true" />

          <button
            type="button"
            onClick={onSelectArchipelago}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition',
              focusTarget.kind === 'archipelago'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-200 hover:bg-white/10',
            )}
          >
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Full World</span>
          </button>

          {islands.map((island) => {
            const isActive =
              focusTarget.kind !== 'archipelago' &&
              focusTarget.subjectId === island.id
            return (
              <button
                key={island.id}
                type="button"
                onClick={() => onSelectIsland(island.id)}
                className={cn(
                  'rounded-xl px-2.5 py-1.5 text-xs font-semibold transition',
                  isActive
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-200 hover:bg-white/10',
                )}
              >
                {island.name.replace(' Island', '')}
              </button>
            )
          })}
        </div>

        {/* Right Controls: Observatory Shortcut, Reset Camera, Motion Pause */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenObservatory(activeSubjectId)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300/60 bg-violet-950/85 px-3 py-2 text-xs font-semibold text-violet-100 shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:bg-violet-900"
          >
            <Eye className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Observatory</span>
            {urgentCount > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
                {urgentCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onSelectArchipelago}
            title="Reset camera to full archipelago"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/60 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset View</span>
          </button>

          <button
            type="button"
            onClick={onToggleMotion}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/60 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-slate-900"
          >
            {motionPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span>Resume motion</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>Pause motion</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact Knowledge State Filter Strip */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 self-start rounded-full border border-white/55 bg-slate-950/70 px-2.5 py-1.5 text-white shadow-lg backdrop-blur-md">
        <span className="inline-flex items-center gap-1 px-1.5 text-[11px] font-medium text-sky-200">
          <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
          State:
        </span>
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition',
            stateFilter === 'all'
              ? 'bg-white text-slate-950'
              : 'text-slate-200 hover:bg-white/10',
          )}
        >
          All
        </button>
        {FILTER_STATES.map((stateKey) => {
          const meta = KNOWLEDGE_STATE_3D_META[stateKey]
          const active = stateFilter === stateKey
          return (
            <button
              key={stateKey}
              type="button"
              onClick={() => onFilterChange(active ? 'all' : stateKey)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition',
                active
                  ? 'bg-white text-slate-950'
                  : 'text-slate-200 hover:bg-white/10',
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: meta.dotColor }}
                aria-hidden="true"
              />
              <span>{meta.label.split(' — ')[0]}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
