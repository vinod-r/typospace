import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, CylinderGeometry, MathUtils, SRGBColorSpace, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { columnPitch, keyLength, keys, keyTap, keyWidth, rowPitch } from './scoring';

const keyPositions = keys.map(({ letter, x, y }) => ({ letter, x: x * columnPitch, y: y * rowPitch }));
const positions = Object.fromEntries(keyPositions.map((key) => [key.letter, key]));
const colors = {
  resting: '#dce5de',
  near: '#91b2af',
  source: '#f6ad68',
  target: '#c2e3ed',
  match: '#9bddad',
  path: '#287e93',
  pathEnds: '#176079',
};
const capGeometry = new RoundedBoxGeometry(keyWidth, keyLength, 1, 3, 0.10);

const restingColor = new Color(colors.resting);
const nearbyColor = new Color(colors.near);
const baseHeight = 0.01;
const pulseDuration = 0.40;

function waveFor(letter, focus) {
  if (!focus) return { strength: 0, delay: 0 };
  const tap = keyTap(focus.letter, letter);
  if (tap.likelihood === null) return { strength: 0, delay: 0 };
  return { strength: tap.likelihood, delay: tap.distance * 0.032 };
}

function appearance(letter, focus) {
  const { strength } = waveFor(letter, focus);
  const change = focus?.change;
  if (focus?.matched && letter === focus.letter) return colors.match;
  if (change?.from === letter) return colors.source;
  if (change?.to === letter) return colors.target;
  if (focus?.letter === letter) return colors.source;
  return restingColor.clone().lerp(nearbyColor, strength).getStyle();
}

function useKeyMotion(focus, reducedMotion) {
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
          targetHeight: baseHeight + strength * 0.99,
          strength, delay,
        }];
      })),
    };
    invalidate();
  }, [focus, reducedMotion, resting, invalidate]);

  useFrame(({ clock }) => {
    const animation = motion.current;
    animation.start ??= clock.elapsedTime;
    const elapsed = clock.elapsedTime - animation.start;
    let active = false;
    for (const key of Object.values(animation.keys)) {
      const progress = reducedMotion ? 1 : MathUtils.clamp((elapsed - key.delay) / pulseDuration, 0, 1);
      const ease = 1 - (1 - progress) ** 3;
      const pulse = progress < 1 ? Math.sin(Math.PI * progress) ** 2 * key.strength : 0;
      key.height = MathUtils.lerp(key.initialHeight, key.targetHeight, ease) + 0.20 * pulse;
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

function keyShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 14, 64, 64, 64);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

function Keycap({ letter, x, y, focus, motion, onSelect, shadeCap, shadowTexture }) {
  const cap = useRef();
  const label = useRef();
  const shadow = useRef();
  const texture = useMemo(() => keyLabel(letter), [letter]);
  const color = appearance(letter, focus);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(() => {
    const { height, scale } = motion.current.keys[letter];
    cap.current.scale.set(scale, scale, height);
    cap.current.position.z = height / 2;
    label.current.scale.set(scale, scale, 1);
    label.current.position.z = height + 0.006;

    const rise = height - baseHeight;
    shadow.current.visible = rise > 0.01;
    shadow.current.position.set(rise * 0.19, -rise * 0.29, -0.005);
    shadow.current.scale.setScalar(1 + rise * 0.18);
    shadow.current.material.opacity = Math.min(0.32, rise * 0.32);
  });

  return (
    <group position={[x, y, 0]} onClick={onSelect ? (event) => {
      event.stopPropagation();
      onSelect(letter);
    } : undefined}>
      <mesh ref={shadow} raycast={() => null}>
        <planeGeometry args={[keyWidth * 1.65, keyLength * 1.55]} />
        <meshBasicMaterial map={shadowTexture} color="#253b32" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={cap} geometry={capGeometry} dispose={null}>
        <meshBasicMaterial color={color} toneMapped={false} onBeforeCompile={shadeCap} />
      </mesh>
      <mesh ref={label}>
        <planeGeometry args={[0.54, 0.54]} />
        <meshBasicMaterial
          map={texture}
          color="#233a35"
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

const pathRadius = 0.022;
const pathInset = 0.08;
const endpointLift = 0.14;
const keyHalfSize = { x: keyWidth / 2, y: keyLength / 2 };

function overlapAlongPath(start, delta, key, scale) {
  let enter = 0;
  let exit = 1;
  for (const axis of ['x', 'y']) {
    const extent = keyHalfSize[axis] * scale + pathRadius;
    const offset = key[axis] - start[axis];
    const direction = delta[axis];
    if (direction === 0) {
      if (Math.abs(offset) > extent) return null;
      continue;
    }
    const center = offset / direction;
    const halfSpan = extent / Math.abs(direction);
    enter = Math.max(enter, center - halfSpan);
    exit = Math.min(exit, center + halfSpan);
    if (enter > exit) return null;
  }
  return [enter, exit];
}

function arcAt(t) {
  return 4 * t * (1 - t);
}

function KeyConnection({ from, to, motion }) {
  const connection = useRef();
  const fromOrb = useRef();
  const toOrb = useRef();
  const start = useMemo(() => new Vector3(), []);
  const end = useMemo(() => new Vector3(), []);
  const delta = useMemo(() => new Vector3(), []);
  const geometry = useMemo(() => new CylinderGeometry(pathRadius, pathRadius, 1, 10, 24), []);
  const rest = useMemo(() => geometry.getAttribute('position').clone(), [geometry]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const keys = motion.current.keys;
    const source = positions[from];
    const candidate = positions[to];
    const targetScale = keys[to].scale;
    const insetX = keyHalfSize.x * targetScale - pathInset;
    const insetY = keyHalfSize.y * targetScale - pathInset;
    start.set(source.x, source.y, keys[from].height + endpointLift);
    end.set(
      MathUtils.clamp(source.x, candidate.x - insetX, candidate.x + insetX),
      MathUtils.clamp(source.y, candidate.y - insetY, candidate.y + insetY),
      keys[to].height + endpointLift,
    );
    delta.subVectors(end, start);

    let lift = 0.12;
    for (const key of keyPositions) {
      const { height, scale } = keys[key.letter];
      const overlap = overlapAlongPath(start, delta, key, scale);
      if (!overlap) continue;
      // The arch is concave, so checking both ends of the overlap clears the whole key.
      for (const t of overlap) {
        if (t <= 0 || t >= 1) continue;
        const clearance = height + pathRadius + 0.045;
        lift = Math.max(lift, (clearance - MathUtils.lerp(start.z, end.z, t)) / arcAt(t));
      }
    }

    const vertices = geometry.getAttribute('position');
    for (let index = 0; index < vertices.count; index++) {
      const t = rest.getY(index) + 0.5;
      vertices.setZ(index, rest.getZ(index) + MathUtils.lerp(start.z, end.z, t) + lift * arcAt(t));
    }
    vertices.needsUpdate = true;

    const mesh = connection.current;
    mesh.position.set(start.x + delta.x / 2, start.y + delta.y / 2, 0);
    mesh.scale.y = Math.hypot(delta.x, delta.y);
    mesh.rotation.z = Math.atan2(delta.y, delta.x) - Math.PI / 2;
    fromOrb.current.position.copy(start);
    toOrb.current.position.copy(end);
  });

  return (
    <>
      <mesh ref={connection} geometry={geometry} frustumCulled={false}>
        <meshBasicMaterial color={colors.path} toneMapped={false} />
      </mesh>
      <mesh ref={fromOrb}>
        <sphereGeometry args={[0.045, 12, 8]} />
        <meshBasicMaterial color={colors.pathEnds} toneMapped={false} />
      </mesh>
      <mesh ref={toOrb}>
        <sphereGeometry args={[0.045, 12, 8]} />
        <meshBasicMaterial color={colors.pathEnds} toneMapped={false} />
      </mesh>
    </>
  );
}

function Camera() {
  const { camera, size, invalidate } = useThree();

  useLayoutEffect(() => {
    camera.zoom = Math.min(size.width / 9.55, size.height / 4.8);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);

  return null;
}

function FlatKeyboard({ focus, reducedMotion, onSelectKey, selectable }) {
  const deck = useRef(null);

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
        const color = appearance(letter, focus);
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

function KeyboardScene({ focus, reducedMotion, onSelectKey, selectable }) {
  const motion = useKeyMotion(focus, reducedMotion);
  const change = focus?.change;
  const pageColor = useMemo(() => new Color(getComputedStyle(document.documentElement).backgroundColor), []);
  const shadowTexture = useMemo(keyShadow, []);
  useEffect(() => () => shadowTexture.dispose(), [shadowTexture]);

  const shadeCap = useCallback((shader) => {
    shader.uniforms.pageColor = { value: pageColor };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying float faceHeight;
      varying float faceShade;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      faceHeight = position.z + 0.5;
      faceShade = mix(0.86, 1.0, clamp(normal.z, 0.0, 1.0));
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec3 pageColor;
      varying float faceHeight;
      varying float faceShade;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb = mix(pageColor, diffuseColor.rgb * faceShade, smoothstep(0.06, 0.94, faceHeight));
    `);
  }, [pageColor]);

  return (
    <>
      <Camera />
      {keyPositions.map((key) => (
        <Keycap
          key={key.letter}
          {...key}
          focus={focus}
          motion={motion}
          shadeCap={shadeCap}
          shadowTexture={shadowTexture}
          onSelect={selectable.has(key.letter) ? onSelectKey : undefined}
        />
      ))}
      {change && change.likelihood !== null && <KeyConnection from={change.from} to={change.to} motion={motion} />}
    </>
  );
}

export default function Keyboard(props) {
  const fallback = <FlatKeyboard {...props} />;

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
