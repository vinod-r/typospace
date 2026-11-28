import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, MathUtils, SRGBColorSpace, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { keyPath, keys, weightedCost } from './scoring';

const positions = Object.fromEntries(keys.map((key) => [key.letter, key]));
const colors = {
  resting: '#595378',
  near: '#8a71f1',
  source: '#ffa58b',
  target: '#cbbdff',
  path: '#f9d9ce',
};
const capGeometry = new RoundedBoxGeometry(0.88, 0.81, 1, 3, 0.12);
const deckGeometry = new RoundedBoxGeometry(10.36, 3.35, 0.16, 3, 0.07);
const capBase = 0.04;

function appearance(letter, change) {
  if (!change) return { color: colors.resting, strength: 0 };
  const strength = Math.exp(-0.64 * weightedCost(keyPath(change.from, letter).length - 1));
  let color = strength > 0.4 ? colors.near : colors.resting;
  if (letter === change.from) color = colors.source;
  else if (letter === change.to) color = colors.target;
  else if (change.path.includes(letter)) color = colors.near;
  return { color, strength };
}

function heightFor(letter, change, relief) {
  return relief ? 0.20 + appearance(letter, change).strength * 0.99 : 0.20;
}

function keyLabel(letter) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d');
  context.font = '600 55px monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillText(letter, 48, 50);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function Keycap({ letter, x, y, change, relief, reducedMotion, onSelect }) {
  const cap = useRef();
  const label = useRef();
  const invalidate = useThree((state) => state.invalidate);
  const texture = useMemo(() => keyLabel(letter), [letter]);
  const targetHeight = heightFor(letter, change, relief);
  const currentHeight = useRef(targetHeight);
  const { color, strength } = appearance(letter, change);
  const bright = letter === change?.from || letter === change?.to;

  useEffect(() => {
    invalidate();
  }, [targetHeight, invalidate]);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame((_, delta) => {
    const difference = Math.abs(currentHeight.current - targetHeight);
    currentHeight.current = reducedMotion || difference < 0.004
      ? targetHeight
      : MathUtils.damp(currentHeight.current, targetHeight, 12, delta);
    const height = currentHeight.current;
    cap.current.scale.z = height;
    cap.current.position.z = capBase + height / 2;
    label.current.position.z = capBase + height + 0.006;
    if (height !== targetHeight) invalidate();
  });

  return (
    <group position={[x, y * 0.97, 0]} onClick={onSelect ? (event) => {
      event.stopPropagation();
      onSelect(letter);
    } : undefined}>
      <mesh ref={cap} geometry={capGeometry} dispose={null}>
        <meshStandardMaterial color={color} roughness={0.58} />
      </mesh>
      <mesh ref={label}>
        <planeGeometry args={[0.54, 0.54]} />
        <meshBasicMaterial
          map={texture}
          color={bright ? '#211832' : '#fffaff'}
          transparent
          opacity={bright || strength > 0.4 ? 1 : 0.79}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function Path({ change, relief, reducedMotion }) {
  const segments = useRef([]);
  const current = useRef([]);
  const vector = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    invalidate();
  }, [change, relief, invalidate]);

  useFrame((_, delta) => {
    const points = change.path.map((letter, index) => {
      const target = heightFor(letter, change, relief) + capBase + 0.065;
      const before = current.current[index] ?? target;
      const height = reducedMotion || Math.abs(before - target) < 0.004
        ? target
        : MathUtils.damp(before, target, 12, delta);
      current.current[index] = height;
      if (height !== target) invalidate();
      const { x, y } = positions[letter];
      return new Vector3(x, y * 0.97 - 0.27, height);
    });

    points.slice(1).forEach((point, index) => {
      const start = points[index];
      const mesh = segments.current[index];
      vector.subVectors(point, start);
      mesh.position.copy(start).lerp(point, 0.5);
      mesh.scale.y = vector.length();
      mesh.quaternion.setFromUnitVectors(up, vector.normalize());
    });
  });

  return change.path.slice(1).map((letter, index) => (
    <mesh key={letter} ref={(element) => { segments.current[index] = element; }}>
      <cylinderGeometry args={[0.019, 0.019, 1, 8]} />
      <meshBasicMaterial color={colors.path} toneMapped={false} />
    </mesh>
  ));
}

function Camera({ relief, reducedMotion }) {
  const { camera, size, invalidate } = useThree();
  const initialized = useRef(false);

  useLayoutEffect(() => {
    camera.zoom = Math.min(size.width / 11.5, size.height / 4.6);
    if (!initialized.current) {
      camera.position.set(0, relief ? -7.5 : 0, 15);
      camera.lookAt(0, 0, 0);
      initialized.current = true;
    }
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, relief, invalidate]);

  useFrame((_, delta) => {
    const target = relief ? -7.5 : 0;
    if (Math.abs(camera.position.y - target) < 0.005) return;
    camera.position.y = reducedMotion
      ? target
      : MathUtils.damp(camera.position.y, target, 9, delta);
    camera.lookAt(0, 0, 0);
    invalidate();
  });

  return null;
}

function FlatKeyboard({ change, onSelectKey, selectable, onFlatFallback }) {
  useEffect(() => {
    onFlatFallback(true);
  }, [onFlatFallback]);

  return (
    <div className="flat-keyboard" aria-hidden="true">
      {keys.map(({ letter, x, y }) => {
        const { color } = appearance(letter, change);
        const selectsChange = selectable.has(letter);
        return (
          <span
            key={letter}
            className={selectsChange ? 'can-select' : ''}
            onClick={selectsChange ? () => onSelectKey(letter) : undefined}
            style={{
              left: `${(x + 5) * 10}%`,
              top: `${(1.5 - y) * 100 / 3}%`,
              background: color,
              color: letter === change?.from || letter === change?.to ? '#211832' : '#fff',
            }}
          >{letter}</span>
        );
      })}
    </div>
  );
}

class KeyboardBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function Keyboard({ change, relief, reducedMotion, onSelectKey, selectable, onFlatFallback }) {
  const fallback = <FlatKeyboard change={change} onSelectKey={onSelectKey} selectable={selectable} onFlatFallback={onFlatFallback} />;

  return (
    <div className="keyboard-stage" aria-hidden="true">
      <KeyboardBoundary fallback={fallback}>
        <Canvas
          orthographic
          camera={{ position: [0, -7.5, 15], near: 0.1, far: 50 }}
          frameloop="demand"
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
        >
          <Camera relief={relief} reducedMotion={reducedMotion} />
          <ambientLight intensity={1.48} />
          <directionalLight position={[-4, 5, 8]} intensity={2.25} />
          <mesh position={[0, 0, -0.07]} geometry={deckGeometry} dispose={null}>
            <meshStandardMaterial color="#29233e" roughness={0.9} />
          </mesh>
          {keys.map((key) => (
            <Keycap
              key={key.letter}
              {...key}
              change={change}
              relief={relief}
              reducedMotion={reducedMotion}
              onSelect={selectable.has(key.letter) ? onSelectKey : undefined}
            />
          ))}
          {change && <Path key={change.path.join('')} change={change} relief={relief} reducedMotion={reducedMotion} />}
        </Canvas>
      </KeyboardBoundary>
    </div>
  );
}
