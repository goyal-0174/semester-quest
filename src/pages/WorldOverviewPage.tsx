import { useEffect, useMemo, useState } from 'react'
import { ChapterLearningWorkspace } from '@/components/hud/ChapterLearningWorkspace'
import { HomepageDashboardPanels } from '@/components/hud/HomepageDashboardPanels'
import { HomepageHeader } from '@/components/hud/HomepageHeader'
import { ObservatoryDashboard } from '@/components/hud/ObservatoryDashboard'
import { ArchipelagoCanvas } from '@/components/scene/ArchipelagoCanvas'
import { INITIAL_SUBJECT_ISLANDS, advanceChapterMilestone } from '@/data/archipelagoData'
import type { CameraFocusTarget, ChapterBuilding, KnowledgeState3D, SubjectId, SubjectIsland } from '@/types/archipelago'

/** Premium homepage framing around the living, clickable 3D academic archipelago. */
export function WorldOverviewPage() {
  const [islands, setIslands] = useState<SubjectIsland[]>(INITIAL_SUBJECT_ISLANDS)
  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget>({ kind: 'archipelago' })
  const [focusNonce, setFocusNonce] = useState(0)
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null)
  const [observatoryIslandId, setObservatoryIslandId] = useState<SubjectId | null>(null)
  const [sessionChapterId, setSessionChapterId] = useState<string | null>(null)
  const [spotlightOverrides, setSpotlightOverrides] = useState<Partial<Record<SubjectId, string>>>({})
  const [stateFilter, setStateFilter] = useState<KnowledgeState3D | 'all'>('all')
  const [motionPaused, setMotionPaused] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setMotionPaused(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const selectedBuilding = useMemo(() => islands.flatMap((island) => island.chapters).find((chapter) => chapter.id === selectedBuildingId) ?? null, [islands, selectedBuildingId])
  const selectedBuildingIsland = useMemo(() => selectedBuilding ? islands.find((island) => island.id === selectedBuilding.subjectId) ?? null : null, [islands, selectedBuilding])
  const observatoryIsland = useMemo(() => islands.find((island) => island.id === observatoryIslandId) ?? null, [islands, observatoryIslandId])
  const sessionChapter = useMemo(() => islands.flatMap((island) => island.chapters).find((chapter) => chapter.id === sessionChapterId) ?? null, [islands, sessionChapterId])
  const spotlightTarget = useMemo<[number, number, number]>(() => {
    const candidates = islands.flatMap((island) => island.chapters.map((chapter) => ({ island, chapter })))
      .sort((a, b) => b.chapter.revisionPriority - a.chapter.revisionPriority)
    const target = candidates[0]
    if (!target) return [0, 0, 0]
    return [target.island.worldPosition[0] + target.chapter.localPosition[0], target.island.worldPosition[1] + 2, target.island.worldPosition[2] + target.chapter.localPosition[2]]
  }, [islands])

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
    setObservatoryIslandId(null)
    setSelectedBuildingId(buildingId)
    setSessionChapterId(buildingId)
    triggerFocus({ kind: 'building', subjectId, buildingId })
  }
  const handleSelectObservatory = (subjectId: SubjectId) => {
    setSessionChapterId(null)
    setSelectedBuildingId(null)
    setObservatoryIslandId(subjectId)
    triggerFocus({ kind: 'observatory', subjectId })
  }
  const handleOpenChapter = (chapter: ChapterBuilding) => handleSelectBuilding(chapter.subjectId, chapter.id)
  const handleSelectChapterFromObservatory = (chapter: ChapterBuilding) => handleOpenChapter(chapter)
  const handleMilestoneCompleted = (chapterId: string, milestone: 'recall' | 'teach_back' | 'application') => {
    setIslands((prev) => prev.map((island) => ({ ...island, chapters: island.chapters.map((chapter) => chapter.id === chapterId ? advanceChapterMilestone(chapter, milestone) : chapter) })))
  }
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  const scrollHome = () => { handleSelectArchipelago(); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const openInsights = () => scrollTo('learning-progress')
  const openTasks = () => scrollTo('upcoming-tasks')

  return (
    <main id="main-content" className="relative min-h-screen overflow-x-hidden bg-[#e9eef2] text-slate-900">
      <section aria-label="Semester Quest learning archipelago" className="relative isolate h-[min(720px,76svh)] min-h-[620px] overflow-hidden bg-[#bdcbd8] md:h-[min(760px,76svh)]">
        <div className="absolute inset-0 z-0"><ArchipelagoCanvas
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
          onSelectUniversity={handleSelectArchipelago}
          spotlightTarget={spotlightTarget}
          onBackgroundClick={() => { setSelectedBuildingId(null); setObservatoryIslandId(null); setSessionChapterId(null) }}
        /></div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#eaf0f7]/45 via-transparent to-[#dbe5ed]/15" />
        <HomepageHeader
        islands={islands}
        motionPaused={motionPaused}
        stateFilter={stateFilter}
        onFilterChange={setStateFilter}
          onHome={scrollHome}
          onInsights={openInsights}
          onOpenTasks={openTasks}
          onToggleMotion={() => setMotionPaused((value) => !value)}
        />
        <div className="pointer-events-none absolute bottom-14 left-5 z-[2] rounded-full border border-white/70 bg-white/65 px-3 py-1.5 text-[10px] font-medium text-slate-700 shadow-sm backdrop-blur md:bottom-14 md:left-12 md:text-xs">Drag to explore · Click a chapter building to begin · Observatory tracks revision priorities</div>
      </section>

      <HomepageDashboardPanels
        islands={islands}
        onOpenChapter={handleOpenChapter}
        onOpenObservatory={handleSelectObservatory}
        onViewInsights={openInsights}
      />

      <ObservatoryDashboard
        island={observatoryIsland}
        activeSpotlightId={observatoryIsland ? spotlightOverrides[observatoryIsland.id] ?? null : null}
        onClose={() => setObservatoryIslandId(null)}
        onSelectChapter={handleSelectChapterFromObservatory}
        onPointSpotlight={(chapterId) => { if (observatoryIsland) setSpotlightOverrides((prev) => ({ ...prev, [observatoryIsland.id]: chapterId })) }}
      />

      {sessionChapter && selectedBuildingIsland && (
        <ChapterLearningWorkspace
          chapter={sessionChapter}
          island={selectedBuildingIsland}
          onClose={handleSelectArchipelago}
          onMilestoneCompleted={handleMilestoneCompleted}
        />
      )}
    </main>
  )
}
