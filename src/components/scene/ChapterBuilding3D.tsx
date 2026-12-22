import { useEffect, useMemo, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getStoneMasonryTextureSet, getTimberTextureSet } from '@/three/proceduralTextures'
import { usePolyhavenTextures } from '@/three/usePolyhavenTextures'
import { ArchitecturalWindow3D } from '@/components/scene/ArchitecturalWindow3D'
import { PitchedAcademicRoof3D } from '@/components/scene/PitchedAcademicRoof3D'
import type { ArchitectureType, ChapterBuilding, KnowledgeState3D } from '@/types/archipelago'

interface ChapterBuilding3DProps {
  chapter: ChapterBuilding
  terrainY: number
  isSelected: boolean
  isSpotlightTarget: boolean
  isDimmed: boolean
  motionPaused: boolean
  onSelect: () => void
}

const ARCH_ROOF_COLORS: Record<ArchitectureType, string> = {
  library: '#5A625B',
  laboratory: '#586B70',
  research_center: '#687367',
  spire_tower: '#6D6355',
  modern_glass: '#587077',
}

function getWallAndRoofColors(
  state: KnowledgeState3D,
  arch: ArchitectureType,
) {
  if (state === 'fading') {
    return {
      wall: '#B8B2A6',
      trim: '#8F9188',
      roof: '#737B78',
      windowColor: '#88999A',
      windowEmissive: '#716E5F',
      windowIntensity: 0.035,
    }
  }
  return {
    wall: '#E1DDD1',
    trim: '#BDB8A9',
    roof: ARCH_ROOF_COLORS[arch],
    windowColor: '#789094',
    windowEmissive: '#C5AC78',
    windowIntensity: 0.1,
  }
}

/**
 * Unstudied blueprint, shown as a quiet architectural mass rather than a neon hologram.
 */
function DashedGhostStructure({
  architecture,
  hovered,
  isSelected,
}: {
  architecture: ArchitectureType
  hovered: boolean
  isSelected: boolean
}) {
  const lineRef = useRef<THREE.LineSegments>(null)

  const boxDims: [number, number, number] =
    architecture === 'spire_tower'
      ? [1.3, 2.2, 1.3]
      : architecture === 'research_center'
        ? [2.1, 1.4, 1.6]
        : [1.65, 1.6, 1.45]

  const edgesGeo = useMemo(() => {
    const base = new THREE.BoxGeometry(...boxDims)
    const edges = new THREE.EdgesGeometry(base)
    base.dispose()
    return edges
  }, [boxDims])

  useEffect(() => {
    if (lineRef.current) {
      lineRef.current.computeLineDistances()
    }
  }, [edgesGeo])

  const roofH = boxDims[1] + 0.45

  return (
    <group>
      {/* Translucent ghost mass */}
      <mesh position={[0, boxDims[1] * 0.5 + 0.1, 0]}>
        <boxGeometry args={boxDims} />
        <meshStandardMaterial
          color="#B8B9B2"
          transparent
          opacity={0.2}
          depthWrite={false}
        />
      </mesh>
      {/* Ghost roof */}
      <mesh position={[0, roofH, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[boxDims[0] * 0.72, 0.75, 4]} />
        <meshStandardMaterial
          color="#929A96"
          transparent
          opacity={0.2}
          depthWrite={false}
        />
      </mesh>
      {/* Dashed blueprint outline */}
      <lineSegments ref={lineRef} geometry={edgesGeo} position={[0, boxDims[1] * 0.5 + 0.1, 0]}>
        <lineDashedMaterial
          color={hovered || isSelected ? '#B28E55' : '#777E79'}
          dashSize={0.2}
          gapSize={0.14}
          transparent
          opacity={0.55}
        />
      </lineSegments>
    </group>
  )
}

/**
 * Under Construction building (Stage 1–2) with visible timber scaffolding,
 * partial masonry walls, stacked material blocks, and amber work lanterns.
 */
function ConstructionStructure({
  stage,
  architecture,
}: {
  stage: number
  architecture: ArchitectureType
}) {
  const timber = useMemo(() => getTimberTextureSet(), [])
  const stone = useMemo(() => getStoneMasonryTextureSet('#ECE4D4', '#A49982'), [])

  const width = architecture === 'research_center' ? 1.95 : 1.55
  const depth = architecture === 'research_center' ? 1.55 : 1.4
  const wallHeight = stage >= 2 ? 1.25 : 0.72

  const corners: Array<[number, number]> = [
    [-width * 0.56, -depth * 0.56],
    [width * 0.56, -depth * 0.56],
    [-width * 0.56, depth * 0.56],
    [width * 0.56, depth * 0.56],
  ]

  return (
    <group>
      {/* Foundation plinth */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.35, 0.28, depth + 0.35]} />
        <meshStandardMaterial color="#8E8473" roughness={0.9} />
      </mesh>

      {/* Partially erected walls */}
      <mesh position={[0, 0.28 + wallHeight * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, wallHeight, depth]} />
        <meshStandardMaterial
          map={stone.map}
          bumpMap={stone.bumpMap}
          bumpScale={0.05}
          roughness={0.85}
        />
      </mesh>

      {/* Exposed upper framing beams */}
      <mesh position={[0, 0.28 + wallHeight + 0.38, 0]}>
        <boxGeometry args={[width * 0.94, 0.74, depth * 0.94]} />
          <meshStandardMaterial color="#81745F" wireframe transparent opacity={0.34} />
      </mesh>

      {/* Timber scaffolding poles */}
      {corners.map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, 1.15, cz]} castShadow>
          <cylinderGeometry args={[0.045, 0.05, 2.25, 6]} />
          <meshStandardMaterial map={timber.map} roughness={0.85} />
        </mesh>
      ))}

      {/* Horizontal catwalk planks */}
      <mesh position={[0, 1.15, depth * 0.57]} castShadow>
        <boxGeometry args={[width + 0.32, 0.08, 0.28]} />
        <meshStandardMaterial map={timber.map} roughness={0.85} />
      </mesh>
      <mesh position={[width * 0.57, 1.65, 0]} castShadow>
        <boxGeometry args={[0.28, 0.08, depth + 0.32]} />
        <meshStandardMaterial map={timber.map} roughness={0.85} />
      </mesh>

      {/* Stacked cut stone materials beside foundation */}
      <mesh position={[-width * 0.72, 0.26, depth * 0.35]} castShadow>
        <boxGeometry args={[0.36, 0.26, 0.34]} />
        <meshStandardMaterial color="#D6CFC0" roughness={0.85} />
      </mesh>
      <mesh position={[-width * 0.72, 0.5, depth * 0.35]} rotation={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.28, 0.22, 0.28]} />
        <meshStandardMaterial color="#E5DFD2" roughness={0.85} />
      </mesh>

      {/* Warm work lantern */}
        <mesh position={[width * 0.56, 2.26, depth * 0.56]}>
          <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial
          color="#FBBF24"
          emissive="#F97316"
          emissiveIntensity={0.12}
        />
      </mesh>
    </group>
  )
}

/**
 * Developed multi-storey building (Stages 2–5, Solid or Fading) with architectural diversity.
 */
function DevelopedStructure({
  chapter,
}: {
  chapter: ChapterBuilding
}) {
  const { architecture, stage, state } = chapter
  const colors = getWallAndRoofColors(state, architecture)
  const { masonry } = usePolyhavenTextures()

  const floorCount = Math.max(1, stage - 1) // 1..4 distinct storeys
  const floorHeight = architecture === 'spire_tower' ? 0.82 : 0.72
  const baseW =
    architecture === 'research_center'
      ? 2.5
      : architecture === 'spire_tower'
        ? 1.55
        : architecture === 'modern_glass'
          ? 2.0
          : 2.1
  const baseD =
    architecture === 'research_center'
      ? 1.95
      : architecture === 'spire_tower'
        ? 1.5
        : architecture === 'library'
          ? 1.75
          : 1.6

  const totalHeight = 0.24 + floorCount * floorHeight

  return (
    <group>
      {/* Stepped stone foundation */}
      <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[baseW + 0.34, 0.24, baseD + 0.34]} />
        <meshStandardMaterial color={colors.trim} roughness={0.88} />
      </mesh>

      {/* Stacked architectural floors (physically grow with learning stage) */}
      {Array.from({ length: floorCount }).map((_, idx) => {
        const shrink = idx > 0 ? 1 - idx * 0.065 : 1
        const w = baseW * shrink
        const d = baseD * shrink
        const yCenter = 0.24 + idx * floorHeight + floorHeight * 0.5
        const isGlassDeck = architecture === 'modern_glass' && idx >= 1

        return (
          <group key={idx} position={[0, yCenter, 0]}>
            {/* Floor body */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[w, floorHeight - 0.04, d]} />
              {isGlassDeck ? (
                <meshStandardMaterial
                  color={state === 'fading' ? '#8D9894' : '#83999A'}
                  roughness={0.3}
                  metalness={0.12}
                  transparent
                  opacity={0.72}
                />
              ) : (
                <meshStandardMaterial
                  map={masonry.map}
                  normalMap={masonry.normalMap}
                  normalScale={[0.32, 0.32]}
                  roughnessMap={masonry.roughnessMap}
                  color={colors.wall}
                  roughness={0.9}
                />
              )}
            </mesh>

            {/* Cornice belt separating floors */}
            <mesh position={[0, floorHeight * 0.48, 0]} castShadow>
              <boxGeometry args={[w + 0.12, 0.07, d + 0.12]} />
              <meshStandardMaterial color={colors.trim} roughness={0.75} />
            </mesh>

            {/* Windows on front & sides */}
            {[-w * 0.26, 0, w * 0.26].map((wx, wi) => (
              <ArchitecturalWindow3D
                key={wi}
                position={[wx, 0.02, d * 0.5 + 0.015]}
                width={0.25}
                height={floorHeight * 0.46}
                frameColor={colors.trim}
                glassColor={colors.windowColor}
              />
            ))}
            {[-d * 0.24, d * 0.24].map((wz, wi) => (
              <ArchitecturalWindow3D
                key={`side-${wi}`}
                position={[w * 0.5 + 0.015, 0.02, wz]}
                rotationY={Math.PI / 2}
                width={0.23}
                height={floorHeight * 0.44}
                frameColor={colors.trim}
                glassColor={colors.windowColor}
              />
            ))}
          </group>
        )
      })}

      {/* Classical portico columns on library */}
      {architecture === 'library' && (
        <group position={[0, 0.24, baseD * 0.56]}>
          {[-0.52, -0.18, 0.18, 0.52].map((cx, i) => (
            <mesh key={i} position={[cx, 0.42, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.07, 0.84, 8]} />
              <meshStandardMaterial color="#D8D4C9" roughness={0.82} />
            </mesh>
          ))}
        </group>
      )}

      {/* Side research wing unlocked at Stage 4+ */}
      {stage >= 4 && architecture === 'research_center' && (
        <mesh position={[-baseW * 0.68, 0.62, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.78, baseD * 0.72]} />
          <meshStandardMaterial color={colors.wall} roughness={0.82} />
        </mesh>
      )}

      {/* Rooftop architecture tailored by building type */}
      {architecture === 'laboratory' && (
        <group position={[0, totalHeight, 0]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <sphereGeometry args={[baseW * 0.42, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={colors.roof} roughness={0.78} metalness={0.06} />
          </mesh>
          <mesh position={[0.45, 0.24, -0.3]} castShadow>
            <cylinderGeometry args={[0.1, 0.12, 0.55, 8]} />
            <meshStandardMaterial color="#81745F" metalness={0.12} roughness={0.65} />
          </mesh>
        </group>
      )}

      {architecture === 'spire_tower' && (
        <group position={[0, totalHeight, 0]}>
          <mesh position={[0, 0.72, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[baseW * 0.62, 1.45, 12]} />
            <meshStandardMaterial color={colors.roof} roughness={0.78} />
          </mesh>
          {stage >= 5 && (
            <mesh position={[0, 1.52, 0]}>
              <sphereGeometry args={[0.085, 12, 8]} />
              <meshStandardMaterial
                color="#B29B6D"
                emissive="#A98B52"
                emissiveIntensity={0.12}
              />
            </mesh>
          )}
        </group>
      )}

      {architecture === 'modern_glass' && (
        <group position={[0, totalHeight, 0]}>
          <mesh position={[0, 0.1, 0]} rotation={[0.08, 0, -0.06]} castShadow>
            <boxGeometry args={[baseW * 0.96, 0.14, baseD * 0.96]} />
            <meshStandardMaterial color={colors.roof} roughness={0.35} />
          </mesh>
        </group>
      )}

      {(architecture === 'library' || architecture === 'research_center') && (
        <group position={[0, totalHeight, 0]}>
          {architecture === 'library' ? (
            <PitchedAcademicRoof3D
              width={baseW + 0.22}
              depth={baseD + 0.22}
              height={0.78}
              roofColor={colors.roof}
              wallColor={colors.wall}
              textures={masonry}
            />
          ) : (
            <>
              <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
                <boxGeometry args={[baseW + 0.2, 0.2, baseD + 0.2]} />
                <meshStandardMaterial color={colors.trim} roughness={0.88} />
              </mesh>
              <mesh position={[0, 0.24, 0]} castShadow>
                <boxGeometry args={[baseW * 0.91, 0.08, baseD * 0.9]} />
                <meshStandardMaterial color={colors.roof} roughness={0.82} />
              </mesh>
              <mesh position={[0, 0.34, 0]}>
                <boxGeometry args={[baseW * 0.42, 0.14, baseD * 0.5]} />
                <meshStandardMaterial color="#829393" roughness={0.38} metalness={0.08} transparent opacity={0.62} />
              </mesh>
            </>
          )}
        </group>
      )}
    </group>
  )
}

/**
 * Interactive 3D Chapter Building anchored to the island's terrain.
 * Displays its physical knowledge state, dynamic floor growth, golden spotlight response,
 * and always-visible camera-facing chapter nameplate.
 */
export function ChapterBuilding3D({
  chapter,
  terrainY,
  isSelected,
  isSpotlightTarget,
  isDimmed,
  onSelect,
}: ChapterBuilding3DProps) {
  const [hovered, setHovered] = useState(false)
  const liftGroupRef = useRef<THREE.Group>(null)
  const buildingRef = useRef<THREE.Group>(null)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (liftGroupRef.current) {
      const targetY = isSelected ? 0.28 : hovered ? 0.16 : 0
      liftGroupRef.current.position.y = THREE.MathUtils.lerp(
        liftGroupRef.current.position.y,
        targetY,
        dt * 8,
      )
    }

  })

  useEffect(() => {
    buildingRef.current?.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.material) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      materials.forEach((material) => {
        const colorMaterial = material as THREE.Material & { color?: THREE.Color; userData: Record<string, unknown> }
        if (colorMaterial.userData.baseOpacity === undefined) {
          colorMaterial.userData.baseOpacity = colorMaterial.opacity
          if (colorMaterial.color) colorMaterial.userData.baseColor = colorMaterial.color.clone()
        }
        const baseOpacity = colorMaterial.userData.baseOpacity as number | undefined
        if (baseOpacity !== undefined) {
          colorMaterial.transparent = isDimmed || baseOpacity < 1
          colorMaterial.opacity = baseOpacity * (isDimmed ? 0.32 : 1)
          colorMaterial.depthWrite = !isDimmed && baseOpacity >= 1
        }
        if (colorMaterial.color && colorMaterial.userData.baseColor instanceof THREE.Color) {
          colorMaterial.color.copy(colorMaterial.userData.baseColor)
          if (isDimmed) colorMaterial.color.lerp(new THREE.Color('#92958F'), 0.66)
        }
        colorMaterial.needsUpdate = true
      })
    })
  }, [isDimmed, chapter])

  const labelHeight =
    chapter.state === 'dashed_ghost'
      ? 2.8
      : chapter.state === 'under_construction'
        ? 2.9
        : 1.5 + chapter.stage * 0.65

  return (
    <group
      position={[chapter.localPosition[0], terrainY, chapter.localPosition[2]]}
      rotation={[0, chapter.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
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
      {/* Golden spotlight illumination ring or selection ring */}
      {(isSpotlightTarget || isSelected || hovered) && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.38, 1.68, 32]} />
          <meshBasicMaterial
            color={isSpotlightTarget ? '#B69A62' : '#708990'}
            transparent
            opacity={isSpotlightTarget ? 0.52 : 0.42}
          />
        </mesh>
      )}

      <group ref={buildingRef}>
        <group ref={liftGroupRef}>
        {chapter.state === 'dashed_ghost' && (
          <DashedGhostStructure
            architecture={chapter.architecture}
            hovered={hovered}
            isSelected={isSelected}
          />
        )}

        {chapter.state === 'under_construction' && (
          <ConstructionStructure
            stage={chapter.stage}
            architecture={chapter.architecture}
          />
        )}

        {(chapter.state === 'solid' || chapter.state === 'fading') && (
          <DevelopedStructure chapter={chapter} />
        )}

        </group>
      </group>

      {/* Mandatory always-visible camera-facing chapter nameplate above building */}
      <Html
        position={[0, labelHeight, 0]}
        center
        distanceFactor={22}
        zIndexRange={[25, 0]}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSelect()
          }}
          className={[
            'pointer-events-auto flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-md backdrop-blur-sm transition',
            isDimmed ? 'opacity-45' : 'opacity-100',
            isSpotlightTarget
              ? 'border-amber-400 bg-amber-950/90 text-amber-100 ring-2 ring-amber-400/50'
              : isSelected
                ? 'border-cyan-300 bg-slate-900/95 text-white ring-2 ring-cyan-400/40'
                : 'border-white/75 bg-slate-900/80 text-white hover:scale-105 hover:border-amber-300',
          ].join(' ')}
        >
          {isSpotlightTarget && (
            <span
              className="inline-block h-2 w-2 rounded-full bg-amber-400"
              aria-hidden="true"
            />
          )}
          <span>{chapter.name}</span>
          <span className="rounded-full bg-white/15 px-1.5 py-0.2 text-[10px] font-medium text-white/90">
            Lv {chapter.stage}
          </span>
        </button>
      </Html>
    </group>
  )
}
