import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { KnowledgeState3D } from '@/types/archipelago'

type FilterValue = KnowledgeState3D | 'all'

interface Props {
  stateFilter: FilterValue
  onFilterChange: (filter: FilterValue) => void
}

const FILTER_OPTIONS: Array<{ value: FilterValue; label: string; description: string }> = [
  { value: 'all', label: 'All states', description: 'Show every chapter state' },
  { value: 'solid', label: 'Solid · demonstrated', description: 'Show demonstrated chapters' },
  { value: 'fading', label: 'Revisit', description: 'Show chapters due for review' },
  { value: 'under_construction', label: 'In progress', description: 'Show chapters being studied' },
  { value: 'dashed_ghost', label: 'Unstudied', description: 'Show chapters without assessment evidence' },
]

/** A functional learning-state filter with ThreeUI-inspired proximity spring motion. */
export function KnowledgeStateDock({ stateFilter, onFilterChange }: Props) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    setPointer({
      x: event.clientX - rect.left + event.currentTarget.scrollLeft,
      y: event.clientY - rect.top,
    })
  }

  const motionFor = (index: number) => {
    const item = itemRefs.current[index]
    if (!item || !pointer) return undefined
    const influence = Math.max(0, 1 - Math.hypot(
      pointer.x - item.offsetLeft - item.offsetWidth / 2,
      pointer.y - item.offsetTop - item.offsetHeight / 2,
    ) / 122)
    if (influence === 0) return undefined

    const widthScale = 1 + (17 / Math.max(item.offsetWidth, 120)) * influence
    const heightScale = 1 + (16 / Math.max(item.offsetHeight, 40)) * influence
    const drop = 3.5 * influence
    return { transform: `translateY(${-drop}px) scale(${widthScale}, ${heightScale})` }
  }

  return (
    <div
      role="group"
      aria-label="Filter chapter buildings by learning state"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointer(null)}
      className="knowledge-state-dock pointer-events-auto flex max-w-[calc(100vw-2rem)] gap-1.5 overflow-x-auto rounded-[1.15rem] border border-white/75 bg-white/92 p-1.5 shadow-[0_12px_34px_rgba(31,41,55,.18)] backdrop-blur-xl"
    >
      {FILTER_OPTIONS.map(({ value, label, description }, index) => (
        <button
          key={value}
          ref={(node) => { itemRefs.current[index] = node }}
          type="button"
          title={description}
          aria-label={`${label}: ${description}`}
          aria-pressed={stateFilter === value}
          onClick={() => onFilterChange(value)}
          style={motionFor(index)}
          className={`knowledge-state-dock__item relative z-0 shrink-0 whitespace-nowrap rounded-[0.85rem] border px-3 py-2 text-[10px] font-semibold transition-[transform,background-color,color,box-shadow] duration-300 ease-[cubic-bezier(.19,.7,.25,1.12)] focus-visible:z-10 motion-reduce:transition-none md:px-3.5 md:text-[11px] ${stateFilter === value ? 'z-[1] border-slate-900 bg-slate-900 text-white shadow-sm' : 'border-transparent bg-stone-50/90 text-slate-700 hover:bg-white'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
