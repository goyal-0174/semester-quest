import * as THREE from 'three'

interface Props {
  position: [number, number, number]
  rotationY?: number
  width: number
  height: number
  frameColor: string
  glassColor: string
}

/** Layered stone casing, recessed glazing, and a fine mullion for each window opening. */
export function ArchitecturalWindow3D({ position, rotationY = 0, width, height, frameColor, glassColor }: Props) {
  const paneWidth = Math.max(0.1, width - 0.075)
  const paneHeight = Math.max(0.16, height - 0.085)

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0, -0.018]} castShadow>
        <boxGeometry args={[width + 0.09, height + 0.1, 0.065]} />
        <meshStandardMaterial color={frameColor} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0, 0.018]}>
        <boxGeometry args={[paneWidth, paneHeight, 0.022]} />
        <meshStandardMaterial color={glassColor} metalness={0.08} roughness={0.24} emissive="#D4C7A4" emissiveIntensity={0.035} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, 0.032]}>
        <boxGeometry args={[0.026, paneHeight, 0.018]} />
        <meshStandardMaterial color={frameColor} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0, 0.034]}>
        <boxGeometry args={[paneWidth, 0.025, 0.018]} />
        <meshStandardMaterial color={frameColor} roughness={0.82} />
      </mesh>
      <mesh position={[0, -height * 0.54, 0.012]} castShadow>
        <boxGeometry args={[width + 0.14, 0.055, 0.11]} />
        <meshStandardMaterial color={frameColor} roughness={0.86} />
      </mesh>
    </group>
  )
}
