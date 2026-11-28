import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, MathUtils, SRGBColorSpace, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { keyPath, keys, typoRadius } from './scoring';

const columnPitch = 0.81;
const rowPitch = 1.11;
const keyPositions = keys.map(({ letter, x, y }) => ({ letter, x: x * columnPitch, y: y * rowPitch }));
const positions = Object.fromEntries(keyPositions.map((key) => [key.letter, key]));
const colors = {
  resting: '#595378',
  near: '#8a71f1',
  source: '#ffa58b',
  target: '#cbbdff',
  match: '#86e6b4',
  path: '#f9d9ce',
};
const capGeometry = new RoundedBoxGeometry(0.72, 1.03, 1, 3, 0.10);
const deckGeometry = new RoundedBoxGeometry(8.40, 3.62, 0.16, 3, 0.07);
const capBase = 0.04;

const baseHeight = 0.20;
const pulseDuration = 0.40;

function waveFor(letter, focus) {
  if (!focus) return { strength: 0, delay: 0 };
  const steps = keyPath(focus.letter, letter).length - 1;
  if (steps > typoRadius) return { strength: 0, delay: 0 };
  return {
    strength: Math.exp(-0.32 * steps * (steps + 1)),
    delay: steps * 0.032,
  };
}

function appearance(letter, focus) {
  const { strength } = waveFor(letter, focus);
  const change = focus?.change;
  if (focus?.matched && letter === focus.letter) return { color: colors.match, bright: true };
  if (change?.from === letter) return { color: colors.source, bright: true };
  if (change?.to === letter) return { color: colors.target, bright: true };
  if (focus?.letter === letter) return { color: colors.source, bright: true };
  const near = strength > 0.4 || (change?.cost != null && change.path.includes(letter));
  return { color: near ? colors.near : colors.resting, bright: false, near };
}

function useKeyMotion(focus, relief, reducedMotion) {
  const motion = useRef(null);
  const invalidate = useThree((state) => state.invalidate);
  const resting = useMemo(() => Object.fromEntries(
    keys.map(({ letter }) => [letter, { height: baseHeight, scale: 1 }]),
  ), []);

  useLayoutEffect(() => {
    const previous = motion.current?.keys ?? resting;
    motion.current = {
      start: null,
      keys: Object.fromEntries(keys.map(({ letter }) => {
        const { strength, delay } = waveFor(letter, focus);
        const { height, scale } = previous[letter];
        return [letter, {
          height, scale, initialHeight: height, initialScale: scale,
          targetHeight: baseHeight + (relief ? strength * 0.99 : 0),
          strength, delay,
        }];
      })),
    };
    invalidate();
  }, [focus, relief, reducedMotion, resting, invalidate]);

  useFrame(({ clock }) => {
    const animation = motion.current;
    animation.start ??= clock.elapsedTime;
    const elapsed = clock.elapsedTime - animation.start;
    let active = false;
    for (const key of Object.values(animation.keys)) {
      const progress = reducedMotion ? 1 : MathUtils.clamp((elapsed - key.delay) / pulseDuration, 0, 1);
      const ease = 1 - (1 - progress) ** 3;
      const pulse = progress < 1 ? Math.sin(Math.PI * progress) ** 2 * key.strength : 0;
      key.height = MathUtils.lerp(key.initialHeight, key.targetHeight, ease) + (relief ? 0.20 * pulse : 0);
      key.scale = MathUtils.lerp(key.initialScale, 1, ease) + 0.08 * pulse;
      active ||= progress < 1;
    }
    if (active) invalidate();
  }, -1);

  return motion;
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

function Keycap({ letter, x, y, focus, motion, onSelect }) {
  const cap = useRef();
  const label = useRef();
  const texture = useMemo(() => keyLabel(letter), [letter]);
  const { color, bright, near } = appearance(letter, focus);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(() => {
    const { height, scale } = motion.current.keys[letter];
    cap.current.scale.set(scale, scale, height);
    cap.current.position.z = capBase + height / 2;
    label.current.scale.set(scale, scale, 1);
    label.current.position.z = capBase + height + 0.006;
  });

  return (
    <group position={[x, y, 0]} onClick={onSelect ? (event) => {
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
          opacity={bright || near ? 1 : 0.79}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function Path({ path, motion }) {
  const segments = useRef([]);
  const start = useMemo(() => new Vector3(), []);
  const end = useMemo(() => new Vector3(), []);
  const vector = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);

  function placePoint(point, letter) {
    const { x, y } = positions[letter];
    const { height } = motion.current.keys[letter];
    point.set(x, y - 0.32, capBase + height + 0.065);
  }

  useFrame(() => {
    placePoint(start, path[0]);
    for (let index = 1; index < path.length; index++) {
      placePoint(end, path[index]);
      const mesh = segments.current[index - 1];
      vector.subVectors(end, start);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.scale.y = vector.length();
      mesh.quaternion.setFromUnitVectors(up, vector.normalize());
      start.copy(end);
    }
  });

  return path.slice(1).map((letter, index) => (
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
    camera.zoom = Math.min(size.width / 9.55, size.height / 4.8);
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

function FlatKeyboard({ focus, reducedMotion, onSelectKey, selectable, onFlatFallback }) {
  const deck = useRef(null);
  useEffect(() => {
    onFlatFallback(true);
  }, [onFlatFallback]);

  useLayoutEffect(() => {
    if (!focus || reducedMotion) return;
    const pulses = Array.from(deck.current.children, (element) => {
      const { strength, delay } = waveFor(element.dataset.letter, focus);
      return element.animate([
        { scale: 1 },
        { scale: 1 + 0.13 * strength, offset: 0.5 },
        { scale: 1 },
      ], { duration: pulseDuration * 1000, delay: delay * 1000, easing: 'ease-in-out' });
    });
    return () => pulses.forEach((pulse) => pulse.cancel());
  }, [focus, reducedMotion]);

  return (
    <div className="flat-keyboard" ref={deck} aria-hidden="true">
      {keys.map(({ letter, x, y }) => {
        const { color, bright } = appearance(letter, focus);
        const selectsChange = selectable.has(letter);
        return (
          <span
            key={letter}
            data-letter={letter}
            className={selectsChange ? 'can-select' : ''}
            onClick={selectsChange ? () => onSelectKey(letter) : undefined}
            style={{
              left: `${(x + 5) * 10}%`,
              top: `${(1.5 - y) * 100 / 3}%`,
              background: color,
              color: bright ? '#211832' : '#fff',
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

function KeyboardScene({ focus, relief, reducedMotion, onSelectKey, selectable }) {
  const motion = useKeyMotion(focus, relief, reducedMotion);
  const change = focus?.change;
  const path = change?.cost != null ? change.path : null;

  return (
    <>
      <Camera relief={relief} reducedMotion={reducedMotion} />
      <ambientLight intensity={1.48} />
      <directionalLight position={[-4, 5, 8]} intensity={2.25} />
      <mesh position={[0, 0, -0.07]} geometry={deckGeometry} dispose={null}>
        <meshStandardMaterial color="#29233e" roughness={0.9} />
      </mesh>
      {keyPositions.map((key) => (
        <Keycap
          key={key.letter}
          {...key}
          focus={focus}
          motion={motion}
          onSelect={selectable.has(key.letter) ? onSelectKey : undefined}
        />
      ))}
      {path && <Path key={path.join('')} path={path} motion={motion} />}
    </>
  );
}

export default function Keyboard({ onFlatFallback, ...props }) {
  const fallback = <FlatKeyboard {...props} onFlatFallback={onFlatFallback} />;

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
          <KeyboardScene {...props} />
        </Canvas>
      </KeyboardBoundary>
    </div>
  );
}
