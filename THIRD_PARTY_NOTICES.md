# Third-party notices

本仓库的生成文件打包了以下第三方内容。各项目的完整许可文本见其上游仓库。

## three.js

- 用于：`javascripts/discourse/lib/cad-workbench-geometry.js`（打包后的 three.js 子集）
- 来源：https://github.com/mrdoob/three.js
- 许可：MIT

## Lucide

- 用于：`javascripts/discourse/lib/cad-workbench-icons.js`
- 来源：https://github.com/lucide-icons/lucide
- 许可：ISC

## 格式加载器（`assets/`，0.10.0 起）

- `assets/cad-formats.js`：three.js r185 及其 `examples/jsm` 中的加载器（FBX、PLY、3MF、USD、Collada、3DS、VOX、G-code、3DM、GLTF、DRACO）、meshoptimizer 解码器和 fflate。来源 https://github.com/mrdoob/three.js ，许可 MIT（meshoptimizer MIT，fflate MIT）。
- `assets/rhino3dm.js`、`assets/rhino3dm.wasm`：rhino3dm 8.35.0，未修改。来源 https://github.com/mcneel/rhino3dm ，许可 MIT。
- `assets/cad-formats-ifc.js`、`assets/web-ifc.wasm`：web-ifc 0.0.81，未修改，打包进 `cad-formats-ifc.js`。来源 https://github.com/ThatOpen/engine_web-ifc ，许可 MPL-2.0；源码见上游仓库和 npm 包 `web-ifc`。

## 键盘渲染页（`assets/kb-render.js`，0.15.0 起）

- three.js r185 及 `examples/jsm` 中的 OrbitControls、RoomEnvironment、GLTFLoader、STLLoader。来源 https://github.com/mrdoob/three.js ，许可 MIT。
- RAL Classic 色值表（`src/kb-render/ral-classic.json`）：取自 npm 包 `ral-colors` 1.0.1（https://github.com/ieskudero/ral-colors ），许可 MIT。RAL 是 RAL gGmbH 的商标，屏幕色值只是近似。
- 键帽网格（`src/kb-render/cherry-caps.json`）：按 KeyV2（https://github.com/rsheldiii/KeyV2 ，GPL-3.0）公开的 Cherry 尺寸参数，仿照 OPK（https://github.com/cubiq/OPK ，Apache-2.0）的建模步骤，用 CadQuery 自行生成；没有复制两者的代码或模型文件。
- STEP / IGES 转换在运行时加载插件已发布的 occt-import-js（`/plugins/discourse-moaclab-tools/viewer/v055/`），本组件不包含它。

## Matrix 键帽资料（0.22.4 起）

- 用于：`src/kb-render/gmk-matrix.json`（GMK 套装的字母 / 修饰 / 点缀色号，由 `scripts/build-gmk-matrix.py` 提取）和 `src/kb-render/index.js` 里的 GMK 色号表（色号和 hex）。
- 来源：https://matrixzj.github.io/docs/gmk-keycaps/ （https://github.com/matrixzj/matrixzj.github.io ）
- 许可：CC BY-NC-ND 4.0，Copyright © Matrix Zou
- 0.22.7 起：资料里用 Pantone 写的色号，按 Pantone 官网 color finder 公布的 sRGB 换算（社区整理的数据 https://gist.github.com/jonmchan/5919468a189eaf036f134f963137ccb2 ，TCX 色号用 npm 包 pantone-tcx 的数据，ISC，Copyright © 2025 Pedro Duque；均只在生成时读取，不打包），少数缺的查 https://www.colorxs.com/ 。Matrix 色号表外的 GMK 色号（WS2、GR4 等）、资料留空的格子，从 Matrix 仓库里该套的色卡图或渲染图取样，取样位置写在脚本 EXTRA / OVR 注释里。Pantone® 是 Pantone LLC 的商标，这里的颜色只是屏幕近似值。
