// React-Hülle für die lazy geladenen 3D-Szenen. Fällt bei fehlendem WebGL, Profil „Standbild“/„Sparsam“ oder Ladefehlern auf 2D zurück.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SceneKind } from './three/scenes.js';

export interface Scene3DProps {
  kind: SceneKind;
  quality: 'cinema' | 'low' | 'static';
  chest?: string; color?: string; keys?: string[];
  settled?: boolean;
  fallback: ReactNode;
  className?: string;
}

export function Scene3D({ kind, quality, chest, color, keys, settled, fallback, className }: Scene3DProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const keyList = keys?.join(',') ?? '';
  useEffect(() => {
    if (quality !== 'cinema') return;
    let disposed = false;
    let handle: { dispose(): void } | undefined;
    setStatus('loading');
    import('./three/scenes.js')
      .then(module => {
        if (!module.webglAvailable()) throw new Error('WebGL nicht verfügbar');
        return module.mountScene(canvas.current!, { kind, chest, color, keys: keyList ? keyList.split(',') : [], settled, quality: 'cinema' });
      })
      .then(value => { if (disposed) value.dispose(); else { handle = value; setStatus('ready'); } })
      .catch(() => { if (!disposed) setStatus('failed'); });
    return () => { disposed = true; handle?.dispose(); };
  }, [kind, chest, color, keyList, settled, quality]);
  if (quality !== 'cinema' || status === 'failed') return <>{fallback}</>;
  return <div className={`scene3d ${status === 'ready' ? 'is-ready' : ''} ${className ?? ''}`}>
    <canvas ref={canvas} aria-hidden="true" />
    {status === 'loading' && <div className="scene3d__fallback">{fallback}</div>}
  </div>;
}

export function preload3D(names: string[]) {
  void import('./three/scenes.js').then(module => module.preload(names)).catch(() => undefined);
}
