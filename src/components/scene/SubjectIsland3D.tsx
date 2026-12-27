import { useMemo, useRef } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ChapterBuilding3D } from '@/components/scene/ChapterBuilding3D'
import { ObservatoryTower3D } from '@/components/scene/ObservatoryTower3D'
import { getSpotlightTarget } from '@/data/archipelagoData'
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

function roundedPlatform(width: number, height: number, depth: number, radius: number) {
  const w = width / 2
  const h = height / 2
  const r = Math.min(radius, w, h)
  const shape = new THREE.Shape()
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.08, bevelThickness: 0.07, curveSegments: 8 })
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  return geometry
}

/** Calm, architectural subject island with layered ivory platforms and evidence-state buildings. */
export function SubjectIsland3D({ island, selectedBuildingId, selectedObservatoryIslandId, focusedIslandId, spotlightOverrideChapterId, stateFilter, motionPaused, onSelectIsland, onSelectBuilding, onSelectObservatory }: SubjectIsland3DProps) {
  const floatGroupRef = useRef<THREE.Group>(null)
  const top = useMemo(() => roundedPlatform(18.7, 15.5, 0.72, 1.1), [])
  const middle = useMemo(() => roundedPlatform(17.7, 14.5, 0.68, 0.95), [])
  const lower = useMemo(() => roundedPlatform(15.1, 12.4, 0.58, 0.8), [])
  const porch = useMemo(() => roundedPlatform(7.1, 3.3, 0.48, 0.42), [])
  const spotlightTarget = useMemo(() => getSpotlightTarget(island, spotlightOverrideChapterId), [island, spotlightOverrideChapterId])
  const revisits = island.chapters.filter((chapter) => chapter.state === 'fading').length
  const assessed = island.chapters.filter((chapter) => chapter.state === 'solid' || chapter.state === 'fading').length

  useFrame((state) => {
    if (!floatGroupRef.current || motionPaused) return
    const t = state.clock.elapsedTime + island.motion.phaseOffset
    const [x, y, z] = island.worldPosition
    floatGroupRef.current.position.set(x, y + Math.sin(t * 0.28) * 0.035, z)
    floatGroupRef.current.rotation.z = Math.sin(t * 0.2) * 0.0015
  })

  return <group ref={floatGroupRef} position={island.worldPosition}>
    <mesh geometry={top} position={[0, -0.72, 0]} castShadow receiveShadow onClick={(event) => { event.stopPropagation(); onSelectIsland(island.id) }}>
      <meshStandardMaterial color="#F8F7F1" roughness={0.82} />
    </mesh>
    <mesh geometry={middle} position={[0, -1.4, 0]} castShadow receiveShadow onClick={(event) => { event.stopPropagation(); onSelectIsland(island.id) }}>
      <meshStandardMaterial color="#EAE7DE" roughness={0.86} />
    </mesh>
    <mesh geometry={lower} position={[0, -1.98, 0]} castShadow receiveShadow onClick={(event) => { event.stopPropagation(); onSelectIsland(island.id) }}>
      <meshStandardMaterial color="#D7D2C7" roughness={0.9} />
    </mesh>
    <mesh position={[0, -3.1, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
      <coneGeometry args={[6.1, 2.6, 4, 1]} />
      <meshStandardMaterial color="#D7D2C7" roughness={0.88} />
    </mesh>
    <mesh geometry={porch} position={[0, -1.18, 6.9]} castShadow receiveShadow>
      <meshStandardMaterial color="#F5F2E9" roughness={0.82} />
    </mesh>
    {[0, 1, 2, 3].map((step) => <mesh key={step} position={[0, -0.12 - step * 0.2, 5.15 + step * 0.55]} castShadow receiveShadow>
      <boxGeometry args={[2.65 - step * 0.12, 0.2, 0.52]} />
      <meshStandardMaterial color={step % 2 ? '#D8D5CB' : '#EEEAE0'} roughness={0.84} />
    </mesh>)}
    <mesh position={[0, 0.025, 0.2]} receiveShadow>
      <boxGeometry args={[10.5, 0.045, 0.28]} />
      <meshStandardMaterial color="#E8E5DB" roughness={0.9} />
    </mesh>
    {island.chapters.map((chapter) => <ChapterBuilding3D key={chapter.id} chapter={chapter} terrainY={0.04} isSelected={selectedBuildingId === chapter.id} isSpotlightTarget={spotlightTarget?.id === chapter.id} isDimmed={stateFilter !== 'all' && chapter.state !== stateFilter} motionPaused={motionPaused} onSelect={() => onSelectBuilding(island.id, chapter.id)} />)}
    <ObservatoryTower3D island={island} targetChapter={spotlightTarget} isSelected={selectedObservatoryIslandId === island.id} motionPaused={motionPaused} onSelectObservatory={() => onSelectObservatory(island.id)} />
    <Html position={[0, 4.25, -6.9]} center distanceFactor={31} zIndexRange={[15, 0]}>
      <button type="button" onClick={(event) => { event.stopPropagation(); onSelectIsland(island.id) }} className={`pointer-events-auto min-w-[180px] rounded-xl border px-4 py-2 text-left shadow-lg backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-xl ${focusedIslandId === island.id ? 'border-[#71947e] bg-white text-[#24372c] ring-1 ring-[#71947e]/20' : 'border-[#e0ded4] bg-white/95 text-[#24372c]'}`}>
        <span className="block text-[14px] font-semibold tracking-tight">{island.name.replace(' Island', '')}</span>
        <span className="mt-0.5 block text-[10px] text-[#75817a]">{revisits ? `${revisits} chapter${revisits === 1 ? '' : 's'} to revisit` : `${assessed} of ${island.chapters.length} assessed`}</span>
      </button>
    </Html>
  </group>
}
