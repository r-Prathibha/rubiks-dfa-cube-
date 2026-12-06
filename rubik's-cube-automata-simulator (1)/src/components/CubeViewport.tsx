import { useEffect, useRef, useState } from 'react';
import {
  RubikScene,
  type QueuedMove,
  type RubikSceneCallbacks,
} from '../cube/RubikScene';

interface CubeViewportProps {
  sceneRef: React.MutableRefObject<RubikScene | null>;
  onMoveStart: (item: QueuedMove) => void;
  onMoveComplete: (item: QueuedMove) => void;
  onQueueEmpty: () => void;
}

export function CubeViewport({
  sceneRef,
  onMoveStart,
  onMoveComplete,
  onQueueEmpty,
}: CubeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef<RubikSceneCallbacks>({});
  callbacksRef.current = {
    onMoveStart,
    onMoveComplete,
    onQueueEmpty,
    onContextLost: (lost) => setContextLost(lost),
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const instance = new RubikScene(container, {
      onMoveStart: (item) => callbacksRef.current.onMoveStart?.(item),
      onMoveComplete: (item) => callbacksRef.current.onMoveComplete?.(item),
      onQueueEmpty: () => callbacksRef.current.onQueueEmpty?.(),
      onContextLost: (lost) => callbacksRef.current.onContextLost?.(lost),
    });

    sceneRef.current = instance;

    return () => {
      sceneRef.current = null;
      instance.dispose();
    };
  }, [sceneRef]);

  return (
    <div className="relative w-full h-full min-h-[420px] select-none overflow-hidden rounded-xl bg-[#0B0F17]">
      {/* Isolated empty WebGL mount container */}
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D 3x3 Rubik's Cube viewport. Drag to rotate camera, scroll to zoom."
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B0F17]/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <p className="font-display text-base font-semibold text-slate-100">
              3D Graphics Context Paused
            </p>
            <p className="text-sm text-slate-400">
              WebGL context was interrupted by the browser and will resume automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
