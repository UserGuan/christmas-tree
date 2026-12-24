import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  THEMES, QUALITY, DEFAULT_WISH, WISH_LIMIT,
  readWishFromURL, buildWishHash, normalizeWishText,
} from './config.js';
import { skyVertex, skyFragment, gradeShader } from './shaders.js';
import { createTree } from './tree.js';
import { createParticles } from './particles.js';
import { MusicBox } from './audio.js';

const $ = (id) => document.getElementById(id);

// WebGL2 不可用时给出明确提示，避免页面永久停留在加载遮罩
(function ensureWebGL2() {
  try {
    if (document.createElement('canvas').getContext('webgl2')) return;
  } catch { /* 检测异常统一走下方提示 */ }
  $('loading').querySelector('p').textContent = '当前浏览器未启用 WebGL2，请更新浏览器或开启硬件加速后重试';
  throw new Error('WebGL2 is required');
})();

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const smooth = (t, a, b) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

const params = new URLSearchParams(location.search);
let themeKey = THEMES[params.get('theme')] ? params.get('theme') : 'rose';
// 仅当用户主动切换过主题 / 画质，才把对应参数固化进 URL，保证分享链接复现当前体验
let themeExplicit = params.has('theme') && THEMES[params.get('theme')];
let qualityExplicit = params.has('quality') && QUALITY[params.get('quality')];
let portrait = innerWidth / innerHeight < 0.85;
let lookTargetY = portrait ? 3.9 : 4.9;

// 未通过 URL 显式指定时，按屏幕尺寸与设备能力挑选合适的默认画质
function detectQuality() {
  const requested = params.get('quality');
  if (QUALITY[requested]) return requested;
  const smallScreen = Math.min(innerWidth, innerHeight) < 700;
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  const weakDevice = cores <= 4 || memory <= 4;
  if (smallScreen && weakDevice) return 'low';
  if (smallScreen || portrait || weakDevice) return 'medium';
  return 'high';
}
let qualityKey = detectQuality();
let currentTheme = THEMES[themeKey];
let quality = QUALITY[qualityKey];

// 减少动态效果：统一的时间缩放覆盖雪花 / 花瓣 / 光带 / 星尘 / 天空 / 灯光等全部 shader
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = motionQuery.matches;
let motionScale = reducedMotion ? 0.18 : 1;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(currentTheme.fog, 0.012);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 260);
camera.position.set(0, 6.5, 24);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  // 不常开 preserveDrawingBuffer（拖累渲染性能）；截图在渲染帧内同步拷贝
});
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, quality.dpr));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('canvas-wrap').appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, lookTargetY, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 7;
controls.maxDistance = 42;
controls.minPolarAngle = 0.28;
controls.maxPolarAngle = 1.52;
controls.autoRotate = !reducedMotion;
controls.autoRotateSpeed = reducedMotion ? 0.15 : 0.42;
controls.enabled = false;
$('autorotate').classList.toggle('on', controls.autoRotate);

// 系统偏好在运行中被修改时即时生效
function onMotionPreferenceChange(e) {
  motionScale = e.matches ? 0.18 : 1;
  controls.autoRotateSpeed = e.matches ? 0.15 : 0.42;
}
if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionPreferenceChange);
else if (motionQuery.addListener) motionQuery.addListener(onMotionPreferenceChange);

// ---------- 天空与灯光 ----------
const skyMat = new THREE.ShaderMaterial({
  vertexShader: skyVertex,
  fragmentShader: skyFragment,
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uTop: { value: new THREE.Color(currentTheme.bgTop) },
    uBottom: { value: new THREE.Color(currentTheme.bgBottom) },
    uNebula: { value: new THREE.Color(currentTheme.glow) },
  },
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 32, 24), skyMat));

scene.add(new THREE.AmbientLight(0x332238, 0.75));
const keyLight = new THREE.DirectionalLight(0xffe7d8, 1.35);
keyLight.position.set(7, 13, 9);
scene.add(keyLight);
const coreLight = new THREE.PointLight(currentTheme.primary, 14, 15, 1.7);
coreLight.position.set(0, 5.6, 0);
scene.add(coreLight);
const topLight = new THREE.PointLight(currentTheme.accent, 7, 10, 1.8);
topLight.position.set(0, 10.2, 0);
scene.add(topLight);

// ---------- 树与粒子 ----------
let tree = createTree(currentTheme, quality);
let particles = createParticles(currentTheme, quality);
scene.add(tree.group, particles.group);

// ---------- 后期处理 ----------
let composer, bloomPass, gradePass;
function initComposer() {
  if (composer) {
    // EffectComposer.dispose() 只释放自身两个 render target，passes 持有的
    // bloom 多级渲染目标 / 材质需单独释放，否则上下文恢复时会累积 GPU 显存
    composer.passes.forEach(p => { if (p.dispose) p.dispose(); });
    composer.dispose();
  }
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), quality.bloom, 0.55, 0.42);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  gradePass = new ShaderPass(gradeShader);
  composer.addPass(gradePass);
}
initComposer();

// ---------- WebGL 上下文丢失恢复 ----------
// 移动设备切后台、显卡驱动重置等情况下上下文可能被系统回收，需阻止默认行为并重建后期链路
let contextLost = false;
let restoreTimer = null;
const loadingText = $('loading').querySelector('p');
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  loadingText.textContent = '正在重新点亮星光…';
  $('loading').classList.remove('done');
  // 驱动崩溃等情况下浏览器可能永不派发 restored，兜底解除遮罩，避免页面被永久锁死
  clearTimeout(restoreTimer);
  restoreTimer = setTimeout(() => {
    if (!contextLost) return;
    $('loading').classList.add('done');
    toast('画面未能自动恢复，请刷新页面重试');
  }, 8000);
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => {
  clearTimeout(restoreTimer);
  // Three.js 会自行重建材质 / 几何体等内部资源；EffectComposer 的渲染目标需重新创建
  initComposer();
  composer.setPixelRatio(Math.min(devicePixelRatio, quality.dpr));
  composer.setSize(innerWidth, innerHeight);
  if (bloomPass) bloomPass.strength = quality.bloom;
  clock.getDelta(); // 丢弃丢失期间累积的时间，避免恢复瞬间动画跳变
  contextLost = false;
  $('loading').classList.add('done');
  loadingText.textContent = '正在点亮星光…';
  toast('画面已恢复 ✨');
}, false);

// ---------- 开场时间线 ----------
const INTRO_DURATION = reducedMotion ? 2.0 : 7.4;
let introTime = 0;
let introDone = false;
let clock = new THREE.Clock();
let elapsed = 0;
const startCam = new THREE.Vector3(0, portrait ? 8.0 : 6.8, portrait ? 34 : 26);
const endCam = new THREE.Vector3(0, portrait ? 6.0 : 5.6, portrait ? 26 : 18.2);
const shareWish = readWishFromURL();

function getState() {
  const t = introTime;
  return {
    ringProgress: ease(t / 1.9),
    ringOpacity: smooth(t, 0.05, 0.55) * (1 - smooth(t, 1.4, 2.4)),
    progress: ease((t - 0.95) / 3.25),
    grow: smooth(t, 2.2, 5.0),
    reveal: smooth(t, 3.5, 6.4),
    starReveal: smooth(t, 4.9, 6.5),
  };
}

function finishIntro() {
  introTime = INTRO_DURATION;
  introDone = true;
  controls.enabled = true;
  camera.position.copy(endCam);
  controls.update();
  $('intro-skip').classList.add('hidden');
  $('greeting').classList.add('visible');
  $('hint').classList.add('visible');
}

let currentWish = { message: '', from: '' };

// 统一把主题、画质与祝福同步进地址栏：复制当前链接即可完整复现此刻的画面
function syncURL() {
  const p = new URLSearchParams(location.search);
  if (themeExplicit) p.set('theme', themeKey);
  if (qualityExplicit) p.set('quality', qualityKey);
  const q = p.toString();
  try {
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') +
      buildWishHash(currentWish.message, currentWish.from));
  } catch { /* 受限上下文无法改写地址时，静默保持原链接 */ }
}

function applyWish(message, from, updateHash = true) {
  // 用独立状态保存原始值，避免从渲染文本反推（无署名时会误取到默认文案）
  currentWish = { message: message || '', from: from || '' };
  const l1 = $('wish-line1');
  const l2 = $('wish-line2');
  const badge = $('wish-badge');
  if (message) {
    l1.textContent = message;
    l2.textContent = from ? `—— ${from}` : DEFAULT_WISH.line2;
    badge.classList.remove('hidden');
  } else {
    l1.textContent = DEFAULT_WISH.line1;
    l2.textContent = DEFAULT_WISH.line2;
    badge.classList.add('hidden');
  }
  // 长祝福时收敛标题与间距，避免竖屏把文字区顶到画面上部
  $('greeting').dataset.wish = message.length > 72 ? 'long' : message.length > 34 ? 'medium' : 'short';
  if (updateHash) syncURL();
}
if (shareWish) {
  applyWish(shareWish.message, shareWish.from, false);
  // 入参被截断 / 清洗后，把地址栏收敛为规范短链接，避免超长链接被再次复制传播
  if (location.hash !== buildWishHash(shareWish.message, shareWish.from)) syncURL();
} else applyWish('', '', false);

// ---------- 主题切换 ----------
function applyTheme(key, sync = true) {
  if (!THEMES[key]) return;
  themeKey = key;
  if (sync) { themeExplicit = true; syncURL(); }
  currentTheme = THEMES[key];
  tree.setTheme(currentTheme);
  particles.setTheme(currentTheme);
  skyMat.uniforms.uTop.value.setHex(currentTheme.bgTop);
  skyMat.uniforms.uBottom.value.setHex(currentTheme.bgBottom);
  skyMat.uniforms.uNebula.value.setHex(currentTheme.glow);
  scene.fog.color.setHex(currentTheme.fog);
  coreLight.color.setHex(currentTheme.primary);
  topLight.color.setHex(currentTheme.accent);
  document.documentElement.style.setProperty('--accent', currentTheme.ui);
  document.querySelectorAll('[data-theme]').forEach(b => {
    b.classList.toggle('active', b.dataset.theme === key);
  });
}
applyTheme(themeKey, false);
document.querySelectorAll('[data-quality]').forEach(b => {
  b.classList.toggle('active', b.dataset.quality === qualityKey);
});

// ---------- 画质切换 ----------
function applyQuality(key, sync = true) {
  if (!QUALITY[key]) return;
  qualityKey = key;
  if (sync) { qualityExplicit = true; syncURL(); }
  quality = QUALITY[key];
  const dpr = Math.min(devicePixelRatio, quality.dpr);
  renderer.setPixelRatio(dpr);
  composer.setPixelRatio(dpr);
  scene.remove(tree.group, particles.group);
  [tree.group, particles.group].forEach(root => root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    }
  }));
  tree = createTree(currentTheme, quality);
  particles = createParticles(currentTheme, quality);
  scene.add(tree.group, particles.group);
  if (bloomPass) bloomPass.strength = quality.bloom;
  document.querySelectorAll('[data-quality]').forEach(b => {
    b.classList.toggle('active', b.dataset.quality === key);
  });
}

// ---------- 音乐与 UI ----------
const music = new MusicBox();
let musicOn = false;
let userMuted = false;
let removeUnlock = null;
let awaitingUnlock = false; // 仅在浏览器拦截自动播放、正等待首次手势时为真

function syncMusicUI() {
  $('music-toggle').classList.toggle('on', musicOn);
  $('music-toggle').querySelector('.label').textContent = musicOn ? '暂停八音盒' : '开启八音盒';
  $('hint').textContent = (musicOn || !awaitingUnlock)
    ? '拖动旋转 · 滚轮缩放 · 点击树顶星星许愿'
    : '拖动旋转 · 滚轮缩放 · 点击任意处开启八音盒 ♪';
}

function installMusicUnlock() {
  let active = true;
  const events = ['pointerdown', 'keydown', 'touchstart', 'click'];
  const detach = () => {
    if (!active) return;
    active = false;
    events.forEach(evt => document.removeEventListener(evt, unlock, true));
    if (removeUnlock === detach) removeUnlock = null;
    awaitingUnlock = false;
    syncMusicUI();
  };
  const unlock = async (e) => {
    if (!active || userMuted) { detach(); return; }
    if (e.target && e.target.closest && e.target.closest('#music-toggle')) { detach(); return; }
    const ok = await music.start();
    if (ok && !userMuted && active) {
      musicOn = true;
      syncMusicUI();
      detach();
    }
  };
  if (removeUnlock) removeUnlock();
  events.forEach(evt => document.addEventListener(evt, unlock, true));
  removeUnlock = detach;
  awaitingUnlock = true;
  syncMusicUI();
}

async function autoStartMusic() {
  if (userMuted) return;
  // 页面加载即尝试自动播放；若被浏览器策略拦截，则首次交互立即解锁
  await music.start();
  if (userMuted) return;
  if (music.playing) {
    musicOn = true;
    syncMusicUI();
    return;
  }
  musicOn = false;
  syncMusicUI();
  installMusicUnlock();
}

$('music-toggle').addEventListener('click', async () => {
  if (removeUnlock) removeUnlock();
  if (musicOn) {
    music.stop();
    musicOn = false;
    userMuted = true;
    syncMusicUI();
  } else {
    // 手动重新开启后必须清除静音标记，否则后续前后台恢复与手势解锁都会被误判为「用户已静音」
    userMuted = false;
    const ok = await music.start();
    musicOn = ok;
    syncMusicUI();
    if (!ok) installMusicUnlock();
  }
});
$('song-select').addEventListener('change', (e) => music.setSong(e.target.value));

// 切到后台时暂停八音盒，回到前台自动恢复（手动静音时不恢复）
let suspendedByVisibility = false;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) {
    if (music.playing) {
      music.stop();
      suspendedByVisibility = true;
      musicOn = false;
      syncMusicUI();
    }
  } else if (suspendedByVisibility && !userMuted) {
    suspendedByVisibility = false;
    const ok = await music.start();
    musicOn = ok;
    syncMusicUI();
    if (!ok) installMusicUnlock();
  } else {
    suspendedByVisibility = false;
  }
});
document.querySelectorAll('[data-theme]').forEach(b => {
  b.addEventListener('click', () => applyTheme(b.dataset.theme));
});
document.querySelectorAll('[data-quality]').forEach(b => {
  b.addEventListener('click', () => applyQuality(b.dataset.quality));
});
$('autorotate').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  $('autorotate').classList.toggle('on', controls.autoRotate);
});
$('intro-skip').addEventListener('click', finishIntro);
$('replay').addEventListener('click', () => {
  introTime = 0;
  introDone = false;
  controls.enabled = false;
  $('greeting').classList.remove('visible');
  $('hint').classList.remove('visible');
  $('intro-skip').classList.remove('hidden');
  camera.position.copy(startCam);
  controls.target.set(0, lookTargetY, 0);
});
$('panel-toggle').addEventListener('click', () => {
  const panel = $('panel');
  panel.classList.toggle('collapsed');
  $('panel-toggle').setAttribute('aria-expanded', String(!panel.classList.contains('collapsed')));
});
$('panel').classList.add('collapsed');
$('panel-toggle').setAttribute('aria-expanded', 'false');

// 许愿对话框：焦点陷阱 + 关闭后焦点归位
const wishDialog = $('wish-dialog');
const FOCUSABLE = 'button, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])';
let wishTrigger = null;

function openWish() {
  wishTrigger = document.activeElement;
  wishDialog.classList.remove('hidden');
  $('wish-message').value = currentWish.message;
  $('wish-from').value = currentWish.from;
  setTimeout(() => $('wish-message').focus(), 60);
}
function closeWish() {
  if (wishDialog.classList.contains('hidden')) return;
  wishDialog.classList.add('hidden');
  const isVisible = (el) => el && el.isConnected && el.offsetParent !== null &&
    getComputedStyle(el).visibility !== 'hidden';
  // 触发按钮可能在收起的控制台里（visibility 过渡未必已结束），此时回退到祝福区的许愿按钮
  const inCollapsedPanel = wishTrigger && wishTrigger.closest &&
    wishTrigger.closest('#panel') && $('panel').classList.contains('collapsed');
  const target = inCollapsedPanel ? $('wish-open')
    : (isVisible(wishTrigger) ? wishTrigger : $('wish-open'));
  if (isVisible(target)) target.focus({ preventScroll: true });
  wishTrigger = null;
}
function trapWishFocus(e) {
  if (wishDialog.classList.contains('hidden')) return;
  if (e.key === 'Escape') { e.preventDefault(); closeWish(); return; }
  if (e.key !== 'Tab') return;
  const nodes = [...wishDialog.querySelectorAll(FOCUSABLE)]
    .filter(n => !n.disabled && n.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0], last = nodes[nodes.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !wishDialog.contains(active))) {
    e.preventDefault(); last.focus();
  } else if (!e.shiftKey && (active === last || !wishDialog.contains(active))) {
    e.preventDefault(); first.focus();
  }
}
$('wish-open').addEventListener('click', openWish);
$('wish-open-2').addEventListener('click', openWish);
$('wish-close').addEventListener('click', closeWish);
wishDialog.addEventListener('click', (e) => {
  if (e.target === wishDialog) closeWish();
});
document.addEventListener('keydown', trapWishFocus);
$('wish-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const msg = normalizeWishText($('wish-message').value, WISH_LIMIT.message);
  const from = normalizeWishText($('wish-from').value, WISH_LIMIT.from);
  applyWish(msg, from);
  particles.triggerBurst(new THREE.Vector3(0, 6.4, 0), elapsed);
  music.chime();
  closeWish();
  toast(msg ? '心愿已点亮，祝福链接已生成 ✨' : '已恢复默认祝福');
});

// 非安全上下文 / 权限被拒时用 execCommand 兜底，保证本地预览也能复制
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 落到下方兜底 */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* 不支持时提示手动复制 */ }
  ta.remove();
  return ok;
}
$('copy-link').addEventListener('click', async () => {
  toast(await copyText(location.href) ? '分享链接已复制，发给 Ta 吧' : '请直接复制浏览器地址栏链接');
});

let toastTimer;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// 点击树顶星触发烟花
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!introDone) return;
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(tree.starGroup, true);
  if (hit.length > 0) {
    particles.triggerBurst(new THREE.Vector3(0, 10.1, 0), elapsed);
    music.chime();
    toast('星星听见了你的愿望 ✨');
  }
});

// 截图保存：在 composer.render() 的同一帧同步拷贝画面，无需常开 preserveDrawingBuffer
let captureRequested = false;
$('shot').addEventListener('click', () => {
  if (contextLost) { toast('画面恢复后再截图'); return; }
  captureRequested = true;
});

// 按可用宽度逐字断行，最多 maxLines 行，超出的部分用省略号收尾
function wrapWishText(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (line && ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line);
      line = ch;
      if (lines.length === maxLines) break;
    } else {
      line += ch;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && lines.join('').length < text.length) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = last + '…';
  }
  return lines;
}

function downloadCanvas(canvas) {
  const trigger = (href, revoke) => {
    const a = document.createElement('a');
    a.download = 'christmas-tree-wish.png';
    a.href = href;
    // 部分浏览器要求元素在文档中才会触发下载
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revoke) setTimeout(() => URL.revokeObjectURL(href), 60000);
    toast('圣诞树截图已保存');
  };
  if (canvas.toBlob) {
    // 异步编码，避免高 DPI 大图走 toDataURL 生成几十 MB base64 并阻塞主线程
    canvas.toBlob((blob) => {
      if (blob) trigger(URL.createObjectURL(blob), true);
      else toast('截图保存失败，请重试');
    }, 'image/png');
  } else {
    trigger(canvas.toDataURL('image/png'), false);
  }
}

function composeScreenshot() {
  const w = renderer.domElement.width;
  const h = renderer.domElement.height;
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  ctx.drawImage(renderer.domElement, 0, 0);
  // 横屏按短边、竖屏按宽度取排版基准，两种比例的截图文字都能保持合适字号
  const portraitShot = h > w;
  const scale = (portraitShot ? w : Math.min(w, h)) / (portraitShot ? 620 : 1000);
  ctx.save();
  ctx.scale(scale, scale);
  const W = w / scale, H = h / scale;
  // 竖屏文字区横跨大半幅宽度，暗色背板相应左移，保证长祝福始终有足够对比度
  const gradStart = portraitShot ? W * 0.12 : W * 0.55;
  const grad = ctx.createLinearGradient(gradStart, 0, W, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(gradStart, 0, W - gradStart, H);
  ctx.textAlign = 'right';

  // 长祝福先收敛字号，再自动换行；行数增加时标题随之上移，始终不重叠
  const wishText = $('wish-line1').textContent;
  const maxWidth = W * (portraitShot ? 0.82 : 0.46);
  const maxLines = portraitShot ? 5 : 4;
  let wishSize = 26;
  const setWishFont = () => { ctx.font = wishSize + 'px "Songti SC", "Noto Serif SC", serif'; };
  setWishFont();
  while (ctx.measureText(wishText).width > maxWidth * (maxLines - 0.2) && wishSize > 13) {
    wishSize -= 2;
    setWishFont();
  }
  const lines = wrapWishText(ctx, wishText, maxWidth, maxLines);
  const lineH = wishSize * 1.55;
  const firstBaseline = H - 130 - (lines.length - 1) * lineH;
  ctx.fillStyle = '#fff4f8';
  // 花体字在不同系统上的 fallback 宽度差异很大，按可用宽度自适应，避免竖屏截图左侧被裁
  let titleSize = 64;
  const setTitleFont = () => { ctx.font = `italic ${titleSize}px "Brush Script MT", "Segoe Script", cursive`; };
  setTitleFont();
  while (ctx.measureText('Merry Christmas').width > W - 160 && titleSize > 34) {
    titleSize -= 4;
    setTitleFont();
  }
  ctx.fillText('Merry Christmas', W - 80, firstBaseline - lineH - 36);
  setWishFont();
  lines.forEach((ln, i) => ctx.fillText(ln, W - 80, firstBaseline + i * lineH));
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText($('wish-line2').textContent, W - 80, H - 92);
  ctx.restore();
  downloadCanvas(out);
}

// ---------- 自适应 ----------
function onResize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setPixelRatio(Math.min(devicePixelRatio, quality.dpr));
  composer.setSize(w, h);
  const nowPortrait = w / h < 0.85;
  if (nowPortrait !== portrait) {
    portrait = nowPortrait;
    lookTargetY = portrait ? 3.9 : 4.9;
    endCam.set(0, portrait ? 6.0 : 5.6, portrait ? 26 : 18.2);
    startCam.set(0, portrait ? 8.0 : 6.8, portrait ? 34 : 26);
    if (introDone) {
      camera.position.copy(endCam);
      controls.target.set(0, lookTargetY, 0);
    }
  }
}
addEventListener('resize', onResize);

// ---------- 主循环 ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.06);
  if (contextLost) return;
  elapsed += dt * motionScale;
  if (!introDone) {
    introTime += dt;
    if (introTime >= INTRO_DURATION) finishIntro();
  }
  const state = getState();
  const pr = renderer.getPixelRatio();

  if (!introDone) {
    const k = ease(introTime / INTRO_DURATION);
    camera.position.lerpVectors(startCam, endCam, k);
    controls.target.set(0, lookTargetY, 0);
    camera.lookAt(controls.target);
  } else {
    controls.update();
  }

  skyMat.uniforms.uTime.value = elapsed;
  coreLight.intensity = (12 + Math.sin(elapsed * 2.1) * 2.5) * state.reveal;
  tree.update(elapsed, state, camera);
  particles.update(elapsed, state, pr);
  gradePass.uniforms.uTime.value = elapsed;
  composer.render();
  // 与渲染处于同一任务，drawing buffer 尚未被合成器清空，可直接拷贝
  if (captureRequested) {
    captureRequested = false;
    composeScreenshot();
  }
}

$('loading').classList.add('done');
autoStartMusic();
animate();
