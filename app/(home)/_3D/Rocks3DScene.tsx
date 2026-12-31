'use client';

import { Canvas } from '@react-three/fiber';
import { Leva, useControls } from 'leva';
import { Grid, PerspectiveCamera } from '@react-three/drei';
import { PCFSoftShadowMap } from 'three';
import { RocksAnimation } from './RocksAnimation';
import { RocksLighting } from './RocksLighting';
import { RocksStackObject } from './RocksStackObject';
import { TurnTableMouseControlled } from './TurnTableMouseControlled';
import {
  CameraAnimation,
  initialDesktopCameraTransform,
} from './CameraAnimation';
import { cn } from '@/cn';
import { animationIds } from '@/constants';

// Set to true to debug and edit the scene
const showSceneControls = false;

export function Rocks3DScene({ className }: { className?: string }) {
  const {
    position: debugCameraPosition,
    rotation: debugCameraRotation,
    fov: debugCameraFov,
    show: showDebugCamera,
  } = useControls('Debug Camera', {
    show: false,
    position: initialDesktopCameraTransform.position.toArray(),
    rotation: initialDesktopCameraTransform.rotation.toArray().slice(0, 3) as [
      number,
      number,
      number,
    ],
    fov: { value: 60, min: 10, max: 100, step: 1 },
  });
  const { show: showGrid } = useControls('Grid', { show: false });

  return (
    <div
      id={animationIds.home3DContainer}
      className={cn('fixed top-0 h-screen w-screen', className)}
    >
      <Canvas shadows={{ type: PCFSoftShadowMap }} camera={{ fov: 60 }}>
        <TurnTableMouseControlled speedX={1.25} speedY={0.05}>
          <RocksStackObject />
          <RocksLighting />
          {showGrid && (
            <Grid
              sectionColor={'grey'}
              sectionThickness={1.25}
              args={[10, 10]}
            />
          )}
        </TurnTableMouseControlled>
        {/* When debugging the camera, turn off animations */}
        {showDebugCamera || (
          <>
            <RocksAnimation />
            <CameraAnimation />
          </>
        )}
        {showDebugCamera && (
          <PerspectiveCamera
            makeDefault
            position={debugCameraPosition}
            rotation={debugCameraRotation}
            fov={debugCameraFov}
          />
        )}
      </Canvas>
      {showSceneControls || <Leva hidden />}
    </div>
  );
}
