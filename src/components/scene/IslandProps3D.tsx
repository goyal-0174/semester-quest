import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  getIslandEdgeRadius,
  getRiverCenterX,
  sampleTerrainHeight,
} from '@/three/terrainGeometry'
import type { SubjectIsland } from '@/types/archipelago'

interface IslandProps3DProps {
  island: SubjectIsland
  motionPaused: boolean
}

interface TreeDef {
  x: number
  y: number
  z: number
  scale: number
  variant: 'emerald_oak' | 'cypress' | 'blossom'
  phase: number
}

interface FlowerDef {
  x: number
  y: number
  z: number
  color: string
}

interface RockDef {
  x: number
  y: number
  z: number
  scale: number
  rotY: number
}

/**
 * Rich environmental props anchored to the sculpted island terrain:
 * swaying multi-tier trees, colorful wildflowers, cliff boulders, stone paths,
 * lantern posts, and hanging cliff vines.
 */
export function IslandProps3D({ island, motionPaused }: IslandProps3DProps) {
  const treeRefs = useRef<Array<THREE.Group | null>>([])
  const vineRefs = useRef<Array<THREE.Mesh | null>>([])

  const { trees, flowers, rocks, pathSteppingStones, vines } = useMemo(() => {
    const generatedTrees: TreeDef[] = []
    const generatedFlowers: FlowerDef[] = []
    const generatedRocks: RockDef[] = []
    const pathStones: Array<{ x: number; y: number; z: number; rotY: number }> = []
    const vineGeos: Array<{ geo: THREE.TubeGeometry; phase: number }> = []

    const isClearOfBuildingsAndRiver = (x: number, z: number, minDist = 2.15) => {
      for (const ch of island.chapters) {
        if (Math.hypot(x - ch.localPosition[0], z - ch.localPosition[2]) < minDist) {
          return false
        }
      }
      if (island.hasRiver) {
        const rx = getRiverCenterX(z, island.radius)
        if (Math.abs(x - rx) < 1.3) return false
      }
      return true
    }

    // Scatter lush trees around perimeter & groves
    const treeCount = island.detailLevel === 'benchmark' ? 22 : 14
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (island.seed % 7) * 0.12
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
      const rad = edgeR * (0.68 + ((i * 19) % 10) * 0.022)
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad
      if (!isClearOfBuildingsAndRiver(x, z, 2.25)) continue

      const variants: TreeDef['variant'][] = ['emerald_oak', 'cypress', 'blossom']
      generatedTrees.push({
        x,
        y: sampleTerrainHeight(island, x, z),
        z,
        scale: 0.8 + ((i * 13) % 5) * 0.11,
        variant: variants[i % 3],
        phase: i * 0.85,
      })
    }

    // Colorful flower patches
    const flowerCount = island.detailLevel === 'benchmark' ? 28 : 16
    for (let i = 0; i < flowerCount; i++) {
      const angle = (i * 2.39996) + island.seed * 0.1
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
      const rad = edgeR * (0.28 + ((i * 29) % 55) * 0.01)
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad
      if (!isClearOfBuildingsAndRiver(x, z, 1.55)) continue
      generatedFlowers.push({
        x,
        y: sampleTerrainHeight(island, x, z) + 0.06,
        z,
        color: island.theme.flowerColors[i % island.theme.flowerColors.length],
      })
    }

    // Clustered rocky outcrops along rim & rear mountain ridge
    const rockCount = island.detailLevel === 'benchmark' ? 14 : 9
    for (let i = 0; i < rockCount; i++) {
      const angle = (i / rockCount) * Math.PI * 2 + 0.25
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
      const rad = edgeR * 0.9
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad
      if (!isClearOfBuildingsAndRiver(x, z, 1.7)) continue
      generatedRocks.push({
        x,
        y: sampleTerrainHeight(island, x, z) + 0.12,
        z,
        scale: 0.42 + (i % 4) * 0.18,
        rotY: i * 1.1,
      })
    }

    // Winding stepping-stone paths from plaza center to each chapter & observatory corner
    const targets: Array<[number, number]> = [
      ...island.chapters.map(
        (c) => [c.localPosition[0], c.localPosition[2]] as [number, number],
      ),
      [
        island.observatoryLocalPos[0] * 0.78,
        island.observatoryLocalPos[2] * 0.78,
      ],
    ]
    for (const [tx, tz] of targets) {
      const steps = 6
      for (let s = 1; s < steps; s++) {
        const t = s / steps
        const sx = tx * t + Math.sin(t * Math.PI) * 0.45
        const sz = tz * t - Math.sin(t * Math.PI) * 0.3
        if (island.hasRiver && Math.abs(sx - getRiverCenterX(sz, island.radius)) < 0.75) {
          continue
        }
        pathStones.push({
          x: sx,
          y: sampleTerrainHeight(island, sx, sz) + 0.04,
          z: sz,
          rotY: Math.atan2(tx, tz),
        })
      }
    }

    // Hanging vines beneath the rocky rim
    const vineCount = island.detailLevel === 'benchmark' ? 10 : 6
    for (let i = 0; i < vineCount; i++) {
      const angle = (i / vineCount) * Math.PI * 2 + 0.3
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed) * 0.94
      const vx = Math.cos(angle) * edgeR
      const vz = Math.sin(angle) * edgeR
      const vy = sampleTerrainHeight(island, vx, vz) - 0.18
      const len = 1.6 + (i % 3) * 0.75
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(vx, vy, vz),
        new THREE.Vector3(vx * 0.96, vy - len * 0.5, vz * 0.96),
        new THREE.Vector3(vx * 0.92, vy - len, vz * 0.92),
      ])
      vineGeos.push({
        geo: new THREE.TubeGeometry(curve, 8, 0.055, 5, false),
        phase: i * 1.15,
      })
    }

    return {
      trees: generatedTrees,
      flowers: generatedFlowers,
      rocks: generatedRocks,
      pathSteppingStones: pathStones,
      vines: vineGeos,
    }
  }, [island])

  useFrame((state) => {
    if (motionPaused) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < trees.length; i++) {
      const group = treeRefs.current[i]
      if (!group) continue
      const tree = trees[i]
      group.rotation.z = Math.sin(t * 1.15 + tree.phase) * 0.045
      group.rotation.x = Math.cos(t * 0.9 + tree.phase) * 0.03
    }
    for (let i = 0; i < vines.length; i++) {
      const mesh = vineRefs.current[i]
      if (!mesh) continue
      mesh.rotation.z = Math.sin(t * 1.05 + vines[i].phase) * 0.04
    }
  })

  return (
    <group>
      {/* Winding cobblestone path discs */}
      {pathSteppingStones.map((stone, idx) => (
        <mesh
          key={`path-${idx}`}
          position={[stone.x, stone.y, stone.z]}
          rotation={[0, stone.rotY, 0]}
          receiveShadow
        >
          <cylinderGeometry args={[0.38, 0.44, 0.08, 7]} />
          <meshStandardMaterial color="#E7DEC8" roughness={0.92} />
        </mesh>
      ))}

      {/* Central academic plaza medallion */}
      <mesh
        position={[0, sampleTerrainHeight(island, 0, 0) + 0.05, 0]}
        receiveShadow
      >
        <cylinderGeometry args={[1.45, 1.55, 0.1, 16]} />
        <meshStandardMaterial color="#EFE6D2" roughness={0.85} />
      </mesh>
      <mesh
        position={[0, sampleTerrainHeight(island, 0, 0) + 0.11, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.7, 0.95, 24]} />
        <meshStandardMaterial
          color={island.theme.accentSecondary}
          emissive={island.theme.accentSecondary}
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* Wind-swaying sculpted trees */}
      {trees.map((tree, idx) => (
        <group
          key={`tree-${idx}`}
          ref={(el) => {
            treeRefs.current[idx] = el
          }}
          position={[tree.x, tree.y, tree.z]}
          scale={tree.scale}
        >
          {/* Tapered bark trunk */}
          <mesh position={[0, 0.48, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.16, 0.96, 7]} />
            <meshStandardMaterial color="#6D4C3D" roughness={0.9} />
          </mesh>

          {tree.variant === 'emerald_oak' && (
            <group position={[0, 1.12, 0]}>
              <mesh castShadow>
                <dodecahedronGeometry args={[0.56, 1]} />
                <meshStandardMaterial color="#15803D" roughness={0.78} />
              </mesh>
              <mesh position={[0.26, 0.16, 0.15]} castShadow>
                <dodecahedronGeometry args={[0.36, 1]} />
                <meshStandardMaterial color="#22C55E" roughness={0.75} />
              </mesh>
              <mesh position={[-0.24, 0.12, -0.18]} castShadow>
                <dodecahedronGeometry args={[0.34, 1]} />
                <meshStandardMaterial color="#16A34A" roughness={0.75} />
              </mesh>
            </group>
          )}

          {tree.variant === 'cypress' && (
            <group position={[0, 1.05, 0]}>
              <mesh position={[0, 0.25, 0]} castShadow>
                <coneGeometry args={[0.42, 1.35, 7]} />
                <meshStandardMaterial color="#047857" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.65, 0]} castShadow>
                <coneGeometry args={[0.28, 0.95, 7]} />
                <meshStandardMaterial color="#10B981" roughness={0.78} />
              </mesh>
            </group>
          )}

          {tree.variant === 'blossom' && (
            <group position={[0, 1.08, 0]}>
              <mesh castShadow>
                <dodecahedronGeometry args={[0.5, 1]} />
                <meshStandardMaterial
                  color={island.theme.flowerColors[0]}
                  emissive={island.theme.flowerColors[0]}
                  emissiveIntensity={0.12}
                  roughness={0.72}
                />
              </mesh>
              <mesh position={[-0.22, 0.2, 0.18]} castShadow>
                <dodecahedronGeometry args={[0.32, 1]} />
                <meshStandardMaterial color="#FDE047" roughness={0.72} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Vibrant wildflower clusters */}
      {flowers.map((fl, idx) => (
        <group key={`fl-${idx}`} position={[fl.x, fl.y, fl.z]}>
          <mesh position={[0, 0.06, 0]}>
            <dodecahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial color="#15803D" roughness={0.85} />
          </mesh>
          <mesh position={[0.04, 0.16, 0.03]}>
            <sphereGeometry args={[0.085, 7, 7]} />
            <meshStandardMaterial
              color={fl.color}
              emissive={fl.color}
              emissiveIntensity={0.22}
              roughness={0.5}
            />
          </mesh>
        </group>
      ))}

      {/* Cliff boulders */}
      {rocks.map((rk, idx) => (
        <mesh
          key={`rock-${idx}`}
          position={[rk.x, rk.y, rk.z]}
          rotation={[0.2, rk.rotY, 0.15]}
          scale={[rk.scale * 1.2, rk.scale * 0.85, rk.scale]}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[0.75, 0]} />
          <meshStandardMaterial color={island.theme.cliffLight} roughness={0.92} />
        </mesh>
      ))}

      {/* Hanging cliff vines */}
      {vines.map((vine, idx) => (
        <mesh
          key={`vine-${idx}`}
          ref={(el) => {
            vineRefs.current[idx] = el
          }}
          geometry={vine.geo}
        >
          <meshStandardMaterial color="#16A34A" roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}
