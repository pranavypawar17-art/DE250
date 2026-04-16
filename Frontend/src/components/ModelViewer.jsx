import { Suspense, useRef, useEffect, Component } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, useGLTF, useAnimations } from '@react-three/drei'
import * as THREE from 'three'

const FAN_MAX_RPM  = 5000
const VISUAL_SPEED = 3 * Math.PI * 2   // rad/s at max RPM (3 rev/s — clearly visible)

const AXIS_X = new THREE.Vector3(1, 0, 0)
const AXIS_Y = new THREE.Vector3(0, 1, 0)
const AXIS_Z = new THREE.Vector3(0, 0, 1)

/** Pick dominant rotation axis from a quaternion AnimationTrack */
function axisFromQuatTrack(track) {
  const v = track.values  // flat [x,y,z,w, x,y,z,w …]
  let mx = 0, my = 0, mz = 0
  for (let i = 0; i < v.length; i += 4) {
    mx = Math.max(mx, Math.abs(v[i]))
    my = Math.max(my, Math.abs(v[i + 1]))
    mz = Math.max(mz, Math.abs(v[i + 2]))
  }
  if (mz >= mx && mz >= my) return AXIS_Z
  if (my >= mx)              return AXIS_Y
  return AXIS_X
}

/** Error boundary — keeps the rest of the UI alive if 3D crashes */
class ModelErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(e) { return { error: e } }
  render() {
    if (this.state.error)
      return <div className="model-loading" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>3D model unavailable</div>
    return this.props.children
  }
}

// ─────────────────────────────────────────────────────────────────────────────

function SceneModel({ rpms }) {
  const group   = useRef()
  const fanData = useRef([])  // [{ object, axis }]

  const { scene, animations } = useGLTF('/DE250.glb')
  const { actions, names }    = useAnimations(animations, group)

  useEffect(() => {
    // ── Full scene dump (visible in browser DevTools → Console) ──────────────
    console.group('[ModelViewer] GLB contents')
    console.log('Animation clips:', names.length)
    animations.forEach((clip, i) => {
      console.log(`  Clip[${i}] "${clip.name}" — ${clip.tracks.length} tracks`)
      clip.tracks.forEach(t => console.log(`    track: "${t.name}"`))
    })
    console.log('Scene objects:')
    scene.traverse(o => {
      const depth = (() => { let d = 0, p = o; while (p.parent) { d++; p = p.parent } return d })()
      console.log(`${'  '.repeat(depth)}[${o.type}] "${o.name}"`)
    })
    console.groupEnd()

    const seen = new Set()
    let fans   = []

    // ── Strategy 1: parse rotation/quaternion tracks directly ─────────────────
    // Most reliable — animation data names the exact objects that rotate.
    animations.forEach(clip => {
      clip.tracks.forEach(track => {
        let objName = null, axis = AXIS_Y

        if (track.name.endsWith('.quaternion')) {
          objName = track.name.slice(0, -'.quaternion'.length)
          axis    = axisFromQuatTrack(track)
        } else {
          const m = track.name.match(/^(.+)\.rotation\[([xyz])\]$/)
          if (m) {
            objName = m[1]
            axis    = m[2] === 'z' ? AXIS_Z : m[2] === 'x' ? AXIS_X : AXIS_Y
          }
        }

        if (objName && !seen.has(objName)) {
          const obj = scene.getObjectByName(objName)
          if (obj) { seen.add(objName); fans.push({ object: obj, axis, name: objName }) }
        }
      })
    })

    // ── Strategy 2: common fan / blade name keywords ───────────────────────────
    if (fans.length === 0) {
      const kw = ['fan', 'blade', 'rotor', 'prop', 'impel', 'vane', 'turbine', 'spin', 'wind']
      scene.traverse(obj => {
        const n = obj.name.toLowerCase()
        if (kw.some(k => n.includes(k)) && !seen.has(obj.name)) {
          seen.add(obj.name)
          fans.push({ object: obj, axis: AXIS_Y, name: obj.name })
        }
      })
    }

    // ── Strategy 3: Blender duplicate naming  "Name", "Name.001", "Name.002" ──
    // When you duplicate objects in Blender the copies get .001 .002 suffixes.
    // Find the base-name group that has exactly 3–5 members → those are the fans.
    if (fans.length === 0) {
      const groups = {}
      scene.traverse(obj => {
        if (!obj.name || obj === scene) return
        const base = obj.name.replace(/\.\d{3}$/, '')
        ;(groups[base] = groups[base] || []).push(obj)
      })
      const candidates = Object.entries(groups)
        .filter(([, g]) => g.length >= 3 && g.length <= 5)
        .sort((a, b) => Math.abs(4 - a[1].length) - Math.abs(4 - b[1].length))
      if (candidates.length > 0) {
        const [baseName, group] = candidates[0]
        group.sort((a, b) => a.name.localeCompare(b.name))
        fans = group.slice(0, 4).map(obj => ({ object: obj, axis: AXIS_Y, name: obj.name }))
        console.log('[ModelViewer] Strategy 3 — Blender group:', baseName, '→', fans.map(f => f.name))
      }
    }

    // ── Strategy 4: siblings — parent with 3–5 children ───────────────────────
    // Handles cases where all 4 fans share a common parent collection/group.
    if (fans.length === 0) {
      const byParent = new Map()
      scene.traverse(obj => {
        if (!obj.parent || obj === scene) return
        const key = obj.parent.uuid
        ;(byParent.get(key) || byParent.set(key, []).get(key)).push(obj)
      })
      for (const [, children] of byParent) {
        if (children.length >= 3 && children.length <= 5) {
          children.sort((a, b) => a.name.localeCompare(b.name))
          fans = children.slice(0, 4).map(obj => ({ object: obj, axis: AXIS_Y, name: obj.name }))
          console.log('[ModelViewer] Strategy 4 — siblings:', fans.map(f => f.name))
          break
        }
      }
    }

    fans.sort((a, b) => a.name.localeCompare(b.name))
    fanData.current = fans.slice(0, 4)

    if (fanData.current.length > 0) {
      console.log('[ModelViewer] ✓ Fans found:', fanData.current.map(f =>
        `"${f.name}" (axis ${f.axis === AXIS_X ? 'X' : f.axis === AXIS_Y ? 'Y' : 'Z'})`))
    } else {
      console.error('[ModelViewer] ✗ No fan objects found — check the console dump above for mesh names.')
    }

    // Stop baked animations — we drive rotation manually per RPM
    names.forEach(n => actions[n]?.stop())

  }, [scene, animations, names, actions])

  // ── Rotate fans every frame based on current RPMs ────────────────────────
  useFrame((_, delta) => {
    fanData.current.forEach(({ object, axis }, i) => {
      const rpm   = rpms[i] ?? 0
      const omega = (rpm / FAN_MAX_RPM) * VISUAL_SPEED * delta
      if (omega > 0) object.rotateOnAxis(axis, omega)
    })
  })

  return <primitive ref={group} object={scene} scale={0.8} position={[0, -0.5, 0]} />
}

useGLTF.preload('/DE250.glb')

// ─────────────────────────────────────────────────────────────────────────────

export default function ModelViewer({ rpms = [0, 0, 0, 0] }) {
  return (
    <ModelErrorBoundary>
      <div className="model-container">
        <Canvas
          camera={{ position: [12, 7, 12], fov: 45 }}
          gl={{ antialias: true, alpha: false }}
          frameloop="always"
        >
          <color attach="background" args={['#0f0f1e']} />
          <ambientLight intensity={0.3} />
          <directionalLight position={[6, 10, 6]}  intensity={1.1} color="#fff8f0" />
          <pointLight       position={[-6, 1, -4]} intensity={0.6} color="#3060ff" />
          <pointLight       position={[5, -2, 5]}  intensity={0.3} color="#ff6020" />

          <Suspense fallback={null}>
            <SceneModel rpms={rpms} />
          </Suspense>

          <OrbitControls
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={4}
            maxDistance={40}
            autoRotate
            autoRotateSpeed={0.4}
          />
        </Canvas>

        <div style={{
          position:'absolute', bottom:'0.75rem', left:'50%', transform:'translateX(-50%)',
          fontSize:'0.62rem', fontWeight:600, letterSpacing:'0.18em',
          color:'rgba(255,255,255,0.12)', textTransform:'uppercase',
          pointerEvents:'none', userSelect:'none',
        }}>
          DE250 · TEG Array
        </div>
      </div>
    </ModelErrorBoundary>
  )
}
