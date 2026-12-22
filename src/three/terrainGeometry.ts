import * as THREE from 'three'
import type { SubjectIsland } from '@/types/archipelago'

function hash2D(ix: number, iz: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123
  return n - Math.floor(n)
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)

  const a = hash2D(ix, iz, seed)
  const b = hash2D(ix + 1, iz, seed)
  const c = hash2D(ix, iz + 1, seed)
  const d = hash2D(ix + 1, iz + 1, seed)

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

export function fbm2D(x: number, z: number, seed: number): number {
  let value = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < 4; i++) {
    value += amp * (valueNoise2D(x * freq, z * freq, seed + i * 19) * 2 - 1)
    freq *= 2.02
    amp *= 0.5
  }
  return value
}

/**
 * Irregular organic coastline radius at polar angle theta so islands never look like flat ellipses.
 */
export function getIslandEdgeRadius(
  angle: number,
  baseRadius: number,
  seed: number,
): number {
  const lobe1 = Math.sin(angle * 3 + seed * 0.4) * 0.075
  const lobe2 = Math.cos(angle * 5 - seed * 0.9) * 0.045
  const lobe3 = Math.sin(angle * 7 + seed * 1.7) * 0.022
  return baseRadius * (1 + lobe1 + lobe2 + lobe3)
}

/**
 * Winding river centerline X for Econometrics Island.
 */
export function getRiverCenterX(z: number, radius: number): number {
  return Math.sin(z * 0.34) * 1.45 + Math.cos(z * 0.18) * 0.55 + (z / radius) * 0.35
}

/**
 * Samples the exact terrain Y elevation at local (x, z) so buildings, trees,
 * rocks, and paths sit flush on the sculpted ground.
 */
export function sampleTerrainHeight(
  island: SubjectIsland,
  x: number,
  z: number,
): number {
  const r = Math.hypot(x, z)
  const angle = Math.atan2(z, x)
  const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
  const normR = Math.min(1.2, r / edgeR)

  // Gentle rolling meadow + raised rear mountain ridge
  let h = fbm2D(x * 0.16, z * 0.16, island.seed) * 0.45

  // Raised rocky ridge near the rear (-z) edge for the waterfall spring
  const rearDist = Math.hypot(x + 1.2, z + island.radius * 0.62)
  if (rearDist < 4.4) {
    const t = 1 - rearDist / 4.4
    h += t * t * 2.1
  }

  // Slight flatten near building plots so foundations sit solidly
  for (const ch of island.chapters) {
    const dx = x - ch.localPosition[0]
    const dz = z - ch.localPosition[2]
    const bd = Math.hypot(dx, dz)
    if (bd < 2.2) {
      const blend = Math.max(0, 1 - bd / 2.2)
      h *= 1 - blend * 0.72
    }
  }

  // River bed carving on islands with a river
  if (island.hasRiver) {
    const riverX = getRiverCenterX(z, island.radius)
    const distRiver = Math.abs(x - riverX)
    if (distRiver < 1.35 && z > -island.radius * 0.78) {
      const groove = Math.cos((distRiver / 1.35) * (Math.PI * 0.5))
      h -= groove * 0.52
    }
  }

  // Taper down smoothly near the cliff rim
  if (normR > 0.85) {
    const edgeDrop = (normR - 0.85) / 0.15
    h -= Math.max(0, edgeDrop) * 0.28
  }

  return h
}

/**
 * Generates the sculpted grassy top surface of a floating island with vertex colors.
 */
export function buildIslandTopGeometry(island: SubjectIsland): THREE.BufferGeometry {
  const rings = 48
  const segs = 96
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const grassTop = new THREE.Color(island.theme.grassTop)
  const grassRim = new THREE.Color(island.theme.grassRim)
  const sandBank = new THREE.Color('#D4C39A')
  const ridgeRock = new THREE.Color(island.theme.cliffLight)

  // Center vertex
  const centerH = sampleTerrainHeight(island, 0, 0)
  positions.push(0, centerH, 0)
  colors.push(grassTop.r, grassTop.g, grassTop.b)
  uvs.push(0.5, 0.5)

  for (let ir = 1; ir <= rings; ir++) {
    const t = ir / rings
    for (let is = 0; is < segs; is++) {
      const angle = (is / segs) * Math.PI * 2
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)
      const rad = edgeR * t
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad
      const y = sampleTerrainHeight(island, x, z)

      positions.push(x, y, z)
      uvs.push((x / (island.radius * 2)) + 0.5, (z / (island.radius * 2)) + 0.5)

      const c = grassTop.clone().lerp(grassRim, Math.pow(t, 2.2) * 0.82)
      if (y > 0.9) {
        c.lerp(ridgeRock, Math.min(0.88, (y - 0.9) * 0.65))
      }
      if (island.hasRiver) {
        const distRiver = Math.abs(x - getRiverCenterX(z, island.radius))
        if (distRiver < 1.3 && z > -island.radius * 0.72) {
          c.lerp(sandBank, (1 - distRiver / 1.3) * 0.72)
        }
      }
      colors.push(c.r, c.g, c.b)
    }
  }

  // Center fan
  for (let is = 0; is < segs; is++) {
    const next = (is + 1) % segs
    indices.push(0, 1 + next, 1 + is)
  }

  // Outer rings
  for (let ir = 1; ir < rings; ir++) {
    const rowStart = 1 + (ir - 1) * segs
    const nextRowStart = 1 + ir * segs
    for (let is = 0; is < segs; is++) {
      const next = (is + 1) % segs
      const a = rowStart + is
      const b = rowStart + next
      const c = nextRowStart + is
      const d = nextRowStart + next
      indices.push(a, b, d)
      indices.push(a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Generates thick, craggy, layered rocky cliffs and deep tapered spires under the island.
 */
export function buildIslandCliffGeometry(island: SubjectIsland): THREE.BufferGeometry {
  const depthRings = 14
  const segs = 96
  const maxDepth = island.detailLevel === 'benchmark' ? 5.6 : 4.5

  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const cLight = new THREE.Color(island.theme.cliffLight)
  const cDark = new THREE.Color(island.theme.cliffDark)

  for (let dr = 0; dr <= depthRings; dr++) {
    const v = dr / depthRings
    // Taper inward steeply at bottom to form dramatic craggy spires
    const radialScale = 1.02 - Math.pow(v, 1.55) * 0.72
    const yBase = -Math.pow(v, 1.2) * maxDepth

    for (let is = 0; is < segs; is++) {
      const angle = (is / segs) * Math.PI * 2
      const edgeR = getIslandEdgeRadius(angle, island.radius, island.seed)

      const crag =
        fbm2D(Math.cos(angle) * 3.1 + v * 1.4, Math.sin(angle) * 3.1, island.seed + 53) *
        (0.75 * (1 - v * 0.4))
      const spireFacet = Math.sin(angle * 11 + v * 2.5) * 0.28 * (1 - v * 0.5)

      const rad = Math.max(0.25, edgeR * radialScale + crag + spireFacet)
      const x = Math.cos(angle) * rad
      const z = Math.sin(angle) * rad

      let y = yBase
      if (dr === 0) {
        y = sampleTerrainHeight(island, Math.cos(angle) * edgeR, Math.sin(angle) * edgeR) - 0.04
      } else {
        y += fbm2D(x * 0.35, z * 0.35, island.seed + 88) * 0.42
      }

      positions.push(x, y, z)
      uvs.push((is / segs) * 6, v * 2.2)

      const shade = cLight.clone().lerp(cDark, Math.min(1, v * 0.9 + (crag < 0 ? 0.18 : 0)))
      colors.push(shade.r, shade.g, shade.b)
    }
  }

  for (let dr = 0; dr < depthRings; dr++) {
    const row = dr * segs
    const nextRow = (dr + 1) * segs
    for (let is = 0; is < segs; is++) {
      const next = (is + 1) % segs
      const a = row + is
      const b = row + next
      const c = nextRow + is
      const d = nextRow + next
      indices.push(a, c, d)
      indices.push(a, d, b)
    }
  }

  // Close bottom tip
  const tipIndex = positions.length / 3
  positions.push(0, -maxDepth - 0.7, 0)
  colors.push(cDark.r, cDark.g, cDark.b)
  uvs.push(0.5, 1)
  const lastRow = depthRings * segs
  for (let is = 0; is < segs; is++) {
    const next = (is + 1) % segs
    indices.push(lastRow + is, tipIndex, lastRow + next)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Generates an organic rocky promontory for the corner Observatory tower.
 */
export function buildOutcropGeometry(
  topRadius = 2.15,
  depth = 3.2,
  seed = 77,
  lightHex = '#8E7B68',
  darkHex = '#594A3E',
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(topRadius, 0.35, depth, 40, 12, false)
  const pos = geo.attributes.position
  const colors: number[] = []
  const cLight = new THREE.Color(lightHex)
  const cDark = new THREE.Color(darkHex)

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const normY = (y + depth * 0.5) / depth
    const n = fbm2D(x * 1.4, z * 1.4 + y * 0.7, seed)
    if (normY < 0.95) {
      pos.setX(i, x * (1 + n * 0.25))
      pos.setZ(i, z * (1 + n * 0.25))
    }
    const c = cDark.clone().lerp(cLight, Math.max(0, Math.min(1, normY)))
    colors.push(c.r, c.g, c.b)
  }

  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}
