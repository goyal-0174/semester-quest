import { useMemo, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { TwinTailedCat3D } from '@/components/scene/TwinTailedCat3D'
import { sampleTerrainHeight } from '@/three/terrainGeometry'
import type { ChapterBuilding, SubjectIsland, Vec3 } from '@/types/archipelago'

interface ObservatoryTower3DProps {
  island: SubjectIsland
  targetChapter: ChapterBuilding | null
  isSelected: boolean
  motionPaused: boolean
  onSelectObservatory: () => void
}

/** Compact silver-blue observatory with a working, restrained revision spotlight. */
export function ObservatoryTower3D({ island, targetChapter, isSelected, motionPaused, onSelectObservatory }: ObservatoryTower3DProps) {
  const [hovered, setHovered] = useState(false)
  const turretYawRef = useRef<THREE.Group>(null)
  const scopePitchRef = useRef<THREE.Group>(null)
  const beamRef = useRef<THREE.Mesh>(null)
  const [ox, oy, oz] = island.observatoryLocalPos
  const telescopeOrigin = useMemo(() => new THREE.Vector3(ox, oy + 1.9, oz), [ox, oy, oz])
  const target = useMemo(() => {
    if (!targetChapter) return null
    const point = new THREE.Vector3(targetChapter.localPosition[0], targetChapter.localPosition[1] + sampleTerrainHeight(island, targetChapter.localPosition[0], targetChapter.localPosition[2]) + Math.max(1.25, targetChapter.stage * 0.42), targetChapter.localPosition[2])
    const delta = point.clone().sub(telescopeOrigin)
    const horizontal = Math.hypot(delta.x, delta.z)
    return { distance: Math.max(2, delta.length() - 1.1), yaw: Math.atan2(delta.x, delta.z), pitch: -Math.atan2(delta.y, horizontal), direction: [delta.x / delta.length(), delta.y / delta.length(), delta.z / delta.length()] as Vec3 }
  }, [island, targetChapter, telescopeOrigin])

  useFrame((state, delta) => {
    if (motionPaused) return
    const dt = Math.min(delta, 0.05)
    if (turretYawRef.current && scopePitchRef.current) {
      const goalYaw = target?.yaw ?? Math.sin(state.clock.elapsedTime * 0.18) * 0.22
      let difference = goalYaw - turretYawRef.current.rotation.y
      while (difference > Math.PI) difference -= Math.PI * 2
      while (difference < -Math.PI) difference += Math.PI * 2
      turretYawRef.current.rotation.y += difference * Math.min(1, dt * 2.8)
      scopePitchRef.current.rotation.x = THREE.MathUtils.lerp(scopePitchRef.current.rotation.x, target?.pitch ?? 0.08, dt * 2.8)
    }
    if (beamRef.current) beamRef.current.visible = Boolean(target)
  })

  return <group position={[ox, oy, oz]}>
    <group onClick={(event) => { event.stopPropagation(); onSelectObservatory() }} onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto' }}>
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow><cylinderGeometry args={[1.52, 1.62, 0.3, 40]} /><meshStandardMaterial color="#D9D8D0" roughness={0.72} /></mesh>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow><cylinderGeometry args={[1.35, 1.48, 0.28, 40]} /><meshStandardMaterial color="#F5F3EC" roughness={0.64} /></mesh>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow><cylinderGeometry args={[1.08, 1.2, 0.75, 40]} /><meshStandardMaterial color="#E4E4DF" roughness={0.58} /></mesh>
      <mesh position={[0, 0.93, 0.98]}><boxGeometry args={[0.38, 0.52, 0.09]} /><meshStandardMaterial color="#879BA2" metalness={0.15} roughness={0.38} /></mesh>
      <mesh position={[0, 1.34, 0]} castShadow receiveShadow><sphereGeometry args={[1.09, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#91AEB8" metalness={0.28} roughness={0.32} /></mesh>
      <mesh position={[0, 1.36, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.08, 0.075, 10, 44]} /><meshStandardMaterial color="#D5D5CF" metalness={0.3} roughness={0.36} /></mesh>
      <mesh position={[0, 1.74, 0]} rotation={[0, 0, 0.12]}><boxGeometry args={[0.1, 0.76, 0.045]} /><meshStandardMaterial color="#708994" metalness={0.28} roughness={0.4} /></mesh>
      {(hovered || isSelected) && <mesh position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[1.68, 1.86, 48]} /><meshBasicMaterial color="#D6B875" transparent opacity={0.6} /></mesh>}
      <Html position={[0, 2.65, 0]} center distanceFactor={24} zIndexRange={[24, 0]}>
        <button type="button" onClick={(event) => { event.stopPropagation(); onSelectObservatory() }} className={`pointer-events-auto whitespace-nowrap rounded-full border bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-[#485d63] shadow-md transition ${hovered || isSelected ? 'border-[#D6B875] ring-1 ring-[#D6B875]/40' : 'border-[#cfd8d7]'}`}>Observatory{target ? ' · Spotlight' : ''}</button>
      </Html>
    </group>
    <TwinTailedCat3D position={[1.45, 0.68, -0.15]} lookTargetDir={target?.direction ?? null} hasPriority={Boolean(target)} motionPaused={motionPaused} />
    <group ref={turretYawRef} position={[0, 1.85, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.55, 0.07, 8, 28]} /><meshStandardMaterial color="#9CAEB1" metalness={0.52} roughness={0.38} /></mesh>
      <group ref={scopePitchRef} position={[0, 0, 0.46]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.48]} castShadow><cylinderGeometry args={[0.13, 0.18, 1.1, 16]} /><meshStandardMaterial color="#7894A0" metalness={0.34} roughness={0.36} /></mesh>
        <mesh position={[0, 0, 1.04]}><sphereGeometry args={[0.14, 16, 12]} /><meshStandardMaterial color={target ? '#D6B875' : '#B9D0D5'} emissive={target ? '#D6B875' : '#B9D0D5'} emissiveIntensity={target ? 0.32 : 0.1} /></mesh>
        {target && <mesh ref={beamRef} position={[0, 0, target.distance * 0.5 + 0.95]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.28, 0.055, target.distance, 18, 1, true]} /><meshBasicMaterial color="#D6B875" transparent opacity={0.11} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
      </group>
    </group>
  </group>
}
