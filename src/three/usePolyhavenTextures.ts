import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import forestDiffuse from '@/assets/textures/polyhaven/forrest_ground_01_diff_1k.webp'
import forestNormal from '@/assets/textures/polyhaven/forrest_ground_01_nor_gl_1k.webp'
import forestRoughness from '@/assets/textures/polyhaven/forrest_ground_01_rough_1k.webp'
import cliffDiffuse from '@/assets/textures/polyhaven/cliff_side_diff_1k.webp'
import cliffNormal from '@/assets/textures/polyhaven/cliff_side_nor_gl_1k.webp'
import cliffRoughness from '@/assets/textures/polyhaven/cliff_side_rough_1k.webp'
import masonryDiffuse from '@/assets/textures/polyhaven/old_stone_wall_diff_1k.webp'
import masonryNormal from '@/assets/textures/polyhaven/old_stone_wall_nor_gl_1k.webp'
import masonryRoughness from '@/assets/textures/polyhaven/old_stone_wall_rough_1k.webp'

export interface PbrMapSet {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

export interface PolyhavenTextureSet {
  meadow: PbrMapSet
  cliff: PbrMapSet
  masonry: PbrMapSet
}

const textureUrls = [
  forestDiffuse,
  forestNormal,
  forestRoughness,
  cliffDiffuse,
  cliffNormal,
  cliffRoughness,
  masonryDiffuse,
  masonryNormal,
  masonryRoughness,
]

/** Load and configure the compact CC0 PBR materials used across the living 3D scene. */
export function usePolyhavenTextures(): PolyhavenTextureSet {
  const [
    meadowMap,
    meadowNormal,
    meadowRoughness,
    cliffMap,
    cliffNormal,
    cliffRoughness,
    masonryMap,
    masonryNormal,
    masonryRoughness,
  ] = useLoader(THREE.TextureLoader, textureUrls)

  for (const [texture, isColor, repeat] of [
    [meadowMap, true, 6],
    [meadowNormal, false, 6],
    [meadowRoughness, false, 6],
    [cliffMap, true, 5],
    [cliffNormal, false, 5],
    [cliffRoughness, false, 5],
    [masonryMap, true, 1],
    [masonryNormal, false, 1],
    [masonryRoughness, false, 1],
  ] as const) {
    texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(repeat, repeat)
    texture.anisotropy = 4
    texture.needsUpdate = true
  }

  return {
    meadow: { map: meadowMap, normalMap: meadowNormal, roughnessMap: meadowRoughness },
    cliff: { map: cliffMap, normalMap: cliffNormal, roughnessMap: cliffRoughness },
    masonry: { map: masonryMap, normalMap: masonryNormal, roughnessMap: masonryRoughness },
  }
}
