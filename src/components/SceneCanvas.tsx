import { Suspense, type RefObject, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Ambiance, HotspotConfig, SceneConfig, Vec3 } from '../types/scene';
import { EnvironmentScene } from './EnvironmentScene';
import { HotspotProjector } from './HotspotMarker';
import { ProceduralCabin } from './ProceduralCabin';

export interface CameraGoal {
  position: Vec3;
  target: Vec3;
  nonce: number;
}

interface SceneCanvasProps {
  config: SceneConfig;
  ambiance: Ambiance;
  isLowPower: boolean;
  cameraGoal: CameraGoal | null;
  onCameraGoalDone: () => void;
  hotspots: HotspotConfig[];
  badgeRefs: RefObject<Record<string, HTMLButtonElement | null>>;
}

/**
 * Axis-aligned bounding box protecting the houseboat structure from camera clipping.
 */
const BOAT_EXCLUSION_BOX = new THREE.Box3(
  new THREE.Vector3(-2.35, 0.35, -5.85),
  new THREE.Vector3(2.35, 4.25, 6.05)
);

function clampOrbitTarget(target: THREE.Vector3): void {
  target.x = THREE.MathUtils.clamp(target.x, -4.5, 4.5);
  target.y = THREE.MathUtils.clamp(target.y, 0.75, 4.8);
  target.z = THREE.MathUtils.clamp(target.z, -6.0, 6.2);
}

function pushCameraOutsideBoat(cameraPos: THREE.Vector3): void {
  // Never go underwater
  if (cameraPos.y < 0.75) {
    cameraPos.y = 0.75;
  }
  if (!BOAT_EXCLUSION_BOX.containsPoint(cameraPos)) return;

  const min = BOAT_EXCLUSION_BOX.min;
  const max = BOAT_EXCLUSION_BOX.max;
  const distances = [
    { axis: 'x' as const, val: min.x - 0.15, d: Math.abs(cameraPos.x - min.x) },
    { axis: 'x' as const, val: max.x + 0.15, d: Math.abs(max.x - cameraPos.x) },
    { axis: 'y' as const, val: max.y + 0.15, d: Math.abs(max.y - cameraPos.y) },
    { axis: 'z' as const, val: min.z - 0.15, d: Math.abs(cameraPos.z - min.z) },
    { axis: 'z' as const, val: max.z + 0.15, d: Math.abs(max.z - cameraPos.z) },
  ];
  distances.sort((a, b) => a.d - b.d);
  const nearest = distances[0];
  cameraPos[nearest.axis] = nearest.val;
}

/**
 * Widens camera FOV gracefully on mobile portrait screens so the entire houseboat stays framed.
 */
function ResponsiveFovSync({ baseFov }: { baseFov: number }) {
  const { camera, size } = useThree();

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const aspect = size.width / Math.max(1, size.height);
    const nextFov = aspect < 0.72 ? 66 : aspect < 0.95 ? 55 : baseFov;
    if (Math.abs(camera.fov - nextFov) > 0.1) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height, baseFov]);

  return null;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

interface CameraControllerProps {
  defaultTarget: Vec3;
  cameraGoal: CameraGoal | null;
  onCameraGoalDone: () => void;
}

function CameraController({
  defaultTarget,
  cameraGoal,
  onCameraGoalDone,
}: CameraControllerProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl } = useThree();

  const animRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
  }>({
    active: false,
    elapsed: 0,
    duration: 0.8,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
  });

  // Initialize OrbitControls target on mount
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.target.set(...defaultTarget);
      controlsRef.current.update();
    }
  }, [defaultTarget]);

  // Trigger smooth 0.8s cubic ease-in-out camera flight whenever cameraGoal changes
  useEffect(() => {
    if (!cameraGoal || !controlsRef.current) return;
    const anim = animRef.current;
    anim.startPos.copy(camera.position);
    anim.endPos.set(...cameraGoal.position);
    anim.startTarget.copy(controlsRef.current.target);
    anim.endTarget.set(...cameraGoal.target);
    anim.elapsed = 0;
    anim.duration = 0.8;
    anim.active = true;
  }, [camera, cameraGoal]);

  // Immediate cancellation on user interaction (controls start, pointerdown, wheel, touchstart)
  useEffect(() => {
    const cancelAnim = () => {
      if (animRef.current.active) {
        animRef.current.active = false;
        onCameraGoalDone();
      }
    };

    const dom = gl.domElement;
    const controls = controlsRef.current;
    controls?.addEventListener('start', cancelAnim);
    dom.addEventListener('pointerdown', cancelAnim, { passive: true });
    dom.addEventListener('wheel', cancelAnim, { passive: true });
    dom.addEventListener('touchstart', cancelAnim, { passive: true });

    return () => {
      controls?.removeEventListener('start', cancelAnim);
      dom.removeEventListener('pointerdown', cancelAnim);
      dom.removeEventListener('wheel', cancelAnim);
      dom.removeEventListener('touchstart', cancelAnim);
    };
  }, [gl.domElement, onCameraGoalDone]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const delta = Math.min(rawDelta, 0.05);

    const anim = animRef.current;
    if (anim.active) {
      anim.elapsed += delta;
      const t = Math.min(1, anim.elapsed / anim.duration);
      const eased = easeInOutCubic(t);
      camera.position.lerpVectors(anim.startPos, anim.endPos, eased);
      controls.target.lerpVectors(anim.startTarget, anim.endTarget, eased);
      if (t >= 1) {
        anim.active = false;
        onCameraGoalDone();
      }
    }

    clampOrbitTarget(controls.target);
    pushCameraOutsideBoat(camera.position);
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={5.2}
      maxDistance={23.0}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2 - 0.06}
      rotateSpeed={0.75}
      zoomSpeed={0.85}
      panSpeed={0.65}
    />
  );
}

export function SceneCanvas({
  config,
  ambiance,
  isLowPower,
  cameraGoal,
  onCameraGoalDone,
  hotspots,
  badgeRefs,
}: SceneCanvasProps) {
  const glConfig = useMemo(
    () => ({
      antialias: !isLowPower,
      powerPreference: isLowPower ? ('low-power' as const) : ('high-performance' as const),
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: ambiance === 'night' ? 1.05 : ambiance === 'sunset' ? 1.08 : 1.02,
    }),
    [isLowPower, ambiance]
  );

  return (
    <Canvas
      shadows
      dpr={isLowPower ? [1, 1.25] : [1, 1.5]}
      camera={{
        position: config.camera.position,
        fov: config.camera.fov,
        near: 0.25,
        far: 140,
      }}
      gl={glConfig}
      className="h-full w-full touch-none"
    >
      <ResponsiveFovSync baseFov={config.camera.fov} />
      <EnvironmentScene ambiance={ambiance} isLowPower={isLowPower} />
      <Suspense fallback={null}>
        <ProceduralCabin ambiance={ambiance} isLowPower={isLowPower} />
      </Suspense>
      <CameraController
        defaultTarget={config.camera.target}
        cameraGoal={cameraGoal}
        onCameraGoalDone={onCameraGoalDone}
      />
      <HotspotProjector hotspots={hotspots} badgeRefs={badgeRefs} />
    </Canvas>
  );
}
