# ✦ 星夜圣诞树 · Interactive Christmas Tree

一棵**实时 3D、可交互、可许愿、可分享**的圣诞树。参考短视频中「深空紫黑 + 玫红发光粒子 + 螺旋光带 + 心形树顶」的视觉语言，用 WebGL 重新做成了可自由旋转、可定制、可送给某个人的网页作品。

纯静态站点，零构建、零后端、Three.js 依赖已本地化，上传 GitHub 后开启 GitHub Pages 即可获得外网可访问链接。

---

## ✨ 相比参考视频的升级

| 维度 | 参考视频 | 本作品 |
|---|---|---|
| 形态 | 预渲染的 22 秒视频 | 实时 3D 渲染，可 360° 拖拽旋转、滚轮缩放 |
| 树体 | 粒子组成的平面感锥形 | 程序化 3D 分形枝条 + 数千片独立松针 + 星尘 + 灯串 + 极光丝带 |
| 光影 | 单一玫红发光 | UnrealBloom 泛光 + 胶片颗粒 / 暗角 / 色差后期，4 套主题可切换 |
| 声音 | 视频原声 | Web Audio 实时合成的八音盒《Jingle Bells》《Silent Night》 |
| 互动 | 无 | 许愿烟花、点击树顶星触发星光、祝福链接分享、高清截图 |
| 适配 | 固定 16:9 | 桌面 / 手机竖屏自适应，三档画质，支持减少动态效果 |

## 🎁 功能一览

- **开场演出**：能量光环汇聚 → 星尘聚合 → 松针逐层生长 → 灯串点亮 → 树顶星与心形浮现（可跳过 / 重播）
- **4 套光影主题**：玫瑰夜曲（致敬参考）、翡翠鎏金、极光冰晶、午夜星蓝
- **实时物理感细节**：松针微风摆动、灯珠呼吸闪烁、雪花飘落、花瓣光片绕树公转、地面光晕涟漪、礼物盒发光棱边
- **八音盒音乐**：默认自动开启，纯代码合成，无需音频文件、无版权风险；若浏览器拦截自动播放，首次点击页面任意处即自动响起，也可随时暂停/切换曲目
- **许愿与分享**：写下祝福生成专属链接（`#wish=...&from=...`），对方打开即可看到你的祝福，并伴随星光爆发
- **截图留念**：一键导出带祝福文案的 PNG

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

> 项目已包含 `.nojekyll`，所有 Three.js 模块都在 `vendor/` 中，不依赖任何 CDN 或构建工具。
> `index.html` 中的 Google Fonts 仅用于增强花体字效果，加载失败时会自动回退到系统手写字体，不影响渲染；若需完全离线可删除那两行 `<link>`。

## ⚙️ 自定义

- **换主题 / 改配色**：编辑 `src/config.js` 中的 `THEMES`，可调整松针、主色、辅色、光晕、背景渐变
- **改默认祝福语**：编辑 `src/config.js` 中的 `DEFAULT_WISH`
- **换音乐**：编辑 `src/audio.js` 中的 `MELODIES`（MIDI 音高 + 拍数）
- **调树形与开场节奏**：`src/config.js` 的 `TREE`、`src/main.js` 的 `INTRO_DURATION`
- **通过 URL 预设**：`?theme=emerald&quality=high#wish=祝圣诞快乐&from=小明`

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
└── vendor/               # 本地化的 Three.js 0.170.0 及所需插件
```

## 🧩 兼容性

支持 Chrome / Edge / Safari / Firefox 等现代浏览器（需 WebGL2 与 ES Module + importmap）。移动端建议选择「中」或「低」画质以获得更流畅帧率。

## 📄 License

MIT — 自由使用、修改与分享，保留版权声明即可。愿这棵点亮的小树，替你温暖某个人。
