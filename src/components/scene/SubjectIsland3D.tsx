import { useMemo, useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ChapterBuilding3D } from '@/components/scene/ChapterBuilding3D'
import { IslandProps3D } from '@/components/scene/IslandProps3D'
import { ObservatoryTower3D } from '@/components/scene/ObservatoryTower3D'
import { WaterFeatures3D } from '@/components/scene/WaterFeatures3D'
import { getSpotlightTarget } from '@/data/archipelagoData'
import { getCliffTextureSet, getGrassTextureSet } from '@/three/proceduralTextures'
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
  const grassTex = useMemo(
    () => getGrassTextureSet(island.theme.grassTop, island.theme.grassRim),
    [island.theme.grassTop, island.theme.grassRim],
  )
  const cliffTex = useMemo(
    () => getCliffTextureSet(island.theme.cliffLight, island.theme.cliffDark),
    [island.theme.cliffLight, island.theme.cliffDark],
  )

  const spotlightTarget = useMemo(() => {
    if (spotlightOverrideChapterId) {
      const override = island.chapters.find(
        (c) => c.id === spotlightOverrideChapterId,
      )
      if (override) return override
    }
    return getSpotlightTarget(island)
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
          map={grassTex.map}
          bumpMap={grassTex.bumpMap}
          bumpScale={0.07}
          roughness={0.86}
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
          map={cliffTex.map}
          bumpMap={cliffTex.bumpMap}
          bumpScale={0.14}
          roughness={0.92}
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

      {/* Island nameplate badge visible at overview */}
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
            'pointer-events-auto whitespace-nowrap rounded-full border px-3.5 py-1 text-xs font-bold tracking-wide shadow-lg backdrop-blur-sm transition',
            isFocused
              ? 'border-amber-300 bg-emerald-950/90 text-amber-100'
              : 'border-white/80 bg-slate-950/75 text-white hover:scale-105 hover:border-emerald-300',
          ].join(' ')}
        >
          {island.name}
        </button>
      </Html>
    </group>
  )
}
