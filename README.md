<div align="center">

<img src="public/assets/axis-alt.png" alt="AXIS Emblem" width="84" />

# AXIS-STAR Visual Space

**From Classical Form to Cosmic Execution · 从古典艺术到宇宙星辰，从思考到实现**

[![Three.js](https://img.shields.io/badge/Three.js-0.180-1c1915?style=flat-square&logo=threedotjs&logoColor=dbb368)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-1c1915?style=flat-square&logo=typescript&logoColor=dbb368)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-1c1915?style=flat-square&logo=vite&logoColor=dbb368)](https://vitejs.dev/)
[![Performance](https://img.shields.io/badge/Desktop-165%20FPS-1c1915?style=flat-square&labelColor=281f17&color=9e7838)](#性能与自动化验收)
[![Zero Remote](https://img.shields.io/badge/Runtime%20Requests-0%20External-1c1915?style=flat-square&labelColor=281f17&color=9e7838)](#工程特性)

<br />

<img src="docs/preview/01-hero-seraph.webp" alt="AXIS-STAR Act I — Winged Seraph inside Dark Florentine Pantheon" width="100%" />

</div>

---

## 理念与叙事

**AXIS-STAR Visual Space** 是独立开发者 **STAR（Axis）** 的个人技术艺术视觉中转站。整站采用单一 WebGL2 全屏画布与一镜到底五幕电影运镜，将「古典雕塑的人文凝视」与「深空宇宙的工程实现」串联为一条连续轴心（**AXIS**），最终收束于七个外部个人坐标入口。

- **暗调佛罗伦萨人文美学**：放弃廉价荧光暗黑与素白模板，以低环境光卡拉瓦乔侧逆光、皮拉内西《万神殿》巨柱铜版画、休伯特·罗伯特《卢浮宫大画廊》、帕尼尼万神殿藻井、达·芬奇《维特鲁威人》金笔手稿与 1660《和谐大宇宙》鎏金星图共同构筑厚重的古典明暗层次。
- **无界影院交互**：移除顶部导航栏与侧边进度条，仅保留右上角 `36px` 声波开关与底边 `1px` 进度发丝及 5 颗微星点，将 98% 画面让给 3D 雕塑、粒子演化与星海长廊。

---

## 五幕视觉巡览

| 篇章 | 实机渲染 | 叙事与视觉核心 |
| :--- | :---: | :--- |
| **Opening & Act I**<br/>`ORIGIN` · 古典原点 | <img src="docs/preview/01-hero-seraph.webp" width="380" alt="Act I" /> | 暗调黄金中轴开闸加载仪式同步触发 3D 云海升腾推镜；真 3D 精修胜利女神矗立于 1:1 新版 3D 倒角金属 Axis 圣环与皮拉内西万神殿柱廊之间。 |
| **Transition**<br/>`MORPH` · 粒子形变 | <img src="docs/preview/02-seraph-morph.webp" width="380" alt="Morph" /> | 零新增下载体积实时采样 42,000 点胜利女神 3D 表面，羽翼燃金风化为巴洛克黄金粒子旋涡，伴随加速穿云镜头在半空逆向结晶凝聚为大卫实体（支持双向可逆滚动）。 |
| **Act II**<br/>`DAVID` · 大卫凝视 | <img src="docs/preview/03-david-orbit.webp" width="380" alt="Act II" /> | 丹麦国家美术馆（SMK）10 万面真 3D 扫描《米开朗基罗大卫头像》（Meshopt 量化压缩至 `0.80 MB` + 2K 法线/AO）执行 140° 电影级绕飞，背景融汇万神殿藻井与 1660 鎏金天球星图。 |
| **Act III**<br/>`ECLIPSE` · 创世日蚀 | <img src="docs/preview/04-eclipse-cosmos.webp" width="380" alt="Act III" /> | 大卫二次风化为星流；经外绘补全的米开朗基罗《创造亚当》完整双臂自画面左右边缘伸出，在 3D Axis 圣环中心 1mm 处引爆炙烈日冕，由暖古铜人文暗殿骤然跃迁入深空银河。 |
| **Act IV & V**<br/>`ARCHIVE` & `CONNECT` | <img src="docs/preview/05-constellation.webp" width="380" alt="Act V" /> | 第四幕在 ESO 实拍深空银河前悬浮 6 幅 WebGL 弯曲画廊与黑洞引力场；第五幕收束为真 3D 倒角金属 `Axis` 字标（含弧尖北极星扫光）与 7 颗无界交互式天球星图坐标。 |

---

## 工程特性

- **统一 WebGL2 渲染管线**：`Three.js` + `postprocessing`（Selective Bloom + Vignette + ACES Filmic ToneMapping + 桌面端线性浮点色彩空间校正）+ `Lenis` 物理惯性滚动 + `GSAP` 遮罩排版揭示与微磁吸触感 + Web Audio 大教堂卷积混响空间声景。
- **两级渐进式流式加载 & 零运行时外链**：
  - 首屏仅阻塞第一幕核心资产（约 `2.7 MB`）即可极速开闸，Act II–IV 大卫雕塑、粒子点云与 6 幅画廊在后台静默流式挂载并支持单资源故障隔离；
  - Vite 按 `three-core` / `three-addons` / `postfx` / `motion` / `index` 精细分包，业务主包仅 `42.2 kB` gzip；
  - `david.glb`：`11.35 MB` 10 万面 OBJ → Meshopt + Quantize 压缩至 **`0.80 MB`**；
  - `seraph.glb`：`14.5 MB` FBX 经保边 Taubin 平滑降噪 → Meshopt 压缩至 **`1.38 MB`**；
  - 全部字体子集（`Cormorant Garamond` / `Noto Serif SC` / `JetBrains Mono` / `Inter`）、公有领域古典壁画、画廊影像、OG 分享封面与 3D 模型 100% 本地自托管，运行时 `0` 外部网络请求。
- **完备降级与无障碍**：支持 `prefers-reduced-motion`、键盘 Skip Link / `ESC` / 左右键切换鉴赏，以及无 WebGL 环境自动切换至深空黑曜石可访问外链页（`?fallback=1`）。

---

## 项目结构

```text
axis-star/
├── index.html                      # 无界影院单页入口（极简声波开关 + 底边发丝进度）
├── public/
│   ├── assets/                     # Axis 原始品牌资产（完整保留）
│   ├── fonts/                      # 自托管 WOFF2 字体子集与许可清单
│   ├── gallery/                    # 第四幕 6 幅画廊 WebP 影像（可 10 秒替换）
│   └── v2/                         # 压缩 3D GLB、2K PBR 贴图、粒子点云与古典馆藏底图
├── scripts/
│   ├── prepare-v2-fonts.mjs        # 生成自托管中英文字体子集
│   ├── prepare-v2-assets.mjs       # 制备《创造亚当》透明精切双手与粒子点云
│   ├── prepare-v21-assets.mjs      # 3D 模型平滑/Meshopt 压缩、巴洛克云抠图与壁画本地化
│   └── qa-v2.mjs                   # Playwright 多视口渲染、零外链、内存与帧率回归脚本
├── src/
│   ├── audio/AmbientAudio.ts       # Web Audio 昼夜演化环境音与星鸣微效
│   ├── config/                     # site.ts / timeline.ts / gallery.ts / quality.ts
│   ├── director/                   # ScrollDirector.ts (Lenis) / CameraDirector.ts (五幕运镜)
│   ├── interaction/                # PointerController.ts (微视差与深空黑洞引力输入)
│   ├── scene/                      # Stage / ClassicalTemple / AxisEmblem3D / AxisWordmark3D /
│   │                               # SeraphSculpture / DavidStage / EclipseHands / CosmicParticles /
│   │                               # StarfieldGallery / ConstellationStage / PostPipeline / shaders
│   └── ui/                         # Loader / ChapterHud / GalleryOverlay / Footer / CustomCursor
├── CHANGELOG.md                    # 完整语义化版本演进日志（V1.0 -> V2.5）
└── docs/                           # 架构说明、QA 记录与 README 实拍预览图
```

---

## 快速启动

```powershell
npm install
npm run build
npm run preview -- --port 4173
```

- 开发模式：`npm run dev`
- 本地预览：`http://127.0.0.1:4173/`
- 调试快跳：`http://127.0.0.1:4173/?debug=1`（按数字键 `1–9` 瞬跳五幕与粒子形变关键帧，实时展示 FPS、粒子数与 Draw Calls）
- 无 WebGL 降级页：`http://127.0.0.1:4173/?fallback=1`

### 10 秒替换第四幕个人画廊作品

1. 将你的作品或摄影图放入 `public/gallery/`（推荐 WebP，建议 `4:5` 竖构图如 `960×1200`）；
2. 修改 [src/config/gallery.ts](src/config/gallery.ts) 中对应条目的 `image`、`title`、`titleZh`、`era`、`note`、`noteZh` 与可选直达外链 `url`（填入后鉴赏浮层自动显示 `VISIT ↗` 按钮）即可即时生效。

### 资产制备与验收脚本

```powershell
npm run prepare:fonts   # 重新生成自托管 WOFF2 字体子集
npm run prepare:assets  # 重新制备《创造亚当》双手透明切割与基础粒子点云
npm run prepare:v21     # 重新压缩 3D 雕塑 GLB、2K PBR 贴图与古典背景资产
npm run check           # TypeScript strict 类型检查
npm run build           # 生产环境构建
npm run test:v2         # Playwright 全视口视觉、交互、零外链与性能回归（需先启动 preview）
```

---

## 性能与自动化验收

在 Windows / Headless Edge 158 下运行 `npm run test:v2` 实测结果：

- **渲染帧率（1440×900，60 帧实采）**：**`165.1 FPS`**（中位帧耗时 `6.1 ms` / P95 `6.1 ms`）
- **多视口回归**：`1440×900` / `1920×1080` / `390×844` × 10 关键帧 `0` 横向溢出、`0` 控制台报错、`0` 运行时外部请求
- **交互与健壮性**：黑洞引力场强度 `0.919`、画廊鉴赏态打开/关闭、反向滚动显存无泄漏与昼夜变量复位、7 个外链完整度与安全属性校验及 `?fallback=1` 全部通过（`failures: []`）。

完整演进记录请参阅 [CHANGELOG.md](CHANGELOG.md)。
