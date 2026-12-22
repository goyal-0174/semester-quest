import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface EnvironmentSky3DProps {
  motionPaused: boolean
}

interface CloudClusterDef {
  id: string
  x: number
  y: number
  z: number
  scale: number
  speed: number
  puffs: Array<[number, number, number, number]>
}

const CLOUD_CLUSTERS: CloudClusterDef[] = [
  {
    id: 'cl-1',
    x: -42,
    y: 12,
    z: -34,
    scale: 1.5,
    speed: 0.48,
    puffs: [
      [0, 0, 0, 2.3],
      [-2.1, -0.4, 0.3, 1.7],
      [2.2, -0.3, -0.2, 1.85],
      [0.8, 0.7, 0.2, 1.55],
    ],
  },
  {
    id: 'cl-2',
    x: -8,
    y: 16,
    z: -42,
    scale: 1.8,
    speed: 0.36,
    puffs: [
      [0, 0, 0, 2.6],
      [-2.4, -0.3, 0.4, 1.8],
      [2.5, -0.4, -0.3, 2.0],
      [-0.7, 0.8, -0.2, 1.65],
    ],
  },
  {
    id: 'cl-3',
    x: 28,
    y: 10,
    z: -28,
    scale: 1.3,
    speed: 0.56,
    puffs: [
      [0, 0, 0, 2.0],
      [-1.8, -0.3, 0.2, 1.5],
      [1.9, -0.2, -0.2, 1.6],
    ],
  },
  {
    id: 'cl-4',
    x: -26,
    y: -9.5,
    z: -18,
    scale: 2.1,
    speed: 0.32,
    puffs: [
      [0, 0, 0, 2.7],
      [-2.7, -0.4, 0.4, 2.1],
      [2.6, -0.5, -0.2, 2.2],
      [0.4, 0.9, 0.3, 1.8],
    ],
  },
  {
    id: 'cl-5',
    x: 18,
    y: -11,
    z: 14,
    scale: 1.9,
    speed: 0.42,
    puffs: [
      [0, 0, 0, 2.4],
      [-2.2, -0.3, 0.3, 1.8],
      [2.4, -0.4, 0.2, 1.9],
    ],
  },
  {
    id: 'cl-6',
    x: 45,
    y: 6,
    z: -16,
    scale: 1.45,
    speed: 0.52,
    puffs: [
      [0, 0, 0, 2.1],
      [-1.9, -0.3, 0.2, 1.55],
      [2.0, -0.2, -0.1, 1.65],
    ],
  },
]

const PARTICLE_COUNT = 120

/**
 * Vibrant sunlit sky dome, continuously drifting volumetric-style 3D cloud clusters,
 * and floating ambient sparkle particles across the archipelago.
 */
export function EnvironmentSky3D({ motionPaused }: EnvironmentSky3DProps) {
  const cloudRefs = useRef<Array<THREE.Group | null>>([])
  const pointsRef = useRef<THREE.Points>(null)

  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#2563EB') },
        uMid: { value: new THREE.Color('#38BDF8') },
        uHorizon: { value: new THREE.Color('#DBEAFE') },
        uSunDir: { value: new THREE.Vector3(0.55, 0.48, -0.68).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.32, 0.68, h));
          col = mix(col, uZenith, smoothstep(0.65, 0.98, h));
          float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          col += vec3(1.0, 0.93, 0.72) * pow(sunDot, 16.0) * 0.42;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  }, [])

  const particleGeo = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3)
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const a = (i * 2.39996) % (Math.PI * 2)
      const r = 8 + ((i * 17) % 42)
      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] = -6 + ((i * 13) % 24)
      positions[i * 3 + 2] = Math.sin(a) * r - 5
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [])

  useFrame((_, delta) => {
    if (motionPaused) return
    const dt = Math.min(delta, 0.05)

    for (let i = 0; i < CLOUD_CLUSTERS.length; i++) {
      const group = cloudRefs.current[i]
      if (!group) continue
      const def = CLOUD_CLUSTERS[i]
      group.position.x += def.speed * dt
      if (group.position.x > 62) {
        group.position.x = -62
      }
    }

    if (pointsRef.current) {
      pointsRef.current.rotation.y += dt * 0.014
    }
  })

  return (
    <group>
      {/* Sky dome */}
      <mesh material={skyMaterial} scale={140}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>

      {/* Soft distant sun glow disc */}
      <mesh position={[44, 34, -56]}>
        <sphereGeometry args={[4.2, 20, 20]} />
        <meshBasicMaterial color="#FEF3C7" transparent opacity={0.82} />
      </mesh>

      {/* Drifting 3D clouds */}
      {CLOUD_CLUSTERS.map((cluster, idx) => (
        <group
          key={cluster.id}
          ref={(el) => {
            cloudRefs.current[idx] = el
          }}
          position={[cluster.x, cluster.y, cluster.z]}
          scale={cluster.scale}
        >
          {cluster.puffs.map(([px, py, pz, rad], pIdx) => (
            <mesh key={pIdx} position={[px, py, pz]}>
              <icosahedronGeometry args={[rad, 2]} />
              <meshStandardMaterial
                color="#FFFFFF"
                emissive="#E0F2FE"
                emissiveIntensity={0.22}
                roughness={0.95}
                transparent
                opacity={0.88}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Ambient drifting sunlight/arcane motes */}
      <points ref={pointsRef} geometry={particleGeo}>
        <pointsMaterial
          color="#FEF08A"
          size={0.22}
          transparent
          opacity={0.68}
          sizeAttenuation
          depthWrite={false}
        />
      </points>
    </group>
  )
}
