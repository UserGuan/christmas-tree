// 自定义 GLSL 着色器集合

export const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const skyFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform vec3 uNebula;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                   mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                   mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(uBottom, uTop, pow(h, 1.35));
    float n = fbm(d * 2.6 + vec3(uTime * 0.012, uTime * 0.006, 0.0));
    float cloud = smoothstep(0.48, 0.86, n) * smoothstep(-0.25, 0.55, d.y);
    col += uNebula * cloud * 0.11;
    // 极光般的柔和光幕
    float aur = sin(d.x * 5.0 + uTime * 0.12 + n * 4.0) * 0.5 + 0.5;
    col += uNebula * pow(aur, 6.0) * smoothstep(0.1, 0.8, d.y) * 0.028;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const moteVertex = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform vec4 uBurst;
  attribute vec3 aStart;
  attribute vec3 aColor;
  attribute vec4 aSeed;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSharp;

  float easeOut(float t) {
    return 1.0 - pow(1.0 - t, 3.0);
  }
  void main() {
    float p = easeOut(clamp(uProgress, 0.0, 1.0));
    vec3 pos = mix(aStart, position, p);
    float ph = aSeed.x * 6.28318;
    pos += vec3(
      sin(uTime * 0.75 + ph),
      cos(uTime * 0.58 + ph * 1.7),
      sin(uTime * 0.63 + ph * 2.3)
    ) * (0.04 + 0.06 * aSeed.w) * (0.35 + 0.65 * p);
    pos.y += sin(uTime * 0.4 + ph) * 0.03;

    // 许愿烟花：环形冲击波向外推动粒子
    float bt = uTime - uBurst.w;
    if (bt > 0.0 && bt < 2.4) {
      vec3 diff = pos - uBurst.xyz;
      float dist = length(diff);
      float wave = exp(-pow((dist - bt * 5.2) * 1.2, 2.0)) * (1.0 - bt / 2.4);
      pos += normalize(diff + vec3(0.001)) * wave * 1.4;
      vAlpha = 1.0 + wave * 0.8;
    } else {
      vAlpha = 1.0;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.6 + aSeed.y * 3.2) + ph * 3.0);
    float size = (0.026 + aSeed.y * 0.058) * (0.7 + 0.5 * twinkle);
    gl_PointSize = clamp(size * uPixelRatio * (240.0 / max(-mvPosition.z, 0.5)), 1.0, 22.0);
    vSharp = smoothstep(0.72, 1.0, aSeed.z);
    vColor = aColor * (0.38 + 0.48 * twinkle);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const moteFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSharp;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 32.0);
    float halo = exp(-d * d * 9.0) * 0.26;
    // 大颗粒加十字星芒
    float cross = 0.0;
    if (vSharp > 0.01) {
      cross = (exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 4.5) +
               exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 4.5)) * 0.28 * vSharp;
    }
    float a = (core + halo + cross) * vAlpha;
    gl_FragColor = vec4(vColor * (core * 1.1 + halo + cross), clamp(a, 0.0, 1.0));
  }
`;

export const snowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uProgress;
  attribute vec4 aSeed;
  varying float vAlpha;
  void main() {
    float speed = 0.25 + aSeed.y * 0.55;
    float y = mod(position.y - uTime * speed + aSeed.z * 16.0, 16.0) - 0.5;
    float sway = sin(uTime * (0.6 + aSeed.w) + aSeed.x * 6.28) * (0.25 + aSeed.w * 0.5);
    vec3 pos = vec3(position.x + sway, y, position.z + cos(uTime * 0.45 + aSeed.x * 9.0) * 0.25);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp((0.035 + aSeed.y * 0.07) * uPixelRatio * (240.0 / max(-mv.z, 0.5)), 1.0, 20.0);
    vAlpha = (0.35 + 0.55 * aSeed.z) * smoothstep(0.1, 1.2, uProgress);
    gl_Position = projectionMatrix * mv;
  }
`;

export const snowFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = (1.0 - smoothstep(0.05, 0.5, d)) * vAlpha;
    gl_FragColor = vec4(uColor, a);
  }
`;

export const moteBurstVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute vec3 aVelocity;
  attribute vec3 aColor;
  attribute float aBirth;
  varying float vLife;
  varying vec3 vColor;
  void main() {
    float age = uTime - aBirth;
    float life = clamp(age / 2.2, 0.0, 1.0);
    vLife = 1.0 - life;
    if (age < 0.0 || life >= 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec3 pos = position + aVelocity * age + vec3(0.0, -0.55 * age * age, 0.0);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp((0.09 + 0.1 * vLife) * uPixelRatio * (240.0 / max(-mv.z, 0.5)), 1.0, 36.0);
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
  }
`;

export const moteBurstFragment = /* glsl */ `
  varying float vLife;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = exp(-d * d * 14.0) * vLife;
    gl_FragColor = vec4(vColor * (1.2 + vLife), a);
  }
`;

export const needleVertex = /* glsl */ `
  uniform float uTime;
  uniform float uGrow;
  attribute vec3 aTip;
  attribute float aPhase;
  attribute vec3 aTint;
  varying float vY;
  varying vec3 vTint;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vec3 p = position;
    // 微风轻摆：越靠近叶尖摆幅越大
    float sway = sin(uTime * 1.3 + aPhase * 6.28318) * 0.045 * aTip.y;
    p.x += sway;
    p.z += cos(uTime * 1.05 + aPhase * 6.28318) * 0.035 * aTip.y;
    // 生长动画：按高度逐层出现
    float grow = smoothstep(aPhase * 0.25, aPhase * 0.25 + 0.35, uGrow);
    p *= grow;
    #ifdef USE_INSTANCING
      vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
      vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    #else
      vec4 world = modelMatrix * vec4(p, 1.0);
      vec3 n = normalize(mat3(modelMatrix) * normal);
    #endif
    vY = aTip.y;
    vTint = aTint;
    vNormalW = n;
    vViewDir = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const needleFragment = /* glsl */ `
  uniform vec3 uNeedle;
  uniform vec3 uNeedleTip;
  uniform vec3 uRim;
  varying float vY;
  varying vec3 vTint;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 lightDir = normalize(vec3(0.45, 0.85, 0.55));
    float diff = max(dot(n, lightDir), 0.0);
    float rim = pow(1.0 - abs(dot(n, normalize(vViewDir))), 2.4);
    vec3 base = mix(uNeedle, uNeedleTip, vY * 0.85 + vTint.r * 0.15);
    vec3 col = base * (0.62 + diff * 0.95);
    col += uRim * rim * (0.28 + 0.55 * vY) * 0.72;
    col += mix(uNeedleTip, uRim, 0.45) * vY * vY * 0.28;
    col += vTint * 0.12 * vY;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ribbonVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ribbonFragment = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  void main() {
    if (vUv.x > uReveal) discard;
    float edge = sin(vUv.y * 3.14159);
    float pulse = pow(0.5 + 0.5 * sin(vUv.x * 42.0 - uTime * 3.2), 4.0);
    float flow = 0.5 + 0.5 * sin(vUv.x * 9.0 - uTime * 1.1);
    vec3 col = mix(uColorA, uColorB, flow);
    col *= (0.32 + pulse * 1.05);
    float a = pow(edge, 1.5) * (0.14 + pulse * 0.30);
    gl_FragColor = vec4(col, a);
  }
`;

export const ringVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ringFragment = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float angle = vUv.x * 6.28318;
    float streak = pow(0.5 + 0.5 * sin(angle * 7.0 - uTime * 5.0), 6.0);
    float fine = pow(0.5 + 0.5 * sin(angle * 31.0 + uTime * 3.0), 12.0);
    float band = sin(vUv.y * 3.14159);
    vec3 col = uColor * (0.35 + streak * 1.35 + fine * 0.7);
    gl_FragColor = vec4(col, band * (0.09 + streak * 0.38) * uOpacity);
  }
`;

export const petalVertex = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  attribute vec4 aOrbit; // radius, angle, speed, yOffset
  attribute vec3 aTint;
  varying vec2 vUv;
  varying vec3 vTint;
  varying float vFade;
  void main() {
    float ang = aOrbit.y + uTime * aOrbit.z;
    float r = aOrbit.x + sin(uTime * 0.5 + aOrbit.y * 3.0) * 0.35;
    float y = mod(aOrbit.w - uTime * (0.18 + abs(aOrbit.z) * 0.35) + 12.0, 12.0) - 0.5;
    vec3 center = vec3(cos(ang) * r, y, sin(ang) * r);
    // 单实例面向相机的billboard近似 + 自转
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float spin = uTime * (0.7 + aOrbit.z * 2.0) + aOrbit.y * 5.0;
    float c = cos(spin), s = sin(spin);
    vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
    vec3 world = center + right * q.x + up * q.y;
    vUv = uv;
    vTint = aTint;
    vFade = smoothstep(0.15, 0.9, uProgress) * smoothstep(0.0, 1.2, y) * (1.0 - smoothstep(9.0, 11.5, y));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

export const petalFragment = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vTint;
  varying float vFade;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    // 花瓣形状：两端尖、中间宽、略弯
    float width = sin(p.y * 3.14159) * 0.62;
    float shape = 1.0 - smoothstep(width - 0.08, width + 0.06, abs(p.x + p.y * p.y * 0.18));
    shape *= 1.0 - smoothstep(0.72, 1.0, abs(p.y));
    if (shape < 0.01) discard;
    float gloss = 0.45 + 0.55 * (1.0 - abs(p.x));
    gl_FragColor = vec4(vTint * gloss * 1.05, shape * shape * 0.42 * vFade);
  }
`;

export const groundVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const groundFragment = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    float r = length(vPos.xy);
    float fade = exp(-r * r * 0.035);
    float ripple = pow(0.5 + 0.5 * sin(r * 3.2 - uTime * 1.4), 6.0) * exp(-r * 0.22);
    float centerGlow = exp(-r * r * 0.28) * 0.55;
    float sparkle = pow(0.5 + 0.5 * sin(vPos.x * 12.0 + uTime) * sin(vPos.y * 12.0 - uTime * 0.8), 20.0) * fade;
    vec3 col = mix(uColorA, uColorB, clamp(r / 8.0, 0.0, 1.0));
    col *= (0.18 + centerGlow * 0.48 + ripple * 0.28);
    col += uColorB * sparkle * 0.22;
    float a = fade * (0.30 + centerGlow * 0.35 + ripple * 0.18) * smoothstep(0.05, 0.6, uProgress);
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
  }
`;

export const bulbVertex = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aOrder;
  varying vec3 vColor;
  varying float vGlow;
  void main() {
    float on = smoothstep(aOrder - 0.06, aOrder + 0.02, uReveal);
    float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + aPhase * 3.5) + aPhase * 20.0);
    #ifdef USE_INSTANCING
      vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    #else
      vec4 world = modelMatrix * vec4(position, 1.0);
    #endif
    vColor = aColor;
    vGlow = on * (0.55 + 0.9 * twinkle);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const bulbFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vGlow;
  void main() {
    gl_FragColor = vec4(vColor * (0.35 + vGlow * 1.05), clamp(vGlow * 0.85, 0.0, 1.0));
  }
`;

export const flareVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const flareFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float core = exp(-r * r * 18.0);
    float rayH = exp(-abs(p.y) * 42.0) * exp(-abs(p.x) * 2.6);
    float rayV = exp(-abs(p.x) * 42.0) * exp(-abs(p.y) * 2.6);
    float pulse = 0.88 + 0.12 * sin(uTime * 2.4);
    float a = (core + (rayH + rayV) * 0.35) * pulse * 0.72;
    gl_FragColor = vec4(uColor * (0.9 + core * 1.1), clamp(a, 0.0, 1.0));
  }
`;

export const gradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 1.05 },
    uGrain: { value: 0.028 },
    uAberration: { value: 0.0011 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 dir = vUv - 0.5;
      float d = length(dir);
      vec2 off = dir * d * uAberration;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // 暗角
      col *= 1.0 - smoothstep(0.34, 0.92, d * uVignette) * 0.62;
      // 胶片颗粒
      col += (rand(vUv * 1000.0 + fract(uTime)) - 0.5) * uGrain;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};
