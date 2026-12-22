import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { CameraFocusTarget, SubjectIsland } from '@/types/archipelago'

interface CameraRig3DProps {
  islands: SubjectIsland[]
  focusTarget: CameraFocusTarget
  /** Incremented whenever user explicitly clicks a focus button even if target matches */
  focusNonce: number
  motionPaused: boolean
}

function computeCameraGoal(
  islands: SubjectIsland[],
  focusTarget: CameraFocusTarget,
  aspect: number,
): { camPos: THREE.Vector3; targetPos: THREE.Vector3 } {
  if (focusTarget.kind === 'archipelago') {
    const distance = aspect < 0.85 ? 50 : Math.max(37, Math.min(72, 92 / aspect))
    const target = new THREE.Vector3(0, 1.5, 1)
    return {
      camPos: new THREE.Vector3(0, target.y + distance * 0.48, target.z + distance * 0.88),
      targetPos: target,
    }
  }

  const island = islands.find((i) => i.id === focusTarget.subjectId)
  if (!island) {
    return {
      camPos: new THREE.Vector3(0, 29, 48),
      targetPos: new THREE.Vector3(0, -0.5, 1),
    }
  }

  const [ix, iy, iz] = island.worldPosition

  if (focusTarget.kind === 'island') {
    const dist = island.detailLevel === 'benchmark' ? 18.5 : 15.5
    return {
      camPos: new THREE.Vector3(ix + dist * 0.42, iy + 11.5, iz + dist),
      targetPos: new THREE.Vector3(ix, iy + 0.5, iz),
    }
  }

  if (focusTarget.kind === 'observatory') {
    const [ox, oy, oz] = island.observatoryLocalPos
    return {
      camPos: new THREE.Vector3(ix + ox + 5.5, iy + oy + 8.8, iz + oz + 10.5),
      targetPos: new THREE.Vector3(ix + ox, iy + oy + 4.2, iz + oz),
    }
  }

  // Building focus while keeping surrounding island context visible
  const chapter = island.chapters.find((c) => c.id === focusTarget.buildingId)
  if (!chapter) {
    return {
      camPos: new THREE.Vector3(ix + 7, iy + 11, iz + 16),
      targetPos: new THREE.Vector3(ix, iy, iz),
    }
  }

  const bx = ix + chapter.localPosition[0]
  const by = iy + chapter.localPosition[1] + 1.4
  const bz = iz + chapter.localPosition[2]
  return {
    camPos: new THREE.Vector3(bx + 5.8, by + 6.4, bz + 10.8),
    targetPos: new THREE.Vector3(bx, by, bz),
  }
}

/**
 * Smooth OrbitControls + animated camera fly-to rig.
 * Releases lock immediately when the user grabs/zooms manually or when glide completes.
 */
export function CameraRig3D({
  islands,
  focusTarget,
  focusNonce,
  motionPaused,
}: CameraRig3DProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera, size } = useThree()
  const isGlidingRef = useRef(true)
  const goalCamRef = useRef(new THREE.Vector3(0, 23, 43))
  const goalTargetRef = useRef(new THREE.Vector3(0, -0.5, 1))

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = size.width < 700 && focusTarget.kind === 'archipelago' ? 90 : size.width < 700 ? 60 : 45
      camera.updateProjectionMatrix()
    }
    const { camPos, targetPos } = computeCameraGoal(islands, focusTarget, size.width / Math.max(size.height, 1))
    goalCamRef.current.copy(camPos)
    goalTargetRef.current.copy(targetPos)
    isGlidingRef.current = true
  }, [islands, focusTarget, focusNonce, camera, size.width, size.height])

  useFrame((_, delta) => {
    if (!isGlidingRef.current || !controlsRef.current) return

    if (motionPaused) {
      camera.position.copy(goalCamRef.current)
      controlsRef.current.target.copy(goalTargetRef.current)
      controlsRef.current.update()
      isGlidingRef.current = false
      return
    }

    const alpha = Math.min(1, Math.min(delta, 0.05) * 4.2)
    camera.position.lerp(goalCamRef.current, alpha)
    controlsRef.current.target.lerp(goalTargetRef.current, alpha)
    controlsRef.current.update()

    if (
      camera.position.distanceTo(goalCamRef.current) < 0.08 &&
      controlsRef.current.target.distanceTo(goalTargetRef.current) < 0.08
    ) {
      isGlidingRef.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      enablePan
      enableZoom
      enableRotate
      minDistance={6.5}
      maxDistance={68}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI * 0.47}
      onStart={() => {
        isGlidingRef.current = false
      }}
    />
  )
}
