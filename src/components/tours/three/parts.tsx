"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import type { AvailabilityStatus } from "@/lib/types";
import { statusDotColor, statusLabel } from "@/lib/format";

export type Vec3 = [number, number, number];

export const STATUS_HEX: Record<AvailabilityStatus, string> = {
  available: "#10b981",
  reserved: "#fbbf24",
  sold: "#f43f5e",
};

export interface CameraView {
  position: Vec3;
  target: Vec3;
}

/** Moves smoothly to a view, stepping further back on narrow (phone) screens. */
function CameraRig({ view, maxDistance }: { view: CameraView; maxDistance: number }) {
  const controls = useRef<CameraControls>(null);
  const started = useRef(false);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const pullBack = Math.min(2.6, Math.max(1, 1.45 / aspect));

  useEffect(() => {
    const [px, py, pz] = view.position;
    const [tx, ty, tz] = view.target;
    void controls.current?.setLookAt(
      tx + (px - tx) * pullBack,
      ty + (py - ty) * pullBack,
      tz + (pz - tz) * pullBack,
      tx,
      ty,
      tz,
      started.current
    );
    started.current = true;
  }, [view, pullBack]);

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={4}
      maxDistance={maxDistance * pullBack}
      maxPolarAngle={1.5}
      smoothTime={0.45}
    />
  );
}

export function SceneCanvas({
  view,
  maxDistance,
  shadowSize,
  labels,
  children,
}: {
  view: CameraView;
  maxDistance: number;
  shadowSize: number;
  labels: SceneLabel[];
  children: React.ReactNode;
}) {
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  return (
    <>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 40, near: 0.5, far: 600, position: view.position }}
        style={{ position: "absolute", inset: 0, touchAction: "none" }}
      >
        <color attach="background" args={["#040812"]} />
        <hemisphereLight args={["#dbeafe", "#3b3426", 1.5]} />
        <directionalLight
          castShadow
          position={[shadowSize * 0.7, shadowSize * 1.2, shadowSize * 0.8]}
          intensity={2.4}
          color="#ffe7c2"
          shadow-mapSize={[2048, 2048]}
          shadow-normalBias={0.05}
          shadow-camera-left={-shadowSize}
          shadow-camera-right={shadowSize}
          shadow-camera-top={shadowSize}
          shadow-camera-bottom={-shadowSize}
          shadow-camera-far={shadowSize * 4}
        />
        {children}
        <LabelProjector labels={labels} nodes={nodes} />
        <CameraRig view={view} maxDistance={maxDistance} />
      </Canvas>
      <LabelLayer labels={labels} nodes={nodes} />
    </>
  );
}

export function Block({
  at,
  size,
  color,
  opacity = 1,
  glow = 0,
}: {
  at: Vec3;
  size: Vec3;
  color: string;
  opacity?: number;
  glow?: number;
}) {
  const clear = opacity < 1;
  return (
    <mesh position={at} castShadow={!clear} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={clear ? 0.15 : 0.8}
        transparent={clear}
        opacity={opacity}
        depthWrite={!clear}
        emissive={color}
        emissiveIntensity={glow}
      />
    </mesh>
  );
}

/** Click handler that ignores the end of a rotate or pan drag. */
export function onTap(action: () => void) {
  return (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta <= 6) action();
  };
}

export interface SceneLabel {
  id: string;
  at: Vec3;
  text: string;
  status: AvailabilityStatus;
  active?: boolean;
  onClick: () => void;
  onHover?: (hovering: boolean) => void;
}

type LabelNodes = React.RefObject<Map<string, HTMLButtonElement>>;

/** Keeps the HTML labels on top of their 3D positions. */
function LabelProjector({ labels, nodes }: { labels: SceneLabel[]; nodes: LabelNodes }) {
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const label of labels) {
      const node = nodes.current.get(label.id);
      if (!node) continue;
      point.set(...label.at).project(camera);
      const x = (point.x * 0.5 + 0.5) * size.width;
      const y = (0.5 - point.y * 0.5) * size.height;
      node.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      node.style.visibility = point.z < 1 ? "visible" : "hidden";
    }
  });
  return null;
}

function LabelLayer({ labels, nodes }: { labels: SceneLabel[]; nodes: LabelNodes }) {
  return (
    <div className="absolute inset-0 z-10 overflow-hidden pointer-events-none">
      {labels.map((label) => (
        <button
          key={label.id}
          ref={(node) => {
            if (node) nodes.current.set(label.id, node);
            else nodes.current.delete(label.id);
          }}
          type="button"
          onClick={label.onClick}
          onMouseEnter={() => label.onHover?.(true)}
          onMouseLeave={() => label.onHover?.(false)}
          aria-label={`${label.text}, ${statusLabel(label.status)}`}
          style={{ visibility: "hidden" }}
          className={`absolute top-0 left-0 pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-lg backdrop-blur-md border text-[11px] font-extrabold shadow-md transition-colors ${
            label.active
              ? "bg-[#C8923A] border-[#F5D38E] text-slate-950"
              : "bg-slate-950/85 border-white/15 text-white hover:border-[#C8923A]"
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${statusDotColor(label.status)}`} />
          {label.text}
        </button>
      ))}
    </div>
  );
}

/** Fades the ground into the background without ever hiding what the camera looks at. */
export function HorizonFog() {
  const fog = useRef<THREE.Fog>(null);
  useFrame(({ camera }) => {
    if (!fog.current) return;
    const distance = camera.position.length();
    fog.current.near = distance * 1.3;
    fog.current.far = distance * 2.6;
  });
  return <fog ref={fog} attach="fog" args={["#040812", 60, 120]} />;
}

export function SceneHint({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-center text-[11px] text-slate-300 bg-slate-950/80 backdrop-blur-md px-3 py-1 rounded-lg">
      {children}
    </p>
  );
}

export function Trees({ spots }: { spots: Array<{ x: number; z: number; scale: number }> }) {
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const greens = useMemo(() => ["#3f7d46", "#4d8f4f", "#356b3d"].map((c) => new THREE.Color(c)), []);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    spots.forEach((s, i) => {
      o.scale.setScalar(s.scale);
      o.position.set(s.x, 0.5 * s.scale, s.z);
      o.updateMatrix();
      trunks.current?.setMatrixAt(i, o.matrix);
      o.position.y = 1.7 * s.scale;
      o.updateMatrix();
      crowns.current?.setMatrixAt(i, o.matrix);
      crowns.current?.setColorAt(i, greens[i % greens.length]);
    });
    for (const mesh of [trunks.current, crowns.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [spots, greens]);

  if (spots.length === 0) return null;
  return (
    <group key={spots.length}>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 1, 6]} />
        <meshStandardMaterial color="#6b4f35" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, spots.length]} castShadow>
        <icosahedronGeometry args={[0.95, 1]} />
        <meshStandardMaterial flatShading roughness={0.9} />
      </instancedMesh>
    </group>
  );
}

export function StatusLegend() {
  return (
    <div className="flex items-center gap-4 text-[11px] font-bold bg-slate-950/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/15">
      {(["available", "reserved", "sold"] as const).map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className={`w-2.5 h-2.5 rounded-full ${statusDotColor(s)}`} />
          {statusLabel(s)}
        </span>
      ))}
    </div>
  );
}
