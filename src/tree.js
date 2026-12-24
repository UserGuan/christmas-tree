import * as THREE from 'three';
import { TREE } from './config.js';
import {
  needleVertex, needleFragment,
  bulbVertex, bulbFragment,
  ribbonVertex, ribbonFragment,
  groundVertex, groundFragment,
  flareVertex, flareFragment,
} from './shaders.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UP = new THREE.Vector3(0, 1, 0);

// 单片细长松针几何（叶尖朝 +Y）
function createNeedleGeometry() {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
     0.00, 0.00,  0.00,   -0.13, 0.42,  0.03,    0.00, 0.50, -0.05,
     0.00, 0.00,  0.00,    0.00, 0.50, -0.05,    0.13, 0.42,  0.03,
     0.00, 0.50, -0.05,   -0.13, 0.42,  0.03,    0.00, 1.00,  0.02,
     0.00, 0.50, -0.05,    0.00, 1.00,  0.02,    0.13, 0.42,  0.03,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tip = new Float32Array(pos.length / 3);
  for (let i = 0; i < tip.length; i++) tip[i] = pos[i * 3 + 1];
  g.setAttribute('aTip', new THREE.BufferAttribute(tip, 1));
  g.computeVertexNormals();
  return g;
}

// 树冠轮廓半径（按高度）
export function radiusAt(y) {
  const t = THREE.MathUtils.clamp((y - 0.85) / (TREE.height - 0.85), 0, 1);
  return TREE.baseRadius * Math.pow(1 - t, 0.92);
}

function spiralCurve(turns, yStart, yEnd, radiusOffset, phase, rnd) {
  const pts = [];
  const steps = 180;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const y = THREE.MathUtils.lerp(yStart, yEnd, s);
    const a = phase + s * Math.PI * 2 * turns;
    const r = radiusAt(y) + radiusOffset + Math.sin(s * 22.0) * 0.03;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return new THREE.CatmullRomCurve3(pts);
}

function makeRibbonGeometry(curve, width, segments = 220) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const p = curve.getPoint(s);
    const tangent = curve.getTangent(s).normalize();
    // 宽度方向：径向向外
    const radial = new THREE.Vector3(p.x, 0, p.z).normalize();
    const side = radial.clone().multiplyScalar(width * (0.55 + 0.45 * Math.sin(s * Math.PI)));
    const a = p.clone().add(side);
    const b = p.clone().sub(side);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    uvs.push(s, 1, s, 0);
    if (i < segments) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function starShape(outer, inner, points = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function heartCurve(scale = 0.055) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const t = (i / 96) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(new THREE.Vector3(x * scale, y * scale, 0));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

export function createTree(theme, quality) {
  const rnd = mulberry32(20251224);
  const group = new THREE.Group();
  const c = new THREE.Color();

  // ---------- 1. 树干 ----------
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x2b1815, roughness: 0.72, metalness: 0.15,
    emissive: 0x0b0408, emissiveIntensity: 0.4,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.30, 1.35, 12), trunkMat);
  trunk.position.y = 0.68;
  group.add(trunk);

  // ---------- 2. 枝条骨架 + 松针 ----------
  const branchData = [];
  const sampleCount = quality.needles >= 0.9 ? 10 : quality.needles >= 0.6 ? 7 : 5;
  const clustersPerSample = quality.needles >= 0.9 ? 6 : quality.needles >= 0.6 ? 4 : 3;

  for (let tier = 0; tier < TREE.tiers; tier++) {
    const t = tier / (TREE.tiers - 1);
    const y = 0.85 + t * (TREE.height - 0.85);
    const maxR = radiusAt(y);
    const count = Math.max(5, Math.round(5 + (1 - t) * 9));
    for (let b = 0; b < count; b++) {
      const angle = (b / count) * Math.PI * 2 + tier * 0.58 + (rnd() - 0.5) * 0.18;
      const len = maxR * (0.88 + rnd() * 0.24);
      if (len < 0.14) continue;
      const dirX = Math.cos(angle), dirZ = Math.sin(angle);
      const start = new THREE.Vector3(0, y, 0);
      const mid = new THREE.Vector3(dirX * len * 0.55, y - len * 0.10, dirZ * len * 0.55);
      const end = new THREE.Vector3(dirX * len, y - len * 0.28 + 0.17, dirZ * len);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      branchData.push({ curve, tierT: t, phase: rnd() });

      for (let s = 1; s <= sampleCount; s++) {
        const u = s / (sampleCount + 0.35);
        const p = curve.getPoint(u);
        const tan = curve.getTangent(u).normalize();
        for (let k = 0; k < clustersPerSample; k++) {
          const spread = (k / clustersPerSample) * Math.PI * 2 + rnd() * 0.9;
          const side = new THREE.Vector3(-dirZ, 0, dirX);
          const ndir = tan.clone().multiplyScalar(0.45)
            .addScaledVector(side, Math.cos(spread) * 0.65)
            .add(new THREE.Vector3(0, Math.sin(spread) * 0.55 + 0.12, 0))
            .normalize();
          const scale = (0.30 + 0.26 * (1 - u) + rnd() * 0.16) * (1.0 - t * 0.28);
          branchData.push({
            needle: true,
            pos: p.clone().addScaledVector(ndir, rnd() * 0.06),
            dir: ndir,
            scale,
            width: 0.65 + rnd() * 0.75,
            phase: rnd(),
            tint: rnd(),
          });
        }
      }
    }
  }

  const needleCount = branchData.filter(b => b.needle).length;
  const branchCount = branchData.filter(b => !b.needle).length;

  const needleMat = new THREE.ShaderMaterial({
    vertexShader: needleVertex,
    fragmentShader: needleFragment,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uGrow: { value: 0 },
      uNeedle: { value: new THREE.Color(theme.needle) },
      uNeedleTip: { value: new THREE.Color(theme.needleTip) },
      uRim: { value: new THREE.Color(theme.glow) },
    },
  });

  const needleGeo = createNeedleGeometry();
  const aPhase = new Float32Array(needleCount);
  const aTint = new Float32Array(needleCount * 3);
  const needles = new THREE.InstancedMesh(needleGeo, needleMat, needleCount);
  needles.frustumCulled = false;
  const dummy = new THREE.Object3D();
  let ni = 0, bi = 0;

  const branchGeo = new THREE.CylinderGeometry(0.008, 0.028, 1, 5);
  branchGeo.translate(0, 0.5, 0);
  const branchMat = new THREE.MeshStandardMaterial({
    color: 0x2a1512, roughness: 0.8, metalness: 0.1,
  });
  const branches = new THREE.InstancedMesh(branchGeo, branchMat, branchCount);
  branches.frustumCulled = false;

  for (const item of branchData) {
    if (item.needle) {
      dummy.position.copy(item.pos);
      dummy.quaternion.setFromUnitVectors(UP, item.dir);
      dummy.rotateY(item.phase * Math.PI * 2);
      dummy.scale.set(item.scale * item.width, item.scale, item.scale * item.width);
      dummy.updateMatrix();
      needles.setMatrixAt(ni, dummy.matrix);
      aPhase[ni] = item.phase;
      aTint[ni * 3 + 0] = item.tint;
      aTint[ni * 3 + 1] = rnd();
      aTint[ni * 3 + 2] = rnd();
      ni++;
    } else {
      const a = item.curve.getPoint(0);
      const b = item.curve.getPoint(1);
      const len = a.distanceTo(b);
      dummy.position.copy(a);
      dummy.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      branches.setMatrixAt(bi, dummy.matrix);
      bi++;
    }
  }
  needleGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(aPhase, 1));
  needleGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(aTint, 3));
  needles.instanceMatrix.needsUpdate = true;
  branches.instanceMatrix.needsUpdate = true;
  group.add(branches, needles);

  // ---------- 3. 螺旋灯串 ----------
  const bulbPositions = [];
  const bulbColorsIdx = [];
  const bulbPhases = [];
  const bulbOrders = [];
  const wireMat = new THREE.MeshBasicMaterial({
    color: theme.accent, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const wires = [];

  for (let s = 0; s < 3; s++) {
    const curve = spiralCurve(6.5 + s * 0.6, 0.95, 9.35, 0.14 + s * 0.05, s * 2.1, rnd);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 220, 0.011, 5, false), wireMat);
    group.add(wire);
    wires.push(wire);
    const count = 115;
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const p = curve.getPoint(u);
      bulbPositions.push(p);
      bulbColorsIdx.push((i + s) % 3);
      bulbPhases.push(rnd());
      bulbOrders.push(u);
    }
  }

  const bulbGeo = new THREE.SphereGeometry(0.038, 8, 8);
  const bulbColorAttr = new Float32Array(bulbPositions.length * 3);
  bulbGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(bulbColorAttr, 3));
  bulbGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(bulbPhases), 1));
  bulbGeo.setAttribute('aOrder', new THREE.InstancedBufferAttribute(new Float32Array(bulbOrders), 1));
  const bulbMat = new THREE.ShaderMaterial({
    vertexShader: bulbVertex,
    fragmentShader: bulbFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 } },
  });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
  bulbs.frustumCulled = false;
  bulbPositions.forEach((p, i) => {
    dummy.position.copy(p);
    dummy.quaternion.identity();
    dummy.scale.setScalar(0.75 + rnd() * 0.75);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  });
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(bulbs);

  function applyBulbColors(th) {
    const palette = [
      new THREE.Color(th.primary), new THREE.Color(th.secondary), new THREE.Color(th.accent),
    ];
    for (let i = 0; i < bulbColorsIdx.length; i++) {
      const col = palette[bulbColorsIdx[i]];
      bulbColorAttr[i * 3] = col.r;
      bulbColorAttr[i * 3 + 1] = col.g;
      bulbColorAttr[i * 3 + 2] = col.b;
    }
    bulbGeo.attributes.aColor.needsUpdate = true;
  }
  applyBulbColors(theme);

  // ---------- 4. 螺旋极光丝带 ----------
  const ribbonMats = [];
  for (let i = 0; i < 2; i++) {
    const curve = spiralCurve(4.2 + i * 0.9, 0.9, 9.25, 0.26 + i * 0.08, i * 3.14, rnd);
    const mat = new THREE.ShaderMaterial({
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uColorA: { value: new THREE.Color(i === 0 ? theme.primary : theme.secondary) },
        uColorB: { value: new THREE.Color(i === 0 ? theme.accent : theme.primary) },
      },
    });
    const mesh = new THREE.Mesh(makeRibbonGeometry(curve, 0.28 + i * 0.06), mat);
    group.add(mesh);
    ribbonMats.push(mat);
  }

  // ---------- 5. 树顶星、光环与心形 ----------
  const starGroup = new THREE.Group();
  starGroup.position.y = TREE.height + 0.48;
  const starGeo = new THREE.ExtrudeGeometry(starShape(0.62, 0.26), {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 3,
  });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({
    color: theme.accent,
    emissive: new THREE.Color(theme.primary),
    emissiveIntensity: 1.0,
    metalness: 0.7,
    roughness: 0.18,
  });
  const star = new THREE.Mesh(starGeo, starMat);
  starGroup.add(star);

  const haloMat = new THREE.MeshBasicMaterial({
    color: theme.secondary, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.014, 8, 96), haloMat);
  halo1.rotation.x = 1.15;
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.010, 8, 96), haloMat);
  halo2.rotation.y = 1.2;
  starGroup.add(halo1, halo2);

  const heartMat = new THREE.MeshBasicMaterial({
    color: theme.primary, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const heart = new THREE.Mesh(new THREE.TubeGeometry(heartCurve(0.028), 96, 0.022, 8, true), heartMat);
  heart.position.y = 1.22;
  starGroup.add(heart);

  const flareMat = new THREE.ShaderMaterial({
    vertexShader: flareVertex,
    fragmentShader: flareFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(theme.accent) } },
  });
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), flareMat);
  starGroup.add(flare);
  group.add(starGroup);

  // ---------- 6. 礼物盒 ----------
  const gifts = [];
  const giftSpecs = [
    { x: -1.55, z: 1.35, s: 0.82, col: 0 },
    { x: 1.40, z: 1.55, s: 0.66, col: 1 },
    { x: -2.25, z: -0.45, s: 0.58, col: 2 },
    { x: 2.05, z: -0.95, s: 0.74, col: 0 },
    { x: 0.25, z: 2.45, s: 0.52, col: 1 },
    { x: -0.85, z: -2.15, s: 0.62, col: 2 },
  ];
  const giftBoxMats = [];
  const giftRibbonMats = [];
  const giftEdgeMats = [];
  for (const spec of giftSpecs) {
    const g = new THREE.Group();
    const s = spec.s;
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x140a16, roughness: 0.22, metalness: 0.55,
      emissive: new THREE.Color(theme.primary), emissiveIntensity: 0.12,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.85, s), boxMat);
    box.position.y = s * 0.425;
    const edgeMat = new THREE.LineBasicMaterial({
      color: theme.accent, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), edgeMat);
    edges.position.copy(box.position);
    const ribMat = new THREE.MeshStandardMaterial({
      color: theme.secondary, emissive: new THREE.Color(theme.secondary),
      emissiveIntensity: 0.75, metalness: 0.6, roughness: 0.2,
    });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.14, s * 0.87, s * 1.02), ribMat);
    r1.position.y = s * 0.425;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.87, s * 0.14), ribMat);
    r2.position.y = s * 0.425;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(s * 0.14, s * 0.028, 6, 20), ribMat);
    bow.position.y = s * 0.88;
    bow.rotation.x = Math.PI / 2;
    g.add(box, edges, r1, r2, bow);
    g.position.set(spec.x, 0.02, spec.z);
    g.rotation.y = rnd() * 0.8;
    group.add(g);
    gifts.push({ group: g, boxMat, ribMat, edgeMat, col: spec.col });
    giftBoxMats.push(boxMat); giftRibbonMats.push(ribMat); giftEdgeMats.push(edgeMat);
  }

  // ---------- 7. 地面光晕 ----------
  const groundMat = new THREE.ShaderMaterial({
    vertexShader: groundVertex,
    fragmentShader: groundFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorA: { value: new THREE.Color(theme.glow) },
      uColorB: { value: new THREE.Color(theme.secondary) },
    },
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(13, 128), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.01;
  group.add(ground);

  // ---------- 更新与主题切换 ----------
  function setTheme(th) {
    needleMat.uniforms.uNeedle.value.setHex(th.needle);
    needleMat.uniforms.uNeedleTip.value.setHex(th.needleTip);
    needleMat.uniforms.uRim.value.setHex(th.glow);
    wireMat.color.setHex(th.accent);
    applyBulbColors(th);
    ribbonMats[0].uniforms.uColorA.value.setHex(th.primary);
    ribbonMats[0].uniforms.uColorB.value.setHex(th.accent);
    ribbonMats[1].uniforms.uColorA.value.setHex(th.secondary);
    ribbonMats[1].uniforms.uColorB.value.setHex(th.primary);
    starMat.color.setHex(th.accent);
    starMat.emissive.setHex(th.primary);
    haloMat.color.setHex(th.secondary);
    heartMat.color.setHex(th.primary);
    flareMat.uniforms.uColor.value.setHex(th.accent);
    groundMat.uniforms.uColorA.value.setHex(th.glow);
    groundMat.uniforms.uColorB.value.setHex(th.secondary);
    const palette = [th.primary, th.secondary, th.accent];
    gifts.forEach(g => {
      g.boxMat.emissive.setHex(palette[g.col]);
      g.ribMat.color.setHex(palette[(g.col + 1) % 3]);
      g.ribMat.emissive.setHex(palette[(g.col + 1) % 3]);
      g.edgeMat.color.setHex(th.accent);
    });
  }

  function update(time, state, camera) {
    needleMat.uniforms.uTime.value = time;
    needleMat.uniforms.uGrow.value = state.grow;
    bulbMat.uniforms.uTime.value = time;
    bulbMat.uniforms.uReveal.value = state.reveal;
    ribbonMats.forEach(m => { m.uniforms.uTime.value = time; m.uniforms.uReveal.value = state.reveal; });
    groundMat.uniforms.uTime.value = time;
    groundMat.uniforms.uProgress.value = state.progress;
    wireMat.opacity = 0.22 * state.reveal;
    starGroup.scale.setScalar(0.001 + 0.999 * state.starReveal);
    star.rotation.y = time * 0.55;
    halo1.rotation.z = time * 0.45;
    halo2.rotation.z = -time * 0.35;
    heart.rotation.y = Math.sin(time * 0.6) * 0.35;
    flareMat.uniforms.uTime.value = time;
    flare.quaternion.copy(camera.quaternion);
    gifts.forEach((g, i) => {
      const s = THREE.MathUtils.smoothstep(state.progress, 0.35 + i * 0.04, 0.7 + i * 0.04);
      g.group.scale.setScalar(Math.max(0.001, s));
    });
  }

  return { group, setTheme, update, starGroup, flare, needleCount };
}
