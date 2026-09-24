# AXIS-STAR · Personal Universe · V1.3

版本变更见 [更新日志](CHANGELOG.md)。

原生 Vite + TypeScript strict + Three.js 实时个人宇宙。全屏固定舞台以一套主粒子系统连接五幕，另有双语问候粒子与常驻背景星尘；原生滚动驱动，可平滑倒放。

## 启动

```powershell
npm install
npm run build
npm run preview -- --port 4173
```

预览：`http://127.0.0.1:4173/`。开发：`npm run dev`。生产发布文件在 `dist/`，可部署至静态托管；本次仅提供本地预览。

## 内容与配置

- `src/config/site.ts`：七个真实外链、双语问候、五幕文案、品牌资源、字体集中配置。正文采用自托管 Space Grotesk，标题字体栈为 `'Amiri', 'LXGW WenKai TC', 'KaiTi', Georgia, serif`。字体来源、OFL 许可和替换步骤见 `public/fonts/README.md`。个人简介占位仅保存在配置中，不对访客显示。
- `src/config/timeline.ts`：五幕区间与调试定位点。
- `src/experience/particles/`：一个 `THREE.Points`，GPU 插值 scatter → Earth → galaxy → exact AXIS → quiet footer；晶体内部微粒继续使用这批粒子。
- `src/experience/earth/`：本地大陆数据、地球深度表面与大气层。
- `src/ui/ParticleGreeting.ts`：Canvas 2D 双语标题，两套离屏文字 mask、索引取模映射、共享粒子与全局 morph 进度。V1.3 按新需求采用屏幕平面标题，替换 V1.2 的三维问候环绕与地球遮挡。
- `src/experience/AmbientStars.ts`：独立常驻星尘，保持低密度、深度、缓慢漂移及微弱闪烁，不参加五幕主体变形。
- `src/experience/CrystalConstellation.ts`：七个不规则晶体、独立空间位置、轻微旋转、射线悬停、移动端构图。
- `src/experience/GlassReveal.ts`：离屏渲染、光学开场；完成后绕过后处理。
- `src/interaction/`、`src/ui/`：阻尼滚动、指针、五幕说明、语义链接、加载和原始 Axis 字标页脚。
- `public/assets/`：三份原始素材的完整副本及生成的粒子目标；原文件没有修改。
- `scripts/generate-*.ts`：构建时从 PNG alpha 和本地 Natural Earth 数据生成 60,000 组目标。无需运行时外链资源；地理数据出处见 `scripts/data/README.md`。

## 交互与降级

鼠标或触控滚动控制叙事。Tab 可进入晶体与页脚链接，开头提供键盘“Skip to links”。链接在新标签页打开。减少动态效果时使用静态构图淡入淡出；WebGL2 不可用或上下文丢失时保留双品牌图和全部链接。

资源就绪后，同一标签页会话首次进入播放约 3 秒入场：原始 AXIS 标志与星尘 → 玻璃光圈 → 粒子汇聚成地球。独立入场时钟不改写滚动进度；提前滚动会加速完成，再平滑接管已收到的滚动目标。减少动态、恢复到已滚动位置及同会话重载跳过入场。

第二幕默认显示“你好，我是 STAR”；鼠标进入标题画布后，粒子错峰重组为 “Hello, I am STAR”，离开后恢复中文。全局 morph 系数 0.07，粒子相位 `seed * 0.25`，位置阻尼 0.55（按 60Hz 时间步归一化）。110px 范围的分层排斥与 1.6–2.2px 微漂浮保持文字活性；触屏不模拟悬停。

标题每次进入第二幕或重回视口时，从散射位按 0–420ms 延迟和 easeOutCubic 聚合。Canvas 出视口、第二幕结束、页签隐藏时停止自身 rAF；ResizeObserver 重建立即补绘。减少动态直接绘制成形中文静态帧，不运行动画循环。真实 `sr-only h1` 包含两种文案，Canvas 2D 不可用时显示该文本。

桌面指针在局部范围内产生旋转、吸引、暗核与亮环，移开后阻尼恢复。背景星尘微弱响应、地球适度响应、银河最强、AXIS 成形时减弱；晶体悬停、链接焦点、触屏及减少动态效果模式优先关闭引力。五幕边界为 22%、42%、62%、88%，晶体稳定可交互范围仍为 73%–90.5%。总滚动长度保持 700svh。

初始粒子数：桌面高档 52,000／中档 34,000／低档 22,000，移动端 10,000–14,000。DPR 上限桌面 2、移动端 1.35。持续帧率不足依次降低粒子数、DPR、玻璃处理、晶体材质、闪烁，保留所有五幕。页面隐藏后暂停渲染。

标题离屏采样阈值为 alpha > 40，字重 500，自动缩放至容器宽度的 92% 内；粒子数严格等于两套目标点数的较大值，按索引取模对应目标。仅初始化、字体迟到或尺寸改变时重建，绘制循环复用粒子。`fonts.ready` 与 1.5 秒超时竞速，慢字体先使用回退栈，加载完成后重新采样。背景星尘上限 1,800／移动端 650，继续随 WebGL 画质调整。

## 验证

```powershell
npm run check
npm run build
# 保持 preview 服务运行，在另一终端执行：
npm run test:browser
npm run test:performance
# 另测低档笔记本配置及移动端模拟（同一台电脑的 GPU）：
$env:QA_PROFILE='laptop'; npm run test:performance
$env:QA_PROFILE='mobile'; npm run test:performance
Remove-Item Env:QA_PROFILE
```

自动浏览器测试使用独立 headless Edge；其他 Chromium 路径可用 `QA_BROWSER` 指定，服务地址可用 `QA_URL` 指定。报告与截图输出到 `output/playwright/`。验证范围、性能测量边界见 `docs/qa.md`。

`?debug=1` 显示进度、当前幕、rAF 帧率、粒子档位和 DPR；按 1–5 跳到对应幕。调试接口另提供标题 morph、目标点数、入场次数、绘制次数和运行状态，以及 WebGL 异步 GPU timer query；该 GPU 时间不包含 Canvas 2D 标题。正常页面不启用 GPU 计时或显示调试内容。`?fallback=1` 用于检查降级页。重看地球入场可在开发者工具清除 `sessionStorage` 的 `axis-intro-v1.2` 后回到页首重载。

正式字体尚待提供；手机尺寸验证来自桌面浏览器模拟，实际手机 GPU 表现需真机复核。未经本地测试的外部站点可用性不属于链接激活测试的结论。
