# ✦ 星夜圣诞树 · Interactive Christmas Tree

一棵**实时 3D、可交互、可许愿、可分享**的圣诞树。以深空紫黑与玫红发光粒子为基调，辅以螺旋光带与心形树顶，用 WebGL 打造成可自由旋转、可定制、可送给某个人的网页作品。

纯静态站点，零构建、零后端、Three.js 依赖已本地化，上传 GitHub 后开启 GitHub Pages 即可获得外网可访问链接。

---

## About

这是一棵写给重要之人的星夜圣诞树：深空紫黑的底色里，玫红粒子聚合成树，螺旋光带绕树缓缓流转，心形与星芒在树顶呼吸。它不是一段固定的画面——你可以自由旋转视角、切换四套光影、打开八音盒，写下一句心愿，再把带着祝福的链接送给某个人。

作品基于 WebGL / Three.js 实时渲染，纯静态、零后端，代码完全开放（MIT），可自由部署与改造。

**在线地址**：https://userguan.github.io/christmas-tree/

## ✨ 作品亮点

| 维度 | 本作品 |
|---|---|
| 形态 | 实时 3D 渲染，可 360° 拖拽旋转、滚轮缩放 |
| 树体 | 程序化 3D 分形枝条 + 数千片独立松针 + 星尘 + 灯串 + 极光丝带 |
| 光影 | UnrealBloom 泛光 + 胶片颗粒 / 暗角 / 色差后期，4 套主题可切换 |
| 声音 | Web Audio 实时合成的八音盒《Jingle Bells》《Silent Night》 |
| 互动 | 许愿烟花、点击树顶星触发星光、祝福链接分享（自动同步主题与画质）、横竖屏分别排版的高清截图 |
| 适配 | 桌面 / 手机竖屏自适应，三档画质并按设备自动选档，超长祝福自动收敛排版，完整支持 `prefers-reduced-motion`，WebGL 上下文丢失可自动恢复 |
| 离线 | 字体与 Three.js 全部本地化，页面不发起任何外网请求 |

## 🎁 功能一览

- **开场演出**：能量光环汇聚 → 星尘聚合 → 松针逐层生长 → 灯串点亮 → 树顶星与心形浮现（可跳过 / 重播）
- **4 套光影主题**：玫瑰夜曲、翡翠鎏金、极光冰晶、午夜星蓝
- **实时物理感细节**：松针微风摆动、灯珠呼吸闪烁、雪花飘落、花瓣光片绕树公转、地面光晕涟漪、礼物盒发光棱边
- **八音盒音乐**：默认自动开启，纯代码合成，无需音频文件、无版权风险；若浏览器拦截自动播放，首次点击页面任意处即自动响起，也可随时暂停/切换曲目（新曲目立即接续，无旧音符拖尾）
- **许愿与分享**：写下祝福生成专属链接（`#wish=...&from=...`），对方打开即可看到你的祝福并伴随星光爆发；切换主题 / 画质后链接会自动带上当前配置，超长或含控制字符的链接会自动收敛为规范短链接
- **截图留念**：一键导出带祝福文案的 PNG（异步编码，不阻塞画面），长文案自动缩放换行，横屏 / 竖屏分别排版

## 🚀 本地运行

因为使用了 ES Module，需要 HTTP 服务，不能直接双击 `index.html` 以 `file://` 打开。

```bash
cd christmas-tree
python -m http.server 8000
# 浏览器打开 http://127.0.0.1:8000
```

或使用 Node：

```bash
npx serve .
```

## 🌐 部署到 GitHub Pages（外网访问）

1. 在 GitHub 新建公开仓库，例如 `christmas-tree`。
2. 把本目录**全部文件**（含 `vendor/`、`src/`、`index.html`、`styles.css`、`.nojekyll`）上传到仓库根目录：

   ```bash
   git init
   git add .
   git commit -m "feat: interactive 3D christmas tree"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/christmas-tree.git
   git push -u origin main
   ```

3. 仓库 **Settings → Pages → Build and deployment**：
   - Source 选择 `Deploy from a branch`
   - Branch 选择 `main`、文件夹选择 `/ (root)`，点击 Save
4. 等待约 1 分钟，即可通过 `https://<你的用户名>.github.io/christmas-tree/` 在外网访问。

> 项目已包含 `.nojekyll`，Three.js 模块与花体字都在 `vendor/` 中，**零外网请求、零构建、零 CDN**。中文使用系统衬线字体栈，无需下载字体文件。

## ⚙️ 自定义

- **换主题 / 改配色**：编辑 `src/config.js` 中的 `THEMES`，可调整松针、主色、辅色、光晕、背景渐变
- **改默认祝福语**：编辑 `src/config.js` 中的 `DEFAULT_WISH`
- **换音乐**：编辑 `src/audio.js` 中的 `MELODIES`（MIDI 音高 + 拍数）
- **调树形与开场节奏**：`src/config.js` 的 `TREE`、`src/main.js` 的 `INTRO_DURATION`
- **通过 URL 预设**：`?theme=emerald&quality=high#wish=祝圣诞快乐&from=小明`；在页面内切换主题 / 画质后，地址栏会自动同步当前配置，直接复制当前链接即可分享同款画面
- **画质选档**：不带 `quality` 参数时，会依据屏幕短边、CPU 核心数与内存自动选「高 / 中 / 低」；小屏或低性能设备默认「中」，小屏且低性能为「低」。带参数时以参数为准
- **减少动态效果**：系统开启「减少动态效果」后，开场缩短、默认不自转，雪花 / 花瓣 / 光带 / 星尘 / 闪烁等全部动画统一降速，UI 过渡同步收敛；运行中修改系统设置，动效与自转速度会即时调整

## 📁 目录结构

```text
christmas-tree/
├── index.html            # 页面结构与 importmap
├── styles.css            # 玻璃拟态 UI 与响应式布局
├── .nojekyll             # GitHub Pages 配置
├── LICENSE               # MIT
├── src/
│   ├── config.js         # 主题、画质、默认祝福与 URL 参数
│   ├── shaders.js        # 全部自定义 GLSL 着色器
│   ├── tree.js           # 3D 树体：枝条、松针、灯串、丝带、树顶星、礼物
│   ├── particles.js      # 星尘、雪花、花瓣、深空星点、能量环、烟花
│   ├── audio.js          # Web Audio 八音盒合成器
│   └── main.js           # 场景、后期处理、开场时间线与交互
└── vendor/               # 本地化的 Three.js 0.170.0、所需插件与花体字体
    ├── fonts/            # Great Vibes (latin) woff2
    └── addons/           # 后期处理与控制器模块
```

## 🧩 兼容性

支持 Chrome / Edge / Safari / Firefox 等现代浏览器（需 WebGL2 与 ES Module + importmap）。移动端会自动选择「中」或「低」画质，也可在控制台手动切换；上下文被系统回收后会自动重建后期链路并恢复画面。

## 📄 License

MIT — 自由使用、修改与分享，保留版权声明即可。愿这棵点亮的小树，替你温暖某个人。
