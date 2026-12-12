import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import * as THREE from "three";

const HARBOUR_AT = { x: -16.8, z: 10.2 } as const;
const TARGET = new THREE.Vector3(0, 0, 0.5);
const PORTRAIT_TARGET = new THREE.Vector3(-3.5, 0, 0.5);
const UP = new THREE.Vector3(0, 1, 0);
const PORTRAIT_RATIO = 0.9;
const INTRO_SECONDS = 2.6;
const INTRO_SWING = 0.9;
const INTRO_PULL = 0.35;
const FOCUS_SECONDS = 0.9;
const FOCUS_OFFSET = new THREE.Vector3(-13, 20, 0);
const SAIL_OUT_SECONDS = 2.6;
const HARBOUR_FACING = 0.55;
const HARBOUR_DISTANCE = 13.5;
const HARBOUR_EYE_HEIGHT = 3.6;
const HARBOUR_LOOK_HEIGHT = 1.9;
const HARBOUR_SHIFT = 3.2;
const HARBOUR_SHIFT_PORTRAIT = -1.1;
const HARBOUR_LOOK_PORTRAIT = -2.6;
const HARBOUR_SWAY = 0.35;
const BOARD_CENTRE: Readonly<Record<CameraFocus, THREE.Vector3>> = {
  mine: new THREE.Vector3(-7.2, 0, 0),
  enemy: new THREE.Vector3(4.8, 0, 0),
};

type CameraFocus = "mine" | "enemy";

interface CameraRigProps {
  readonly reduced: boolean;
  readonly focus?: CameraFocus | null;
  readonly harbour?: boolean;
}

function harbourShot(portrait: boolean): { readonly position: THREE.Vector3; readonly target: THREE.Vector3 } {
  const facing = new THREE.Vector3(Math.sin(HARBOUR_FACING), 0, Math.cos(HARBOUR_FACING));
  const right = new THREE.Vector3().crossVectors(facing, UP).normalize();
  const tavern = new THREE.Vector3(HARBOUR_AT.x, 0, HARBOUR_AT.z);
  const position = tavern.clone().addScaledVector(facing, HARBOUR_DISTANCE).add(new THREE.Vector3(0, HARBOUR_EYE_HEIGHT, 0));
  const target = tavern.clone().add(new THREE.Vector3(0, portrait ? HARBOUR_LOOK_PORTRAIT : HARBOUR_LOOK_HEIGHT, 0)).addScaledVector(right, portrait ? -HARBOUR_SHIFT_PORTRAIT : HARBOUR_SHIFT);
  return { position, target };
}

interface Glide {
  readonly fromPos: THREE.Vector3;
  readonly fromTarget: THREE.Vector3;
  readonly toPos: THREE.Vector3;
  readonly toTarget: THREE.Vector3;
  readonly seconds: number;
  start: number | null;
}

function focusView(focus: CameraFocus): { readonly target: THREE.Vector3; readonly position: THREE.Vector3 } {
  const target = BOARD_CENTRE[focus].clone();
  return { target, position: target.clone().add(FOCUS_OFFSET) };
}

function targetFor(portrait: boolean): THREE.Vector3 {
  return portrait ? PORTRAIT_TARGET : TARGET;
}

function homeFor(portrait: boolean): THREE.Vector3 {
  return portrait ? new THREE.Vector3(-23.5, 24, 0.5) : new THREE.Vector3(0, 17, 19);
}

export function CameraRig({ reduced, focus = null, harbour = false }: CameraRigProps) {
  const portrait = useThree((s) => s.size.height > 0 && s.size.width / s.size.height < PORTRAIT_RATIO);
  return <FramedRig key={portrait ? "portrait" : "landscape"} reduced={reduced} focus={portrait ? focus : null} harbour={harbour} />;
}

function FramedRig({ reduced, focus = null, harbour = false }: CameraRigProps) {
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const home = useRef<THREE.Vector3 | null>(null);
  const started = useRef<number | null>(null);
  const done = useRef(reduced);
  const offset = useRef(new THREE.Vector3());
  const [target] = useState(() => targetFor(height > 0 && width / height < PORTRAIT_RATIO));
  const controls = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const glide = useRef<Glide | null>(null);

  const lastFocus = useRef<CameraFocus | null>(null);

  useEffect(() => {
    if (!home.current || focus === lastFocus.current) return;
    lastFocus.current = focus;
    const goal = focus ? focusView(focus) : { target, position: home.current.clone() };
    const orbit = controls.current;
    glide.current = {
      fromPos: camera.position.clone(),
      fromTarget: orbit ? orbit.target.clone() : target.clone(),
      toPos: goal.position,
      toTarget: goal.target,
      seconds: FOCUS_SECONDS,
      start: null,
    };
    done.current = true;
  }, [focus, camera, target]);

  const portraitView = height > 0 && width / height < PORTRAIT_RATIO;
  const docked = useRef(harbour);
  useEffect(() => {
    if (docked.current === harbour) return;
    docked.current = harbour;
    if (harbour || !home.current) return;
    const orbit = controls.current;
    glide.current = {
      fromPos: camera.position.clone(),
      fromTarget: orbit ? orbit.target.clone() : target.clone(),
      toPos: home.current.clone(),
      toTarget: target.clone(),
      seconds: SAIL_OUT_SECONDS,
      start: null,
    };
    done.current = true;
  }, [harbour, camera, target]);

  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || height === 0) return;
    const portrait = width / height < PORTRAIT_RATIO;
    camera.fov = portrait ? 58 : 42;
    camera.updateProjectionMatrix();
    if (!home.current) {
      home.current = homeFor(portrait);
      camera.position.copy(home.current);
      camera.lookAt(target);
    }
  }, [camera, width, height, target]);

  useFrame(({ clock }) => {
    const g = glide.current;
    const orbit = controls.current;
    if (docked.current && orbit) {
      const shot = harbourShot(portraitView);
      const t = clock.elapsedTime;
      camera.position.copy(shot.position).add(new THREE.Vector3(Math.sin(t * 0.13) * HARBOUR_SWAY, Math.sin(t * 0.4) * 0.08, Math.cos(t * 0.11) * HARBOUR_SWAY * 0.5));
      orbit.target.copy(shot.target);
      orbit.update();
      done.current = true;
      return;
    }
    if (g && orbit) {
      if (g.start === null) g.start = clock.elapsedTime;
      const p = reduced ? 1 : Math.min(1, (clock.elapsedTime - g.start) / g.seconds);
      const k = g.seconds > FOCUS_SECONDS ? (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2) : 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(g.fromPos, g.toPos, k);
      orbit.target.lerpVectors(g.fromTarget, g.toTarget, k);
      orbit.update();
      if (p >= 1) glide.current = null;
      return;
    }
    if (done.current || !home.current) return;
    if (started.current === null) started.current = clock.elapsedTime;
    const p = Math.min(1, (clock.elapsedTime - started.current) / INTRO_SECONDS);
    const k = 1 - Math.pow(1 - p, 3);
    offset.current.copy(home.current).sub(target).applyAxisAngle(UP, (1 - k) * INTRO_SWING).multiplyScalar(1 + (1 - k) * INTRO_PULL);
    camera.position.copy(target).add(offset.current);
    if (p >= 1) done.current = true;
  });

  return <OrbitControls ref={controls} makeDefault enableDamping enabled={!harbour} target={target} minDistance={harbour ? 2 : 10} maxDistance={48} maxPolarAngle={harbour ? 1.55 : 1.32} />;
}
