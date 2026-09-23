# AXIS-STAR · Personal Universe · V1.1

版本变更见 [更新日志](CHANGELOG.md)。

原生 Vite + TypeScript strict + Three.js 实时个人宇宙。全屏固定舞台以一套主粒子系统连接五幕，另用一个共享 Shader 的 Points 构成 STAR；原生滚动驱动，可平滑倒放。

## 启动

```powershell
npm install
npm run build
npm run preview -- --port 4173
```

预览：`http://127.0.0.1:4173/`。开发：`npm run dev`。生产发布文件在 `dist/`，可部署至静态托管；本次仅提供本地预览。

## 内容与配置

- `src/config/site.ts`：七个真实外链、五幕文案、品牌资源、字体集中配置。当前采用自托管 Space Grotesk 临时字体；正式品牌字体尚未提供。字体来源、OFL 许可和替换步骤见 `public/fonts/README.md`。个人简介占位仅保存在配置中，不对访客显示。
- `src/config/timeline.ts`：五幕区间与调试定位点。
- `src/experience/particles/`：一个 `THREE.Points`，GPU 插值 scatter → Earth → galaxy → exact AXIS → quiet footer；晶体内部微粒继续使用这批粒子。
- `src/experience/earth/`、`star/`：本地大陆数据、地球深度遮挡；STAR 在字体加载后一次性采样字形，通过顶点 Shader 完成散开、聚字和三维环绕，不使用文字贴图平面。
- `src/experience/CrystalConstellation.ts`：七个不规则晶体、独立空间位置、轻微旋转、射线悬停、移动端构图。
- `src/experience/GlassReveal.ts`：离屏渲染、光学开场；完成后绕过后处理。
- `src/interaction/`、`src/ui/`：阻尼滚动、指针、五幕说明、语义链接、加载和原始 Axis 字标页脚。
- `public/assets/`：三份原始素材的完整副本及生成的粒子目标；原文件没有修改。
- `scripts/generate-*.ts`：构建时从 PNG alpha 和本地 Natural Earth 数据生成 60,000 组目标。无需运行时外链资源；地理数据出处见 `scripts/data/README.md`。

## 交互与降级

鼠标或触控滚动控制叙事。Tab 可进入晶体与页脚链接，开头提供键盘“Skip to links”。链接在新标签页打开。减少动态效果时使用静态构图淡入淡出；WebGL2 不可用或上下文丢失时保留双品牌图和全部链接。

桌面指针在局部范围内产生旋转、吸引、暗核与亮环，移开后阻尼恢复。STAR 主视觉和 AXIS 成形时减弱引力；晶体悬停、链接焦点、触屏及减少动态效果模式优先关闭引力。Act 04 占总进度 58%–88%，晶体稳定可交互范围为 73%–90.5%。总滚动长度保持 700svh。

初始粒子数：桌面高档 52,000／中档 34,000／低档 22,000，移动端 10,000–14,000。DPR 上限桌面 2、移动端 1.35。持续帧率不足依次降低粒子数、DPR、玻璃处理、晶体材质、闪烁，保留所有五幕。页面隐藏后暂停渲染。

STAR 增加最多 14,000 个粒子，移动端上限 4,200，并随主粒子档位降低数量。四字母交错采样，降低 drawRange 仍保留完整字形。所有场景共用主循环与生命周期。

## 验证

```powershell
npm run check
npm run build
# 保持 preview 服务运行，在另一终端执行：
npm run test:browser
node scripts/qa-performance.mjs
```

自动浏览器测试使用独立 headless Edge；其他 Chromium 路径可用 `QA_BROWSER` 指定，服务地址可用 `QA_URL` 指定。报告与截图输出到 `output/playwright/`。验证范围、性能测量边界见 `docs/qa.md`。

`?debug=1` 显示进度、当前幕、rAF 帧率、粒子档位和 DPR；按 1–5 跳到对应幕。调试接口另提供 STAR 数量、引力状态与异步 GPU timer query；不支持扩展时 GPU 时间为 null，不用 CPU 时间代替。正常页面不启用 GPU 计时或显示调试内容。`?fallback=1` 用于检查降级页。

正式字体尚待提供；手机尺寸验证来自桌面浏览器模拟，实际手机 GPU 表现需真机复核。未经本地测试的外部站点可用性不属于链接激活测试的结论。
