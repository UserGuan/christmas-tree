import * as THREE from 'three';
import { TREE } from './config.js';
import { mulberry32, radiusAt } from './tree.js';
import {
  moteVertex, moteFragment,
  snowVertex, snowFragment,
  moteBurstVertex, moteBurstFragment,
  petalVertex, petalFragment,
  ringVertex, ringFragment,
} from './shaders.js';

export function createParticles(theme, quality) {
  const rnd = mulberry32(1225);
  const group = new THREE.Group();

  // ---------- 1. 树冠星尘 / 萤火 ----------
  const count = quality.motes;
  const pos = new Float32Array(count * 3);
  const start = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const colorIdx = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    const isAura = rnd() < 0.06;
    let y, r, a;
    if (isAura) {
      y = 0.3 + rnd() * 11.5;
      r = 3.6 + rnd() * 3.0;
      a = rnd() * Math.PI * 2;
    } else {
      y = 0.8 + Math.pow(rnd(), 0.82) * (TREE.height - 0.7);
      const maxR = radiusAt(y);
      // 大部分贴近树冠表面，形成闪烁的轮廓
      const shell = rnd() < 0.78 ? (0.72 + rnd() * 0.32) : (0.1 + rnd() * 0.7);
      r = maxR * shell * (0.92 + rnd() * 0.16);
      a = rnd() * Math.PI * 2;
    }
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(a) * r;

    // 开场起点：大范围星环，向树形汇聚
    const sa = rnd() * Math.PI * 2;
    const sr = 7.0 + rnd() * 9.0;
    start[i * 3] = Math.cos(sa) * sr;
    start[i * 3 + 1] = 1.0 + rnd() * 12.0;
    start[i * 3 + 2] = Math.sin(sa) * sr;

    colorIdx[i] = Math.floor(rnd() * 3);
    seeds[i * 4] = rnd();
    seeds[i * 4 + 1] = rnd();
    seeds[i * 4 + 2] = rnd();
    seeds[i * 4 + 3] = rnd();
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute('aStart', new THREE.BufferAttribute(start, 3));
  moteGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const moteMat = new THREE.ShaderMaterial({
    vertexShader: moteVertex,
    fragmentShader: moteFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPixelRatio: { value: 1 },
      uBurst: { value: new THREE.Vector4(0, 5, 0, -100) },
    },
  });

  function applyMoteColors(th) {
    const palette = [new THREE.Color(th.primary), new THREE.Color(th.secondary), new THREE.Color(th.accent)];
    for (let i = 0; i < count; i++) {
      const c = palette[colorIdx[i]];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    moteGeo.attributes.aColor.needsUpdate = true;
  }
  applyMoteColors(theme);
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  // ---------- 2. 飘雪 ----------
  const snowCount = quality.snow;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeed = new Float32Array(snowCount * 4);
  for (let i = 0; i < snowCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 15.0;
    snowPos[i * 3] = Math.cos(a) * r;
    snowPos[i * 3 + 1] = rnd() * 16.0;
    snowPos[i * 3 + 2] = Math.sin(a) * r;
    snowSeed[i * 4] = rnd();
    snowSeed[i * 4 + 1] = rnd();
    snowSeed[i * 4 + 2] = rnd();
    snowSeed[i * 4 + 3] = rnd();
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 4));
  const snowMat = new THREE.ShaderMaterial({
    vertexShader: snowVertex,
    fragmentShader: snowFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(0xffffff) },
    },
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  group.add(snow);

  // ---------- 3. 旋转花瓣光片 ----------
  const petalCount = quality.petals;
  const basePlane = new THREE.PlaneGeometry(0.16, 0.28);
  const petalGeo = new THREE.InstancedBufferGeometry();
  petalGeo.index = basePlane.index;
  petalGeo.attributes.position = basePlane.attributes.position;
  petalGeo.attributes.uv = basePlane.attributes.uv;
  const orbit = new Float32Array(petalCount * 4);
  const petalTint = new Float32Array(petalCount * 3);
  const petalIdx = new Uint8Array(petalCount);
  for (let i = 0; i < petalCount; i++) {
    orbit[i * 4] = 2.6 + rnd() * 8.0;
    orbit[i * 4 + 1] = rnd() * Math.PI * 2;
    orbit[i * 4 + 2] = (rnd() - 0.5) * 0.55;
    orbit[i * 4 + 3] = rnd() * 12.0;
    petalIdx[i] = Math.floor(rnd() * 3);
  }
  petalGeo.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(orbit, 4));
  petalGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(petalTint, 3));
  petalGeo.instanceCount = petalCount;
  const petalMat = new THREE.ShaderMaterial({
    vertexShader: petalVertex,
    fragmentShader: petalFragment,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uProgress: { value: 0 } },
  });
  function applyPetalColors(th) {
    const palette = [new THREE.Color(th.primary), new THREE.Color(th.secondary), new THREE.Color(th.accent)];
    for (let i = 0; i < petalCount; i++) {
      const c = palette[petalIdx[i]];
      petalTint[i * 3] = c.r;
      petalTint[i * 3 + 1] = c.g;
      petalTint[i * 3 + 2] = c.b;
    }
    petalGeo.attributes.aTint.needsUpdate = true;
  }
  applyPetalColors(theme);
  const petals = new THREE.Mesh(petalGeo, petalMat);
  petals.frustumCulled = false;
  group.add(petals);

  // ---------- 4. 深空背景星点 ----------
  const starCount = quality.stars;
  const starPos = new Float32Array(starCount * 3);
  const starSeed = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = 42 + rnd() * 42;
    const s = Math.sqrt(1 - u * u);
    starPos[i * 3] = Math.cos(a) * s * r;
    starPos[i * 3 + 1] = u * r;
    starPos[i * 3 + 2] = Math.sin(a) * s * r;
    starSeed[i] = rnd();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeed, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aSeed;
      varying float vTwinkle;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((0.06 + aSeed * 0.16) * uPixelRatio * (240.0 / max(-mv.z, 1.0)), 1.0, 6.0);
        vTwinkle = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.8 + aSeed * 2.5) + aSeed * 40.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = exp(-d * d * 18.0) * vTwinkle;
        gl_FragColor = vec4(vec3(0.9, 0.92, 1.0), a);
      }
    `,
  });
  const bgStars = new THREE.Points(starGeo, starMat);
  group.add(bgStars);

  // ---------- 5. 开场能量光环 ----------
  const ringMats = [];
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: ringVertex,
      fragmentShader: ringFragment,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(theme.primary) },
      },
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(3.4 + i * 0.45, 0.038 + i * 0.012, 8, 160), mat);
    mesh.rotation.x = 1.12 + i * 0.18;
    mesh.rotation.y = i * 0.35;
    mesh.position.y = 4.8 + i * 0.4;
    group.add(mesh);
    ringMats.push(mat);
    rings.push(mesh);
  }

  // ---------- 6. 许愿烟花粒子池 ----------
  const burstSize = 540;
  const burstPos = new Float32Array(burstSize * 3);
  const burstVel = new Float32Array(burstSize * 3);
  const burstCol = new Float32Array(burstSize * 3);
  const burstBirth = new Float32Array(burstSize);
  burstBirth.fill(-100);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('aVelocity', new THREE.BufferAttribute(burstVel, 3));
  burstGeo.setAttribute('aColor', new THREE.BufferAttribute(burstCol, 3));
  burstGeo.setAttribute('aBirth', new THREE.BufferAttribute(burstBirth, 1));
  const burstMat = new THREE.ShaderMaterial({
    vertexShader: moteBurstVertex,
    fragmentShader: moteBurstFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
  });
  const burst = new THREE.Points(burstGeo, burstMat);
  burst.frustumCulled = false;
  group.add(burst);
  let burstCursor = 0;
  let currentTheme = theme;

  function triggerBurst(origin, now) {
    const palette = [
      new THREE.Color(currentTheme.primary),
      new THREE.Color(currentTheme.secondary),
      new THREE.Color(currentTheme.accent),
    ];
    for (let k = 0; k < burstSize; k++) {
      const i = (burstCursor + k) % burstSize;
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(2 * rnd() - 1);
      const speed = 1.6 + rnd() * 4.8;
      burstPos[i * 3] = origin.x;
      burstPos[i * 3 + 1] = origin.y;
      burstPos[i * 3 + 2] = origin.z;
      burstVel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      burstVel[i * 3 + 1] = Math.cos(phi) * speed + 1.2;
      burstVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      const c = palette[Math.floor(rnd() * 3)];
      burstCol[i * 3] = c.r;
      burstCol[i * 3 + 1] = c.g;
      burstCol[i * 3 + 2] = c.b;
      burstBirth[i] = now + rnd() * 0.12;
    }
    burstCursor = (burstCursor + burstSize) % burstSize;
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.aVelocity.needsUpdate = true;
    burstGeo.attributes.aColor.needsUpdate = true;
    burstGeo.attributes.aBirth.needsUpdate = true;
    moteMat.uniforms.uBurst.value.set(origin.x, origin.y, origin.z, now);
  }

  function setTheme(th) {
    currentTheme = th;
    applyMoteColors(th);
    applyPetalColors(th);
    ringMats.forEach(m => m.uniforms.uColor.value.setHex(th.primary));
  }

  function update(time, state, pixelRatio) {
    moteMat.uniforms.uTime.value = time;
    moteMat.uniforms.uProgress.value = state.progress;
    moteMat.uniforms.uPixelRatio.value = pixelRatio;
    snowMat.uniforms.uTime.value = time;
    snowMat.uniforms.uPixelRatio.value = pixelRatio;
    snowMat.uniforms.uProgress.value = state.progress;
    petalMat.uniforms.uTime.value = time;
    petalMat.uniforms.uProgress.value = state.progress;
    starMat.uniforms.uTime.value = time;
    starMat.uniforms.uPixelRatio.value = pixelRatio;
    burstMat.uniforms.uTime.value = time;
    burstMat.uniforms.uPixelRatio.value = pixelRatio;
    bgStars.rotation.y = time * 0.008;
    rings.forEach((mesh, i) => {
      ringMats[i].uniforms.uTime.value = time;
      ringMats[i].uniforms.uOpacity.value = state.ringOpacity;
      const s = 0.28 + state.ringProgress * (1.35 + i * 0.18);
      mesh.scale.setScalar(s);
      mesh.rotation.z = time * (0.9 - i * 0.22) + i;
      mesh.visible = state.ringOpacity > 0.002;
    });
  }

  return { group, setTheme, update, triggerBurst };
}
