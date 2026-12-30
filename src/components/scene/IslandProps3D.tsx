import { useLayoutEffect, useMemo, useRef } from 'react'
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
  variant: 'oak' | 'cypress'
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
 * Restrained natural landscaping anchored to the sculpted island terrain.
 */
export function IslandProps3D({ island, motionPaused }: IslandProps3DProps) {
  const treeRefs = useRef<Array<THREE.Group | null>>([])
  // Repeated environmental props use GPU instancing to keep draw calls low.
  const pathStonesRef = useRef<THREE.InstancedMesh>(null)
  const flowerStemsRef = useRef<THREE.InstancedMesh>(null)
  const flowerHeadsRef = useRef<THREE.InstancedMesh>(null)
  const rocksRef = useRef<THREE.InstancedMesh>(null)

  const { trees, flowers, rocks, pathSteppingStones } = useMemo(() => {
    const generatedTrees: TreeDef[] = []
    const generatedFlowers: FlowerDef[] = []
    const generatedRocks: RockDef[] = []
    const pathStones: Array<{ x: number; y: number; z: number; rotY: number }> = []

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
    const treeCount = island.detailLevel === 'benchmark' ? 9 : 6
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (island.seed % 7) * 0.12
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
      const rad = edgeR * (0.68 + ((i * 19) % 10) * 0.022)
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad
      if (!isClearOfBuildingsAndRiver(x, z, 2.25)) continue

      const variants: TreeDef['variant'][] = ['oak', 'cypress']
      generatedTrees.push({
        x,
        y: sampleTerrainHeight(island, x, z),
        z,
        scale: 0.78 + ((i * 13) % 5) * 0.09,
        variant: variants[i % variants.length],
        phase: i * 0.85,
      })
    }

    // Colorful flower patches
    const flowerCount = island.detailLevel === 'benchmark' ? 5 : 3
    for (let i = 0; i < flowerCount; i++) {
      const angle = (i * 2.39996) + island.seed * 0.1
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
      const rad = edgeR * (0.34 + ((i * 29) % 42) * 0.01)
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad
      if (!isClearOfBuildingsAndRiver(x, z, 1.55)) continue
      generatedFlowers.push({
        x,
        y: sampleTerrainHeight(island, x, z) + 0.06,
        z,
        color: ['#a6aa8a', '#b5a28e', '#9eabb0'][i % 3],
      })
    }

    // Clustered rocky outcrops along rim & rear mountain ridge
    const rockCount = island.detailLevel === 'benchmark' ? 8 : 5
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


    return {
      trees: generatedTrees,
      flowers: generatedFlowers,
      rocks: generatedRocks,
      pathSteppingStones: pathStones,
    }
  }, [island])

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const stones = pathStonesRef.current
    if (stones) {
      stones.count = pathSteppingStones.length
      pathSteppingStones.forEach((stone, index) => {
        dummy.position.set(stone.x, stone.y, stone.z)
        dummy.rotation.set(0, stone.rotY, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        stones.setMatrixAt(index, dummy.matrix)
      })
      stones.instanceMatrix.needsUpdate = true
    }
    const stems = flowerStemsRef.current
    const heads = flowerHeadsRef.current
    if (stems && heads) {
      stems.count = flowers.length
      heads.count = flowers.length
      flowers.forEach((flower, index) => {
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.position.set(flower.x, flower.y + 0.06, flower.z)
        dummy.updateMatrix()
        stems.setMatrixAt(index, dummy.matrix)
        dummy.position.set(flower.x + 0.04, flower.y + 0.16, flower.z + 0.03)
        dummy.updateMatrix()
        heads.setMatrixAt(index, dummy.matrix)
        heads.setColorAt(index, new THREE.Color(flower.color))
      })
      stems.instanceMatrix.needsUpdate = true
      heads.instanceMatrix.needsUpdate = true
      if (heads.instanceColor) heads.instanceColor.needsUpdate = true
    }
    const rockMesh = rocksRef.current
    if (rockMesh) {
      rockMesh.count = rocks.length
      rocks.forEach((rock, index) => {
        dummy.position.set(rock.x, rock.y, rock.z)
        dummy.rotation.set(0.2, rock.rotY, 0.15)
        dummy.scale.set(rock.scale * 1.2, rock.scale * 0.85, rock.scale)
        dummy.updateMatrix()
        rockMesh.setMatrixAt(index, dummy.matrix)
      })
      rockMesh.instanceMatrix.needsUpdate = true
    }
  }, [pathSteppingStones, flowers, rocks])

  useFrame((state) => {
    if (motionPaused) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < trees.length; i++) {
      const group = treeRefs.current[i]
      if (!group) continue
      const tree = trees[i]
      group.rotation.z = Math.sin(t * 0.42 + tree.phase) * 0.018
      group.rotation.x = Math.cos(t * 0.34 + tree.phase) * 0.012
    }

  })

  return (
    <group>
      {/* Winding cobblestone path discs (GPU instanced) */}
      <instancedMesh ref={pathStonesRef} args={[undefined, undefined, Math.max(1, pathSteppingStones.length)]} receiveShadow frustumCulled={false}>
        <cylinderGeometry args={[0.38, 0.44, 0.08, 7]} />
        <meshStandardMaterial color="#8e938b" roughness={0.92} />
      </instancedMesh>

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
            <meshStandardMaterial color="#62594d" roughness={0.9} />
          </mesh>

          {tree.variant === 'oak' && (
            <group position={[0, 1.12, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.66, 9, 7]} />
                <meshStandardMaterial color="#536b55" roughness={0.78} />
              </mesh>
              <mesh position={[0.26, 0.16, 0.15]} castShadow>
                <sphereGeometry args={[0.43, 8, 6]} />
                <meshStandardMaterial color="#647a61" roughness={0.75} />
              </mesh>
              <mesh position={[-0.24, 0.12, -0.18]} castShadow>
                <sphereGeometry args={[0.40, 8, 6]} />
                <meshStandardMaterial color="#586f55" roughness={0.75} />
              </mesh>
            </group>
          )}

          {tree.variant === 'cypress' && (
            <group position={[0, 1.05, 0]}>
              <mesh position={[0, 0.25, 0]} castShadow>
                <coneGeometry args={[0.42, 1.35, 7]} />
                <meshStandardMaterial color="#485f50" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.65, 0]} castShadow>
                <coneGeometry args={[0.28, 0.95, 7]} />
                <meshStandardMaterial color="#596f59" roughness={0.78} />
              </mesh>
            </group>
          )}


        </group>
      ))}

      {/* Vibrant wildflower clusters (GPU instanced, per-instance colour) */}
      <instancedMesh ref={flowerStemsRef} args={[undefined, undefined, Math.max(1, flowers.length)]} frustumCulled={false}>
        <cylinderGeometry args={[0.025, 0.035, 0.12, 5]} />
        <meshStandardMaterial color="#536b55" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={flowerHeadsRef} args={[undefined, undefined, Math.max(1, flowers.length)]} frustumCulled={false}>
        <sphereGeometry args={[0.045, 6, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </instancedMesh>

      {/* Cliff boulders (GPU instanced) */}
      <instancedMesh ref={rocksRef} args={[undefined, undefined, Math.max(1, rocks.length)]} castShadow receiveShadow frustumCulled={false}>
        <dodecahedronGeometry args={[0.75, 0]} />
        <meshStandardMaterial color={island.theme.cliffLight} roughness={0.92} />
      </instancedMesh>


    </group>
  )
}
