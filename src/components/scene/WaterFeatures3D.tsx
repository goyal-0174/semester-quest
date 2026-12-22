import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getRiverCenterX, sampleTerrainHeight } from '@/three/terrainGeometry'
import type { SubjectIsland } from '@/types/archipelago'

interface WaterFeatures3DProps {
  island: SubjectIsland
  motionPaused: boolean
}

/**
 * Custom GLSL animated turquoise river, mountain spring waterfall,
 * cliff-edge waterfall cascade, and rising mist puffs.
 */
export function WaterFeatures3D({
  island,
  motionPaused,
}: WaterFeatures3DProps) {
  const riverShaderRef = useRef<THREE.ShaderMaterial>(null)
  const fallShaderRef = useRef<THREE.ShaderMaterial>(null)
  const mistGroupRef = useRef<THREE.Group>(null)

  const riverGeometry = useMemo(() => {
    if (!island.hasRiver) return null
    const points: THREE.Vector3[] = []
    const steps = 28
    const zStart = -island.radius * 0.64
    const zEnd = island.radius * 0.96
    for (let i = 0; i <= steps; i++) {
      const z = THREE.MathUtils.lerp(zStart, zEnd, i / steps)
      const x = getRiverCenterX(z, island.radius)
      const y = sampleTerrainHeight(island, x, z) + 0.14
      points.push(new THREE.Vector3(x, y, z))
    }

    // Build flat ribbon along curve
    const width = 1.05
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []

    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      const next = points[Math.min(points.length - 1, i + 1)]
      const dir = new THREE.Vector3().subVectors(next, p).normalize()
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(width * 0.5)

      positions.push(p.x - perp.x, p.y, p.z - perp.z)
      positions.push(p.x + perp.x, p.y, p.z + perp.z)
      const v = i / (points.length - 1)
      uvs.push(0, v * 4)
      uvs.push(1, v * 4)

      if (i < points.length - 1) {
        const base = i * 2
        indices.push(base, base + 2, base + 1)
        indices.push(base + 1, base + 2, base + 3)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }, [island])

  const waterShaderArgs = useMemo(
    () => ({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uWater: { value: new THREE.Color(island.theme.waterTint) },
        uFoam: { value: new THREE.Color(island.theme.waterFoam) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.y += sin(uv.y * 6.0 - uTime * 2.5 + uv.x * 3.0) * 0.028;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uWater;
        uniform vec3 uFoam;
        varying vec2 vUv;
        void main() {
          float flow = fract(vUv.y - uTime * 0.55);
          float streak1 = smoothstep(0.65, 0.95, sin((vUv.x * 7.0 + sin(vUv.y * 4.0 - uTime * 2.0) * 0.5) * 3.14159));
          float streak2 = smoothstep(0.75, 1.0, sin((vUv.y * 5.0 - uTime * 3.2) * 2.5));
          float edgeFoam = smoothstep(0.36, 0.5, abs(vUv.x - 0.5));
          float foamMask = clamp(streak1 * 0.35 + streak2 * 0.4 + edgeFoam * 0.65 + flow * 0.08, 0.0, 1.0);
          vec3 col = mix(uWater, uFoam, foamMask * 0.72);
          gl_FragColor = vec4(col, 0.9);
        }
      `,
    }),
    [island.theme.waterTint, island.theme.waterFoam],
  )

  useFrame((state, delta) => {
    if (motionPaused) return
    const dt = Math.min(delta, 0.05)
    if (riverShaderRef.current) {
      riverShaderRef.current.uniforms.uTime.value += dt
    }
    if (fallShaderRef.current) {
      fallShaderRef.current.uniforms.uTime.value += dt * 1.65
    }
    if (mistGroupRef.current) {
      const t = state.clock.elapsedTime
      mistGroupRef.current.children.forEach((child, idx) => {
        const s = 0.85 + Math.sin(t * 2.1 + idx * 1.3) * 0.24
        child.scale.setScalar(s)
        child.position.y = Math.sin(t * 1.7 + idx) * 0.16
      })
    }
  })

  const frontZ = island.radius * 0.96
  const frontX = island.hasRiver ? getRiverCenterX(frontZ, island.radius) : 0.6
  const frontY = sampleTerrainHeight(island, frontX, frontZ)

  return (
    <group>
      {/* Winding river */}
      {island.hasRiver && riverGeometry && (
        <mesh geometry={riverGeometry} receiveShadow>
          <shaderMaterial ref={riverShaderRef} args={[waterShaderArgs]} />
        </mesh>
      )}

      {/* Pond on islands without full river */}
      {!island.hasRiver && (
        <mesh
          position={[0.4, sampleTerrainHeight(island, 0.4, 0.2) + 0.09, 0.2]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[1.65, 24]} />
          <shaderMaterial ref={riverShaderRef} args={[waterShaderArgs]} />
        </mesh>
      )}

      {/* Front cliff waterfall cascade */}
      {island.hasWaterfall && (
        <group position={[frontX, frontY, frontZ]}>
          {/* Mountain spring cascade on river islands */}
          {island.hasRiver && (
            <mesh
              position={[
                getRiverCenterX(-island.radius * 0.64, island.radius) - frontX,
                1.1 - frontY,
                -island.radius * 0.64 - frontZ,
              ]}
              rotation={[-0.36, 0, 0]}
            >
              <planeGeometry args={[1.0, 2.3, 4, 8]} />
              <shaderMaterial ref={fallShaderRef} args={[waterShaderArgs]} />
            </mesh>
          )}

          {/* Cliff-edge waterfall pouring into the sky */}
          <mesh position={[0, -2.15, 0.25]} rotation={[0.08, 0, 0]}>
            <planeGeometry args={[1.22, 4.4, 4, 10]} />
            <shaderMaterial ref={fallShaderRef} args={[waterShaderArgs]} />
          </mesh>

          {/* Animated spray mist puffs */}
          <group ref={mistGroupRef} position={[0, -4.15, 0.4]}>
            {[-0.45, 0, 0.48].map((mx, i) => (
              <mesh key={i} position={[mx, 0, (i % 2) * 0.2]}>
                <icosahedronGeometry args={[0.42, 1]} />
                <meshStandardMaterial
                  color="#E0F2FE"
                  emissive="#BAE6FD"
                  emissiveIntensity={0.35}
                  transparent
                  opacity={0.72}
                  roughness={1}
                />
              </mesh>
            ))}
          </group>
        </group>
      )}
    </group>
  )
}
