import * as THREE from 'three'

export interface TexturePair {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
}

const textureCache = new Map<string, TexturePair>()

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeat: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * Rich painterly meadow grass texture + micro-tuft bump map.
 */
export function getGrassTextureSet(baseHex: string, rimHex: string): TexturePair {
  const key = `grass:${baseHex}:${rimHex}`
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 256
  const [cCanvas, cCtx] = createCanvas(size)
  const [bCanvas, bCtx] = createCanvas(size)

  cCtx.fillStyle = baseHex
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#808080'
  bCtx.fillRect(0, 0, size, size)

  // Soft organic turf mottling
  for (let i = 0; i < 420; i++) {
    const x = ((i * 73) % size)
    const y = ((i * 137) % size)
    const r = 6 + (i % 14)
    cCtx.fillStyle = i % 2 === 0 ? rimHex : '#ffffff'
    cCtx.globalAlpha = i % 2 === 0 ? 0.14 : 0.08
    cCtx.beginPath()
    cCtx.arc(x, y, r, 0, Math.PI * 2)
    cCtx.fill()

    bCtx.fillStyle = i % 2 === 0 ? '#686868' : '#a8a8a8'
    bCtx.globalAlpha = 0.22
    bCtx.beginPath()
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2)
    bCtx.fill()
  }

  // Crisp grass blade strokes
  cCtx.globalAlpha = 0.28
  bCtx.globalAlpha = 0.35
  for (let i = 0; i < 900; i++) {
    const x = (i * 59 + (i % 7) * 11) % size
    const y = (i * 97 + (i % 5) * 17) % size
    cCtx.strokeStyle = i % 3 === 0 ? '#d9f99d' : rimHex
    cCtx.lineWidth = 1.4
    cCtx.beginPath()
    cCtx.moveTo(x, y)
    cCtx.lineTo(x + ((i % 3) - 1) * 2, y - 5)
    cCtx.stroke()

    bCtx.strokeStyle = '#d4d4d4'
    bCtx.lineWidth = 1.2
    bCtx.beginPath()
    bCtx.moveTo(x, y)
    bCtx.lineTo(x + ((i % 3) - 1) * 2, y - 5)
    bCtx.stroke()
  }
  cCtx.globalAlpha = 1
  bCtx.globalAlpha = 1

  const pair = {
    map: finalizeTexture(cCanvas, 4, true),
    bumpMap: finalizeTexture(bCanvas, 4, false),
  }
  textureCache.set(key, pair)
  return pair
}

/**
 * Layered cliff rock strata and mineral cracks for island undersides.
 */
export function getCliffTextureSet(lightHex: string, darkHex: string): TexturePair {
  const key = `cliff:${lightHex}:${darkHex}`
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 256
  const [cCanvas, cCtx] = createCanvas(size)
  const [bCanvas, bCtx] = createCanvas(size)

  cCtx.fillStyle = lightHex
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#888888'
  bCtx.fillRect(0, 0, size, size)

  // Horizontal sedimentary rock strata
  for (let y = 0; y < size; y += 16) {
    cCtx.fillStyle = y % 32 === 0 ? darkHex : lightHex
    cCtx.globalAlpha = 0.25
    cCtx.fillRect(0, y, size, 9)

    bCtx.fillStyle = y % 32 === 0 ? '#505050' : '#b4b4b4'
    bCtx.globalAlpha = 0.35
    bCtx.fillRect(0, y, size, 8)
  }

  // Vertical fracture seams
  cCtx.globalAlpha = 0.32
  bCtx.globalAlpha = 0.55
  for (let i = 0; i < 42; i++) {
    const sx = (i * 47) % size
    const sy = (i * 29) % size
    cCtx.strokeStyle = darkHex
    cCtx.lineWidth = 1.6
    cCtx.beginPath()
    cCtx.moveTo(sx, sy)
    cCtx.lineTo(sx + ((i % 5) - 2) * 8, sy + 28 + (i % 24))
    cCtx.stroke()

    bCtx.strokeStyle = '#222222'
    bCtx.lineWidth = 2
    bCtx.beginPath()
    bCtx.moveTo(sx, sy)
    bCtx.lineTo(sx + ((i % 5) - 2) * 8, sy + 28 + (i % 24))
    bCtx.stroke()
  }
  cCtx.globalAlpha = 1
  bCtx.globalAlpha = 1

  const pair = {
    map: finalizeTexture(cCanvas, 3, true),
    bumpMap: finalizeTexture(bCanvas, 3, false),
  }
  textureCache.set(key, pair)
  return pair
}

/**
 * Ashlar stone masonry texture for academic buildings & ruined observatory towers.
 */
export function getStoneMasonryTextureSet(
  stoneHex = '#E9E2D2',
  mortarHex = '#9E9480',
): TexturePair {
  const key = `masonry:${stoneHex}:${mortarHex}`
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 256
  const [cCanvas, cCtx] = createCanvas(size)
  const [bCanvas, bCtx] = createCanvas(size)

  cCtx.fillStyle = mortarHex
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#3c3c3c'
  bCtx.fillRect(0, 0, size, size)

  const rows = 8
  const cols = 4
  const rowH = size / rows
  const colW = size / cols

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5)
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 2
      const by = r * rowH + 2
      const shade = ((r * 7 + c * 13) % 3) * 8
      cCtx.fillStyle = stoneHex
      cCtx.fillRect(bx, by, colW - 4, rowH - 4)
      if (shade > 0) {
        cCtx.fillStyle = '#000000'
        cCtx.globalAlpha = shade * 0.006
        cCtx.fillRect(bx, by, colW - 4, rowH - 4)
        cCtx.globalAlpha = 1
      }

      bCtx.fillStyle = '#c8c8c8'
      bCtx.fillRect(bx, by, colW - 4, rowH - 4)
    }
  }

  const pair = {
    map: finalizeTexture(cCanvas, 2, true),
    bumpMap: finalizeTexture(bCanvas, 2, false),
  }
  textureCache.set(key, pair)
  return pair
}

/**
 * Warm timber plank texture for scaffolding & bridges.
 */
export function getTimberTextureSet(): TexturePair {
  const key = 'timber'
  const cached = textureCache.get(key)
  if (cached) return cached

  const size = 128
  const [cCanvas, cCtx] = createCanvas(size)
  const [bCanvas, bCtx] = createCanvas(size)

  cCtx.fillStyle = '#A86E3B'
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#909090'
  bCtx.fillRect(0, 0, size, size)

  for (let i = 0; i < 36; i++) {
    const y = (i * 11) % size
    cCtx.fillStyle = i % 2 === 0 ? '#8C5629' : '#C68B53'
    cCtx.globalAlpha = 0.35
    cCtx.fillRect(0, y, size, 3)

    bCtx.fillStyle = i % 2 === 0 ? '#686868' : '#b8b8b8'
    bCtx.globalAlpha = 0.35
    bCtx.fillRect(0, y, size, 3)
  }

  const pair = {
    map: finalizeTexture(cCanvas, 2, true),
    bumpMap: finalizeTexture(bCanvas, 2, false),
  }
  textureCache.set(key, pair)
  return pair
}
