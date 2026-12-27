import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Vec3 } from '@/types/archipelago'

interface TwinTailedCat3DProps {
  position: Vec3
  /** Direction vector in island local space pointing toward the active priority chapter */
  lookTargetDir?: Vec3 | null
  hasPriority: boolean
  motionPaused: boolean
}

/**
 * Original 3D Nekomata Guardian perched atop the ruined Observatory tower.
 * Features royal indigo-violet fur, cream ruff, glowing amber eyes, twitching ears,
 * head curiosity/tracking, and two independently animated multi-segment tails.
 */
export function TwinTailedCat3D({
  position,
  lookTargetDir,
  hasPriority,
  motionPaused,
}: TwinTailedCat3DProps) {
  const headGroupRef = useRef<THREE.Group>(null)
  const leftEarRef = useRef<THREE.Group>(null)
  const rightEarRef = useRef<THREE.Group>(null)
  const tailLeftBaseRef = useRef<THREE.Group>(null)
  const tailLeftMidRef = useRef<THREE.Group>(null)
  const tailLeftTipRef = useRef<THREE.Group>(null)
  const tailRightBaseRef = useRef<THREE.Group>(null)
  const tailRightMidRef = useRef<THREE.Group>(null)
  const tailRightTipRef = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    if (motionPaused) return
    const t = state.clock.elapsedTime
    const dt = Math.min(delta, 0.05)

    // Head curiosity & tracking toward revision target
    if (headGroupRef.current) {
      let desiredYaw = Math.sin(t * 0.45) * 0.35
      let desiredPitch = Math.sin(t * 0.7) * 0.06
      if (lookTargetDir && hasPriority) {
        desiredYaw = Math.atan2(lookTargetDir[0], lookTargetDir[2]) + Math.sin(t * 0.8) * 0.08
        desiredPitch = 0.14
      }
      headGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        headGroupRef.current.rotation.y,
        desiredYaw,
        dt * 2.2,
      )
      headGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        headGroupRef.current.rotation.x,
        desiredPitch,
        dt * 2.2,
      )
    }

    // Subtle ear twitches
    if (leftEarRef.current) {
      const twitch = Math.pow(Math.max(0, Math.sin(t * 1.9 + 0.5)), 18) * 0.22
      leftEarRef.current.rotation.z = 0.28 + twitch
    }
    if (rightEarRef.current) {
      const twitch = Math.pow(Math.max(0, Math.sin(t * 1.45 + 2.4)), 20) * 0.22
      rightEarRef.current.rotation.z = -0.28 - twitch
    }

    // Independent twin tails (different frequencies & phases!)
    const speedBoost = hasPriority ? 1.25 : 1.0
    if (tailLeftBaseRef.current && tailLeftMidRef.current && tailLeftTipRef.current) {
      tailLeftBaseRef.current.rotation.z = 0.38 + Math.sin(t * 1.55 * speedBoost) * 0.24
      tailLeftBaseRef.current.rotation.x = -0.35 + Math.cos(t * 1.15) * 0.14
      tailLeftMidRef.current.rotation.z = 0.42 + Math.sin(t * 1.55 * speedBoost - 0.7) * 0.28
      tailLeftTipRef.current.rotation.z = 0.35 + Math.sin(t * 1.55 * speedBoost - 1.4) * 0.32
    }

    if (tailRightBaseRef.current && tailRightMidRef.current && tailRightTipRef.current) {
      tailRightBaseRef.current.rotation.z = -0.38 + Math.sin(t * 1.95 * speedBoost + 1.4) * 0.26
      tailRightBaseRef.current.rotation.x = -0.32 + Math.sin(t * 1.3 + 0.8) * 0.16
      tailRightMidRef.current.rotation.z = -0.44 + Math.sin(t * 1.95 * speedBoost + 0.6) * 0.3
      tailRightTipRef.current.rotation.z = -0.34 + Math.sin(t * 1.95 * speedBoost - 0.2) * 0.34
    }
  })

  const furPrimary = '#44375D'
  const furHighlight = '#78658E'
  const creamFur = '#E9E1D5'
  const goldAccent = '#B89A66'

  return (
    <group position={position} scale={0.48}>
      {/* Seated haunches */}
      <mesh position={[0, 0.24, -0.08]} castShadow>
        <sphereGeometry args={[0.3, 14, 14]} />
        <meshStandardMaterial color={furPrimary} roughness={0.62} />
      </mesh>

      {/* Upright arched torso */}
      <mesh position={[0, 0.52, 0.05]} rotation={[0.22, 0, 0]} castShadow>
        <capsuleGeometry args={[0.2, 0.36, 8, 12]} />
        <meshStandardMaterial color={furPrimary} roughness={0.6} />
      </mesh>

      {/* Cream chest ruff */}
      <mesh position={[0, 0.54, 0.2]} scale={[0.9, 1.15, 0.65]}>
        <dodecahedronGeometry args={[0.17, 1]} />
        <meshStandardMaterial color={creamFur} roughness={0.75} />
      </mesh>

      {/* Front paws resting neatly on the parapet */}
      {[-0.12, 0.12].map((px, i) => (
        <group key={i} position={[px, 0.24, 0.23]}>
          <mesh rotation={[-0.15, 0, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.26, 6, 8]} />
            <meshStandardMaterial color={furPrimary} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.15, 0.05]}>
            <sphereGeometry args={[0.072, 10, 10]} />
            <meshStandardMaterial color={creamFur} roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Golden collar medallion */}
      <mesh position={[0, 0.7, 0.14]} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
        <torusGeometry args={[0.16, 0.024, 8, 18]} />
        <meshStandardMaterial
          color={goldAccent}
          metalness={0.65}
          roughness={0.3}
          emissive={hasPriority ? '#F59E0B' : '#38BDF8'}
          emissiveIntensity={0.16}
        />
      </mesh>

      {/* Expressive head group */}
      <group ref={headGroupRef} position={[0, 0.92, 0.14]}>
        <mesh castShadow>
          <sphereGeometry args={[0.23, 16, 16]} />
          <meshStandardMaterial color={furPrimary} roughness={0.58} />
        </mesh>

        {/* Cheek tufts */}
        {[-0.18, 0.18].map((cx, i) => (
          <mesh key={i} position={[cx, -0.05, 0.04]} scale={[0.7, 0.6, 0.8]}>
            <dodecahedronGeometry args={[0.11, 0]} />
            <meshStandardMaterial color={furHighlight} roughness={0.65} />
          </mesh>
        ))}

        {/* Muzzle */}
        <mesh position={[0, -0.06, 0.19]} scale={[1.1, 0.8, 0.9]}>
          <sphereGeometry args={[0.085, 10, 10]} />
          <meshStandardMaterial color={creamFur} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.03, 0.265]}>
          <sphereGeometry args={[0.024, 8, 8]} />
          <meshStandardMaterial color="#F472B6" roughness={0.4} />
        </mesh>

        {/* Glowing golden-amber feline eyes */}
        {[-0.09, 0.09].map((ex, i) => (
          <group key={i} position={[ex, 0.03, 0.185]}>
            <mesh scale={[1.1, 0.95, 0.6]}>
              <sphereGeometry args={[0.044, 10, 10]} />
              <meshStandardMaterial
                color="#FDE047"
                emissive="#F59E0B"
                emissiveIntensity={hasPriority ? 0.34 : 0.12}
              />
            </mesh>
            <mesh position={[0, 0, 0.024]} scale={[0.45, 0.95, 0.5]}>
              <sphereGeometry args={[0.022, 8, 8]} />
              <meshBasicMaterial color="#1E1B4B" />
            </mesh>
          </group>
        ))}

        {/* Forehead star/gem */}
        <mesh position={[0, 0.12, 0.19]} rotation={[0, 0, Math.PI / 4]}>
          <octahedronGeometry args={[0.035, 0]} />
          <meshStandardMaterial
            color={hasPriority ? '#D1AF6C' : '#B8A5CF'}
            emissive={hasPriority ? '#9E7E42' : '#766489'}
            emissiveIntensity={0.18}
          />
        </mesh>

        {/* Left & right ears */}
        <group ref={leftEarRef} position={[-0.14, 0.19, 0.02]} rotation={[0.1, 0, 0.28]}>
          <mesh castShadow>
            <coneGeometry args={[0.085, 0.22, 6]} />
            <meshStandardMaterial color={furPrimary} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <coneGeometry args={[0.042, 0.09, 6]} />
            <meshStandardMaterial
              color={goldAccent}
              emissive={goldAccent}
              emissiveIntensity={0.15}
            />
          </mesh>
        </group>

        <group ref={rightEarRef} position={[0.14, 0.19, 0.02]} rotation={[0.1, 0, -0.28]}>
          <mesh castShadow>
            <coneGeometry args={[0.085, 0.22, 6]} />
            <meshStandardMaterial color={furPrimary} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <coneGeometry args={[0.042, 0.09, 6]} />
            <meshStandardMaterial
              color={goldAccent}
              emissive={goldAccent}
              emissiveIntensity={0.15}
            />
          </mesh>
        </group>
      </group>

      {/* Left Tail (articulated 3-segment nekomata plume) */}
      <group ref={tailLeftBaseRef} position={[-0.1, 0.24, -0.28]}>
        <mesh position={[0, 0.16, -0.05]} castShadow>
          <capsuleGeometry args={[0.058, 0.28, 6, 8]} />
          <meshStandardMaterial color={furPrimary} roughness={0.6} />
        </mesh>
        <group ref={tailLeftMidRef} position={[0, 0.34, -0.08]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.3, 6, 8]} />
            <meshStandardMaterial color={furHighlight} roughness={0.55} />
          </mesh>
          <group ref={tailLeftTipRef} position={[0, 0.35, 0]}>
            <mesh position={[0, 0.14, 0]}>
              <coneGeometry args={[0.068, 0.28, 8]} />
              <meshStandardMaterial
                color={goldAccent}
                emissive={hasPriority ? '#9E7E42' : '#766489'}
                emissiveIntensity={0.12}
              />
            </mesh>
          </group>
        </group>
      </group>

      {/* Right Tail (independent phase & curvature) */}
      <group ref={tailRightBaseRef} position={[0.1, 0.24, -0.28]}>
        <mesh position={[0, 0.16, -0.05]} castShadow>
          <capsuleGeometry args={[0.058, 0.28, 6, 8]} />
          <meshStandardMaterial color={furPrimary} roughness={0.6} />
        </mesh>
        <group ref={tailRightMidRef} position={[0, 0.34, -0.08]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.3, 6, 8]} />
            <meshStandardMaterial color={furHighlight} roughness={0.55} />
          </mesh>
          <group ref={tailRightTipRef} position={[0, 0.35, 0]}>
            <mesh position={[0, 0.14, 0]}>
              <coneGeometry args={[0.068, 0.28, 8]} />
              <meshStandardMaterial
                color="#8E7AA5"
                emissive={hasPriority ? '#B89A66' : '#75648A'}
                emissiveIntensity={0.12}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}
