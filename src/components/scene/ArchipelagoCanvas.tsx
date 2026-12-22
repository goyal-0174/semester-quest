import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { CameraRig3D } from '@/components/scene/CameraRig3D'
import { EnvironmentSky3D } from '@/components/scene/EnvironmentSky3D'
import { SubjectIsland3D } from '@/components/scene/SubjectIsland3D'
import { UniversityIsland3D } from '@/components/scene/UniversityIsland3D'
import type {
  CameraFocusTarget,
  KnowledgeState3D,
  SubjectId,
  SubjectIsland,
} from '@/types/archipelago'

interface ArchipelagoCanvasProps {
  islands: SubjectIsland[]
  focusTarget: CameraFocusTarget
  focusNonce: number
  selectedBuildingId: string | null
  selectedObservatoryIslandId: SubjectId | null
  spotlightOverrides: Partial<Record<SubjectId, string>>
  stateFilter: KnowledgeState3D | 'all'
  motionPaused: boolean
  onSelectIsland: (subjectId: SubjectId) => void
  onSelectBuilding: (subjectId: SubjectId, buildingId: string) => void
  onSelectObservatory: (subjectId: SubjectId) => void
  onSelectUniversity: () => void
  spotlightTarget: [number, number, number]
  onBackgroundClick: () => void
}

/**
 * Full interactive React Three Fiber 3D Canvas rendering the floating archipelago,
 * directional sunlight with soft shadows, drifting sky, and smooth camera exploration.
 */
export function ArchipelagoCanvas({
  islands,
  focusTarget,
  focusNonce,
  selectedBuildingId,
  selectedObservatoryIslandId,
  spotlightOverrides,
  stateFilter,
  motionPaused,
  onSelectIsland,
  onSelectBuilding,
  onSelectObservatory,
  onSelectUniversity,
  spotlightTarget,
  onBackgroundClick,
}: ArchipelagoCanvasProps) {
  const focusedIslandId =
    focusTarget.kind === 'archipelago' ? null : focusTarget.subjectId

  return (
    <div className="relative h-full w-full select-none">
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center bg-sky-100 text-sm font-medium text-sky-900">
            Preparing 3D Archipelago…
          </div>
        }
      >
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 29, 48], fov: 45, near: 0.2, far: 260 }}
          onPointerMissed={() => onBackgroundClick()}
        >
          {/* Warm, architectural daylight with restrained cool fill */}
          <ambientLight intensity={0.56} color="#f0f3f4" />
          <hemisphereLight args={['#d8e6f2', '#667769', 0.76]} />

          <directionalLight
            position={[24, 34, 22]}
            intensity={1.58}
            color="#FFFBEB"
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-near={5}
            shadow-camera-far={95}
            shadow-camera-left={-38}
            shadow-camera-right={38}
            shadow-camera-top={32}
            shadow-camera-bottom={-32}
            shadow-bias={-0.0005}
          />

          {/* Cool atmospheric rim light */}
          <directionalLight
            position={[-28, 12, -24]}
            intensity={0.55}
            color="#7DD3FC"
          />

          <EnvironmentSky3D motionPaused={motionPaused} />

          {islands.map((island) => (
            <SubjectIsland3D
              key={island.id}
              island={island}
              selectedBuildingId={selectedBuildingId}
              selectedObservatoryIslandId={selectedObservatoryIslandId}
              focusedIslandId={focusedIslandId}
              spotlightOverrideChapterId={spotlightOverrides[island.id] ?? null}
              stateFilter={stateFilter}
              motionPaused={motionPaused}
              onSelectIsland={onSelectIsland}
              onSelectBuilding={onSelectBuilding}
              onSelectObservatory={onSelectObservatory}
            />
          ))}

          <UniversityIsland3D onOpen={onSelectUniversity} spotlightTarget={spotlightTarget} />

          <CameraRig3D
            islands={islands}
            focusTarget={focusTarget}
            focusNonce={focusNonce}
            motionPaused={motionPaused}
          />
        </Canvas>
      </Suspense>
    </div>
  )
}
