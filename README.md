# Moaclab CAD Viewer

Discourse 主题组件，在 moaclab.com 内查看 STEP、IGES、DXF、DWG、GLB、GLTF、STL、OBJ，以及 FBX、PLY、3MF、USDZ、DAE、3DS、3DM、IFC、VOX、G-code 模型，并支持在帖子里用 `[moaclab-3d]` 短代码嵌入模型。

## 依赖

组件只负责前端界面，运行依赖服务端插件 `discourse-moaclab-tools`：

- 页面路由与持久化模型 ID（`/viewer`、`/moaclab-cad/models.json`）
- 查看器资源：`/plugins/discourse-moaclab-tools/viewer/v055/`（viewer bundle、OCCT 与 Draco 的 JS/WASM）

插件不在或版本不匹配时，组件无法加载模型。

嵌入模式（`embed=1`，帖子里的模型和资源详情弹窗）下只显示查看器本身：`body` 下其他元素（Discourse 页面、主题的底部导航或顶栏）全部隐藏。

`/viewer` 不带参数时的图纸列表由插件渲染，组件只改它的外观和入口：

- 数据来源：设置 `library_category_id` 不为 0 时，组件用 `api.modifyClass("component:moaclab-cad-library")` 改写列表的 `load()`，改为取该栏目的全部话题（排除栏目说明帖），搜索走 `/search.json` 并限定栏目；带模型的话题仍从 `/moaclab-cad/drawings.json` 取格式标签（`cad-library-source.js`）。
- 样式按 Instagram 主题的发现页网格重排，颜色用该主题的 `--ig-*` 变量，其他主题下退回 Discourse 颜色。
- 隐藏格式筛选和插件的两个头部链接，换成一个「图纸预览」按钮：选择本地文件后直接在查看器里打开（`cad-library-actions.js`）。
- 查看器里打开本地文件后显示「发帖分享」。**源文件不离开浏览器**：3D 模型用 `cad-glb-export.js` 把当前显示的网格写成 GLB（只有三角面、法线和颜色，没有 B-rep 和原始字节），作为普通附件上传，帖子里是 `[moaclab-3d upload="upload://…" type="glb"]` 加预览图；2D 图纸（DXF / DWG）只上传 2560×1440 的预览图。需要站点设置 `authorized_extensions` 包含 `glb`。
- 可选私存原件（0.9.0，设置 `private_source_upload`，默认关闭，需要插件 `discourse-moaclab-tools` 1.7.0）：打开后，「发帖分享」旁边会出现「同时私存源文件」，作者自己决定勾不勾。勾选后原件上传到插件的 `POST /moaclab-cad/sources`，存在 `public/` 以外，帖子末尾附一条 `[moaclab-cad-private:文件名](/moaclab-cad/sources/<id>)`。只有插件设置 `moaclab_cad_source_download_groups`（默认管理员）里的人能看到「下载源文件」，其他人看不到这条链接，直接访问也会被服务端拒绝（403）。
- 本地「预览」不向服务器发送任何内容；只有点「发帖分享」才上传上面的网格和图片。
- 旧版本（≤ 0.7.5）「发帖分享」把源文件存到插件的 `/moaclab-cad/models/<id>`，任何人可下载；组件不再使用这个上传接口，读取旧帖子时仍会用到。

设置 `resources_page` 打开（默认）时，`/viewer` 改为「资源」主页（`cad-resources.js`、`cad-resources-data.js`），插件的列表若有则仍在页面里但被隐藏；插件没有渲染列表时，资源主页直接显示在 `#main-outlet` 里（列表之后出现会移到它前面），`/viewer` 不再依赖插件列表才能显示：

- 页头是一张渐变卡片：栏目名、简介、资源 / 格式 / 贡献者数，两个按钮「在线预览」（打开查看器弹窗，可拖入本地文件）和「发帖分享」（`/new-topic?category_id=<栏目>`），底部一行灰色小字列出可预览的 16 种格式。
- 只有图标的标签页：全部、分享、下载。话题带「分享」「下载」一类标签时按标签归类；否则有模型或图纸文件的算下载，只有图片的算分享，其余只在「全部」里显示（`resourceKind`）。
- 4 列（窄屏 3 列）3:4 网格：有图的话题显示首图，没有图的显示为彩色文字卡片；置顶话题排在前面并带图钉；右上角格式标签；悬停显示点赞、回复、浏览和作者，带模型的话题另有「3D 预览」。
- 头像：Instagram 彩虹圈缓慢旋转，中间立方体带渐变描边并轻微转动；系统开启「减少动态效果」时静止。
- 点卡片的图片或标题直接进话题（离开前记住列表滚动位置）；悬停的「在线预览」在查看器里打开图纸。0.13.1 起去掉了帖子详情弹窗，0.13.2 起去掉页头的热门卡片和格式图例。0.13.3 起图纸页自带 Instagram 配色、字体和 1136 网格宽度，不依赖 Instagram 主题，在默认主题 Redditish 下也保持 Ins 风格（0.13.4 放宽内容列到 1200）。0.14.0 起打开资源类别页（/c/resources/9 的默认列表）直接显示图纸页，热门、排行等其他列表和带 ?list=1 的链接仍是 Discourse 原页面（设置 category_opens_viewer）。0.14.0 起图纸页头部改为 Instagram 主页式（164 渐变头像环、名称、统计、简介和格式，下方两个等宽按钮），与客制化页一致，卡片保持不变。0.14.1 起页签改为和客制化页一样的纯图标（全部、分享、下载），当前项黑色加 64px 下划线。
- 0.15.0 起新增键盘渲染页 `/viewer?mode=render`：拖入键盘图纸（STEP / IGES 用插件运行时的 occt 在浏览器里转换，也支持 GLB、STL），给零件指定上壳、下壳、配重、定位板等角色和材料、工艺、色号；配列用预设或 KLE JSON，按定位板自动对位；键帽按套装色号（RAL Classic 色表、#十六进制，内置 GMK Rudy R2）着色，外形是 GMK Cherry 尺寸的 R1–R4 键帽网格；可导出 2400×1600 PNG，键盘档案和键帽套装可存在浏览器或导出 JSON。页面代码在 `src/kb-render/`，打包成按需加载的 `assets/kb-render.js`，只在这个页面加载。 0.15.1 起按图纸自动判断配列：从定位板的 14 mm 轴孔提取键位，和 60% / 65% / 75% / TKL × WK / WKL / WK 7u / HHKB 模板比对（前后颠倒的图纸会自动翻转），键帽按对上的轴位摆放；没有轴孔时按定位板或外壳尺寸估计大小，底排需手选。 0.15.2 起键帽位置自动固定，去掉手动对位滑块：不指定角色也会在所有零件里找轴孔（板和外壳一体也可以），用孔壁拟合板面倾角和高度，键帽中心对准轴孔、底面在板面上方 6 mm；手动换配列时同样按轴孔重新对位（不再翻转图纸）。 0.15.3 起：长边沿 Y 轴画的图纸自动转正；楔形底壳的图纸自动平放在底面上（定位板水平画的也能得到正确倾角）；带卫星轴开孔的大孔也算轴位，每个键位吸附到最近的轴孔，并按行校正上下位置（适配 F 行和数字行之间没有 0.5u 间隔的板）。 0.15.4 起内置 GMK Rudy R2 套装按官方 Standard Base 原图配色（Esc、F5–F8、Enter 为海军蓝，F1–F4、F9–F12、反斜杠为 CP），金色 Esc / Enter / 方向键另列一套；导航键字符改为 Print、Scroll、Insert、Delete。 0.16.0 起：零件默认按图纸材质渲染（读取 STEP 外观名，如「铝 - 喷砂」「不锈钢 - 抛光」「黄铜 - 抛光」，没有名字的按颜色当阳极铝）；主光不再投射自阴影，只保留柔和的地面接触阴影；场景改为无缝背景纸、胡桃木桌面、毛毡桌垫、水泥台面、暗调石材，桌面材质在浏览器里程序生成，远处雾化。 0.17.0 起渲染页按新设计稿改版：全屏预览，顶部悬浮四项选择条（键盘图纸、配列、键帽、场景，带缩略图），点开是卡片面板；右上「导出渲染图」可多选视角、选比例和长边像素，一次生成多张；底部是视角和外壳快捷色；零件与材质、色号编辑、档案收进对应面板的折叠区。 0.17.1 起选择条更紧凑，标题移到左下角；画布窄于 1180 px 时去掉下拉箭头，窄于 1000 px 时隐藏标题、选择条靠左、导出按钮只留图标。 0.17.2 修复拖动预览时相机转到桌面以下或背景纸后面、画面变成一片灰：俯仰角限制在 85° 以内，平移和缩放都有边界。 0.18.0 起改成右侧呼出侧边栏（设计稿方案 A）：设置都在右侧 380 px 抽屉里，顶部是键盘、配列、键帽、场景四个页签，选项是双列卡片；打开时预览画面往左让，收起后右边缘留一条缩略图，点任一项再拉出来；右上新增全屏按钮（浏览器全屏，不支持时铺满窗口）；手机上抽屉从底部弹出。 0.18.1 起拖动可以转到下方看键盘底部（俯仰放到 170°），相机在桌面以下时自动藏起桌面和接触阴影；视角新增「底面」，导出也可选。
- 「预览」按钮是包住文件输入框的 `<label>`；选好文件后若路由没有切到 `/viewer?mode=preview`，`cad-library-actions.js` 直接改地址并触发 popstate，文件不会丢。
- 加载：骨架（页头、按钮、标签页、灰色占位）立即画出；上次的结果存在 localStorage（24 小时），再次打开时直接显示再后台刷新；栏目信息、第一页话题和模型列表同时请求，第一页一到就显示，后面的页和格式标签随后补上。
- 数据只用 Discourse 公开 JSON（`/c/<id>/show.json`、`/c/<slug>/<id>/l/latest.json` 全部页、`/moaclab-cad/drawings.json`），当前标签页写在网址参数 `tab` 里。

这些规则依赖插件的组件名 `moaclab-cad-library`、它的 `load()` / `drawings` / `nextBefore` 等字段和类名（`moaclab-cad-library__*`、`#cad-library-format`）。插件改动图纸列表的结构时，要同步检查本组件。

## 图纸页改版（0.11.0）

- `/viewer` 图纸页：居中标题、一行说明和统计；两个按钮「在线预览」「发帖分享」；文字页签（全部 / 分享 / 下载 / 其他）；卡片网格（宽屏和桌面客户端 4 列、较窄 3 列、手机 2 列），卡片直接显示格式、能否 3D 预览、标题、作者、赞和回复，悬停出「在线预览」。
- 「在线预览」打开弹窗，可拖入文件或从电脑选择；把文件直接拖到图纸页上也会打开它。文件只在浏览器里打开，不上传。
- 从图纸页打开的查看器（本地文件或卡片的在线预览）显示为页面上的弹窗，右上角关闭回到图纸页，Esc 也可关闭；手机上全屏。直接打开 `/viewer?...` 链接仍是整页。
- 桌面客户端（`body.ig-desktop-app`）里「在线预览」弹窗从标签栏下方开始，不挡标签栏和窗口按钮。
- 桌面客户端里查看器不做弹窗，整页显示在一个新的客户端标签里（0.11.3，标签由 Instagram 主题打开）。切回这个标签时重新打开最近一次的本地文件。整页查看器在客户端标签栏下方、客户端侧栏右边，不隐藏客户端的标签栏和侧栏开关（0.11.5）。查看器打开模型时把页面标题改成模型名，浏览器标签和客户端标签都显示模型名（0.11.6）。「从电脑选择」选了不支持的文件时留在弹窗里提示（0.11.7）；客户端 0.1.9 起「从电脑选择」和查看器的「打开模型」改用客户端带格式过滤的选文件窗口（`moaclabDesktop.pickFile`），macOS 网页自己的选文件窗口不认 `accept`。

## 新增格式（0.10.0）

插件的查看器运行时（v055）只读 STEP、IGES、DXF、DWG、GLB、GLTF、STL、OBJ。其余格式由组件自己解析，再交给运行时显示，插件不用改、不用 rebuild：

| 格式 | 解析 | 说明 |
| --- | --- | --- |
| FBX、DAE | three.js 加载器 | 带动画时画布底部出现播放条（播放 / 暂停、进度、片段、速度） |
| PLY | three.js 加载器 | 没有面的点云按点显示 |
| 3MF | three.js 加载器 | Z 向上转为 Y 向上；单位 mm |
| USDZ（含 USDA / USDC） | three.js 加载器 | 贴图在包内 |
| 3DS | three.js 加载器 | |
| VOX | three.js 加载器 | MagicaVoxel 体素 |
| G-code（.gcode .gco .g .nc .tap） | three.js 加载器 | 只显示挤出路径，不显示空走；没有零件，不能测量，上传分享只发预览图 |
| 3DM | rhino3dm（WASM） | Rhino 文件，Z 向上转为 Y 向上。rhino3dm 用 embind 生成代码，需要 CSP 允许 `unsafe-eval`；moaclab.com 的 CSP 不允许（Discourse 默认），所以线上打开 3DM 会直接提示改用 STEP / OBJ / GLB（0.11.1） |
| IFC | web-ifc（WASM） | 产品超过 3000 个时按颜色合并网格 |
| 带动画的 GLB / GLTF | three.js 加载器 | 没有动画的仍走运行时 |

- **按需加载**：解析代码打成主题资源（`about.json` 的 `assets`），只在打开这些格式时才下载，其他页面不受影响。`cad-formats.js`（约 720 KB）通过 `settings.theme_uploads_local` 以同源脚本加载；IFC 另有 `cad-formats-ifc.js`（约 3.6 MB）和 `web-ifc.wasm`，3DM 用 `rhino3dm.js` 和 `rhino3dm.wasm`，只在打开对应格式时下载。
- **文件不离开浏览器**：和原有格式一样在本地解析。单个文件里没有的外部贴图（3DS、DAE、FBX 常见）不会向站点请求，模型按底色显示。
- **构建**：`src/cad-formats/` 是源码，`assets/` 是构建产物（Discourse 从 Git 安装时不跑构建，所以提交产物）。改源码或升级 `three`、`rhino3dm`、`web-ifc` 后运行 `npm run build:formats`；`npm test` 会检查 `assets/` 是否与源码一致。
- three.js 版本与运行时一致（r185），新格式的模型交给运行时的渲染器显示。

## 设置

| 设置 | 默认值 | 说明 |
| --- | --- | --- |
| `show_sidebar_link` | `false` | 自动在侧栏添加 3D Viewer。已在后台导航菜单维护链接时保持关闭。 |
| `embed_viewer_base` | `/viewer` | 渲染 `[moaclab-3d]` 短代码时使用的地址前缀。 |
| `library_category_id` | `9` | 图纸列表显示这个栏目的全部话题（9 = 资源），搜索也限定在这个栏目。设为 `0` 时恢复插件默认：只显示带模型的话题。 |
| `resources_page` | `true` | `/viewer` 显示为 Instagram 风格的资源主页（需要 `library_category_id` 不为 0）。关闭则为插件的图纸列表。 |

## 生成文件

`javascripts/discourse/lib/cad-workbench-geometry.js`（打包后的 three.js 子集）和 `cad-workbench-icons.js`（Lucide 图标，ISC）由早期的 `scripts/build-workbench.cjs` 生成。该脚本不在线上导出中，目前按已生成文件维护；需要重新生成时先补回脚本。

## 开发验证

使用 Node.js 22，运行 `npm ci` 和 `npm test`：检查元数据、编译 SCSS、打包 JavaScript，并运行 `test/` 下的光照、深度和资源页数据单元测试。

改版本时同步更新 `about.json` 的 `theme_version` 和 `package.json` 的 `version`，检查会对比两者。

## 发布

走 PR 合并到 `main`，再按 Moaclab 维护仓库的 `ops/release.md` 更新到网站。

## 许可

本仓库代码以 MIT 许可发布，见 `LICENSE`。打包进来的第三方内容见 `THIRD_PARTY_NOTICES.md`。

## 来源

2026-11-18 从生产站点组件 188（0.6.3，ZIP 安装）导出，整理为 Git 仓库。
