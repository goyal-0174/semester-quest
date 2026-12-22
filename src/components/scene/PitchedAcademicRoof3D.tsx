import { useMemo } from 'react'
import * as THREE from 'three'
import type { PolyhavenTextureSet } from '@/three/usePolyhavenTextures'

interface Props {
  width: number
  depth: number
  height: number
  roofColor: string
  wallColor: string
  textures: PolyhavenTextureSet['masonry']
}

function createRoofGeometry(width: number, depth: number, height: number) {
  const halfW = width / 2
  const halfD = depth / 2
  const positions = [
    // Left and right roof planes; the ridge runs along the building depth.
    -halfW, 0, -halfD, 0, height, -halfD, 0, height, halfD,
    -halfW, 0, -halfD, 0, height, halfD, -halfW, 0, halfD,
    0, height, -halfD, halfW, 0, -halfD, halfW, 0, halfD,
    0, height, -halfD, halfW, 0, halfD, 0, height, halfD,
  ]
  const uvs = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  return geometry
}

function createGableGeometry(width: number, height: number, depth: number) {
  const halfW = width / 2
  const halfD = depth / 2
  const positions = [
    -halfW, 0, halfD, halfW, 0, halfD, 0, height, halfD,
    halfW, 0, -halfD, -halfW, 0, -halfD, 0, height, -halfD,
  ]
  const uvs = [0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  return geometry
}

/** A restrained slate-and-stone roof for the library buildings. */
export function PitchedAcademicRoof3D({ width, depth, height, roofColor, wallColor, textures }: Props) {
  const roofGeometry = useMemo(() => createRoofGeometry(width, depth, height), [width, depth, height])
  const gableGeometry = useMemo(() => createGableGeometry(width, height, depth), [width, height, depth])
  const slope = Math.atan2(height, width / 2)

  return (
    <group position={[0, 0.12, 0]}>
      <mesh geometry={gableGeometry} castShadow receiveShadow>
        <meshStandardMaterial map={textures.map} normalMap={textures.normalMap} roughnessMap={textures.roughnessMap} color={wallColor} normalScale={[0.28, 0.28]} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roofGeometry} castShadow receiveShadow>
        <meshStandardMaterial map={textures.map} normalMap={textures.normalMap} roughnessMap={textures.roughnessMap} color={roofColor} normalScale={[0.42, 0.42]} roughness={0.84} side={THREE.DoubleSide} />
      </mesh>
      {/* Deep eaves and a narrow ridge cap read as built joinery, not a cone prop. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 + 0.06), -0.03, 0]} castShadow>
          <boxGeometry args={[0.16, 0.13, depth + 0.28]} />
          <meshStandardMaterial color={roofColor} roughness={0.88} />
        </mesh>
      ))}
      <mesh position={[0, height + 0.035, 0]} castShadow>
        <boxGeometry args={[0.12, 0.12, depth + 0.22]} />
        <meshStandardMaterial color="#555D59" roughness={0.8} />
      </mesh>
      {/* Subtle raised standing seams reinforce the slate roof at scene scale. */}
      {[-0.34, 0.34].map((offset) => (
        <group key={offset}>
          <mesh position={[-width * 0.25, height * 0.5 + 0.035, offset * depth]} rotation={[0, 0, slope]}>
            <boxGeometry args={[0.035, 0.045, depth * 0.9]} />
            <meshStandardMaterial color="#6B716B" roughness={0.82} />
          </mesh>
          <mesh position={[width * 0.25, height * 0.5 + 0.035, offset * depth]} rotation={[0, 0, -slope]}>
            <boxGeometry args={[0.035, 0.045, depth * 0.9]} />
            <meshStandardMaterial color="#6B716B" roughness={0.82} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
