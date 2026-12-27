import { useMemo } from 'react'
import * as THREE from 'three'

/** Soft atmospheric blue-grey dome; world motion stays limited to the islands and observatories. */
export function EnvironmentSky3D() {
  const skyMaterial = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#DCECF3') },
      uMid: { value: new THREE.Color('#EAF1F0') },
      uHorizon: { value: new THREE.Color('#F8F7F1') },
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

  return (
    <group>
      <mesh material={skyMaterial} scale={140}>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>
    </group>
  )
}
