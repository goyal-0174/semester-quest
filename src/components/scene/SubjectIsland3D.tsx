import { useMemo, useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ChapterBuilding3D } from '@/components/scene/ChapterBuilding3D'
import { IslandProps3D } from '@/components/scene/IslandProps3D'
import { ObservatoryTower3D } from '@/components/scene/ObservatoryTower3D'
import { WaterFeatures3D } from '@/components/scene/WaterFeatures3D'
import { getSpotlightTarget } from '@/data/archipelagoData'
import { usePolyhavenTextures } from '@/three/usePolyhavenTextures'
import {
  buildIslandCliffGeometry,
  buildIslandTopGeometry,
  sampleTerrainHeight,
} from '@/three/terrainGeometry'
import type { KnowledgeState3D, SubjectIsland } from '@/types/archipelago'

interface SubjectIsland3DProps {
  island: SubjectIsland
  selectedBuildingId: string | null
  selectedObservatoryIslandId: string | null
  focusedIslandId: string | null
  spotlightOverrideChapterId: string | null
  stateFilter: KnowledgeState3D | 'all'
  motionPaused: boolean
  onSelectIsland: (islandId: SubjectIsland['id']) => void
  onSelectBuilding: (islandId: SubjectIsland['id'], buildingId: string) => void
  onSelectObservatory: (islandId: SubjectIsland['id']) => void
}

/**
 * Complete continuously-floating 3D subject island combining sculpted terrain,
 * layered rocky underside, animated water, vegetation, 5 distinct chapter buildings,
 * corner ruined Observatory, Twin-Tailed Cat, and golden spotlight.
 */
export function SubjectIsland3D({
  island,
  selectedBuildingId,
  selectedObservatoryIslandId,
  focusedIslandId,
  spotlightOverrideChapterId,
  stateFilter,
  motionPaused,
  onSelectIsland,
  onSelectBuilding,
  onSelectObservatory,
}: SubjectIsland3DProps) {
  const floatGroupRef = useRef<THREE.Group>(null)

  const topGeo = useMemo(() => buildIslandTopGeometry(island), [island])
  const cliffGeo = useMemo(() => buildIslandCliffGeometry(island), [island])
  const surfaceTextures = usePolyhavenTextures()

  const spotlightTarget = useMemo(() => {
    return getSpotlightTarget(island, spotlightOverrideChapterId)
  }, [island, spotlightOverrideChapterId])

  useFrame((state) => {
    if (!floatGroupRef.current || motionPaused) return
    const t = state.clock.elapsedTime + island.motion.phaseOffset
    const [wx, wy, wz] = island.worldPosition

    const bob = Math.sin(t * island.motion.bobSpeed) * island.motion.bobAmplitude
    const driftX =
      Math.cos(t * island.motion.driftSpeed) * island.motion.driftAmplitude
    const driftZ =
      Math.sin(t * island.motion.driftSpeed * 0.8) * island.motion.driftAmplitude * 0.65

    floatGroupRef.current.position.set(wx + driftX, wy + bob, wz + driftZ)
    floatGroupRef.current.rotation.z =
      Math.sin(t * island.motion.driftSpeed * 0.9) * island.motion.tiltAmplitude
    floatGroupRef.current.rotation.x =
      Math.cos(t * island.motion.bobSpeed * 0.7) * island.motion.tiltAmplitude * 0.7
  })

  const isFocused = focusedIslandId === island.id
  const startedChapters = island.chapters.filter((chapter) => chapter.stage > 0).length
  const revisitChapters = island.chapters.filter((chapter) => chapter.state === 'fading').length
  const matchingChapters = stateFilter === 'all'
    ? startedChapters
    : island.chapters.filter((chapter) => chapter.state === stateFilter).length

  return (
    <group ref={floatGroupRef} position={island.worldPosition}>
      {/* Sculpted organic grassy top surface */}
      <mesh
        geometry={topGeo}
        receiveShadow
        castShadow
        onClick={(e) => {
          e.stopPropagation()
          onSelectIsland(island.id)
        }}
      >
        <meshStandardMaterial
          vertexColors
          map={surfaceTextures.meadow.map}
          normalMap={surfaceTextures.meadow.normalMap}
          normalScale={[0.28, 0.28]}
          roughnessMap={surfaceTextures.meadow.roughnessMap}
          roughness={0.96}
        />
      </mesh>

      {/* Thick layered rocky cliff perimeter & deep spires */}
      <mesh
        geometry={cliffGeo}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation()
          onSelectIsland(island.id)
        }}
      >
        <meshStandardMaterial
          vertexColors
          map={surfaceTextures.cliff.map}
          normalMap={surfaceTextures.cliff.normalMap}
          normalScale={[0.62, 0.62]}
          roughnessMap={surfaceTextures.cliff.roughnessMap}
          roughness={0.97}
        />
      </mesh>

      {/* Animated river, waterfall & spray */}
      <WaterFeatures3D island={island} motionPaused={motionPaused} />

      {/* Trees, flowers, boulders, pathways, hanging vines */}
      <IslandProps3D island={island} motionPaused={motionPaused} />

      {/* 5 Distinct Chapter Buildings */}
      {island.chapters.map((chapter) => {
        const ty = sampleTerrainHeight(
          island,
          chapter.localPosition[0],
          chapter.localPosition[2],
        )
        const isDimmed =
          stateFilter !== 'all' && chapter.state !== stateFilter
        return (
          <ChapterBuilding3D
            key={chapter.id}
            chapter={chapter}
            terrainY={ty}
            isSelected={selectedBuildingId === chapter.id}
            isSpotlightTarget={spotlightTarget?.id === chapter.id}
            isDimmed={isDimmed}
            motionPaused={motionPaused}
            onSelect={() => onSelectBuilding(island.id, chapter.id)}
          />
        )
      })}

      {/* Signature Corner Ruined Observatory + Twin-Tailed Cat + Golden Spotlight */}
      <ObservatoryTower3D
        island={island}
        targetChapter={spotlightTarget}
        isSelected={selectedObservatoryIslandId === island.id}
        motionPaused={motionPaused}
        onSelectObservatory={() => onSelectObservatory(island.id)}
      />

      {/* Calm subject nameplate remains visible while state filters are active. */}
      <Html
        position={[0, -5.8, island.radius * 0.55]}
        center
        distanceFactor={34}
        zIndexRange={[15, 0]}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSelectIsland(island.id)
          }}
          className={[
            'pointer-events-auto min-w-[142px] rounded-lg border px-3 py-2 text-left shadow-md transition hover:-translate-y-0.5 hover:shadow-lg',
            isFocused
              ? 'border-emerald-800 bg-[#fffdf8] text-slate-900 ring-1 ring-emerald-800/20'
              : 'border-stone-300 bg-[#fffdf8]/95 text-slate-900 hover:border-stone-400',
          ].join(' ')}
        >
          <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-tight">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: island.theme.accentPrimary }} aria-hidden="true" />
            {island.name.replace(' Island', '')}
          </span>
          <span className="ml-3.5 mt-0.5 block text-[10px] font-medium text-slate-600">
            {stateFilter === 'all'
              ? revisitChapters > 0
                ? `${revisitChapters} chapter${revisitChapters === 1 ? '' : 's'} to revisit · ${startedChapters} assessed`
                : `${startedChapters} of ${island.chapters.length} assessed`
              : `${matchingChapters} of ${island.chapters.length} match filter`}
          </span>
        </button>
      </Html>
    </group>
  )
}
