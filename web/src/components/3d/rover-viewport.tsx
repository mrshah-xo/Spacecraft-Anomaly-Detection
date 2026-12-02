"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, Grid, OrbitControls, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

export interface RoverMetrics {
  /** Bounding radius of the normalized model in scene units. */
  radius: number;
}

export interface ViewportHandle {
  reset: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

/**
 * Curiosity rover asset.
 * Provenance: NASA 3D Resources (github.com/nasa/NASA-3D-Resources),
 * "Curiosity Rover (MSL) (Clean)" by NASA/JPL-Caltech. Free and without
 * copyright per NASA 3D Resources. See assets/3d/ATTRIBUTION.md.
 */
const MODEL_URL = "/models/curiosity.glb";

const TARGET_MAX_DIMENSION = 4;

function RoverModel({
  onMetrics,
  onHoverMesh,
}: {
  onMetrics: (metrics: RoverMetrics) => void;
  onHoverMesh: (meshName: string | null) => void;
}) {
  const gltf = useGLTF(MODEL_URL);
  const model = useMemo(() => gltf.scene, [gltf]);
  const root = useRef<THREE.Group>(null);
  const lastHover = useRef<string | null>(null);

  useEffect(() => {
    if (!model || !root.current) return;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = TARGET_MAX_DIMENSION / maxDim;

    root.current.scale.setScalar(scale);
    // Center the footprint at the origin and put the lowest point on the ground.
    root.current.position.set(
      -center.x * scale,
      -box.min.y * scale,
      -center.z * scale,
    );

    const radius = (size.length() * scale) / 2;
    onMetrics({ radius });
  }, [model, onMetrics]);

  const handlePointerMove = (event: { stopPropagation: () => void; object: THREE.Object3D }) => {
    event.stopPropagation();
    const mesh = event.object as THREE.Mesh;
    const name = mesh?.name || null;
    if (name !== lastHover.current) {
      lastHover.current = name;
      onHoverMesh(name);
    }
  };

  return (
    <group
      ref={root}
      onPointerMove={handlePointerMove}
      onPointerOut={() => {
        lastHover.current = null;
        onHoverMesh(null);
      }}
    >
      <primitive object={model} />
    </group>
  );
}

function ExplorerRig({
  metrics,
  onHandle,
}: {
  metrics: RoverMetrics | null;
  onHandle: (handle: ViewportHandle) => void;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const gl = useThree((s) => s.gl);
  const defaults = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const clampRef = useRef<{ min: number; max: number }>({ min: 1, max: 20 });
  const handleSent = useRef(false);

  useEffect(() => {
    // Let vertical one-finger page scrolls pass through the canvas on touch
    // devices (DESIGN-DOC section 6.1: never trap page scrolling). Horizontal
    // drags still rotate; wheel/pinch and the zoom buttons cover zooming.
    // eslint-disable-next-line react-hooks/immutability -- domElement styling is imperative WebGL interop; there is no reactive API for touch-action.
    gl.domElement.style.touchAction = "pan-y";
  }, [gl]);

  useEffect(() => {
    if (!metrics || !controls) return;
    const { radius } = metrics;
    const min = radius * 0.6;
    const max = radius * 7;
    clampRef.current = { min, max };

    const target = new THREE.Vector3(0, radius * 0.45, 0);
    const dir = new THREE.Vector3(1.15, 0.65, 1.35).normalize();
    const pos = target.clone().add(dir.multiplyScalar(radius * 2.4));
    defaults.current = { pos, target };

    camera.position.copy(pos);
    controls.target.copy(target);
    // eslint-disable-next-line react-hooks/immutability -- OrbitControls is an imperative three.js object; mutating its camera bounds is the documented interop path.
    controls.minDistance = min;
    controls.maxDistance = max;
    controls.update();

    if (!handleSent.current) {
      handleSent.current = true;
      const dolly = (factor: number) => {
        if (!defaults.current) return;
        const offset = camera.position.clone().sub(controls.target);
        const length = THREE.MathUtils.clamp(
          offset.length() * factor,
          clampRef.current.min,
          clampRef.current.max,
        );
        offset.setLength(length);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      };
      onHandle({
        reset: () => {
          if (!defaults.current) return;
          camera.position.copy(defaults.current.pos);
          controls.target.copy(defaults.current.target);
          controls.update();
        },
        zoomIn: () => dolly(0.78),
        zoomOut: () => dolly(1.28),
      });
    }
  }, [metrics, controls, camera, onHandle]);

  return null;
}

export function RoverViewport({
  metrics,
  onMetrics,
  onHandle,
  onHoverMesh,
}: {
  metrics: RoverMetrics | null;
  onMetrics: (metrics: RoverMetrics) => void;
  onHandle: (handle: ViewportHandle) => void;
  onHoverMesh: (meshName: string | null) => void;
}) {
  return (
    <Canvas
      dpr={[1, 2]}
      /* frameloop="demand": the scene is static — render only on interaction
         (orbit, hover, camera commands). Continuous 60fps rasterization pegs
         software-rendered (swiftshader) machines even when off-screen. */
      frameloop="demand"
      camera={{ fov: 38, position: [5, 4, 6], near: 0.1, far: 200 }}
      gl={{ antialias: true, alpha: true }}
      aria-label="Interactive 3D view of the Curiosity rover model. Drag to rotate, use the zoom and reset buttons to operate the camera."
    >
      {/* Neutral, restrained lighting: the model is the instrument. */}
      <ambientLight intensity={0.65} />
      <hemisphereLight args={["#d7e4ef", "#101b2a", 0.55]} />
      <directionalLight position={[6, 10, 8]} intensity={1.5} />
      <directionalLight position={[-8, 6, -6]} intensity={0.45} />

      <RoverModel onMetrics={onMetrics} onHoverMesh={onHoverMesh} />

      <Grid
        position={[0, 0, 0]}
        args={[24, 24]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#475569"
        sectionSize={2}
        sectionThickness={0.8}
        sectionColor="#64748b"
        fadeDistance={16}
        fadeStrength={1.4}
        infiniteGrid
      />
      <ContactShadows
        position={[0, 0.02, 0]}
        opacity={0.4}
        scale={14}
        blur={2.4}
        far={5}
        resolution={512}
        color="#0b131e"
      />

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        maxPolarAngle={Math.PI / 2 - 0.03}
        enablePan
      />

      <ExplorerRig metrics={metrics} onHandle={onHandle} />
    </Canvas>
  );
}

useGLTF.preload(MODEL_URL);
