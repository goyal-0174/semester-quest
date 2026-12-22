import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

interface Props { onOpen: () => void; spotlightTarget: [number, number, number] }

const campusTrees = [
  [-10.2, -4.8, 0.88], [-11.1, 1.2, 0.76], [-8.3, 8.0, 0.82],
  [-4.8, 10.5, 0.72], [3.5, 10.7, 0.8], [8.4, 8.0, 0.86],
  [11.2, 2.4, 0.72], [10.6, -4.2, 0.9], [6.5, -8.3, 0.72],
  [-6.6, -8.2, 0.82],
] as const

/** Central campus is modeled geometry, not a background image. */
export function UniversityIsland3D({ onOpen, spotlightTarget }: Props) {
  const telescope = useRef<THREE.Group>(null)
  const tails = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (telescope.current) {
      const direction = new THREE.Vector3(...spotlightTarget).sub(new THREE.Vector3(0.1, 4.4, 2.5))
      const horizontal = Math.hypot(direction.x, direction.z)
      telescope.current.rotation.set(Math.atan2(direction.y, horizontal) - 0.3, Math.atan2(-direction.z, direction.x) + Math.sin(t * 0.16) * 0.015, 0)
    }
    if (tails.current) tails.current.rotation.z = Math.sin(t * 1.2) * 0.08
  })

  return (
    <group position={[0, -0.35, 1]}>
      {/* Layered island geology and landscaped terrace */}
      <mesh position={[0, -2.4, 0]} castShadow receiveShadow><cylinderGeometry args={[13.6, 9.8, 3.5, 12, 4]} /><meshStandardMaterial color="#6c655b" roughness={0.93} flatShading /></mesh>
      <mesh position={[0, -3.4, 0]} castShadow><cylinderGeometry args={[9.9, 6.8, 2.4, 12, 3]} /><meshStandardMaterial color="#4f4c48" roughness={0.97} flatShading /></mesh>
      <mesh position={[0, -0.62, 0]} receiveShadow castShadow><cylinderGeometry args={[13.5, 13.2, 0.65, 48, 1]} /><meshStandardMaterial color="#667b67" roughness={0.92} /></mesh>
      <mesh position={[0, -0.23, 0]}><cylinderGeometry args={[12.8, 12.8, 0.16, 48]} /><meshStandardMaterial color="#d4c6a7" roughness={0.86} /></mesh>
      {/* Weathered stone breaks up the underside; restrained trees ring the campus greens. */}
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * Math.PI * 2
        const radius = 12.35 + (i % 3) * 0.28
        const shade = ['#756f65', '#68645c', '#827a6e'][i % 3]
        return <mesh key={`rock-${i}`} position={[Math.cos(angle) * radius, -1.92 + (i % 2) * 0.22, Math.sin(angle) * radius]} rotation={[angle * 0.5, angle, angle * 0.3]} scale={[0.8 + (i % 3) * 0.16, 0.72 + (i % 2) * 0.22, 0.68]} castShadow receiveShadow><dodecahedronGeometry args={[0.94, 0]} /><meshStandardMaterial color={shade} roughness={0.96} flatShading /></mesh>
      })}
      {campusTrees.map(([x, z, scale], i) => <group key={`tree-${i}`} position={[x, -0.16, z]} scale={scale}>
        <mesh position={[0, 0.68, 0]} castShadow><cylinderGeometry args={[0.1, 0.16, 1.35, 8]} /><meshStandardMaterial color="#756851" roughness={0.95} /></mesh>
        <mesh position={[0, 1.58, 0]} castShadow><icosahedronGeometry args={[0.73, 1]} /><meshStandardMaterial color={i % 2 ? '#627a61' : '#71836a'} roughness={0.94} flatShading /></mesh>
        <mesh position={[0.32, 1.42, 0.12]} castShadow><icosahedronGeometry args={[0.44, 1]} /><meshStandardMaterial color={i % 2 ? '#6c8469' : '#79896f'} roughness={0.95} flatShading /></mesh>
      </group>)}
      {/* campus plaza and axial walk */}
      <mesh position={[0, -0.12, 2.1]} receiveShadow rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[3.1, 15]} /><meshStandardMaterial color="#b7a98f" roughness={0.88} /></mesh>
      <mesh position={[0, -0.1, 1.9]} receiveShadow><boxGeometry args={[8.4, 0.22, 6.6]} /><meshStandardMaterial color="#dfd5c1" roughness={0.78} /></mesh>

      {/* Main university hall: broad wings, stone portico, cornices, and formal columns */}
      <group position={[0, 0, 1.8]}>
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow><boxGeometry args={[10.4, 2.15, 5.4]} /><meshStandardMaterial color="#d8cbb5" roughness={0.83} /></mesh>
        <mesh position={[0, 2.22, 0]} castShadow><boxGeometry args={[11.1, 0.2, 5.9]} /><meshStandardMaterial color="#b7a78e" roughness={0.8} /></mesh>
        <mesh position={[0, 2.36, 0]} castShadow><boxGeometry args={[9.9, 0.12, 5.3]} /><meshStandardMaterial color="#efe6d4" roughness={0.75} /></mesh>
        {[-4.1, -2.75, -1.38, 0, 1.38, 2.75, 4.1].map((x) => <group key={x} position={[x, 0.95, 2.78]}>
          <mesh castShadow><cylinderGeometry args={[0.15, 0.19, 1.9, 12]} /><meshStandardMaterial color="#f0e7d8" roughness={0.7} /></mesh>
          <mesh position={[0, 0.98, 0]}><cylinderGeometry args={[0.24, 0.24, 0.12, 12]} /><meshStandardMaterial color="#c3b496" /></mesh>
        </group>)}
        {/* flanking lecture wings */}
        {[-1, 1].map((side) => <group key={side} position={[side * 7.25, 0, -0.15]}>
          <mesh position={[0, 0.75, 0]} castShadow><boxGeometry args={[4.3, 1.5, 4.4]} /><meshStandardMaterial color="#c9baa0" roughness={0.84} /></mesh>
          <mesh position={[0, 1.55, 0]}><boxGeometry args={[4.6, 0.13, 4.7]} /><meshStandardMaterial color="#a9977c" /></mesh>
          <mesh position={[0, 1.82, 0]} castShadow><coneGeometry args={[2.6, 0.55, 4]} /><meshStandardMaterial color="#697c70" roughness={0.76} /></mesh>
        </group>)}
        {/* central observatory rotunda */}
        <mesh position={[0, 3.13, -0.3]} castShadow><cylinderGeometry args={[1.9, 2.1, 1.25, 24]} /><meshStandardMaterial color="#e8decc" roughness={0.72} /></mesh>
        <mesh position={[0, 3.85, -0.3]} castShadow><sphereGeometry args={[1.9, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#65788a" metalness={0.24} roughness={0.38} /></mesh>
        <mesh position={[0, 3.16, -0.3]}><cylinderGeometry args={[2.03, 2.03, 0.13, 32]} /><meshStandardMaterial color="#c8a86c" metalness={0.5} roughness={0.35} /></mesh>
        <group ref={telescope} position={[0.1, 4.75, -0.3]}>
          <group rotation={[0, 0, -0.3]}>
            <mesh position={[0.78, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.24, 0.32, 1.85, 20]} /><meshStandardMaterial color="#7d6846" metalness={0.56} roughness={0.31} /></mesh>
            <mesh position={[1.77, 0.04, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.38, 0.38, 0.15, 20]} /><meshStandardMaterial color="#d4b06e" metalness={0.7} roughness={0.25} /></mesh>
            <mesh position={[-0.18, 0.04, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.28, 0.28, 0.16, 20]} /><meshStandardMaterial color="#b4c5c8" metalness={0.65} roughness={0.2} /></mesh>
            <mesh position={[17, 0.02, 0]} rotation={[0, 0, -Math.PI / 2]}><cylinderGeometry args={[1.35, 0.025, 30, 12, 1, true]} /><meshBasicMaterial color="#f4c974" transparent opacity={0.115} depthWrite={false} side={THREE.DoubleSide} /></mesh>
          </group>
        </group>
        {/* small, restrained twin-tailed guardian silhouette */}
        <group position={[0, 5.1, -0.28]}>
          <mesh position={[0, 0.24, 0]} castShadow><capsuleGeometry args={[0.25, 0.48, 4, 8]} /><meshStandardMaterial color="#5d5550" roughness={0.88} /></mesh>
          <mesh position={[0, 0.67, 0]} castShadow><sphereGeometry args={[0.28, 12, 10]} /><meshStandardMaterial color="#5d5550" roughness={0.84} /></mesh>
          {[-0.17, 0.17].map((x) => <mesh key={x} position={[x, 0.94, 0]} rotation={[0, 0, x < 0 ? -0.2 : 0.2]}><coneGeometry args={[0.11, 0.28, 8]} /><meshStandardMaterial color="#655a52" roughness={0.86} /></mesh>)}
          <group ref={tails}>
            {[-1, 1].map((sign) => {
              const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(sign * 0.18, 0.08, -0.14), new THREE.Vector3(sign * 0.55, -0.1, -0.2), new THREE.Vector3(sign * 0.65, 0.28, -0.17), new THREE.Vector3(sign * 0.38, 0.48, -0.16)])
              return <mesh key={sign} geometry={new THREE.TubeGeometry(curve, 14, 0.065, 8, false)}><meshStandardMaterial color="#827361" roughness={0.78} /></mesh>
            })}
          </group>
        </group>
      </group>

      {/* waterfall lips around the campus edge */}
      {[-5.4, 5.8].map((x) => <group key={x} position={[x, -1.25, 10.8]}>
        <mesh position={[0, -1.2, 0]}><boxGeometry args={[1.1, 3.2, 0.18]} /><meshStandardMaterial color="#b9e5e6" transparent opacity={0.72} roughness={0.2} /></mesh>
        <mesh position={[0, -2.95, 0]}><sphereGeometry args={[0.8, 14, 10]} /><meshStandardMaterial color="#d9f2ee" transparent opacity={0.35} /></mesh>
      </group>)}
      <pointLight position={[0, 6.8, -0.3]} color="#f8d994" intensity={9} distance={28} />
      <Html position={[0, 6.9, -0.3]} center distanceFactor={34} zIndexRange={[25, 0]}>
        <span className="pointer-events-none rounded-full bg-amber-100/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.2em] text-amber-900 shadow">Revision beam</span>
      </Html>
      <Html position={[0, -4.65, 11]} center distanceFactor={37} zIndexRange={[30, 0]}>
        <button onClick={(event) => { event.stopPropagation(); onOpen() }} className="pointer-events-auto whitespace-nowrap rounded-xl border border-white/70 bg-white/92 px-4 py-2 text-left shadow-xl backdrop-blur transition hover:-translate-y-0.5 hover:bg-white">
          <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Semester Quest</span>
          <span className="block text-sm font-bold text-slate-900">University learning hub <span className="ml-1 text-indigo-600">↗</span></span>
        </button>
      </Html>
    </group>
  )
}
