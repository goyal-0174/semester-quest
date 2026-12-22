import { useEffect, useMemo, useState } from 'react'
import { ChapterLearningWorkspace } from '@/components/hud/ChapterLearningWorkspace'
import { ObservatoryDashboard } from '@/components/hud/ObservatoryDashboard'
import { WorldHud } from '@/components/hud/WorldHud'
import { ArchipelagoCanvas } from '@/components/scene/ArchipelagoCanvas'
import {
  INITIAL_SUBJECT_ISLANDS,
  advanceChapterMilestone,
} from '@/data/archipelagoData'
import type {
  CameraFocusTarget,
  ChapterBuilding,
  KnowledgeState3D,
  SubjectId,
  SubjectIsland,
} from '@/types/archipelago'

/**
 * Full-viewport 3D Semester Quest learning archipelago experience.
 * Keeps the living 3D floating world as the hero while offering non-blocking
 * camera exploration, Observatory intelligence, and Earn-the-Help chapter sessions.
 */
export function WorldOverviewPage() {
  const [islands, setIslands] = useState<SubjectIsland[]>(INITIAL_SUBJECT_ISLANDS)
  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget>({
    kind: 'archipelago',
  })
  const [focusNonce, setFocusNonce] = useState(0)
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(
    null,
  )
  const [observatoryIslandId, setObservatoryIslandId] =
    useState<SubjectId | null>(null)
  const [sessionChapterId, setSessionChapterId] = useState<string | null>(null)
  const [spotlightOverrides, setSpotlightOverrides] = useState<
    Partial<Record<SubjectId, string>>
  >({})
  const [stateFilter, setStateFilter] = useState<KnowledgeState3D | 'all'>(
    'all',
  )
  const [motionPaused, setMotionPaused] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setMotionPaused(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const selectedBuilding = useMemo(() => {
    if (!selectedBuildingId) return null
    for (const isl of islands) {
      const found = isl.chapters.find((c) => c.id === selectedBuildingId)
      if (found) return found
    }
    return null
  }, [islands, selectedBuildingId])

  const selectedBuildingIsland = useMemo(
    () =>
      selectedBuilding
        ? (islands.find((i) => i.id === selectedBuilding.subjectId) ?? null)
        : null,
    [islands, selectedBuilding],
  )

  const observatoryIsland = useMemo(
    () => islands.find((i) => i.id === observatoryIslandId) ?? null,
    [islands, observatoryIslandId],
  )

  const sessionChapter = useMemo(() => {
    if (!sessionChapterId) return null
    for (const isl of islands) {
      const found = isl.chapters.find((c) => c.id === sessionChapterId)
      if (found) return found
    }
    return null
  }, [islands, sessionChapterId])

  const triggerFocus = (next: CameraFocusTarget) => {
    setFocusTarget(next)
    setFocusNonce((n) => n + 1)
  }

  const handleSelectArchipelago = () => {
    setSessionChapterId(null)
    setSelectedBuildingId(null)
    setObservatoryIslandId(null)
    triggerFocus({ kind: 'archipelago' })
  }

  const handleSelectIsland = (subjectId: SubjectId) => {
    setSessionChapterId(null)
    setSelectedBuildingId(null)
    setObservatoryIslandId(null)
    triggerFocus({ kind: 'island', subjectId })
  }

  const handleSelectBuilding = (subjectId: SubjectId, buildingId: string) => {
    setSelectedBuildingId(buildingId)
    setSessionChapterId(buildingId)
    triggerFocus({ kind: 'building', subjectId, buildingId })
  }

  const handleSelectObservatory = (subjectId: SubjectId) => {
    setSelectedBuildingId(null)
    setObservatoryIslandId(subjectId)
    triggerFocus({ kind: 'observatory', subjectId })
  }

  const handlePointSpotlight = (subjectId: SubjectId, chapterId: string) => {
    setSpotlightOverrides((prev) => ({ ...prev, [subjectId]: chapterId }))
  }

  const handleMilestoneCompleted = (
    chapterId: string,
    milestone: 'recall' | 'teach_back' | 'application',
  ) => {
    setIslands((prev) =>
      prev.map((island) => ({
        ...island,
        chapters: island.chapters.map((ch) =>
          ch.id === chapterId ? advanceChapterMilestone(ch, milestone) : ch,
        ),
      })),
    )
  }

  const handleSelectChapterFromObservatory = (chapter: ChapterBuilding) => {
    setSelectedBuildingId(chapter.id)
    setObservatoryIslandId(null)
    setSessionChapterId(chapter.id)
    triggerFocus({
      kind: 'building',
      subjectId: chapter.subjectId,
      buildingId: chapter.id,
    })
  }

  return (
    <main
      id="main-content"
      className="relative h-dvh w-screen overflow-hidden bg-sky-200"
    >
      <h1 className="visually-hidden">
        Semester Quest — 3D Floating Learning Archipelago
      </h1>

      <ArchipelagoCanvas
        islands={islands}
        focusTarget={focusTarget}
        focusNonce={focusNonce}
        selectedBuildingId={selectedBuildingId}
        selectedObservatoryIslandId={observatoryIslandId}
        spotlightOverrides={spotlightOverrides}
        stateFilter={stateFilter}
        motionPaused={motionPaused}
        onSelectIsland={handleSelectIsland}
        onSelectBuilding={handleSelectBuilding}
        onSelectObservatory={handleSelectObservatory}
        onBackgroundClick={() => {
          setSelectedBuildingId(null)
          setObservatoryIslandId(null)
        }}
      />

      <WorldHud
        islands={islands}
        focusTarget={focusTarget}
        stateFilter={stateFilter}
        motionPaused={motionPaused}
        onSelectArchipelago={handleSelectArchipelago}
        onSelectIsland={handleSelectIsland}
        onOpenObservatory={handleSelectObservatory}
        onFilterChange={setStateFilter}
        onToggleMotion={() => setMotionPaused((prev) => !prev)}
      />

      {/* Subtle navigation hint at bottom center when no panels overlap */}
      {!selectedBuilding && !observatoryIsland && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/50 bg-slate-950/65 px-4 py-1.5 text-[11px] font-medium text-white shadow-md backdrop-blur-md">
          Drag to orbit · Scroll to zoom · Right-drag to pan · Click any
          building or corner Observatory
        </div>
      )}

      <ObservatoryDashboard
        island={observatoryIsland}
        activeSpotlightId={
          observatoryIsland ? (spotlightOverrides[observatoryIsland.id] ?? null) : null
        }
        onClose={() => setObservatoryIslandId(null)}
        onSelectChapter={handleSelectChapterFromObservatory}
        onPointSpotlight={(chId) => {
          if (observatoryIsland) {
            handlePointSpotlight(observatoryIsland.id, chId)
          }
        }}
      />

      {sessionChapter && selectedBuildingIsland && (
        <ChapterLearningWorkspace
          chapter={sessionChapter}
          island={selectedBuildingIsland}
          onClose={() => {
            setSessionChapterId(null)
            setSelectedBuildingId(null)
          }}
          onMilestoneCompleted={handleMilestoneCompleted}
        />
      )}
    </main>
  )
}
