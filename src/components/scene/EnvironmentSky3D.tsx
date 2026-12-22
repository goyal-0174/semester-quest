import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface EnvironmentSky3DProps {
  motionPaused: boolean
}

const PARTICLE_COUNT = 24

/** A quiet blue-grey atmospheric dome with a few slow, subtle drifting motes. */
export function EnvironmentSky3D({ motionPaused }: EnvironmentSky3DProps) {
  const pointsRef = useRef<THREE.Points>(null)

  const skyMaterial = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#344b60') },
      uMid: { value: new THREE.Color('#718797') },
      uHorizon: { value: new THREE.Color('#b4c0c4') },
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
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.28, 0.7, h));
        col = mix(col, uZenith, smoothstep(0.62, 0.98, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }), [])

  const particleGeo = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3)
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const a = (i * 2.39996) % (Math.PI * 2)
      const r = 12 + ((i * 17) % 34)
      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] = -5 + ((i * 13) % 18)
      positions[i * 3 + 2] = Math.sin(a) * r - 5
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [])

  useFrame((_, delta) => {
    if (motionPaused || !pointsRef.current) return
    pointsRef.current.rotation.y += Math.min(delta, 0.05) * 0.006
  })

  return (
    <group>
      <mesh material={skyMaterial} scale={140}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>
      <points ref={pointsRef} geometry={particleGeo}>
        <pointsMaterial color="#c0cbd0" size={0.12} transparent opacity={0.22} sizeAttenuation depthWrite={false} />
      </points>
    </group>
  )
}
