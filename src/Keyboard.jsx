import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, MathUtils, Ray, SRGBColorSpace, Vector3 } from 'three';
import { columnPitch, keyLength, keys, keyTap, keyWidth, rowPitch } from './scoring';

const keyPositions = keys.map(({ letter, x, y }) => ({ letter, x: x * columnPitch, y: y * rowPitch }));
const positions = Object.fromEntries(keyPositions.map((key) => [key.letter, key]));
const keyboardCenterY = -0.54;
const utilityKeys = [
  { id: 'shift', label: '⇧', x: -3.56, y: -rowPitch, width: 0.96, height: keyLength },
  { id: 'delete', label: '⌫', x: 3.49, y: -rowPitch, width: 1.12, height: keyLength },
  { id: 'numbers', label: '123', x: -3.41, y: -2 * rowPitch, width: 1.3, height: 0.87 },
  { id: 'space', label: 'space', x: -0.375, y: -2 * rowPitch, width: 4.55, height: 0.87 },
  { id: 'return', label: 'return', x: 3.035, y: -2 * rowPitch, width: 2.05, height: 0.87 },
  { id: 'globe', x: -3.57, y: -3.01, width: 0.42, height: 0.42 },
  { id: 'mic', x: 3.57, y: -3.01, width: 0.42, height: 0.42 },
];
const colors = {
  source: '#f6ad68',
  target: '#c2e3ed',
  match: '#9bddad',
  path: '#287e93',
  pathEnds: '#176079',
};
const bodyHalfSize = { x: keyWidth / 2 - 0.035, y: keyLength / 2 - 0.04 };
const footHalfSize = { x: columnPitch / 2 + 0.095, y: rowPitch / 2 + 0.105 };
const topHalfSize = { x: bodyHalfSize.x - 0.03, y: bodyHalfSize.y - 0.027 };
const baseHeight = 0.01;
const pulseDuration = 0.40;

function buildCapGeometry() {
  // The lowest rings spread horizontally as their height approaches the page.
  const profile = [
    [0, 1], [0.001, 0.79], [0.007, 0.61], [0.021, 0.49], [0.048, 0.40],
    [0.093, 0.33], [0.18, 0.26], [0.32, 0.18], [0.51, 0.10], [0.72, 0.03], [0.85, 0],
    [0.94, -0.24], [0.985, -0.60], [1, -1],
  ];
  const vertices = [];
  const indices = [];
  const cornerSegments = 6;
  const ringSize = 4 * (cornerSegments + 1);

  for (const [height, spread] of profile) {
    const edge = spread < 0 ? topHalfSize : footHalfSize;
    const x = MathUtils.lerp(bodyHalfSize.x, edge.x, Math.abs(spread));
    const y = MathUtils.lerp(bodyHalfSize.y, edge.y, Math.abs(spread));
    const radius = 0.088 + 0.048 * spread;
    const corners = [[x - radius, y - radius], [-x + radius, y - radius],
      [-x + radius, -y + radius], [x - radius, -y + radius]];
    corners.forEach(([cx, cy], corner) => {
      for (let step = 0; step <= cornerSegments; step++) {
        const angle = (corner + step / cornerSegments) * Math.PI / 2;
        vertices.push(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, height - 0.5);
      }
    });
  }

  for (let ring = 0; ring < profile.length - 1; ring++) {
    const first = ring * ringSize;
    for (let index = 0; index < ringSize; index++) {
      const a = first + index;
      const b = first + (index + 1) % ringSize;
      indices.push(a, b, a + ringSize, b, b + ringSize, a + ringSize);
    }
  }

  const center = vertices.length / 3;
  const top = center - ringSize;
  vertices.push(0, 0, 0.5);
  for (let index = 0; index < ringSize; index++) {
    indices.push(center, top + index, top + (index + 1) % ringSize);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const capGeometry = buildCapGeometry();

function waveFor(letter, focus) {
  if (!focus) return { strength: 0, delay: 0 };
  const tap = keyTap(focus.letter, letter);
  if (tap.likelihood === null) return { strength: 0, delay: 0 };
  return { strength: tap.likelihood, delay: tap.distance * 0.032 };
}

function appearance(letter, focus) {
  const change = focus?.change;
  if (focus?.matched && letter === focus.letter) return colors.match;
  if (change?.from === letter) return colors.source;
  if (change?.to === letter) return colors.target;
  if (focus?.letter === letter) return colors.source;
  return null;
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
      key.scale = MathUtils.lerp(key.initialScale, 1, ease) + 0.045 * pulse;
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

function drawUtilityKey({ id, label, width, height }) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 120);
  canvas.height = Math.round(height * 120);
  const context = canvas.getContext('2d');
  const { width: w, height: h } = canvas;

  if (label) {
    context.fillStyle = '#e2e8e2';
    context.strokeStyle = '#ccd8ce';
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(2, 2, w - 4, h - 4, 9);
    context.fill();
    context.stroke();
    context.font = id === 'shift' || id === 'delete' ? '38px sans-serif' : '500 28px monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#73877c';
    context.fillText(label, w / 2, h / 2);
  } else {
    context.translate(w / 2, h / 2);
    context.strokeStyle = '#819289';
    context.lineWidth = 2.7;
    context.lineCap = 'round';
    context.beginPath();
    if (id === 'globe') {
      context.arc(0, 0, 15, 0, Math.PI * 2);
      context.moveTo(0, -15);
      context.ellipse(0, 0, 6.5, 15, 0, -Math.PI / 2, Math.PI * 1.5);
      context.moveTo(-15, 0);
      context.lineTo(15, 0);
    } else {
      context.roundRect(-5.5, -15, 11, 22, 5.5);
      context.moveTo(-10, -2);
      context.lineTo(-10, 1);
      context.arc(0, 1, 10, Math.PI, 0, true);
      context.lineTo(10, -2);
      context.moveTo(0, 11);
      context.lineTo(0, 16);
    }
    context.stroke();
  }
  return canvas;
}

function UtilityKeys() {
  const textures = useMemo(() => utilityKeys.map((key) => {
    const texture = new CanvasTexture(drawUtilityKey(key));
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }), []);
  useEffect(() => () => textures.forEach((texture) => texture.dispose()), [textures]);

  return utilityKeys.map(({ id, x, y, width, height }, index) => (
    <mesh key={id} name={id} position={[x, y, 0.008]} raycast={() => null}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={textures[index]} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  ));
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

function Keycap({ letter, x, y, focus, motion, onSelect, pageColor, shadeCap, shadowTexture }) {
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
    shadow.current.position.set(rise * 0.08, -rise * 0.12, -0.005);
    shadow.current.scale.setScalar(1 + rise * 0.08);
    shadow.current.material.opacity = Math.min(0.11, rise * 0.11);
  });

  return (
    <group position={[x, y, 0]} onClick={onSelect ? (event) => {
      event.stopPropagation();
      onSelect(letter);
    } : undefined}>
      <mesh ref={shadow} raycast={() => null}>
        <planeGeometry args={[keyWidth * 1.48, keyLength * 1.36]} />
        <meshBasicMaterial map={shadowTexture} color="#253b32" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={cap} geometry={capGeometry} dispose={null}>
        <meshBasicMaterial color={color ?? pageColor} toneMapped={false} onBeforeCompile={shadeCap} />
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
const pathSegments = 24;

function KeyConnection({ from, to, motion }) {
  const fromOrb = useRef();
  const toOrb = useRef();
  const geometry = useMemo(() => new CylinderGeometry(pathRadius, pathRadius, 1, 10, pathSegments), []);
  const rest = useMemo(() => geometry.getAttribute('position').clone(), [geometry]);
  const scratch = useMemo(() => ({
    points: Array.from({ length: pathSegments + 1 }, () => new Vector3()),
    depth: new Float32Array(pathSegments + 1),
    side: Array.from({ length: pathSegments + 1 }, () => new Vector3()),
    bounds: keyPositions.map(() => new Box3()),
    right: new Vector3(),
    up: new Vector3(),
    towardCamera: new Vector3(),
    delta: new Vector3(),
    bow: new Vector3(),
    hit: new Vector3(),
    ray: new Ray(),
  }), []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ camera }) => {
    const { points, depth, side, bounds, right, up, towardCamera, delta, bow, hit, ray } = scratch;
    camera.matrixWorld.extractBasis(right, up, towardCamera);
    const keys = motion.current.keys;
    const source = positions[from];
    const candidate = positions[to];
    const targetScale = keys[to].scale;
    const insetX = topHalfSize.x * targetScale - pathInset;
    const insetY = topHalfSize.y * targetScale - pathInset;
    const start = points[0];
    const end = points[pathSegments];
    start.set(source.x, source.y, keys[from].height + endpointLift);
    end.set(
      MathUtils.clamp(source.x, candidate.x - insetX, candidate.x + insetX),
      MathUtils.clamp(source.y, candidate.y - insetY, candidate.y + insetY),
      keys[to].height + endpointLift,
    );
    delta.subVectors(end, start);

    // Bend in the camera plane so vertically aligned keys still have a visible curve.
    const dx = delta.dot(right);
    const dy = delta.dot(up);
    const length = Math.hypot(dx, dy);
    const vertical = MathUtils.smoothstep(Math.abs(dy) / length, 0.65, 0.95);
    const bend = MathUtils.lerp(0.065, MathUtils.clamp(length * 0.16, 0.11, 0.32), vertical);
    bow.copy(right).multiplyScalar(-dy).addScaledVector(up, dx).normalize();
    const inward = start.x + end.x > 0 ? -1 : 1;
    if ((vertical > 0.5 ? bow.dot(right) * inward : bow.dot(up)) < 0) bow.negate();

    keyPositions.forEach(({ letter, x, y }, index) => {
      const { height, scale } = keys[letter];
      const halfWidth = footHalfSize.x * scale + pathRadius;
      const halfLength = footHalfSize.y * scale + pathRadius;
      bounds[index].min.set(x - halfWidth, y - halfLength, 0);
      bounds[index].max.set(x + halfWidth, y + halfLength, height);
    });

    // Move the curve toward the camera only where it needs to clear a cap.
    // This preserves the on-screen curve, including its endpoints.
    ray.direction.copy(towardCamera).negate();
    for (let index = 1; index < pathSegments; index++) {
      const t = index / pathSegments;
      const point = points[index].lerpVectors(start, end, t).addScaledVector(bow, bend * 4 * t * (1 - t));
      ray.origin.copy(point).addScaledVector(towardCamera, 5);
      depth[index] = 0;
      for (const box of bounds) {
        if (ray.intersectBox(box, hit)) {
          depth[index] = Math.max(depth[index], hit.sub(point).dot(towardCamera) + pathRadius + 0.04);
        }
      }
    }
    for (let index = 1; index < pathSegments; index++) {
      const lift = Math.max(depth[index], depth[index - 1] * 0.65, depth[index + 1] * 0.65);
      points[index].addScaledVector(towardCamera, lift);
    }

    for (let index = 0; index <= pathSegments; index++) {
      delta.subVectors(points[Math.min(index + 1, pathSegments)], points[Math.max(index - 1, 0)]);
      side[index].crossVectors(delta, towardCamera).normalize();
    }

    const vertices = geometry.getAttribute('position');
    for (let index = 0; index < vertices.count; index++) {
      const ring = Math.round((rest.getY(index) + 0.5) * pathSegments);
      const point = hit.copy(points[ring])
        .addScaledVector(side[ring], rest.getX(index))
        .addScaledVector(towardCamera, rest.getZ(index));
      vertices.setXYZ(index, point.x, point.y, point.z);
    }
    vertices.needsUpdate = true;

    fromOrb.current.position.copy(start);
    toOrb.current.position.copy(end);
  });

  return (
    <>
      <mesh geometry={geometry} frustumCulled={false}>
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
  const { camera, gl, size, invalidate } = useThree();

  useLayoutEffect(() => {
    const framing = getComputedStyle(gl.domElement);
    const width = Number(framing.getPropertyValue('--keyboard-view-width'));
    const height = Number(framing.getPropertyValue('--keyboard-view-height'));
    camera.zoom = Math.min(size.width / width, size.height / height);
    camera.lookAt(0, keyboardCenterY, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, gl, size, invalidate]);

  return null;
}

function flatPlacement(x, y, width, height) {
  return {
    left: `${50 + x * 100 / 8.55}%`,
    top: `${(1.68 - y) * 100 / 5.2}%`,
    width: `${width * 100 / 8.55}%`,
    height: `${height * 100 / 5.2}%`,
  };
}

function FlatKeyboard({ focus, reducedMotion, onSelectKey, selectable }) {
  const deck = useRef(null);
  const utilityImages = useMemo(() => utilityKeys.map((key) => drawUtilityKey(key).toDataURL()), []);

  useLayoutEffect(() => {
    if (!focus || reducedMotion) return;
    const pulses = Array.from(deck.current.querySelectorAll('[data-letter]'), (element) => {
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
      {keyPositions.map(({ letter, x, y }) => {
        const color = appearance(letter, focus);
        const selectsChange = selectable.has(letter);
        return (
          <span
            key={letter}
            data-letter={letter}
            className={selectsChange ? 'can-select' : ''}
            onClick={selectsChange ? () => onSelectKey(letter) : undefined}
            style={{
              ...flatPlacement(x, y, keyWidth, keyLength),
              background: color ?? 'transparent',
            }}
          >{letter}</span>
        );
      })}
      {utilityKeys.map(({ id, x, y, width, height }, index) => (
        <img key={id} src={utilityImages[index]} className="utility-key" style={flatPlacement(x, y, width, height)} alt="" />
      ))}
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
      varying float rise;
      varying vec3 faceNormal;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      faceHeight = position.z + 0.5;
      rise = length(modelMatrix[2].xyz);
      faceNormal = normalMatrix * normal;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec3 pageColor;
      varying float faceHeight;
      varying float rise;
      varying vec3 faceNormal;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 up = mat3(viewMatrix) * vec3(0.0, 0.0, 1.0);
      float slope = 1.0 - clamp(dot(normalize(faceNormal), up), 0.0, 1.0);
      float raised = smoothstep(0.015, 0.28, rise);
      float abovePage = smoothstep(0.02, 0.65, faceHeight);
      float shade = 1.0 - slope * raised * abovePage * 0.28;
      diffuseColor.rgb = mix(pageColor, diffuseColor.rgb, abovePage) * shade;
    `);
  }, [pageColor]);

  return (
    <>
      <Camera />
      <UtilityKeys />
      {keyPositions.map((key) => (
        <Keycap
          key={key.letter}
          {...key}
          focus={focus}
          motion={motion}
          pageColor={pageColor}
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
          camera={{ position: [0, -7.5 + keyboardCenterY, 15], near: 0.1, far: 50 }}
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
