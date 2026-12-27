import { useMemo, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { TwinTailedCat3D } from '@/components/scene/TwinTailedCat3D'
import { buildOutcropGeometry, sampleTerrainHeight } from '@/three/terrainGeometry'
import { usePolyhavenTextures } from '@/three/usePolyhavenTextures'
import type { ChapterBuilding, SubjectIsland, Vec3 } from '@/types/archipelago'

interface ObservatoryTower3DProps {
  island: SubjectIsland
  targetChapter: ChapterBuilding | null
  isSelected: boolean
  motionPaused: boolean
  onSelectObservatory: () => void
}

/**
 * Corner ancient partially-ruined fantasy Observatory inspired by the purple tower reference.
 * Features a stone-and-vine bridge to the island, Twin-Tailed Cat guardian on top,
 * rotating brass-and-cobalt telescope, and a true 3D volumetric golden spotlight cone
 * aimed directly at the active revision priority chapter.
 */
export function ObservatoryTower3D({
  island,
  targetChapter,
  isSelected,
  motionPaused,
  onSelectObservatory,
}: ObservatoryTower3DProps) {
  const [hovered, setHovered] = useState(false)
  const turretYawRef = useRef<THREE.Group>(null)
  const scopePitchRef = useRef<THREE.Group>(null)
  const beamShaderRef = useRef<THREE.ShaderMaterial>(null)

  const [ox, oy, oz] = island.observatoryLocalPos

  const { masonry } = usePolyhavenTextures()
  const outcropGeo = useMemo(
    () =>
      buildOutcropGeometry(
        2.35,
        3.9,
        island.seed + 31,
        island.theme.cliffLight,
        island.theme.cliffDark,
      ),
    [island.seed, island.theme.cliffLight, island.theme.cliffDark],
  )

  // Compute causeway bridge curve connecting corner outcrop to main island perimeter
  const bridgeCurve = useMemo(() => {
    const dirToCenter = new THREE.Vector3(-ox, 0, -oz).normalize()
    const edgePoint = new THREE.Vector3(
      dirToCenter.x * 2.5,
      -0.15,
      dirToCenter.z * 2.5,
    )
    const midPoint = edgePoint.clone().multiplyScalar(0.5)
    midPoint.y = -0.35
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, 0),
      midPoint,
      edgePoint,
    ])
  }, [ox, oz])

  const telescopeWorldLocalOrigin = useMemo(
    () => new THREE.Vector3(ox, oy + 7.0, oz),
    [ox, oy, oz],
  )

  // Distance & direction to target chapter building
  const targetMetrics = useMemo(() => {
    if (!targetChapter) return null
    const targetPos = new THREE.Vector3(
      targetChapter.localPosition[0],
      targetChapter.localPosition[1] +
        sampleTerrainHeight(island, targetChapter.localPosition[0], targetChapter.localPosition[2]) +
        Math.max(1.35, targetChapter.stage * 0.46),
      targetChapter.localPosition[2],
    )
    const delta = new THREE.Vector3().subVectors(
      targetPos,
      telescopeWorldLocalOrigin,
    )
    const dist = delta.length()
    const horizDist = Math.hypot(delta.x, delta.z)
    const yaw = Math.atan2(delta.x, delta.z)
    const pitch = -Math.atan2(delta.y, horizDist)
    const dirNorm: Vec3 = [delta.x / dist, delta.y / dist, delta.z / dist]
    return { dist: Math.max(0.5, dist - 2.47), yaw, pitch, dirNorm }
  }, [island, targetChapter, telescopeWorldLocalOrigin])

  const beamShaderArgs = useMemo(
    () => ({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#C5A66C') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPosition.xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          // vUv.y goes 0 at tip (building) to 1 at telescope lens (or vice versa on cylinder)
          float along = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          vec3 viewDir = normalize(vViewPos);
          float fresnel = pow(abs(dot(vNormal, viewDir)), 1.4);
          float shimmer = 0.96 + 0.04 * sin(vUv.y * 10.0 - uTime * 1.2);
          float alpha = along * fresnel * shimmer * 0.18;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    }),
    [],
  )

  useFrame((state, delta) => {
    if (motionPaused) return
    const dt = Math.min(delta, 0.05)

    // Aim telescope smoothly toward target priority chapter (or gentle idle sweep)
    if (turretYawRef.current && scopePitchRef.current) {
      const goalYaw = targetMetrics
        ? targetMetrics.yaw
        : Math.sin(state.clock.elapsedTime * 0.25) * 0.55
      const goalPitch = targetMetrics ? targetMetrics.pitch : 0.22

      // Shortest-angle lerp for yaw
      let diff = goalYaw - turretYawRef.current.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2

      turretYawRef.current.rotation.y += diff * Math.min(1, dt * 3.0)
      scopePitchRef.current.rotation.x = THREE.MathUtils.lerp(
        scopePitchRef.current.rotation.x,
        goalPitch,
        dt * 3.0,
      )
    }

    if (beamShaderRef.current) {
      beamShaderRef.current.uniforms.uTime.value += dt
    }
  })

  const hasPriority = Boolean(targetMetrics)
  const accentColor = hasPriority ? '#C5A66C' : '#7F9697'

  return (
    <group position={[ox, oy, oz]}>
      {/* Rocky corner outcrop suspended on vines & roots */}
      <mesh geometry={outcropGeo} position={[0, -1.65, 0]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.25, 0]} receiveShadow>
        <cylinderGeometry args={[2.15, 2.25, 0.35, 14]} />
        <meshStandardMaterial color={island.theme.grassRim} roughness={0.85} />
      </mesh>

      {/* Stone & vine causeway connecting corner observatory to main island */}
      <mesh castShadow>
        <tubeGeometry args={[bridgeCurve, 18, 0.22, 8, false]} />
        <meshStandardMaterial color="#16A34A" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <tubeGeometry args={[bridgeCurve, 18, 0.32, 6, false]} />
        <meshStandardMaterial color="#8B7E6B" roughness={0.9} />
      </mesh>

      {/* Interactive tower click hitbox & hover aura */}
      <group
        onClick={(e) => {
          e.stopPropagation()
          onSelectObservatory()
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          document.body.style.cursor = 'auto'
        }}
      >
        {/* Lower stone masonry cylinder */}
        <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.28, 1.48, 3.2, 48]} />
          <meshStandardMaterial
            map={masonry.map}
            normalMap={masonry.normalMap}
            normalScale={[0.35, 0.35]}
            roughnessMap={masonry.roughnessMap}
            roughness={0.92}
          />
        </mesh>

        {/* Stone corbel mid-ring */}
        <mesh position={[0, 3.55, 0]} castShadow>
          <cylinderGeometry args={[1.48, 1.28, 0.42, 48]} />
          <meshStandardMaterial color="#9A9588" roughness={0.86} />
        </mesh>

        {/* Upper cylindrical tower drum */}
        <mesh position={[0, 4.95, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.18, 1.24, 2.45, 48]} />
          <meshStandardMaterial
            map={masonry.map}
            normalMap={masonry.normalMap}
            normalScale={[0.35, 0.35]}
            roughnessMap={masonry.roughnessMap}
            roughness={0.92}
          />
        </mesh>

        {/* Partially ruined / weathered battlements inspired by purple tower reference */}
        {[0, 1, 2, 3, 4, 5, 7, 8, 10].map((idx) => {
          const angle = (idx / 12) * Math.PI * 2
          const height = idx % 3 === 0 ? 0.48 : 0.68
          return (
            <mesh
              key={idx}
              position={[Math.cos(angle) * 1.12, 6.2 + height * 0.5, Math.sin(angle) * 1.12]}
              rotation={[0, -angle, 0]}
              castShadow
            >
              <boxGeometry args={[0.36, height, 0.28]} />
              <meshStandardMaterial color="#9C978A" roughness={0.9} />
            </mesh>
          )
        })}

        {/* Upper parapet floor */}
        <mesh position={[0, 6.18, 0]} receiveShadow>
          <cylinderGeometry args={[1.16, 1.16, 0.14, 48]} />
          <meshStandardMaterial color="#77766D" roughness={0.84} />
        </mesh>

        {/* A glazed observatory dome anchors the telescope and softens the old tower silhouette. */}
        <mesh position={[0, 6.28, 0]} castShadow receiveShadow>
          <sphereGeometry args={[1.12, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#91A6AA" metalness={0.16} roughness={0.38} transparent opacity={0.88} />
        </mesh>
        <mesh position={[0, 6.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.1, 0.075, 10, 40]} />
          <meshStandardMaterial color="#B89A66" metalness={0.36} roughness={0.46} />
        </mesh>

        {/* Subtle dressed-stone buttresses reinforce the historic tower drum. */}
        <group>
          {[0, 1, 2, 3].map((i) => {
            const angle = (i / 4) * Math.PI * 2
            return (
              <mesh
                key={i}
                position={[Math.cos(angle) * 1.2, 4.1, Math.sin(angle) * 1.2]}
                rotation={[0, -angle, 0]}
                castShadow
              >
                <boxGeometry args={[0.26, 4.15, 0.34]} />
                <meshStandardMaterial map={masonry.map} normalMap={masonry.normalMap} roughnessMap={masonry.roughnessMap} color="#AAA394" normalScale={[0.32, 0.32]} roughness={0.92} />
              </mesh>
            )
          })}
        </group>

        {/* Recessed lantern slit with a restrained warm interior reflection. */}
        <mesh position={[0, 4.75, 1.19]}>
          <capsuleGeometry args={[0.28, 0.48, 6, 12]} />
          <meshStandardMaterial color="#625E54" roughness={0.78} />
        </mesh>
        <mesh position={[0, 4.75, 1.23]}>
          <capsuleGeometry args={[0.19, 0.36, 6, 12]} />
          <meshStandardMaterial
            color="#738181"
            emissive="#B49A68"
            emissiveIntensity={hasPriority ? 0.16 : 0.04}
            roughness={0.42}
          />
        </mesh>

        {/* Selection / Hover rim */}
        {(hovered || isSelected) && (
          <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.65, 1.95, 28]} />
          <meshBasicMaterial color="#B49A68" transparent opacity={0.42} />
          </mesh>
        )}

        {/* Observatory label */}
        <Html position={[0, 8.2, 0]} center distanceFactor={24} zIndexRange={[20, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSelectObservatory()
            }}
            className="pointer-events-auto whitespace-nowrap rounded-full border border-[#c7d2ce] bg-[#fffdf8]/95 px-3 py-1 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-sm transition hover:border-[#b49a68]"
          >
            Observatory {hasPriority ? '· Tracking' : '· Clear'}
          </button>
        </Html>
      </group>

      {/* Twin-Tailed Cat Guardian perched atop the ruined tower parapet */}
      <TwinTailedCat3D
        position={[1.36, 6.17, 0.12]}
        lookTargetDir={targetMetrics?.dirNorm ?? null}
        hasPriority={hasPriority}
        motionPaused={motionPaused}
      />

      {/* Rotating Gimbaled Brass & Cobalt Telescope + Volumetric Golden Spotlight */}
      <group ref={turretYawRef} position={[0, 6.72, 0]}>
        {/* Brass mount ring */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.28, 0.08, 8, 24]} />
        <meshStandardMaterial color="#9C8053" metalness={0.42} roughness={0.48} />
        </mesh>

        {/* Pitching telescope tube */}
        <group ref={scopePitchRef} position={[0, 0.15, 1.25]}>
          {/* Main barrel */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.45]} castShadow>
            <cylinderGeometry args={[0.24, 0.18, 1.45, 12]} />
            <meshStandardMaterial color="#596D75" metalness={0.3} roughness={0.46} />
          </mesh>
          {/* Brass collars */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 1.1]}>
            <cylinderGeometry args={[0.28, 0.25, 0.2, 12]} />
            <meshStandardMaterial color="#AF9362" metalness={0.45} roughness={0.43} />
          </mesh>
          {/* Illuminated objective lens */}
          <mesh position={[0, 0, 1.22]}>
            <sphereGeometry args={[0.2, 12, 12]} />
            <meshStandardMaterial
              color={accentColor}
              emissive={accentColor}
              emissiveIntensity={0.18}
            />
          </mesh>

          {/* True 3D Volumetric Spotlight Cone & Light targeting priority chapter */}
          {targetMetrics && (
            <group position={[0, 0, 1.22]}>
              <mesh
                position={[0, 0, targetMetrics.dist * 0.5]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry
                  args={[0.46, 0.075, targetMetrics.dist, 24, 1, true]}
                />
                <shaderMaterial ref={beamShaderRef} args={[beamShaderArgs]} />
              </mesh>
              <pointLight
                position={[0, 0, targetMetrics.dist - 0.6]}
                color="#C5A66C"
                intensity={1.6}
                distance={7}
                decay={1.8}
              />
            </group>
          )}
        </group>
      </group>
    </group>
  )
}
