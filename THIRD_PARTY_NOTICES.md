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
