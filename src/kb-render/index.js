// Keyboard render page (/viewer?mode=render). Built into assets/kb-render.js by
// scripts/build-formats.mjs; do not edit the asset. Swap a keyboard drawing
// (STEP/IGES via the plugin runtime's occt-import-js, GLB, STL) and a keycap
// set by colour code (RAL Classic / hex), then render a studio picture.
// Keycap meshes: GMK Cherry dimensions (KeyV2's cherry parameters), solids
// generated with CadQuery after OPK's method (scripts in the Moaclab project).
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import CAPS_DATA from "./cherry-caps.json";
import SAMPLE_KB from "./sample-kb.json";
import RAL_DATA from "./ral-classic.json";
// GMK 套装配色：zekth/keyset-catalog（MIT，Copyright (c) 2019 Vincent LE GOFF）转换而来，颜色是社区取的近似值
import GMK_CAT from "./gmk-catalog.json";
import GMK_MX from "./gmk-matrix.json";
import { meshesToGlb } from "../../javascripts/discourse/lib/cad-glb-export.js";
import { backSign, collectTriangles, faceRelief, openingScorer, surfaceMaps, topOpening, uprightFrame } from "./orient.js";

const CSS = ".mlkr{color-scheme:light;--bg:#fff;--ink:#0c1014;--mute:#737373;--line:#dbdbdb;--soft:#efefef;--blue:#0095f6;--red:#ed4956}.mlkr,.mlkr *{box-sizing:border-box;min-width:0}.mlkr [hidden]{display:none!important}.mlkr button,.mlkr select,.mlkr input,.mlkr textarea{color:var(--ink);text-transform:none;letter-spacing:normal;line-height:1.3;margin:0;box-sizing:border-box}.mlkr select,.mlkr input[type=text],.mlkr input[type=search]{max-width:100%;min-height:0}.mlkr input[type=checkbox]{margin:0}.mlkr label{margin:0}.mlkr b{font-weight:600}.mlkr{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 -apple-system,\"PingFang SC\",\"Helvetica Neue\",\"Microsoft YaHei\",sans-serif;overflow:hidden;position:relative;-webkit-font-smoothing:antialiased}.mlkr .stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}.mlkr .th{width:48px;height:36px;border-radius:9px;background:#ecebe7 center/cover no-repeat;flex:none;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:5px;overflow:hidden}.mlkr .th.tx{width:36px;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#4a4a4a}.mlkr .mk{display:flex;gap:2px;flex:1}.mlkr .mk i{border-radius:1.5px;display:block}.mlkr .sws button{width:22px;height:22px;border-radius:50%;border:0;cursor:pointer;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.14);padding:0}.mlkr .sws button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--ink)}.mlkr .sws .orig{width:auto;height:24px;padding:0 9px;border-radius:12px;background:#f1f0ed;font:inherit;font-size:12px;box-shadow:none}.mlkr .sws .orig.on{background:var(--ink);color:#fff;box-shadow:none}.mlkr .drop{position:absolute;inset:12px;border:2px dashed var(--blue);border-radius:16px;background:rgba(0,149,246,.06);display:none;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:var(--blue);pointer-events:none;z-index:4}.mlkr .stage.over .drop{display:flex}.mlkr .busy{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(12,16,20,.86);color:#fff;padding:12px 18px;border-radius:12px;font-size:13px;display:none;z-index:5}.mlkr .busy.on{display:block}.mlkr .x{width:34px;height:34px;border:0;border-radius:50%;background:#f1f0ed;font-size:20px;line-height:1;cursor:pointer}.mlkr .pane{display:none;flex-direction:column;gap:18px}.mlkr .pane.on{display:flex}.mlkr .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.mlkr .card{display:flex;flex-direction:column;gap:3px;padding:8px 8px 12px;border:0;border-radius:16px;background:#f6f5f2;font:inherit;text-align:left;cursor:pointer;box-shadow:inset 0 0 0 1px transparent;color:var(--ink)}.mlkr .card:hover{background:#efeeea}.mlkr .card.on{background:#fff;box-shadow:inset 0 0 0 2px var(--ink)}.mlkr .card b{font-size:14px;padding:4px 4px 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlkr .card .sub{padding:0 4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.mlkr .card[disabled]{cursor:default;opacity:.55}.mlkr .ci{aspect-ratio:4/3;border-radius:11px;background:#e8e6e1 center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#6b6b6b;overflow:hidden;position:relative}.mlkr .ci .mkb{position:absolute;inset:20% 9%;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:8px;border-radius:7px;background:#8e8b86;box-shadow:0 6px 14px rgba(0,0,0,.18)}.mlkr .ci .mkb .mk{gap:3px}.mlkr .ci em{position:absolute;left:8px;top:8px;font-style:normal;font-size:11px;padding:2px 8px;border-radius:10px;background:rgba(255,255,255,.88);color:#4a4a4a}.mlkr .ci em.ap{color:#8a5a00}.mlkr .card.up .ci{background:#fff;border:1.5px dashed #c9c9c9}.mlkr .search{height:40px;border:0;border-radius:12px;background:#f1f0ed;padding:0 14px;font:inherit;font-size:14px;width:100%}.mlkr .sec{display:flex;flex-direction:column;gap:8px}.mlkr .sec>b,.mlkr .krow>b{font-size:14px}.mlkr .krow{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.mlkr .sub{font-size:12px;color:var(--mute)}.mlkr .kerr{font-size:12px;color:var(--red)}.mlkr .chk{display:flex;gap:8px;align-items:center}.mlkr .chips{display:flex;flex-wrap:wrap;gap:6px}.mlkr .chip{min-height:34px;padding:0 12px;border-radius:10px;border:0;background:#f1f0ed;font:inherit;font-size:13px;cursor:pointer}.mlkr .chips.big .chip{min-height:44px;padding:0 18px;font-size:14px;border-radius:12px}.mlkr .chip.on{background:var(--ink);color:#fff;font-weight:600}.mlkr .chip:disabled{color:#b8b8b8;cursor:not-allowed;background:#fafafa}.mlkr .plist{display:flex;flex-direction:column;border-radius:12px;background:#f6f5f2;max-height:240px;overflow:auto}.mlkr .prow{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #ecebe7;cursor:pointer}.mlkr .prow:last-child{border-bottom:0}.mlkr .prow.on{background:#e9f3fe}.mlkr .prow .nm{flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlkr select,.mlkr input[type=text],.mlkr textarea{font:inherit;font-size:13px;border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:#fff;color:var(--ink)}.mlkr select{height:32px}.mlkr textarea{width:100%;min-height:110px;font-family:ui-monospace,Menlo,monospace;font-size:11px;resize:vertical}.mlkr .dot{width:18px;height:18px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.mlkr .sw{display:grid;grid-template-columns:repeat(14,minmax(0,1fr));gap:8px}.mlkr .sw button{aspect-ratio:1;border-radius:50%;border:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.mlkr .sw button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--ink)}.mlkr .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.mlkr .code{display:flex;flex-direction:column;gap:4px}.mlkr .code label{font-size:12px;color:var(--mute)}.mlkr .code div{display:flex;align-items:center;gap:6px}.mlkr .code input{flex:1;width:100%}.mlkr .code small{font-size:11px;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlkr .code small.bad{color:var(--red)}.mlkr .kbtn{height:40px;border:0;border-radius:10px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0 16px;text-decoration:none}.mlkr .kbtn.blue{background:var(--ink);color:#fff}.mlkr .kbtn.grey{background:#f1f0ed;color:var(--ink)}.mlkr .kbtn.sm{height:34px;font-size:13px;padding:0 12px}.mlkr .kbtn.wide{height:48px;font-size:15px;border-radius:14px}.mlkr .btns{display:flex;flex-wrap:wrap;gap:8px}.mlkr .kbtn:focus-visible,.mlkr .chip:focus-visible,.mlkr .pill:focus-visible,.mlkr .pk:focus-visible,.mlkr .card:focus-visible,.mlkr .exp:focus-visible,.mlkr .sw button:focus-visible,.mlkr .sws button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}.mlkr details.more{border-top:1px solid #ecebe7;padding-top:12px;display:flex;flex-direction:column;gap:12px}.mlkr details.more>*+*{margin-top:12px}.mlkr details summary{cursor:pointer;font-size:13px;color:var(--mute)}.mlkr .kmodal{position:absolute;inset:0;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:24px;z-index:8}.mlkr .kmodal.open{display:flex}.mlkr .kcard{background:#fff;border-radius:16px;max-width:min(1100px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;width:100%}.mlkr .kcard img{display:block;max-width:100%;max-height:70vh;object-fit:contain;background:#f3f3f3}.mlkr .shots{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;padding:8px;overflow:auto;max-height:70vh}.mlkr .shots:empty{display:none}.mlkr .shots img{width:100%;max-height:none;border-radius:10px}.mlkr .kcard .kbar{display:flex;align-items:center;gap:10px;padding:12px 16px;flex-wrap:wrap}.mlkr .kcard .kbar span{flex:1;font-size:13px;color:var(--mute)}.mlkr .kcard textarea{margin:0 16px;width:auto;min-height:240px}.mlkr{background:transparent;overflow:visible}.mlkr .pg{max-width:1040px;margin:0 auto;padding:26px 24px 56px}.mlkr .ph{position:relative;display:flex;align-items:center;gap:10px;margin-bottom:16px}.mlkr .pt{flex:1}.mlkr .pt h1{margin:0;font-size:26px;line-height:1.25;letter-spacing:-.01em;font-weight:700;color:var(--ink)}.mlkr .pt p{margin:3px 0 0;font-size:13.5px;color:var(--mute)}.mlkr .hb{height:40px;padding:0 16px;border:0;border-radius:20px;background:#f2f1ee;font:inherit;font-size:14px;font-weight:600;display:flex;align-items:center;gap:7px;cursor:pointer;white-space:nowrap}.mlkr .hb.on{background:var(--ink);color:#fff}.mlkr .hb.dk{background:var(--ink);color:#fff;padding:0 18px}.mlkr .pv{position:relative;border-radius:22px;background:#fff;box-shadow:0 0 0 1px #ecebe7,0 18px 50px rgba(0,0,0,.06)}.mlkr .bar{display:flex;align-items:center;gap:6px;padding:8px 12px 8px 8px;border-bottom:1px solid #f0efec;overflow-x:auto;scrollbar-width:none}.mlkr .bar::-webkit-scrollbar{display:none}.mlkr .pk{flex:none;display:flex;align-items:center;gap:8px;height:46px;padding:0 10px 0 5px;border:0;border-radius:13px;background:transparent;font:inherit;cursor:pointer;text-align:left}.mlkr .pk:hover{background:rgba(0,0,0,.04)}.mlkr .pk.on{background:#f1f0ed}.mlkr .pk .lb{display:flex;flex-direction:column;line-height:1.2}.mlkr .pk small{font-size:10.5px;color:#8a8a8a}.mlkr .pk b{font-size:13px;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis}.mlkr .pk .cv{width:6px;height:6px;border-right:1.6px solid #a3a3a3;border-bottom:1.6px solid #a3a3a3;transform:rotate(45deg) translateY(-2px);margin-left:2px}.mlkr .th{width:40px;height:30px;border-radius:8px;padding:4px}.mlkr .th.tx{width:40px}.mlkr .sp{flex:1}.mlkr .swl{flex:none;font-size:11.5px;color:#8a8a8a}.mlkr .sws{display:flex;gap:6px;align-items:center;flex:none}.mlkr .sws button{width:22px;height:22px;border-radius:50%;border:0;cursor:pointer;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.14);padding:0}.mlkr .sws button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--ink)}.mlkr .sws .orig{width:auto;height:24px;padding:0 9px;border-radius:12px;background:#f1f0ed;font:inherit;font-size:11.5px;box-shadow:none}.mlkr .sws .orig.on{background:var(--ink);color:#fff;box-shadow:none}.mlkr .stage{position:relative;height:clamp(340px,56vw,560px);background:#e8e6e1;overflow:hidden;border-radius:0 0 22px 22px}.mlkr .stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}.mlkr .hint{position:absolute;left:16px;bottom:14px;font-size:12px;color:rgba(0,0,0,.45);pointer-events:none}.mlkr .stage.dark .hint{color:rgba(255,255,255,.65)}.mlkr .tools{position:absolute;right:14px;bottom:12px;display:flex;gap:6px;z-index:3}.mlkr .tools button{height:32px;min-width:32px;padding:0 12px;border:0;border-radius:16px;background:rgba(255,255,255,.92);box-shadow:0 4px 16px rgba(0,0,0,.12);font:inherit;font-size:12.5px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--ink)}.mlkr .tools .fs{padding:0;width:32px}.mlkr .fs .out,.mlkr .full .fs .in{display:none}.mlkr .full .fs .out{display:inline}.mlkr .banner{position:absolute;left:50%;top:14px;transform:translateX(-50%);max-width:calc(100% - 28px);height:38px;padding:0 6px 0 14px;border-radius:19px;background:rgba(12,16,20,.88);color:#fff;font-size:12.5px;display:flex;align-items:center;gap:8px;z-index:3}.mlkr .bnt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mlkr .banner button{flex:none;height:26px;padding:0 10px;border:0;border-radius:13px;background:#fff;color:var(--ink);font:inherit;font-size:12px;font-weight:600;cursor:pointer}.mlkr .banner button.ghost{background:rgba(255,255,255,.16);color:#fff;font-weight:400}.mlkr .toast{position:absolute;left:50%;top:14px;transform:translateX(-50%);height:34px;padding:0 14px;border-radius:17px;background:var(--ink);color:#fff;font-size:12.5px;display:flex;align-items:center;z-index:3}.mlkr .pv.full{position:fixed;inset:0;z-index:1200;border-radius:0;display:flex;flex-direction:column}.mlkr .pv:fullscreen{border-radius:0;display:flex;flex-direction:column;width:100%;height:100%}.mlkr .pv.full .stage,.mlkr .pv:fullscreen .stage{flex:1;height:auto;border-radius:0}.mlkr .pop{position:absolute;z-index:15;display:none;flex-direction:column;gap:12px;padding:14px;border-radius:18px;background:#fff;box-shadow:0 24px 60px rgba(0,0,0,.18),0 0 0 1px rgba(0,0,0,.05)}.mlkr .pop.open{display:flex}.mlkr .pop.pr{right:0;top:50px;width:340px;padding:16px}.mlkr .pop.pl{top:58px;left:8px;width:460px;max-height:min(620px,calc(100vh - 160px));padding:0}.mlkr .pth{display:flex;align-items:baseline;gap:8px;font-size:15px}.mlkr .pth b,.mlkr b.pth{font-size:15px}.mlkr .sh{display:flex;align-items:baseline;gap:10px;padding:14px 14px 4px 16px}.mlkr .sh b{font-size:14.5px}.mlkr .sh .sub{flex:1}.mlkr .x{width:28px;height:28px;border:0;border-radius:50%;background:#f1f0ed;font-size:17px;line-height:1;cursor:pointer;align-self:center}.mlkr .scroll{overflow:auto;padding:8px 16px 16px}.mlkr .pop .cards{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.mlkr .pop .card{border-radius:14px;padding:6px 6px 9px}.mlkr .pop .card b{font-size:12.5px}.mlkr .pop .sw{grid-template-columns:repeat(10,minmax(0,1fr))}.mlkr .seg4,.mlkr .seg3{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.mlkr .seg3{grid-template-columns:repeat(3,1fr)}.mlkr .seg4 .chip,.mlkr .seg3 .chip{min-height:38px;display:flex;align-items:center;justify-content:center;gap:6px}.mlkr .rb{display:inline-block;border:1.5px solid currentColor;border-radius:2px;opacity:.6}.mlkr .ctr{text-align:center}.mlkr .svrow{display:flex;gap:10px;align-items:center}.mlkr .svth{flex:none;width:72px;height:54px;border-radius:10px;background:#ecebe7 center/cover}.mlkr .svf{flex:1;display:flex;flex-direction:column;gap:5px}.mlkr .svf input{height:38px;border:0;border-radius:10px;background:#f2f1ee;padding:0 12px;font-size:13.5px;width:100%}.mlkr .svf .sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mlkr .btns2{display:flex;gap:8px}.mlkr .btns2 .kbtn{flex:1}.mlkr .gh{display:flex;align-items:center;gap:10px;margin-top:34px;flex-wrap:wrap}.mlkr .gh>b{font-size:19px}.mlkr .gtabs{display:flex;gap:3px;padding:3px;border-radius:11px;background:#f2f1ee}.mlkr .gtabs button{height:30px;padding:0 12px;border:0;border-radius:9px;background:transparent;font:inherit;font-size:12.5px;cursor:pointer}.mlkr .gtabs button.on{background:#fff;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.08)}.mlkr .gn{flex:1}.mlkr .gal{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:12px}.mlkr .gc{position:relative;text-align:left;border:0;padding:6px;border-radius:16px;background:#fbfaf8;box-shadow:inset 0 0 0 1px #ecebe7;font:inherit;cursor:pointer;color:var(--ink)}.mlkr .gc:hover{background:#f6f5f2}.mlkr .gc.on{background:#fff;box-shadow:inset 0 0 0 2px var(--ink)}.mlkr .gi{position:relative;display:block;aspect-ratio:4/3;border-radius:12px;overflow:hidden;background:#e8e6e1 center/cover no-repeat}.mlkr .gi .mkb{position:absolute;inset:24% 12%;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:8px;border-radius:7px;background:#8e8b86;box-shadow:0 8px 18px rgba(0,0,0,.25)}.mlkr .gi .mkb .mk{gap:3px}.mlkr .gt{position:absolute;left:8px;top:8px;height:22px;padding:0 9px;border-radius:11px;background:var(--ink);color:#fff;font-size:11px;display:flex;align-items:center}.mlkr .gt.new{background:#e2453c}.mlkr .gc>b{display:block;font-size:13.5px;padding:8px 4px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mlkr .gm{display:flex;align-items:center;gap:5px;padding:4px 4px 2px;font-size:11.5px;color:#8a8a8a;white-space:nowrap;overflow:hidden}.mlkr .gm i{flex:none;width:10px;height:10px;border-radius:5px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.mlkr .gm span{overflow:hidden;text-overflow:ellipsis}.mlkr .gdel{position:absolute;right:12px;top:12px;width:26px;height:26px;border:0;border-radius:13px;background:rgba(255,255,255,.92);font-size:15px;line-height:1;cursor:pointer;display:none}.mlkr .gc:hover .gdel{display:block}.mlkr .gempty{margin-top:12px;padding:28px;border-radius:16px;background:#f6f5f2;text-align:center;font-size:13px;color:#8a8a8a}.mlkr .kmodal{position:fixed;z-index:1300}.mlkr .hb:focus-visible,.mlkr .tools button:focus-visible,.mlkr .gc:focus-visible,.mlkr .gtabs button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}.mlkr .pop .sw.ano,.mlkr .sw.ano{grid-template-columns:repeat(7,minmax(0,1fr));gap:7px}.mlkr .sw.ano button{aspect-ratio:3/4;border-radius:8px;display:flex;align-items:flex-end;justify-content:center;padding:0 0 6px;background-image:linear-gradient(160deg,rgba(255,255,255,.22),rgba(255,255,255,0) 45%,rgba(0,0,0,.14));box-shadow:inset 0 0 0 1px rgba(0,0,0,.1)}.mlkr .sw.ano button span{font:600 9px/1 ui-monospace,Menlo,monospace;letter-spacing:.02em;color:#fff;padding:2px 3px;border:1px solid rgba(255,255,255,.75);border-radius:3px}.mlkr .sw.ano button.lt span{color:rgba(0,0,0,.55);border-color:rgba(0,0,0,.3)}.mlkr .sw.ano button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px var(--ink)}@media(max-width:820px){.mlkr .pg{padding:14px 12px 30px}.mlkr .ph{margin-bottom:12px}.mlkr .pt h1{font-size:20px}.mlkr .pt p{display:none}.mlkr .hb{height:34px;padding:0 12px;font-size:13px}.mlkr .hb.dk{padding:0 12px}.mlkr .hb span{white-space:nowrap}.mlkr .pv{border-radius:18px}.mlkr .bar{padding:6px;gap:4px}.mlkr .pk .cv{display:none}.mlkr .th{width:36px;height:28px}.mlkr .th.tx{width:36px}.mlkr .sp,.mlkr .swl,.mlkr .sws{display:none}.mlkr .stage{height:min(78vw,360px);border-radius:0 0 18px 18px}.mlkr .hint{display:none}.mlkr .pop.pr,.mlkr .pop.pl{position:fixed;left:0;right:0;bottom:0;top:auto;width:auto;max-height:78vh;border-radius:20px 20px 0 0;z-index:1250;box-shadow:0 -20px 60px rgba(0,0,0,.2)}.mlkr .pop.pr{padding:18px 16px 22px}.mlkr .pop .sw{grid-template-columns:repeat(7,minmax(0,1fr))}.mlkr .sw.ano button span{font-size:8px;padding:1px 2px}.mlkr .gh{margin-top:22px}.mlkr .gh>b{font-size:16px}.mlkr .gn{display:none}.mlkr .gal{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mlkr .grid2{grid-template-columns:1fr}.mlkr .gdel{display:block}}";
const HTML = "<div class=\"pg\"> <div class=\"ph\"> <div class=\"pt\"><h1>键盘渲染</h1><p>选键盘和 GMK 键帽（配列按图纸自动识别），随意转动预览，保存搭配或导出产品图</p><b id=\"mlkr-title\" hidden>键盘渲染</b></div> <button type=\"button\" class=\"hb\" id=\"mlkr-saveBtn\" aria-haspopup=\"dialog\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" aria-hidden=\"true\"><path d=\"M6 3h12v18l-6-4-6 4z\"/></svg><span>保存</span></button> <button type=\"button\" class=\"hb dk\" id=\"mlkr-openOut\" aria-haspopup=\"dialog\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" aria-hidden=\"true\"><path d=\"M12 4v11m0 0l-4-4m4 4l4-4M5 20h14\"/></svg><span>导出</span></button> <div class=\"pop pr\" id=\"mlkr-savePop\" role=\"dialog\" aria-label=\"保存这套搭配\"> <b class=\"pth\">保存这套搭配</b> <div class=\"svrow\"><span class=\"svth\" id=\"mlkr-svThumb\"></span><div class=\"svf\"><input type=\"text\" id=\"mlkr-svName\" aria-label=\"搭配名称\" maxlength=\"40\"><span class=\"sub\" id=\"mlkr-svSum\"></span></div></div> <span class=\"sub\">先保存在这台浏览器里，出现在下方「我的」。</span> <div class=\"btns2\"><button type=\"button\" class=\"kbtn grey\" id=\"mlkr-svCancel\">取消</button><button type=\"button\" class=\"kbtn blue\" id=\"mlkr-svOk\">保存</button></div> </div> <div class=\"pop pr\" id=\"mlkr-outPop\" role=\"dialog\" aria-label=\"导出渲染图\"> <div class=\"pth\"><b>导出渲染图</b><span class=\"sub\">按预览里的当前角度出图</span></div> <div class=\"sec\"><span class=\"sub\">比例</span><div class=\"seg4\" id=\"mlkr-expRatio\"></div></div> <div class=\"sec\"><span class=\"sub\">长边像素</span><div class=\"seg3\" id=\"mlkr-expSize\"></div></div> <button class=\"kbtn blue wide\" id=\"mlkr-shot\" type=\"button\">生成并下载 PNG</button><span class=\"sub ctr\" id=\"mlkr-sum\"></span> </div> </div> <div class=\"pv\" id=\"mlkr-card\"> <nav class=\"bar\" id=\"mlkr-bar\" aria-label=\"选择\"><button type=\"button\" class=\"pk\" data-s=\"kb\" aria-haspopup=\"dialog\"><span class=\"th\" id=\"mlkr-thKb\"></span><span class=\"lb\"><small>键盘图纸</small><b id=\"mlkr-vKb\"></b></span><i class=\"cv\" aria-hidden=\"true\"></i></button>  <button type=\"button\" class=\"pk\" data-s=\"cap\" aria-haspopup=\"dialog\"><span class=\"th\" id=\"mlkr-thCap\"></span><span class=\"lb\"><small>键帽</small><b id=\"mlkr-vCap\"></b></span><i class=\"cv\" aria-hidden=\"true\"></i></button> <button type=\"button\" class=\"pk\" data-s=\"scene\" aria-haspopup=\"dialog\"><span class=\"th\" id=\"mlkr-thScene\"></span><span class=\"lb\"><small>场景</small><b id=\"mlkr-vScene\"></b></span><i class=\"cv\" aria-hidden=\"true\"></i></button> <button type=\"button\" class=\"pk\" data-s=\"case\" aria-haspopup=\"dialog\"><span class=\"th\" id=\"mlkr-thCase\"></span><span class=\"lb\"><small>外壳</small><b id=\"mlkr-vCase\"></b></span><i class=\"cv\" aria-hidden=\"true\"></i></button></nav> <section class=\"stage\" id=\"mlkr-stage\" aria-label=\"实时渲染\"> <span class=\"hint\" id=\"mlkr-subtitle\">拖动转键盘 · 滚轮缩放 · 图纸可直接拖进来</span> <div class=\"banner\" id=\"mlkr-banner\" hidden><span class=\"bnt\" id=\"mlkr-bnText\"></span><button type=\"button\" id=\"mlkr-bnFork\">在此基础上改</button><button type=\"button\" class=\"ghost\" id=\"mlkr-bnBack\">回到我的</button></div> <div class=\"toast\" id=\"mlkr-toast\" hidden></div> <div class=\"tools\"><button type=\"button\" id=\"mlkr-reset\" title=\"回到默认角度\">⟲ 回正</button><button type=\"button\" class=\"fs\" id=\"mlkr-fs\" aria-label=\"全屏\" title=\"全屏\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" aria-hidden=\"true\"><path class=\"in\" d=\"M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5\"/><path class=\"out\" d=\"M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5\"/></svg></button></div> <div class=\"drop\">松开即可载入键盘图纸</div> <div class=\"busy\" id=\"mlkr-busy\"></div> </section> <div class=\"pop pl\" id=\"mlkr-sheet\" role=\"dialog\" aria-labelledby=\"mlkr-sheetT\"> <header class=\"sh\"><b id=\"mlkr-sheetT\"></b><span class=\"sub\" id=\"mlkr-sheetS\"></span><button type=\"button\" class=\"x\" id=\"mlkr-sheetX\" aria-label=\"关闭\">×</button></header> <div class=\"scroll\"><div class=\"pane\" id=\"mlkr-pane-kb\"> <div class=\"cards\"> <div class=\"card on\" id=\"mlkr-kbCur\"><span class=\"ci\" id=\"mlkr-kbCurImg\"></span><b id=\"mlkr-kbCurName\"></b><span class=\"sub\" id=\"mlkr-fileInfo\"></span></div> <button type=\"button\" class=\"card\" id=\"mlkr-sample\"><span class=\"ci\" id=\"mlkr-sampleImg\"></span><b>示例：TGR Jane V2</b><span class=\"sub\">TKL WKL 原图，用来试键帽和场景</span></button> <label class=\"card up\"><span class=\"ci\"><svg width=\"30\" height=\"30\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" aria-hidden=\"true\"><path d=\"M12 16V4m0 0l-4 4m4-4l4 4M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4\"/></svg></span><b>上传图纸</b><span class=\"sub\">STEP / IGES / GLB / STL，先在本地预览；点「保存」才把显示用的网格存到服务器，不传原文件</span><input type=\"file\" id=\"mlkr-file\" accept=\".step,.stp,.igs,.iges,.glb,.gltf,.stl\" hidden></label> </div> <div class=\"sec\" hidden><div class=\"krow\"><b>零件与材质</b><span class=\"sub\">默认按图纸里写的材质，点零件可改成指定外观</span></div><div class=\"plist\" id=\"mlkr-plist\"></div></div> <details class=\"more\" hidden><summary>外观（给「上壳 / 下壳 / 配重 / 定位板」角色的零件用）</summary> <div class=\"sec\"><div class=\"krow\"><b>外观</b><span class=\"sub\" id=\"mlkr-roleNote\"></span></div><div class=\"chips\" id=\"mlkr-roles\"></div> <label class=\"sub chk\"><input type=\"checkbox\" id=\"mlkr-link\" checked>上壳、下壳同材料同色</label> <div class=\"chips\" id=\"mlkr-mats\"></div><div class=\"chips\" id=\"mlkr-fins\"></div> <div class=\"sw\" id=\"mlkr-cols\"></div> <div class=\"code\"><label for=\"mlkr-roleCode\">或输入色号（RAL 四位数字 / #十六进制）</label><div><span class=\"dot\" id=\"mlkr-roleDot\"></span><input type=\"text\" id=\"mlkr-roleCode\" placeholder=\"例如 RAL 5003 或 #2a3756\"></div><small id=\"mlkr-roleCodeInfo\"></small></div> </div></details> <details class=\"more\" hidden><summary>图纸设置</summary> <div class=\"grid2\"><label class=\"sub\">单位 <select id=\"mlkr-unit\"><option value=\"1\">毫米</option><option value=\"10\">厘米</option><option value=\"25.4\">英寸</option><option value=\"1000\">米</option></select></label> <label class=\"sub\">朝上的轴 <select id=\"mlkr-up\"><option value=\"auto\">自动识别</option><option value=\"y\">Y 向上</option><option value=\"z\">Z 向上</option></select></label></div> <span class=\"sub\" id=\"mlkr-alignNote\"></span> <label class=\"sub chk\"><input type=\"checkbox\" id=\"mlkr-showCaps\" checked>显示键帽</label> </details> <details class=\"more\" hidden><summary>键盘档案（零件角色、外观、配列）</summary> <div class=\"btns\"><button class=\"kbtn grey sm\" id=\"mlkr-kbSave\" type=\"button\">保存到本页</button><button class=\"kbtn grey sm\" id=\"mlkr-kbExport\" type=\"button\">导出 JSON</button><label class=\"kbtn grey sm\">导入 JSON<input type=\"file\" id=\"mlkr-kbImport\" accept=\".json,application/json\" hidden></label></div> <select id=\"mlkr-kbList\"></select><span class=\"sub\">档案不含模型文件本身；换图纸时先载入模型，再选档案。</span> </details><span class=\"kerr\" id=\"mlkr-ioErr\"></span> </div> <div class=\"pane\" id=\"mlkr-pane-layout\"> <div class=\"sec\"><div class=\"krow\"><b>大小</b><button class=\"kbtn grey sm\" id=\"mlkr-detect\" type=\"button\">按图纸识别</button></div><span class=\"sub\" id=\"mlkr-detectNote\"></span><div class=\"chips big\" id=\"mlkr-sizes\"></div></div> <div class=\"sec\"><b>底排</b><div class=\"chips big\" id=\"mlkr-bottoms\"></div></div> <details class=\"more\"><summary>粘贴 KLE 配列 JSON（keyboard-layout-editor.com 的 Raw data）</summary><textarea id=\"mlkr-kle\" spellcheck=\"false\"></textarea><div class=\"btns\" style=\"margin-top:6px\"><button class=\"kbtn grey sm\" id=\"mlkr-kleApply\" type=\"button\">应用配列</button><span class=\"kerr\" id=\"mlkr-kleErr\"></span></div></details> </div> <div class=\"pane\" id=\"mlkr-pane-cap\"> <input type=\"search\" class=\"search\" id=\"mlkr-capQ\" placeholder=\"搜索键帽套装\" aria-label=\"搜索键帽套装\"> <div class=\"cards\" id=\"mlkr-capGrid\"></div> <select id=\"mlkr-capSel\" hidden></select> <details class=\"more\" hidden><summary>编辑这套键帽的色号和分组</summary> <label class=\"sub\">套装名<input type=\"text\" id=\"mlkr-capName\" style=\"width:100%;margin-top:4px\"></label> <div class=\"sec\"><div class=\"krow\"><b>色号</b><span class=\"sub\">RAL 四位数字、GMK 代码或 #十六进制</span></div><div class=\"grid2\" id=\"mlkr-codes\"></div><span class=\"sub\" id=\"mlkr-codeNote\"></span></div> <div class=\"sec\"><b>键位分组</b> <label class=\"sub\">点缀键（按键面字符，逗号分隔）<input type=\"text\" id=\"mlkr-accKeys\" style=\"width:100%;margin-top:4px\" placeholder=\"Esc, Enter\"></label> <label class=\"sub\">修饰位但用字母色的键<input type=\"text\" id=\"mlkr-alphaKeys\" style=\"width:100%;margin-top:4px\" placeholder=\"\\\"></label> <span class=\"sub\">其余规则：宽于 1u 的键、Esc / Fn / 方向键等单词或箭头键、最下排（空格除外）用修饰色。</span></div> <div class=\"sec\"><b>字符</b><div class=\"chips\" id=\"mlkr-legStyle\"></div></div> <div class=\"btns\"><button class=\"kbtn grey sm\" id=\"mlkr-capSave\" type=\"button\">保存到本页</button><button class=\"kbtn grey sm\" id=\"mlkr-capExport\" type=\"button\">导出 JSON</button><label class=\"kbtn grey sm\">导入 JSON<input type=\"file\" id=\"mlkr-capImport\" accept=\".json,application/json\" hidden></label></div> </details> </div> <div class=\"pane\" id=\"mlkr-pane-scene\"><div class=\"cards\" id=\"mlkr-scenes\"></div></div> <div class=\"pane\" id=\"mlkr-pane-case\"><div class=\"chips big\" id=\"mlkr-caseOrig\"></div><div class=\"sec\"><b>阳极色</b><div class=\"sw ano\" id=\"mlkr-quick\" aria-label=\"外壳阳极色\"></div><span class=\"sub\" id=\"mlkr-caseNote\"></span></div></div> </div> </div> </div> <div class=\"gh\"><b>搭配方案</b><div class=\"gtabs\" id=\"mlkr-gtabs\"><button type=\"button\" data-k=\"all\">全部</button><button type=\"button\" data-k=\"mine\">我的</button></div><span class=\"sub gn\" id=\"mlkr-gnote\">点卡片在上面预览；喜欢可以在它的基础上改</span></div> <div class=\"gal\" id=\"mlkr-gal\"></div> <div class=\"gempty\" id=\"mlkr-gempty\" hidden>还没有保存的搭配。调好之后点右上「保存」，会出现在这里。</div> </div> <div class=\"kmodal\" id=\"mlkr-modal\" role=\"dialog\" aria-modal=\"true\" aria-label=\"渲染图\"> <div class=\"kcard\"><img id=\"mlkr-shotImg\" alt=\"渲染图\" hidden><div class=\"shots\" id=\"mlkr-shots\"></div><textarea id=\"mlkr-jsonOut\" spellcheck=\"false\" readonly hidden></textarea> <div class=\"kbar\"><span id=\"mlkr-shotInfo\"></span><button class=\"kbtn grey\" id=\"mlkr-dl\" type=\"button\" hidden>下载</button><button class=\"kbtn blue\" id=\"mlkr-shotClose\" type=\"button\">关闭</button></div> </div> </div> ";

export function mount(root, opts) {
if (!document.getElementById("mlkr-style")) { const st = document.createElement("style"); st.id = "mlkr-style"; st.textContent = CSS; document.head.append(st); }
root.classList.add("mlkr");
root.innerHTML = HTML;

const $=id=>root.querySelector('#mlkr-'+id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let RALT=RAL_DATA;
// ---------- 色号 ----------
// GMK 色号 → 颜色：来自 Matrix Zou 的 GMK Color Codes（https://matrixzj.github.io/docs/gmk-keycaps/ColorCodes/ ，CC BY-NC-ND 4.0），
// 只取色号和 hex 两列。CP 保留按 Rudy 官方原图取样的值（Matrix 表里是 #e1dbd1），已调好的 Rudy 套装不变。
const GMK={CP:['#ece8e1','GMK CP（取自官方渲染）'],'GE1':['#ebd400','GMK GE1'],'CV':['#f8c200','GMK CV'],'N6':['#e5a100','GMK N6'],'V2':['#ee6900','GMK V2'],'MG1':['#cb3d6e','GMK MG1'],'3C':['#c87e74','GMK 3C'],'RO2':['#dd1126','GMK RO2'],'V1':['#d02f1c','GMK V1'],'P3':['#bc251e','GMK P3'],'RO1':['#8d242f','GMK RO1'],'DY':['#5d437e','GMK DY'],'TU2':['#00a4a9','GMK TU2'],'TU1':['#00627a','GMK TU1'],'N5':['#0084c2','GMK N5'],'V4':['#00589f','GMK V4'],'3A':['#7fa580','GMK 3A'],'3B':['#768e72','GMK 3B'],'AE':['#689b34','GMK AE'],'N7':['#00773a','GMK N7'],'BR1':['#653c25','GMK BR1'],'WS4':['#eee2d0','GMK WS4'],'WS1':['#f7f2ea','GMK WS1'],'GR1':['#c5c7ca','GMK GR1'],'2M':['#c6c9c7','GMK 2M'],'3K':['#ccc6c0','GMK 3K'],'T9':['#c3c3ba','GMK T9'],'L9':['#d8d2c3','GMK L9'],'U9':['#aca693','GMK U9'],'CB':['#9b9284','GMK CB'],'BJ':['#91867a','GMK BJ'],'2B':['#727474','GMK 2B'],'CC':['#67635b','GMK CC'],'N9':['#393b3b','GMK N9'],'CR':['#171718','GMK CR']};
function resolveCode(code){const s=String(code||'').trim();if(!s)return null;let m;
  if((m=s.match(/^#?([0-9a-f]{6})$/i)))return{hex:'#'+m[1].toLowerCase(),name:'#'+m[1].toLowerCase()};
  if((m=s.match(/^(?:RAL\s*)?(\d{4})$/i))&&RALT[m[1]])return{hex:RALT[m[1]][0],name:'RAL '+m[1]+' '+RALT[m[1]][1]};
  const g=GMK[s.toUpperCase().replace(/^GMK\s*/,'')];if(g)return{hex:g[0],name:g[1]};return null;}
// ---------- 外壳材料与工艺 ----------
const MATS={al63:{n:'6063 铝',raw:'#d3d5d9'},al75:{n:'7075 铝',raw:'#cbcdd1'},ss:{n:'不锈钢',raw:'#c3c5c8'},brass:{n:'黄铜',raw:'#d9b468'},cu:{n:'红铜',raw:'#d2885a'},pc:{n:'PC / 塑料',raw:'#e9e9e9'}};
const FINS={
  // 阳极氧化是染色的透明氧化膜盖在铝上，看到的主要是膜的颜色，金属反射只占一小部分；金属度太高时颜色随角度忽亮忽暗、偏离色板
  anoB:{n:'阳极喷砂',m:['al63','al75'],p:{metalness:.3,roughness:.45},blast:1},
  anoG:{n:'阳极亮面',m:['al63','al75'],p:{metalness:.35,roughness:.2}},
  sprM:{n:'喷涂哑光',m:['al63','al75','ss','pc'],p:{metalness:0,roughness:.62},blast:.5},
  sprG:{n:'烤漆亮光',m:['al63','al75','ss','brass','cu','pc'],p:{metalness:0,roughness:.32,clearcoat:1,clearcoatRoughness:.04}},
  pvd:{n:'PVD 镀膜',m:['ss','brass'],p:{metalness:1,roughness:.13}},
  rawB:{n:'原色喷砂',m:['al63','al75','ss','brass','cu'],p:{metalness:1,roughness:.4},blast:1,raw:1},
  pol:{n:'镜面抛光',m:['ss','brass','cu','al63'],p:{metalness:1,roughness:.05},raw:1},
  frost:{n:'磨砂半透',m:['pc'],p:{metalness:0,roughness:.55,transmission:.6,thickness:3},raw:1}
};
// 阳极色卡：严格按 STR 实物色板（4 行 × 7 列，顺序同色板），色值由色板照片取样并按托盘白校正
const ANO=[["APR002","#bebdc7"],["ARD090","#8d362e"],["ARD091","#b81627"],["APK081","#8d3d68"],["APR003","#3e375a"],["APR001","#322f44"],["APK080","#aa8a85"],["ABL020","#5a6c7a"],["AGR050","#b5dac6"],["AGR052","#757441"],["ABL023","#3a6cac"],["ABL022","#2d4791"],["AOR070","#b04505"],["AYW110","#aeb450"],["ABL025","#bfd5f3"],["AGY061","#7c8085"],["AGD041","#ddb393"],["AGD040","#8f6e55"],["ABR030","#3a2a21"],["ABK010","#232621"],["AGR051","#6fb45d"],["ASV101","#e9e8e5"],["ASV100","#e6e1d8"],["ABL024","#31b9a8"],["AGR053","#274a3d"],["CGR774","#03abaf"],["CBL790","#223e7a"],["CGY819","#728997"]];
const RALP=['9005','9003','9010','7016','7035','3020','2004','1023','6018','5015','5002','4005','3015','1015','8017','7001'];
const PVD=[['PVD 金','#d4b062'],['PVD 玫瑰金','#d39a86'],['PVD 香槟','#d8c49e'],['PVD 黑','#2a2a2d'],['PVD 枪色','#585b61'],['PVD 青铜','#8c6a43'],['PVD 蓝','#3b5ea8'],['PVD 彩虹','#9aa0aa']];
function palette(fin,mat){if(FINS[fin].raw)return[[MATS[mat].n+' 原色',MATS[mat].raw]];if(fin==='pvd')return PVD;if(fin.startsWith('ano'))return ANO;return RALP.map(c=>['RAL '+c,(RALT[c]||['#888'])[0]]);}
const ROLES=[['top','上壳'],['bot','下壳'],['wt','配重'],['plate','定位板'],['other','图纸材质'],['hide','隐藏']];
const ROLE_N=Object.fromEntries(ROLES);
const DEF_ROLE={top:{mat:'al63',fin:'anoB',col:'ASV101',code:''},bot:{mat:'al63',fin:'anoB',col:'ASV101',code:''},wt:{mat:'brass',fin:'pol',col:'',code:''},plate:{mat:'al63',fin:'anoB',col:'ABK010',code:''}};
// ---------- 键帽套装 ----------
const CODE_KEYS=[['baseBg','字母键底色'],['baseLeg','字母键字色'],['modBg','修饰键底色'],['modLeg','修饰键字色'],['accBg','点缀键底色'],['accLeg','点缀键字色']];
// 社区套装：keyset-catalog（近似色）+ Matrix 键帽资料（按 Color Codes 色号换算），按名字排序
const CAT_CAPS=GMK_CAT.sets.concat(GMK_MX.sets).sort((a,b)=>a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
const BUILTIN_CAPS=[
  {type:'moaclab-keycaps',version:1,name:'GMK Rudy R2（Standard Base）',profile:'cherry',colors:{baseBg:'CP',baseLeg:'RAL 5003',modBg:'RAL 5003',modLeg:'CP',accBg:'RAL 1002',accLeg:'RAL 5003'},accent:'',alpha:'F1, F2, F3, F4, F9, F10, F11, F12, \\',legend:'gmk'},
  {type:'moaclab-keycaps',version:1,name:'GMK Rudy R2（金色 Esc、Enter、方向键）',profile:'cherry',colors:{baseBg:'CP',baseLeg:'RAL 5003',modBg:'RAL 5003',modLeg:'CP',accBg:'RAL 1002',accLeg:'RAL 5003'},accent:'Esc, Enter, ←, ↑, →, ↓',alpha:'F1, F2, F3, F4, F9, F10, F11, F12, \\',legend:'gmk'},
  // GMK NTD（ZLightningZAP 设计）：字母 Pantone 421 C 底 + 3555 C 字，修饰 RAL 7024 底 + 2705 C 字，点缀 3555 C 底 + 2705 C 字（Matrix 键帽数据库 / Geekhack IC 帖，Wayne 12-09 提供）
  // Pantone 没有公开色值表，hex 取 colorxs.com 的换算：421 C #B2B4B2、3555 C #491D70、2705 C #A7A4E0
  {type:'moaclab-keycaps',version:1,name:'GMK NTD',designer:'ZLightningZAP',profile:'cherry',colors:{baseBg:'#B2B4B2',baseLeg:'#491D70',modBg:'RAL 7024',modLeg:'#A7A4E0',accBg:'#491D70',accLeg:'#A7A4E0'},accent:'Enter',alpha:'',legend:'gmk'},
  {type:'moaclab-keycaps',version:1,name:'示例：白黑（RAL 9003 / 9005）',profile:'cherry',colors:{baseBg:'RAL 9003',baseLeg:'RAL 9005',modBg:'RAL 7035',modLeg:'RAL 9005',accBg:'RAL 3020',accLeg:'RAL 9003'},accent:'Esc',alpha:'',legend:'gmk'}
];
// ---------- 配列预设（KLE 格式） ----------
const K=(w,l)=>w===1?[l]:[{w},l];
const flat=a=>a.flatMap(x=>Array.isArray(x)?x:[x]);
const NUM=['~\n`','!\n1','@\n2','#\n3','$\n4','%\n5','^\n6','&\n7','*\n8','(\n9',')\n0','_\n-','+\n='];
const QW=['Q','W','E','R','T','Y','U','I','O','P','{\n[','}\n]'],AS=['A','S','D','F','G','H','J','K','L',':\n;','"\n\''],ZX=['Z','X','C','V','B','N','M','<\n,','>\n.','?\n/'];
const FR=['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12'];
const SIZES=[['60','60%'],['65','65%'],['75','75%（带 F 行）'],['tkl','TKL']];
const BOTTOMS=[['wk','WK'],['wkl','WKL'],['wk7','WK 7u'],['hhkb','HHKB']];
const SIZE_N=Object.fromEntries(SIZES),BOTTOM_N=Object.fromEntries(BOTTOMS);
function bottom60(b){return b==='wk'?[K(1.25,'Ctrl'),K(1.25,'Win'),K(1.25,'Alt'),K(6.25,''),K(1.25,'Alt'),K(1.25,'Win'),K(1.25,'Menu'),K(1.25,'Ctrl')]
  :b==='wkl'?[K(1.5,'Ctrl'),{x:1},K(1.5,'Alt'),K(7,''),K(1.5,'Alt'),{x:1},K(1.5,'Ctrl')]
  :b==='hhkb'?[{x:1.5},'Win',K(1.5,'Alt'),K(7,''),K(1.5,'Alt'),'Win']
  :[K(1.5,'Ctrl'),'Win',K(1.5,'Alt'),K(7,''),K(1.5,'Alt'),'Fn',K(1.5,'Ctrl')];}
function bottom65(b){return b==='wk'?[K(1.25,'Ctrl'),K(1.25,'Win'),K(1.25,'Alt'),K(6.25,''),'Alt','Fn','Ctrl','←','↓','→']
  :b==='wkl'?[K(1.5,'Ctrl'),{x:1},K(1.5,'Alt'),K(7,''),K(1.5,'Alt'),{x:.5},'←','↓','→']
  :[K(1.5,'Ctrl'),'Win',K(1.5,'Alt'),K(7,''),K(1.5,'Alt'),{x:.5},'←','↓','→'];}
// 配列模板：大小 × 底排。HHKB 只有 60%。
function layoutRows(size,b){if(b==='hhkb'&&size!=='60')b='wkl';
  if(size==='60'){if(b==='hhkb')return[flat(['Esc',...NUM.slice(1),'|\n\\','~\n`']),flat([K(1.5,'Tab'),...QW,K(1.5,'Backspace')]),flat([K(1.75,'Ctrl'),...AS,K(2.25,'Enter')]),flat([K(2.25,'Shift'),...ZX,K(1.75,'Shift'),'Fn']),flat(bottom60(b))];
    return[flat(['Esc',...NUM.slice(1),K(2,'Backspace')]),flat([K(1.5,'Tab'),...QW,K(1.5,'|\n\\')]),flat([K(1.75,'Caps Lock'),...AS,K(2.25,'Enter')]),flat([K(2.25,'Shift'),...ZX,K(2.75,'Shift')]),flat(bottom60(b))];}
  const r65=[flat([K(1.5,'Tab'),...QW,K(1.5,'|\n\\'),'PgUp']),flat([K(1.75,'Caps Lock'),...AS,K(2.25,'Enter'),'PgDn']),flat([K(2.25,'Shift'),...ZX,K(1.75,'Shift'),'↑','End']),flat(bottom65(b))];
  if(size==='65')return[flat(['Esc',...NUM.slice(1),K(2,'Backspace'),'Del']),...r65];
  if(size==='75')return[flat(['Esc',...FR,'PrtSc','Pause','Del']),flat([{y:.25},'~\n`',...NUM.slice(1),K(2,'Backspace'),'Home']),...r65];
  return[flat(['Esc',{x:1},...FR.slice(0,4),{x:.5},...FR.slice(4,8),{x:.5},...FR.slice(8),{x:.25},'PrtSc','ScrLk','Pause']),
    flat([{y:.5},'~\n`',...NUM.slice(1),K(2,'Backspace'),{x:.25},'Ins','Home','PgUp']),flat([K(1.5,'Tab'),...QW,K(1.5,'|\n\\'),{x:.25},'Del','End','PgDn']),
    flat([K(1.75,'Caps Lock'),...AS,K(2.25,'Enter')]),flat([K(2.25,'Shift'),...ZX,K(2.75,'Shift'),{x:1.25},'↑']),flat([...bottom60(b),{x:.25},'←','↓','→'])];}
const layoutName=(s,b)=>SIZE_N[s]+' '+BOTTOM_N[b==='hhkb'&&s!=='60'?'wkl':b];
function parseKLE(data){const rows=data.filter(r=>Array.isArray(r));if(!rows.length)throw new Error('没有找到按键行');const keys=[];let y=0;
  rows.forEach(row=>{let x=0,w=1,h=1;for(const it of row){if(it&&typeof it==='object'){if(it.x)x+=it.x;if(it.y)y+=it.y;if(it.w)w=it.w;if(it.h)h=it.h;}else{keys.push({x,y,w,h,lab:String(it)});x+=w;w=1;h=1;}}y+=1;});
  if(!keys.length)throw new Error('没有按键');return keys;}
function kleText(rows){return rows.map(r=>JSON.stringify(r)).join(',\n');}
function parseKLEText(t){const s=t.trim();let d=JSON.parse('['+s+']');if(d.length===1&&Array.isArray(d[0])&&d[0].some(r=>Array.isArray(r)))d=d[0];return parseKLE(d);}
// ---------- 状态 ----------
const S={sheet:null,thumb:'',sampleThumb:'',caseCol:'',capQ:'',exp:{views:['iso'],ratio:'3:2',size:2400},plate:null,roles:JSON.parse(JSON.stringify(DEF_ROLE)),editRole:'top',link:true,unit:1,up:'y',autoUp:true,baked:null,upWhy:'',parts:[],sel:-1,
  layout:kleText(layoutRows('60','wk7')),size:'60',bottom:'wk7',custom:false,flip:false,detect:'',align:{x:0,y:20,z:0,tilt:0},caps:JSON.parse(JSON.stringify(BUILTIN_CAPS[0])),capsOn:true,scene:'studio',view:'iso',fileName:'',fileSize:0,sample:true,hx:{}};
// ---------- 渲染器 ----------
const stage=$('stage');
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:false});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=.92;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
stage.prepend(renderer.domElement);
const scene=new THREE.Scene();
const pmrem=new THREE.PMREMGenerator(renderer);
function studioEnv(temp){const es=new THREE.Scene();es.background=new THREE.Color('#ffffff').multiplyScalar(.3);const pg=new THREE.PlaneGeometry(1,1);
  for(const [p,w,h,i] of [[[-3,5,3],6,5,1.8],[[5,2,0],3,5,1.1],[[-2,1,-5],5,3,.85],[[0,1.2,6],7,2.5,.9],[[0,7,0],8,8,.6]]){const m=new THREE.Mesh(pg,new THREE.MeshBasicMaterial({color:new THREE.Color(temp).multiplyScalar(i),side:THREE.DoubleSide,toneMapped:false}));m.position.set(...p);m.scale.set(w,h,1);m.lookAt(0,0,0);es.add(m);}
  return pmrem.fromScene(es,.025,.1,30).texture;}
const ENV={neutral:studioEnv('#ffffff'),warm:studioEnv('#ffe3c4'),room:pmrem.fromScene(new RoomEnvironment(),0.03).texture};
scene.environment=ENV.neutral;
const camera=new THREE.PerspectiveCamera(30,1,5,8000);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.target.set(0,22,0);controls.minDistance=120;controls.maxDistance=1400;
// 不让相机转到桌面以下、也不拉到背景纸后面，否则画面只剩一片灰
controls.maxPolarAngle=Math.PI*.94;controls.screenSpacePanning=false;
// 场景固定：相机不绕转、不平移，拖动转的是键盘本身（见 spin），滚轮只缩放
controls.enableRotate=false;controls.enablePan=false;
controls.addEventListener('change',()=>{const t=controls.target,s=S.scale||1;const ty=Math.min(Math.max(t.y,0),120*s),tx=Math.min(Math.max(t.x,-300*s),300*s),tz=Math.min(Math.max(t.z,-200*s),200*s);if(ty!==t.y||tx!==t.x||tz!==t.z){const d=new THREE.Vector3(tx-t.x,ty-t.y,tz-t.z);t.add(d);camera.position.add(d);}});
const key=new THREE.DirectionalLight(0xffffff,2.5);key.position.set(470,470,240);key.castShadow=false;
key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-320,right:320,top:240,bottom:-240,near:50,far:1600});key.shadow.bias=-0.0004;key.shadow.normalBias=0.4;
scene.add(key);
const rim=new THREE.DirectionalLight(0xffffff,0.8);rim.position.set(320,180,-380);scene.add(rim);
// 累积软阴影
const BX=900,BZ=640,bakeRes=512;
const bakeCam=new THREE.OrthographicCamera(-BX/2,BX/2,BZ/2,-BZ/2,1,2000);bakeCam.position.set(0,800,0);bakeCam.up.set(0,0,-1);bakeCam.lookAt(0,0,0);const quadCam=new THREE.Camera();bakeCam.layers.set(2);
const bakeLight=new THREE.DirectionalLight(0xffffff,1);bakeLight.castShadow=true;bakeLight.shadow.mapSize.set(1024,1024);Object.assign(bakeLight.shadow.camera,{left:-320,right:320,top:240,bottom:-240,near:50,far:2000});bakeLight.shadow.bias=-0.001;bakeLight.visible=false;bakeLight.layers.enable(2);scene.add(bakeLight);
const catcher=new THREE.Mesh(new THREE.PlaneGeometry(BX,BZ),new THREE.ShadowMaterial({opacity:1}));catcher.rotation.x=-Math.PI/2;catcher.receiveShadow=true;catcher.layers.set(2);scene.add(catcher);
const rtS=new THREE.WebGLRenderTarget(bakeRes,bakeRes),rtA=[new THREE.WebGLRenderTarget(bakeRes,bakeRes),new THREE.WebGLRenderTarget(bakeRes,bakeRes)];
const accMat=new THREE.ShaderMaterial({uniforms:{prev:{value:null},cur:{value:null},w:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vUv;uniform sampler2D prev,cur;uniform float w;void main(){float a=texture2D(cur,vUv).a;a=mix(texture2D(prev,vUv).a,a,w);gl_FragColor=vec4(0.,0.,0.,a);}',depthTest:false,depthWrite:false});
const accScene=new THREE.Scene();accScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),accMat));
const groundMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:rtA[0].texture},op:{value:.8},col:{value:new THREE.Color('#2a2520')}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUv;uniform sampler2D map;uniform float op;uniform vec3 col;void main(){vec2 e=min(vUv,1.-vUv);float f=smoothstep(0.,.12,min(e.x,e.y));gl_FragColor=vec4(col,texture2D(map,vUv).a*op*f);}'});
const ground=new THREE.Mesh(new THREE.PlaneGeometry(BX,BZ),groundMat);ground.rotation.x=-Math.PI/2;ground.position.y=.4;groundMat.polygonOffset=true;groundMat.polygonOffsetFactor=-2;groundMat.polygonOffsetUnits=-2;scene.add(ground);
let bakeN=0;const BAKE_MAX=96;function resetBake(){bakeN=0;}
function halton(i,b){let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b);}return r;}
const kb=new THREE.Group();const spin=new THREE.Group();spin.add(kb);scene.add(spin);
function bakeStep(k){const sq=spin.quaternion.clone(),sp=spin.position.clone();spin.quaternion.identity();spin.position.set(0,0,0);spin.updateMatrixWorld(true);const rt=renderer.getRenderTarget(),cc=renderer.getClearColor(new THREE.Color()),ca=renderer.getClearAlpha();const bg=scene.background;scene.background=null;const hid=[];
  kb.traverse(o=>{if(o.isMesh){o.layers.enable(2);const m=o.material;if(!hid.includes(m)){hid.push(m);m._cw=m.colorWrite;m._dw=m.depthWrite;m.colorWrite=false;m.depthWrite=false;}}});
  for(let s=0;s<k&&bakeN<BAKE_MAX;s++){const u=halton(bakeN+1,2),v=halton(bakeN+1,3);const az=Math.PI*2*u,el=(62+v*24)*Math.PI/180;const R=900;
    bakeLight.position.set(R*Math.cos(az)*Math.cos(el),R*Math.sin(el),R*Math.sin(az)*Math.cos(el));bakeLight.visible=true;
    renderer.setClearColor(0,0);renderer.setRenderTarget(rtS);renderer.clear();renderer.render(scene,bakeCam);bakeLight.visible=false;
    accMat.uniforms.prev.value=rtA[bakeN%2].texture;accMat.uniforms.cur.value=rtS.texture;accMat.uniforms.w.value=1/(bakeN+1);
    renderer.setRenderTarget(rtA[(bakeN+1)%2]);renderer.render(accScene,quadCam);bakeN++;groundMat.uniforms.map.value=rtA[bakeN%2].texture;}
  hid.forEach(m=>{m.colorWrite=m._cw;m.depthWrite=m._dw;});scene.background=bg;renderer.setRenderTarget(rt);renderer.setClearColor(cc,ca);spin.quaternion.copy(sq);spin.position.copy(sp);spin.updateMatrixWorld(true);}
// ---------- 细节纹理 ----------
function noiseTex(normal){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');const d=g.createImageData(256,256);
  for(let i=0;i<d.data.length;i+=4){const v=Math.random();if(normal){d.data[i]=128+(Math.random()-.5)*90;d.data[i+1]=128+(Math.random()-.5)*90;d.data[i+2]=255;}else{const r=200+v*55;d.data[i]=d.data[i+1]=d.data[i+2]=r;}d.data[i+3]=255;}
  g.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(.18,.18);if(!normal)t.colorSpace=THREE.NoColorSpace;return t;}
const blastN=noiseTex(true),blastR=noiseTex(false);
// 没有 UV 的 CAD 网格：按法线主轴做三向平面 UV，让喷砂颗粒能贴上
function boxUV(g){g.computeBoundingBox();const p=g.attributes.position;if(!g.attributes.normal)g.computeVertexNormals();const n=g.attributes.normal;const uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));let u,v;if(ax>=ay&&ax>=az){u=p.getZ(i);v=p.getY(i);}else if(ay>=az){u=p.getX(i);v=p.getZ(i);}else{u=p.getX(i);v=p.getY(i);}uv[i*2]=u;uv[i*2+1]=v;}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
// ---------- 模型 ----------
const roleMats={top:new THREE.MeshPhysicalMaterial(),bot:new THREE.MeshPhysicalMaterial(),wt:new THREE.MeshPhysicalMaterial(),plate:new THREE.MeshPhysicalMaterial()};
const model=new THREE.Group(),orient=new THREE.Group();model.add(orient);kb.add(model);
const selBox=new THREE.BoxHelper(undefined,0x0095f6);selBox.visible=false;scene.add(selBox);
function clearModel(){orient.clear();S.baked=null;S.remote=null;S.upWhy='';S.flip=false;S.yaw=false;S.rest=null;S.parts=[];S.sel=-1;selBox.visible=false;}
function addPart(mesh,name,color,matName,src){mesh.castShadow=mesh.receiveShadow=true;if(!mesh.geometry.attributes.uv)boxUV(mesh.geometry);
  const own=new THREE.MeshPhysicalMaterial({color:color||'#9a9a9a',roughness:.5,metalness:0,side:THREE.DoubleSide});let mat='';
  if(src&&src.isMeshStandardMaterial){own.metalness=src.metalness;own.roughness=src.roughness;mat=src.name||'';}
  if(color&&!src){const r=matFromName(matName);mat=r.n;own.setValues(r.p);if(r.blast){own.normalMap=blastN;own.normalScale=new THREE.Vector2(.12*r.blast,.12*r.blast);own.roughnessMap=blastR;}}
  const hasMat=!!color;S.parts.push({mesh,name:name||('零件 '+(S.parts.length+1)),role:guessRole(name)||(hasMat?'other':'bot'),own,mat});}
function guessRole(n){n=(n||'').toLowerCase();if(/plate|定位板/.test(n))return'plate';if(/weight|配重|铜块/.test(n))return'wt';if(/top|upper|上壳/.test(n))return'top';if(/bottom|lower|下壳|case|外壳/.test(n))return'bot';if(/pcb|switch|轴|stab|卫星/.test(n))return'other';return null;}
// 图纸外观名 → 材质：STEP 的 COLOUR_RGB 名字里常带「铝 - 喷砂」「黄铜 - 抛光」这类外观名
function stepColourNames(buf){const t=new TextDecoder('latin1').decode(new Uint8Array(buf));const out=[];const re=/COLOUR_RGB\s*\(\s*'((?:[^']|'')*)'\s*,\s*([-\d.eE+]+)\s*,\s*([-\d.eE+]+)\s*,\s*([-\d.eE+]+)\s*\)/g;let m;
  const dec=x=>x.replace(/''/g,"'").replace(/\\X2\\((?:[0-9A-F]{4})+)\\X0\\/gi,(_,h)=>String.fromCharCode(...h.match(/.{4}/g).map(v=>parseInt(v,16)))).replace(/\\X\\([0-9A-F]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
  while((m=re.exec(t))){const c=new THREE.Color().setRGB(+m[2],+m[3],+m[4],THREE.SRGBColorSpace);out.push({name:dec(m[1]).trim(),c});}return out;}
function nameForColor(list,c){let best=null,bd=.0004;for(const e of list){const d=(e.c.r-c.r)**2+(e.c.g-c.g)**2+(e.c.b-c.b)**2;if(d<bd){bd=d;best=e.name;}}return best;}
function matFromName(raw){const n=(raw||'').toLowerCase();const pol=/抛光|镜面|polish|mirror|chrome/.test(n),gloss=/亮|gloss|shiny/.test(n),blast=/喷砂|哑|磨砂|美光|拉丝|blast|matte|satin|brush|bead/.test(n);
  const rough=(a,b,c)=>pol?a:gloss?b:blast?c:c;let k,p,b=0;
  if(/黄铜|brass/.test(n)){k='黄铜';p={metalness:1,roughness:rough(.08,.18,.38)};b=blast?1:0;}
  else if(/红铜|紫铜|copper/.test(n)){k='红铜';p={metalness:1,roughness:rough(.08,.18,.38)};b=blast?1:0;}
  else if(/不锈钢|stainless|steel|钢/.test(n)){k='不锈钢';p={metalness:1,roughness:rough(.07,.16,.36)};b=blast?1:0;}
  else if(/钛|titan/.test(n)){k='钛';p={metalness:1,roughness:rough(.1,.2,.4)};b=blast?1:0;}
  else if(/碳纤|carbon/.test(n)){k='碳纤维';p={metalness:0,roughness:.35,clearcoat:1,clearcoatRoughness:.08};}
  else if(/pcb|fr-?4/.test(n)){k='FR4';p={metalness:0,roughness:.5};}
  else if(/橡胶|硅胶|rubber|silicone/.test(n)){k='硅胶';p={metalness:0,roughness:.9};}
  else if(/透明|clear|transparent|glass|玻璃|亚克力|acrylic/.test(n)){k='透明 PC';p={metalness:0,roughness:blast?.45:.05,transmission:.9,thickness:3};}
  else if(/塑料|plastic|pc\b|聚碳|abs|pom|pbt|尼龙|nylon/.test(n)){k='塑料';p={metalness:0,roughness:rough(.15,.25,.55)};}
  else if(/铝|alum/.test(n)){k='铝';p={metalness:.88,roughness:rough(.08,.17,.46)};b=pol||gloss?0:1;}
  else{k='阳极铝';p={metalness:.88,roughness:.46};b=1;}
  return{n:raw&&!/^opaque\(/i.test(raw)?raw:k+(b?' 喷砂':pol?' 抛光':''),p,blast:b};}
function normalize(){orient.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),(S.flip?Math.PI:0)+(S.yaw?Math.PI/2:0)).multiply(S.rest||new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),S.up==='z'?-Math.PI/2:0));orient.scale.setScalar(S.unit);orient.position.set(0,0,0);model.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(orient);const c=b.getCenter(new THREE.Vector3());orient.position.set(-c.x,-b.min.y,-c.z);model.updateMatrixWorld(true);frame();resetBake();}
// 键盘长边转到左右方向（有的图纸长边沿 Y 轴画）
// 让键盘平放在自己的底面上：找朝下的大平面里、能托住整机的那一个（楔形底壳的图纸常常是定位板水平画的）
function restOnBottom(){S.rest=null;S.flip=false;S.yaw=false;normalize();const groups=new Map(),A=new THREE.Vector3(),B=new THREE.Vector3(),C=new THREE.Vector3(),n=new THREE.Vector3(),e=new THREE.Vector3();const verts=[];
  for(const p of S.parts){const g=p.mesh.geometry,pos=g.attributes.position,idx=g.index,M=p.mesh.matrixWorld,cnt=(idx?idx.count:pos.count)/3,step=Math.max(1,Math.floor(pos.count/30000));
    for(let i=0;i<pos.count;i+=step)verts.push(A.fromBufferAttribute(pos,i).applyMatrix4(M).clone());
    for(let t=0;t<cnt;t++){A.fromBufferAttribute(pos,idx?idx.getX(t*3):t*3).applyMatrix4(M);B.fromBufferAttribute(pos,idx?idx.getX(t*3+1):t*3+1).applyMatrix4(M);C.fromBufferAttribute(pos,idx?idx.getX(t*3+2):t*3+2).applyMatrix4(M);
      n.subVectors(B,A).cross(e.subVectors(C,A));const L=n.length();if(L<1e-9)continue;n.divideScalar(L);if(n.y>-.9)continue;
      const k=Math.round(n.x*100)+','+Math.round(n.z*100);let q=groups.get(k);if(!q){q={a:0,n:new THREE.Vector3(),d:[]};groups.set(k,q);}q.a+=L/2;q.n.addScaledVector(n,L/2);q.d.push(A.dot(n),L/2);}}
  let best=null;for(const q of [...groups.values()].sort((a,b)=>b.a-a.a).slice(0,6)){const nn=q.n.clone().normalize();let sup=-1e9;for(const v of verts)sup=Math.max(sup,v.dot(nn));
    let on=0;
    for(let i=0;i<q.d.length;i+=2)if(q.d[i]>sup-.6)on+=q.d[i+1];if(!best||on>best.on)best={on,n:nn};}
  const ang=best?Math.acos(Math.min(1,-best.n.y))*180/Math.PI:0;
  if(best&&best.on>500&&ang>.3&&ang<15){S.rest=new THREE.Quaternion().setFromUnitVectors(best.n,new THREE.Vector3(0,-1,0));normalize();}}
// 自动转正（任意图纸）：orient.js 按大平面法线和最小外接矩形把厚度方向转到上下、长边转到左右，
// 再判断哪面朝上：定位板轴孔和配列模板比对，从上往下看是镜像就翻面；轴孔对称时看定位板在整机的上半还是下半；
// 没有轴孔时比较最上和最下两层大平面的面积（底面是整块板，顶面是边框）。前后方向仍由 fitCaps 的配列匹配决定。
// 转正直接烘焙进零件网格（S.baked 记下累计的旋转，手动改「朝上的轴」或重新识别时先转回原样），
// 这样后面所有包围盒都是贴合的，不会因为网格斜着而把键盘抬离地面
const upQ=()=>new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),S.up==='z'?-Math.PI/2:0);
function bakeWorld(qw){const u=upQ(),q=u.clone().invert().multiply(qw).multiply(u);for(const p of S.parts)p.mesh.geometry.applyQuaternion(q);S.baked=q.clone().multiply(S.baked||new THREE.Quaternion());}
function unbake(){if(!S.baked)return;const q=S.baked.clone().invert();for(const p of S.parts)p.mesh.geometry.applyQuaternion(q);S.baked=null;}
function autoBase(){unbake();S.rest=null;S.flip=false;S.yaw=false;S.upWhy='';normalize();if(!S.autoUp)return;
  const vis=S.parts.filter(p=>p.mesh.visible&&p.role!=='hide').map(p=>p.mesh);if(!vis.length)return;
  bakeWorld(uprightFrame(vis).q);normalize();S.upWhy=upsideDecide(vis);}
function turnOver(){bakeWorld(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI));normalize();}
// 哪面朝上：有轴孔时看配列是不是镜像（最可靠）；否则看两面的「起伏」：底面是封闭的平面（楔形也是平面），
// 顶面是边框围着凹下去的开口，内部偏离外圈平面多的一面朝上；都分不出来时看定位板在整机上半还是下半。
// 没有轴孔时前后也在这里定：整机厚的一侧是后面（键盘后高前低）。
const visMeshes=()=>S.parts.filter(p=>p.mesh.visible&&p.role!=='hide').map(p=>p.mesh);
function surface(vis){model.updateMatrixWorld(true);return surfaceMaps(collectTriangles(vis||visMeshes()));}
function upsideDecide(vis){model.updateMatrixWorld(true);const src=holeSource();
  if(src){const {scan}=flatScan(src.g);if(scan.holes.length>=30){const a=matchLayout(scan.holes),b=matchLayout(scan.holes.map(([x,z,w])=>[-x,z,w]));
    if(b.score<a.score-2){turnOver();return 'holes';}if(a.score<b.score-2)return 'holes';}}
  let why='';const m=surface(vis);
  if(m){const r=faceRelief(m);if(r.bottom>r.top*1.5+.3){turnOver();why='relief';}else if(r.top>r.bottom*1.5+.3)why='relief';}
  if(!why&&src){const all=new THREE.Box3();vis.forEach(m=>all.expandByObject(m));const pb=new THREE.Box3();src.g.forEach(p=>pb.expandByObject(p.mesh));
    const r=((pb.min.y+pb.max.y)/2-all.min.y)/Math.max(1e-6,all.max.y-all.min.y);if(r<.42){turnOver();why='plate';}else if(r>.58)why='plate';}
  if(!src){const m2=surface(vis);if(m2&&backSign(m2)<0){bakeWorld(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI));normalize();}}
  return why;}
function autoYaw(){const f=S.flip;restOnBottom();const s=new THREE.Box3().setFromObject(orient).getSize(new THREE.Vector3());S.yaw=s.z>s.x*1.05;S.flip=f;normalize();}
function guessUnit(){orient.rotation.set(0,0,0);orient.scale.setScalar(1);orient.position.set(0,0,0);model.updateMatrixWorld(true);const s=new THREE.Box3().setFromObject(orient).getSize(new THREE.Vector3());const m=Math.max(s.x,s.y,s.z);
  S.unit=m<1.5?1000:m<45?10:1;$('unit').value=String(S.unit);}
function frame(){kbHeight();applySpin();const b=new THREE.Box3().setFromObject(kb);const s=b.getSize(new THREE.Vector3());S.scale=Math.max(.5,Math.max(s.x,s.z)/305);setView(S.view);}
// 示例图纸：Wayne 给的 TGR Jane V2 TKL（STEP 原图转成网格内置，去掉 PCB；生成脚本 scripts/build-kb-sample.cjs）。
// 和上传同一份 STEP 走同样的流程：自动转正、按轴孔识别配列、读外观名定材质。
function sampleParts(){const d=SAMPLE_KB;if(!d._buf){const bs=atob(d._bin),u8=new Uint8Array(bs.length);for(let i=0;i<bs.length;i++)u8[i]=bs.charCodeAt(i);d._buf=u8.buffer;}
  return d.parts.map(e=>{const pos=new Float32Array(d._buf,e.p,e.nv*3).slice();
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    if(e.n>=0){const qn=new Int8Array(d._buf,e.n,e.nv*3),nn=new Float32Array(e.nv*3);for(let i=0;i<nn.length;i++)nn[i]=qn[i]/127;g.setAttribute('normal',new THREE.BufferAttribute(nn,3));}
    g.setIndex(new THREE.BufferAttribute(e.i32?new Uint32Array(d._buf,e.i,e.nt*3).slice():new Uint16Array(d._buf,e.i,e.nt*3).slice(),1));if(e.n<0)g.computeVertexNormals();return [g,e];});}
const SAMPLE_NAME=SAMPLE_KB.name;
function loadSample(){clearModel();for(const [g,e] of sampleParts()){const m=new THREE.Mesh(g);orient.add(m);const col=e.color?new THREE.Color(e.color[0],e.color[1],e.color[2]):null;addPart(m,e.name,col,e.mat);}
  S.unit=1;S.up='z';$('unit').value='1';$('up').value=S.autoUp?'auto':'z';S.fileName='示例：'+SAMPLE_NAME;S.fileSize=0;S.sample=true;
  autoBase();autoYaw();assignMats();S.manual=false;fitCaps(true);thumbSoon();}
// 当前键盘的缩略图（等轴视角），给顶部选择条和图纸卡片用
function thumbSoon(){setTimeout(()=>{const v=S.view;setView('iso',1.5);const u=snap(360,240);setView(v);S.thumb=u;if(S.sample)S.sampleThumb=u;renderUI();},60);}
// 载入用户图纸
let occtP=null;
function occt(){if(!occtP)occtP=(window.occtimportjs?Promise.resolve():opts.loadScript(opts.occtScriptUrl)).then(()=>window.occtimportjs({locateFile:()=>opts.occtWasmUrl}));return occtP;}
function busy(t){$('busy').textContent=t||'';$('busy').classList.toggle('on',!!t);}
async function loadFile(f){const ext=(f.name.split('.').pop()||'').toLowerCase();busy('正在读取 '+f.name+' …');$('ioErr').textContent='';
  try{const buf=await f.arrayBuffer();clearModel();
    if(ext==='step'||ext==='stp'||ext==='igs'||ext==='iges'){busy('正在转换 STEP（大文件可能要几十秒）…');await new Promise(r=>setTimeout(r,30));const oc=await occt();
      const res=(ext==='igs'||ext==='iges')?oc.ReadIgesFile(new Uint8Array(buf),null):oc.ReadStepFile(new Uint8Array(buf),{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.0006,angularDeflection:.25});
      if(!res||!res.success||!res.meshes.length)throw new Error('STEP 转换失败');const cn=(ext==='step'||ext==='stp')?stepColourNames(buf):[];
      res.meshes.forEach((m,i)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(m.attributes.position.array,3));if(m.attributes.normal)g.setAttribute('normal',new THREE.Float32BufferAttribute(m.attributes.normal.array,3));if(m.index)g.setIndex(m.index.array);if(!m.attributes.normal)g.computeVertexNormals();
        const mesh=new THREE.Mesh(g);orient.add(mesh);const col=m.color?new THREE.Color(m.color[0],m.color[1],m.color[2]):null;addPart(mesh,m.name||('零件 '+(i+1)),col,col&&nameForColor(cn,col));});
      S.up='z';S.unit=1;}
    else if(ext==='glb'||ext==='gltf'){const gl=await new Promise((ok,no)=>new GLTFLoader().parse(buf,'',ok,no));gl.scene.updateMatrixWorld(true);
      gl.scene.traverse(o=>{if(o.isMesh){const g=o.geometry.clone().applyMatrix4(o.matrixWorld);const mesh=new THREE.Mesh(g);orient.add(mesh);addPart(mesh,o.name||o.parent?.name,o.material?.color,'',o.material);}});S.up='y';guessUnit();}
    else if(ext==='stl'){const g=new STLLoader().parse(buf);g.computeVertexNormals();const mesh=new THREE.Mesh(g);orient.add(mesh);addPart(mesh,f.name.replace(/\.[^.]+$/,''));S.up='z';guessUnit();}
    else throw new Error('不支持的格式：'+ext);
    if(!S.parts.length)throw new Error('文件里没有可显示的网格');
    $('up').value=S.autoUp?'auto':S.up;$('unit').value=String(S.unit);S.fileName=f.name;S.fileSize=f.size;S.sample=false;autoBase();autoYaw();assignMats();S.manual=false;fitCaps(true);busy('');thumbSoon();
  }catch(e){console.error(e);busy('');$('ioErr').textContent='';alertBox('载入失败：'+(e.message||e));}}
function alertBox(t){$('fileInfo').textContent=t;$('fileInfo').style.color='var(--red)';setTimeout(()=>{$('fileInfo').style.color='';},6000);}
// ---------- 外观 ----------
function setMat(m,cfg){const f=FINS[cfg.fin],pal=palette(cfg.fin,cfg.mat);let hex;const code=cfg.code&&resolveCode(cfg.code);
  if(code&&!f.raw){hex=code.hex;}else{const hit=pal.find(p=>p[0]===cfg.col)||pal[0];cfg.col=hit[0];hex=hit[1];}
  m.setValues({metalness:0,roughness:.5,clearcoat:0,clearcoatRoughness:0,iridescence:0,transmission:0,thickness:0,normalMap:null,roughnessMap:null,side:THREE.DoubleSide});m.setValues(f.p);
  m.color.set(hex);if(cfg.col==='PVD 彩虹'&&!code){m.iridescence=1;m.iridescenceIOR=1.9;m.iridescenceThicknessRange=[150,900];}
  if(f.blast){m.normalMap=blastN;m.normalScale=new THREE.Vector2(.12*f.blast,.12*f.blast);m.roughnessMap=blastR;}
  m.needsUpdate=true;return hex;}
function assignMats(){const r=S.roles;if(S.link)Object.assign(r.bot,{mat:r.top.mat,fin:r.top.fin,col:r.top.col,code:r.top.code});
  S.hx={};for(const k of Object.keys(roleMats))S.hx[k]=setMat(roleMats[k],r[k]);
  for(const p of S.parts){p.mesh.visible=p.role!=='hide';p.mesh.material=roleMats[p.role]||p.own;}resetBake();}
// ---------- 键帽 ----------
const U=19.05;const caps=new THREE.Group();kb.add(caps);
const capMat=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.36,metalness:0,specularIntensity:.55,sheen:.15,sheenRoughness:.6});
{const gN=noiseTex(true);gN.repeat.set(40,40);capMat.normalMap=gN;capMat.normalScale=new THREE.Vector2(.015,.015);}
// 每格四周留 PAD 像素同色边：贴图缩小采样（mipmap）时不会混进相邻键帽的颜色，否则深色键帽边缘会出现一圈浅色亮边
const CELL=128,PAD=10,atlas=document.createElement('canvas');atlas.width=2048;atlas.height=(CELL+2*PAD)*12;
const atlasTex=new THREE.CanvasTexture(atlas);atlasTex.flipY=false;atlasTex.colorSpace=THREE.SRGBColorSpace;atlasTex.anisotropy=8;capMat.map=atlasTex;
let CAPGEO=null;const WIDTHS=[1,1.25,1.5,1.75,2,2.25,2.75,6.25,7];
function capGeo(w,row){const near=WIDTHS.reduce((a,b)=>Math.abs(b-w)<Math.abs(a-w)?b:a);const e=CAPGEO[`${near}u_r${row}`];
  const q=new Int16Array(CAPGEO._buf,e.p,e.nv*3),ix=new Uint16Array(CAPGEO._buf,e.i,e.nt*3);
  const wb=w*U-.89,wn=near*U-.89;const pos=new Float32Array(e.nv*3);
  for(let i=0;i<e.nv;i++){let x=q[i*3]/100;const y=q[i*3+1]/100,z=q[i*3+2]/100;
    if(near!==w){const half=wn/2,core=half-4.5;x=Math.abs(x)<=core?x*(wb/2-4.5)/core:Math.sign(x)*(Math.abs(x)-core+(wb/2-4.5));} // 只拉伸中段，保住两端倒角
    pos[i*3]=x;pos[i*3+1]=z;pos[i*3+2]=-y;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix),1));g.computeVertexNormals();capAO(g);return g;}
// 键帽侧壁的近似环境光遮蔽：真实键盘相邻键帽互相挡光，侧壁越往下越暗。实时阴影解不出 0.9 mm 的缝，
// 不做这一步时侧壁和顶面一样亮，正面看每条缝都像在发光。顶面（法线朝上）不受影响。
function capAO(g){const p=g.attributes.position,n=g.attributes.normal,c=new Float32Array(p.count*3);let top=0;
  for(let i=0;i<p.count;i++)top=Math.max(top,p.getY(i));
  for(let i=0;i<p.count;i++){const t=Math.min(1,Math.max(0,p.getY(i)/(top||1))),ny=n.getY(i);
    const side=Math.min(1,Math.max(0,(.8-ny)/.45)),a=1-side*(1-(.18+.72*Math.pow(t,1.8)));c[i*3]=c[i*3+1]=c[i*3+2]=a;}
  g.setAttribute('color',new THREE.BufferAttribute(c,3));}
function capUV(g,k){const p=g.attributes.position,uv=new Float32Array(p.count*2),wb=k.w*U-.89;
  for(let i=0;i<p.count;i++){uv[i*2]=(k.cell[0]+(p.getX(i)/wb+.5)*k.cell[2])/atlas.width;uv[i*2+1]=(k.cell[1]+(p.getZ(i)/18.16+.5)*CELL)/atlas.height;}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
// 键帽套装缩略图：用页面里同一套 GMK Cherry 键帽网格，按套装色号和字符渲一小块（左上角 Esc + 数字行、Tab、Caps、Shift），
// 和实物照片的角度接近。另开一个小 WebGL 画布，按需逐个渲染并缓存。
const capThumbCache=new Map();let thumbR=null;
function capThumb(p){const key=p.name+'|'+JSON.stringify(p.colors)+'|'+(p.accent||'');if(capThumbCache.has(key))return capThumbCache.get(key);if(!CAPGEO)return'';
  if(!thumbR){const cv=document.createElement('canvas');const r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});r.setPixelRatio(1);r.setSize(320,240,false);r.setClearColor(0xe9e7e2,1);
    r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.NeutralToneMapping;r.toneMappingExposure=1;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
    const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight(0xffffff,0x8a8580,1.6));const d=new THREE.DirectionalLight(0xffffff,2.4);d.position.set(-60,140,90);d.castShadow=true;d.shadow.mapSize.set(1024,1024);
    Object.assign(d.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:400});d.shadow.radius=4;sc.add(d);const f=new THREE.DirectionalLight(0xffffff,.6);f.position.set(80,60,-40);sc.add(f);
    const plate=new THREE.Mesh(new THREE.BoxGeometry(200,3,120),new THREE.MeshStandardMaterial({color:0x8e8b86,roughness:.5,metalness:.3}));plate.position.set(30,-7.5,15);plate.receiveShadow=true;sc.add(plate);
    const cam=new THREE.PerspectiveCamera(24,4/3,10,1000);cam.position.set(-30,150,185);cam.lookAt(44,0,22);thumbR={r,sc,cam,g:new THREE.Group()};sc.add(thumbR.g);}
  const {r,sc,cam,g}=thumbR;g.children.forEach(m=>{m.geometry.dispose();m.material.map?.dispose();m.material.dispose();});g.clear();
  const c=capHex(p),acc=tokens(p.accent).map(t=>t.toLowerCase());const kind=(lab,mod)=>acc.includes(lab.toLowerCase())?'acc':mod?'mod':'base';
  const L=[[1,[['Esc',1,1],['!\n1',1],['@\n2',1],['#\n3',1],['$\n4',1],['%\n5',1]]],[2,[['Tab',1.5,1],['Q',1],['W',1],['E',1],['R',1]]],[3,[['Caps Lock',1.75,1],['A',1],['S',1],['D',1],['F',1]]],[4,[['Shift',2.25,1],['Z',1],['X',1],['C',1]]]];
  L.forEach(([row,keys],ri)=>{let x=0;for(const [lab,w,mod] of keys){const k=kind(lab,mod);const cv=document.createElement('canvas');cv.width=Math.round(96*w);cv.height=96;const x2=cv.getContext('2d');
      x2.fillStyle=c[k+'Bg'];x2.fillRect(0,0,cv.width,96);x2.fillStyle=c[k+'Leg'];const t=mod?(GMK_MOD[lab.toLowerCase()]||lab):lab;const ls=t.split('\n');
      x2.font=`600 ${mod?13:ls.length>1?15:19}px -apple-system,"Helvetica Neue",Arial,sans-serif`;x2.textBaseline='top';ls.forEach((s,i)=>x2.fillText(s,18+(w-1)*6,22+i*18));
      const tex=new THREE.CanvasTexture(cv);tex.flipY=false;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
      const geo=capGeo(w,row),ps=geo.attributes.position,uv=new Float32Array(ps.count*2),wb=w*U-.89;for(let i=0;i<ps.count;i++){uv[i*2]=ps.getX(i)/wb+.5;uv[i*2+1]=ps.getZ(i)/18.16+.5;}geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
      const m=new THREE.Mesh(geo,new THREE.MeshPhysicalMaterial({map:tex,roughness:.42,specularIntensity:.5,sheen:.12}));m.castShadow=m.receiveShadow=true;m.position.set((x+w/2)*U,0,ri*U);g.add(m);x+=w;}});
  r.render(sc,cam);const url=r.domElement.toDataURL('image/jpeg',.86);capThumbCache.set(key,url);return url;}
let KEYS=[];
function buildCaps(){if(!CAPGEO)return;let keys;try{keys=parseKLEText(S.layout);$('kleErr').textContent='';}catch(e){$('kleErr').textContent='配列解析失败：'+e.message;return;}
  caps.children.forEach(m=>m.geometry.dispose());caps.clear();
  const minX=Math.min(...keys.map(k=>k.x)),maxX=Math.max(...keys.map(k=>k.x+k.w)),minY=Math.min(...keys.map(k=>k.y)),maxY=Math.max(...keys.map(k=>k.y+k.h));
  const rowsY=[...new Set(keys.map(k=>Math.round(k.y)))].sort((a,b)=>a-b);const N=rowsY.length;
  const prof=N>=6?[1,1,2,3,4,4]:N===5?[1,2,3,4,4]:N===4?[2,3,4,4]:[3,3,3,3];
  // 图集排布
  let cx=0,cy=0;for(const k of keys){const w=k.w*CELL;if(cx+w+2*PAD>atlas.width){cx=0;cy+=CELL+2*PAD;}k.cell=[cx+PAD,cy+PAD,w];cx+=w+2*PAD;}
  if(cy+CELL+2*PAD>atlas.height){atlas.height=cy+CELL+2*PAD;atlasTex.dispose();}
  for(const k of keys){const ri=rowsY.indexOf(Math.round(k.y));k.row=prof[Math.min(ri,prof.length-1)]||4;k.last=ri===N-1;
    const g=capGeo(k.w,k.row);capUV(g,k);const m=new THREE.Mesh(g,capMat);m.castShadow=m.receiveShadow=true;
    k.px=(k.x+k.w/2-(minX+maxX)/2)*U;k.pz=(k.y+k.h/2-(minY+maxY)/2)*U;m.position.set(k.px,0,k.pz);caps.add(m);}
  KEYS=keys;S.layoutSize=[(maxX-minX)*U,(maxY-minY)*U];drawAtlas();placeCaps();}
function keyOffsets(offs){S.keyOff=offs&&offs.length===caps.children.length?offs:null;caps.children.forEach((m,i)=>{const k=KEYS[i],o=S.keyOff?S.keyOff[i]:[0,0];m.position.set(k.px+o[0],0,k.pz+o[1]);});buildKit();}
const CAP_ABOVE=6;
// 键帽下面的「套件」：键帽底边 18.16 mm、间距 19.05 mm，键帽之间本来就有约 0.9 mm 的缝（上窄下宽，斜看更宽），
// 实物从缝里看到的是轴体和定位板。图纸常常只有外壳，没有轴体，缝里就露出外壳底面的颜色，看着像键帽没对齐。
// 所以每个键位下面都放一颗 MX 轴体外壳（底 15.6 mm、高 5.2 mm），图纸里没有定位板时再垫一块深色板面（板面在键帽底面下方 CAP_ABOVE）。
const kit=new THREE.Group();kb.add(kit);
const swMat=new THREE.MeshStandardMaterial({color:0x2a2b2e,roughness:.55,metalness:0});
const kitPlateMat=new THREE.MeshStandardMaterial({color:0x3a3c40,roughness:.45,metalness:.55});
const SW_GEO=(()=>{const g=new THREE.CylinderGeometry(12/Math.SQRT2,15.6/Math.SQRT2,5.2,4,1);g.rotateY(Math.PI/4);g.translate(0,2.6,0);return g;})();
// 缝底遮光：实物键帽高 8–11 mm、缝只有 0.9 mm，光照不进缝底，看下去是一条黑线；实时渲染的阴影贴图分辨不了这么窄的缝，
// 缝里的定位板会被照亮，显得缝又宽又亮。所以在每个键位下、键帽底面以下 0.3 mm 铺一块按 19.05 mm 键距的深色薄片，相邻键位连成一片。
const shadeMat=new THREE.MeshStandardMaterial({color:0x111113,roughness:.95,metalness:0});
const SHADE_GEO=new THREE.BoxGeometry(1,.4,1);SHADE_GEO.translate(0,-.5,0);
let swMesh=null,kitPlate=null,shadeMesh=null;
function buildKit(){if(swMesh){kit.remove(swMesh);swMesh.dispose();swMesh=null;}if(shadeMesh){kit.remove(shadeMesh);shadeMesh.dispose();shadeMesh=null;}if(kitPlate){kit.remove(kitPlate);kitPlate.geometry.dispose();kitPlate=null;}
  const plateY=-CAP_ABOVE;const n=caps.children.length;
  if(n){const M=new THREE.Matrix4();swMesh=new THREE.InstancedMesh(SW_GEO,swMat,KEYS.reduce((a,k)=>a+(k.w>=2?3:1),0));let j=0;
    caps.children.forEach((m,i)=>{const k=KEYS[i],xs=k.w>=2?[0,-(k.w>=6?50:12),(k.w>=6?50:12)]:[0];  // 长键加两颗卫星轴位置的轴座
      for(const dx of xs){if(m.visible)M.makeTranslation(m.position.x+dx,plateY,m.position.z);else M.makeScale(0,0,0);swMesh.setMatrixAt(j++,M);}});
    swMesh.castShadow=false;swMesh.receiveShadow=true;kit.add(swMesh);
    shadeMesh=new THREE.InstancedMesh(SHADE_GEO,shadeMat,n);const Q=new THREE.Quaternion(),V=new THREE.Vector3();
    caps.children.forEach((m,i)=>{const k=KEYS[i];shadeMesh.setMatrixAt(i,m.visible?M.compose(V.set(m.position.x,0,m.position.z),Q,new THREE.Vector3(k.w*U+.02,1,(k.h||1)*U+.02)):M.makeScale(0,0,0));});
    shadeMesh.castShadow=false;shadeMesh.receiveShadow=false;kit.add(shadeMesh);}
  if(S.kitPlate){const [w,d]=S.kitPlate;kitPlate=new THREE.Mesh(new THREE.BoxGeometry(w,1.5,d),kitPlateMat);kitPlate.position.set(0,plateY-.75,0);kitPlate.receiveShadow=true;kit.add(kitPlate);}}
function placeCaps(){const a=S.align;caps.position.set(a.x,a.y,a.z);caps.rotation.set(a.tilt*Math.PI/180,0,0);caps.visible=S.capsOn;
  kit.position.copy(caps.position);kit.rotation.copy(caps.rotation);keyHide(S.hideKeys);kit.visible=S.capsOn;resetBake();}
// ---------- 按图纸识别配列 ----------
// 1) 定位板上的轴孔：把定位板转平，取侧壁三角形，按位置连通成孔，13–16 mm 的方孔就是轴位；
// 2) 和各个配列模板的轴位比对（平移迭代 + 前后颠倒各试一次），漏掉和多出的轴位最少者胜；
// 3) 没有轴孔时，按定位板或外壳的宽深估计大小。
function tmplCenters(rows){return keyCenters(parseKLE(rows));}
function keyCenters(keys){const minX=Math.min(...keys.map(k=>k.x)),maxX=Math.max(...keys.map(k=>k.x+k.w)),minY=Math.min(...keys.map(k=>k.y)),maxY=Math.max(...keys.map(k=>k.y+k.h));
  return keys.map(k=>[(k.x+k.w/2-(minX+maxX)/2)*U,(k.y+k.h/2-(minY+maxY)/2)*U]);}
function plateScan(plates,tilt){const R=new THREE.Matrix4().makeRotationX(-tilt*Math.PI/180);const va=new THREE.Vector3(),vb=new THREE.Vector3(),vc=new THREE.Vector3(),e1=new THREE.Vector3(),e2=new THREE.Vector3();
  const pts=[],parent=[],map=new Map(),cell=.5;let top=-1e9;const box=[1e9,1e9,-1e9,-1e9];
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};const uni=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[a]=b;};
  const add=q=>{const i=parent.length;parent.push(i);pts.push(q.x,q.y,q.z);const key=Math.round(q.x/cell)+','+Math.round(q.z/cell);const e=map.get(key);if(e!==undefined)uni(i,e);else map.set(key,i);return i;};
  for(const p of plates){const g=p.mesh.geometry,pos=g.attributes.position,idx=g.index;const M=new THREE.Matrix4().multiplyMatrices(R,p.mesh.matrixWorld);const n=(idx?idx.count:pos.count)/3;
    for(let t=0;t<n;t++){const ia=idx?idx.getX(t*3):t*3,ib=idx?idx.getX(t*3+1):t*3+1,ic=idx?idx.getX(t*3+2):t*3+2;
      va.fromBufferAttribute(pos,ia).applyMatrix4(M);vb.fromBufferAttribute(pos,ib).applyMatrix4(M);vc.fromBufferAttribute(pos,ic).applyMatrix4(M);
      for(const q of [va,vb,vc]){if(q.y>top)top=q.y;if(q.x<box[0])box[0]=q.x;if(q.z<box[1])box[1]=q.z;if(q.x>box[2])box[2]=q.x;if(q.z>box[3])box[3]=q.z;}
      e1.subVectors(vb,va);e2.subVectors(vc,va);e1.cross(e2);const L=e1.length();if(L<1e-9||Math.abs(e1.y/L)>.3)continue;
      const i0=add(va),i1=add(vb),i2=add(vc);uni(i0,i1);uni(i1,i2);}}
  const boxes=new Map();for(let i=0;i<parent.length;i++){const r=find(i);let b=boxes.get(r);if(!b){b=[1e9,1e9,-1e9,-1e9];boxes.set(r,b);}const x=pts[i*3],z=pts[i*3+2];if(x<b[0])b[0]=x;if(z<b[1])b[1]=z;if(x>b[2])b[2]=x;if(z>b[3])b[3]=z;}
  const holes=[],hr=new Set();for(const [r,b] of boxes){const w=b[2]-b[0],h=b[3]-b[1];if(h>13.2&&h<16.2&&w>13.2&&w<135){holes.push([(b[0]+b[2])/2,(b[1]+b[3])/2,w]);if(w<16.2)hr.add(r);}}
  // 轴孔侧壁的顶点拟合板面 y = a·z + b，top 是板上表面相对拟合面的高度
  let n=0,sz=0,sy=0,szz=0,szy=0;for(let i=0;i<parent.length;i++){if(!hr.has(find(i)))continue;const y=pts[i*3+1],z=pts[i*3+2];n++;sz+=z;sy+=y;szz+=z*z;szy+=z*y;}
  const fa=n>2?(n*szy-sz*sy)/(n*szz-sz*sz||1):0,fb=n?(sy-fa*sz)/n:0;let ft=-1e9;for(let i=0;i<parent.length;i++){if(hr.has(find(i)))ft=Math.max(ft,pts[i*3+1]-(fa*pts[i*3+2]+fb));}
  return{holes,top,w:box[2]-box[0],d:box[3]-box[1],fit:{a:fa,b:fb,top:n?ft:0}};}
const SNAP_MM=0.8;
function matchLayout(holes,cands,noFlip){const bx=[Math.min(...holes.map(h=>h[0])),Math.max(...holes.map(h=>h[0]))],bz=[Math.min(...holes.map(h=>h[1])),Math.max(...holes.map(h=>h[1]))];let best=null;
  if(!cands){cands=[];for(const [sz] of SIZES)for(const [bt] of BOTTOMS){if(bt==='hhkb'&&sz!=='60')continue;cands.push({size:sz,bottom:bt,T:tmplCenters(layoutRows(sz,bt))});}}
  const med=a=>{a=[...a].sort((p,q)=>p-q);return a[a.length>>1];};
  for(const {size:sz,bottom:bt,T} of cands){
    for(const flip of noFlip?[false]:[false,true]){const C=flip?T.map(([x,z])=>[-x,-z]):T;let tx=(bx[0]+bx[1])/2,tz=(bz[0]+bz[1])/2;
      const nn=(x,z)=>{let bd=1e9,dx0=0,dz0=0;for(const [cx,cz] of C){const dx=x-cx-tx,dz=z-cz-tz,d=dx*dx+dz*dz;if(d<bd){bd=d;dx0=dx;dz0=dz;}}return[Math.sqrt(bd),dx0,dz0];};
      for(let it=0;it<15;it++){let sx=0,sz2=0,n=0;for(const [x,z] of holes){const [d,dx,dz]=nn(x,z);if(d<9.5){sx+=dx;sz2+=dz;n++;}}if(!n)break;tx+=sx/n;tz+=sz2/n;}
      // 按行校正：有的板 F 行和数字行之间没有 0.5u 间隔，整行上下挪
      const rows=new Map();C.forEach(([cx,cz],i)=>{const k=Math.round(cz*10);if(!rows.has(k))rows.set(k,[]);rows.get(k).push(i);});
      const rowDz=new Array(C.length).fill(0);
      for(const idx of rows.values()){const dz=[];for(const i of idx){const [cx,cz]=C[i];let bd=14,bz0=null;for(const [x,z] of holes){if(Math.abs(x-cx-tx)<4&&Math.abs(z-cz-tz)<bd){bd=Math.abs(z-cz-tz);bz0=z-cz-tz;}}if(bz0!==null)dz.push(bz0);}
        const d=dz.length>=Math.max(2,idx.length*.3)?med(dz):0;for(const i of idx)rowDz[i]=d;}
      // 4 mm 内有孔算对上；只有偏差小于 SNAP_MM 才吸附过去。偏得更多的通常是多配列板的另一套孔，
      // 或阶梯 Caps、1.5u 修饰键这类轴不在键帽中心的孔，键帽仍按配列放
      const offs=[],used=new Set();let cov=0,err=0;
      C.forEach(([cx,cz],i)=>{const px=cx+tx,pz=cz+tz+rowDz[i];let bd=4,bj=-1;holes.forEach(([x,z],j)=>{const d=Math.hypot(x-px,z-pz);if(d<bd){bd=d;bj=j;}});
        if(bj>=0){cov++;err+=bd;used.add(bj);}offs.push(bj>=0&&bd<SNAP_MM?[holes[bj][0]-cx-tx,holes[bj][1]-cz-tz]:[0,rowDz[i]]);});
      const hit=used.size,score=(holes.length-hit)+(C.length-cov)+err/Math.max(1,cov)*.1;
      if(!best||score<best.score)best={score,size:sz,bottom:bt,flip,tx,tz,hit,cov,n:C.length,err:err/Math.max(1,cov),offs};}}
  return best;}
function setLayout(size,bottom){S.size=size;S.bottom=bottom==='hhkb'&&size!=='60'?'wkl':bottom;S.custom=false;S.layout=kleText(layoutRows(S.size,S.bottom));$('kle').value=S.layout;buildCaps();}
// ---------- 键帽位置（自动固定，不需要手动对位） ----------
// 1) 找轴孔：先看「定位板」角色；没有或板上没孔，就逐个零件找，13–16 mm 方孔最多的零件当定位板（板和外壳一体也可以）；
// 2) 用轴孔侧壁拟合板面得到倾角和高度，转平后再找一次孔，得到准确的孔中心；
// 3) 配列模板和轴孔做平移匹配（前后颠倒也试），键帽中心落在轴孔中心，键帽底面在板面上方 CAP_ABOVE mm；
// 4) 图纸里没有轴孔时，有定位板就按板面放，否则按外壳顶部，配列按尺寸估计。
// 没有轴孔时按外壳开口定配列和位置（分体外壳的 F 行、主键区、方向键各自开窗也算在一起）：
// 每种大小 × 底排的模板在开口范围里平移（±1.5u，步长一格），逐格比对「这里该有键」和「这里是开口」（orient.js openingScorer），
// 分数最高的配列和位置胜。底排的区别（HHKB 门牙、WKL 空位）也在这一步里分出来。
// 模板里落在实心处（铭牌、旋钮座这类）的键位不装键帽。auto=false 时只在当前配列里找位置。
function fitOpening(open,map,auto){const sc=openingScorer(map,open.low),step=map.cell,R=1.5*U,res=[];
  const cands=auto?SIZES.flatMap(([sz])=>BOTTOMS.filter(([bt])=>bt!=='hhkb'||sz==='60').map(([bt])=>({size:sz,bottom:bt,keys:parseKLE(layoutRows(sz,bt))})))
    :[{size:S.size,bottom:S.bottom,keys:parseKLEText(S.layout)}];
  for(const c of cands){const k=c.keys,minX=Math.min(...k.map(q=>q.x)),maxX=Math.max(...k.map(q=>q.x+q.w)),minY=Math.min(...k.map(q=>q.y)),maxY=Math.max(...k.map(q=>q.y+(q.h||1)));
    const mx=(minX+maxX)/2,my=(minY+maxY)/2,rel0=k.map(q=>[(q.x-mx)*U,(q.y-my)*U,(q.x+q.w-mx)*U,(q.y+(q.h||1)-my)*U]);let best=null,bestF=null;
    // flip：模板转 180°（图纸前后颠倒）也试一次，外壳前后一样厚、分不出前后时靠这个
    for(const flip of auto?[false,true]:[false]){const rel=flip?rel0.map(r=>[-r[2],-r[3],-r[0],-r[1]]):rel0;
      for(let dz=-R;dz<=R;dz+=step)for(let dx=-R;dx<=R;dx+=step){const cx=open.cx+dx,cz=open.cz+dz,rects=rel.map(r=>[r[0]+cx,r[1]+cz,r[2]+cx,r[3]+cz]),v=sc.score(rects);
        if(flip){if(!bestF||v>bestF.v)bestF={v};}else if(!best||v>best.v)best={v,cx,cz,rects};}}
    res.push(Object.assign(c,best,{vf:bestF?bestF.v:-1e9}));}
  res.sort((a,b)=>b.v-a.v);const top=res[0];
  // 转过来明显更吻合：让调用方把图纸前后翻转后再识别一次
  const flipBest=Math.max(...res.map(r=>r.vf));if(flipBest>top.v+.03)return{flip:true};
  // 分数几乎一样（WK 和 WK 7u 在外壳上分不出）时按候选顺序取第一个
  const ord=c=>SIZES.findIndex(s=>s[0]===c.size)*10+BOTTOMS.findIndex(b=>b[0]===c.bottom),tied=res.filter(r=>top.v-r.v<.01),pick=[...tied].sort((a,b)=>ord(a)-ord(b))[0];
  const hide=pick.rects.map((r,i)=>sc.frac(r)<.5?i:-1).filter(i=>i>=0);
  const note=res.slice(0,4).map(r=>`${layoutName(r.size,r.bottom)} ${(Math.max(0,r.v)*100).toFixed(0)}%`).join('、');
  return{size:pick.size,bottom:pick.bottom,cx:pick.cx,cz:pick.cz,hide,note,tied:tied.length>1?tied.map(r=>layoutName(r.size,r.bottom)):null};}
// 落在实心处的键位不装键帽（键帽、轴体、缝底遮光一起藏）
function keyHide(list){const h=new Set(list||[]);caps.children.forEach((m,i)=>{m.visible=!h.has(i);});buildKit();}
// 有轴孔时的底排核对：多配列定位板的合并大孔、门牙穿过定位板的缺口会被当成轴孔，WKL 被认成 WK。
// 所以对轴孔得分接近的几种底排，再从上往下看一遍（所有零件的俯视高度图，转到定位板平放的坐标）：
// 键位中心应该能透过轴孔看到下面（比板面低），空位（门牙、实心板）应该和板面齐平或更高。
function bottomFromPlate(m,scan,tilt,plates){const alts=[];
  for(const [bt] of BOTTOMS){if(bt==='hhkb'&&m.size!=='60')continue;const T=tmplCenters(layoutRows(m.size,bt));const a=matchLayout(scan.holes,[{size:m.size,bottom:bt,T}],true);a.T=T;a.bottom=bt;a.size=m.size;alts.push(a);}
  const best=Math.min(...alts.map(a=>a.score)),near=alts.filter(a=>a.score<=best+4);if(near.length<2)return null;
  const R=new THREE.Matrix4().makeRotationX(-tilt*Math.PI/180),rot=t=>{const v=new THREE.Vector3();for(let i=0;i<t.verts.length;i+=3){v.set(t.verts[i],t.verts[i+1],t.verts[i+2]).applyMatrix4(R);t.verts[i]=v.x;t.verts[i+1]=v.y;t.verts[i+2]=v.z;}return t;};
  const all=surfaceMaps(rot(collectTriangles(visMeshes())),220);if(!all)return null;
  // 板面高度：定位板自身俯视的中位数
  const pm=surfaceMaps(rot(collectTriangles(plates.map(p=>p.mesh))),220);const ys=[];if(pm)for(const y of pm.top)if(Number.isFinite(y))ys.push(y);if(!ys.length)return null;ys.sort((a,b)=>a-b);const plateTop=ys[ys.length>>1];
  const low=new Uint8Array(all.W*all.H);for(let k=0;k<low.length;k++)low[k]=all.top[k]<plateTop-.8?1:0;
  // 每个底排键位中心取 6 mm 见方：透过轴孔能看到下面（比板面低）的格子不到一半，就是「键帽压在门牙/实心板上」。
  // 被挡住的键位最少的底排胜；一样多时按轴孔得分（WK 与 WKL 的区别正是门牙处有没有键）。
  const lowAt=(x,z)=>{const g0=Math.floor((x-3-all.x0)/all.cell),g1=Math.floor((x+3-all.x0)/all.cell),h0=Math.floor((z-3-all.z0)/all.cell),h1=Math.floor((z+3-all.z0)/all.cell);let n=0,l=0;
    for(let h=Math.max(0,h0);h<=Math.min(all.H-1,h1);h++)for(let g=Math.max(0,g0);g<=Math.min(all.W-1,g1);g++){n++;l+=low[h*all.W+g];}return n?l/n:1;};
  const res=near.map(a=>{const zb=Math.max(...a.T.map(([,z])=>z));let blocked=0;
    a.T.forEach(([x,z],i)=>{if(Math.abs(z-zb)>=1)return;if(lowAt(x+a.tx+(a.offs?.[i]?.[0]||0),z+a.tz+(a.offs?.[i]?.[1]||0))<.5)blocked++;});return{a,blocked};});
  res.sort((p,q)=>p.blocked-q.blocked||p.a.score-q.a.score);
  return{m:res[0].a,note:'底排键位被挡：'+res.map(r=>`${BOTTOM_N[r.a.bottom]} ${r.blocked}`).join('、')};}

// 没有定位板时：常见外壳的定位板面比边框低 5–8 mm，键帽底面在板面上方 6 mm，约比边框低 1 mm
const CAP_BELOW_RIM=1;
function holeSource(){const vis=S.parts.filter(p=>p.mesh.visible&&p.role!=='hide');const pl=vis.filter(p=>p.role==='plate');
  if(pl.length){const sc=plateScan(pl,0);if(sc.holes.length>=30)return{g:pl,scan:sc};}
  let best=null;for(const p of [...vis.filter(p=>p.role!=='plate'&&p.role!=='other'),...vis.filter(p=>p.role==='other')]){const sc=plateScan([p],0);if(sc.holes.length>=30&&(!best||sc.holes.length>best.scan.holes.length))best={g:[p],scan:sc};}
  return best;}
function flatScan(g){const s0=plateScan(g,0);const tilt=-Math.atan(s0.fit.a)*180/Math.PI;return{tilt,scan:plateScan(g,tilt)};}
function fitCaps(auto){model.updateMatrixWorld(true);S.kitPlate=null;S.hideKeys=null;if(auto&&S.custom)S.custom=false;const src=holeSource();S.plate=src?src.g:null;
  if(src){let {tilt,scan}=flatScan(src.g);
    const cands=auto?null:[S.custom?{size:'',bottom:'',T:keyCenters(parseKLEText(S.layout))}:{size:S.size,bottom:S.bottom,T:tmplCenters(layoutRows(S.size,S.bottom))}];
    let m=matchLayout(scan.holes,cands,!auto); // 手动选配列时不翻转图纸，前后方向在识别时已定
    if(m.flip){S.flip=!S.flip;normalize();model.updateMatrixWorld(true);({tilt,scan}=flatScan(src.g));m=matchLayout(scan.holes,cands);}
    let btNote='';if(auto&&m.size){const r=bottomFromPlate(m,scan,tilt,src.g);if(r){m=r.m;btNote=r.note;}}
    if(auto)setLayout(m.size,m.bottom);
    keyOffsets(m.offs);
    const f=scan.fit,P=new THREE.Vector3(m.tx,f.a*m.tz+f.b+f.top+CAP_ABOVE,m.tz).applyAxisAngle(new THREE.Vector3(1,0,0),tilt*Math.PI/180);
    S.align={x:+P.x.toFixed(2),y:+P.y.toFixed(2),z:+P.z.toFixed(2),tilt:+tilt.toFixed(2)};
    const miss=m.n-m.cov,extra=scan.holes.length-m.hit,name=S.custom?'自定义 KLE 配列':layoutName(m.size||S.size,m.bottom||S.bottom);
    const stat=`找到 ${scan.holes.length} 个轴孔，对上 ${m.cov}/${m.n} 个键位，平均偏差 ${m.err.toFixed(1)} mm`;
    S.detect=(auto?`按轴孔识别为 ${name}：${stat}`:`已选择 ${name}，按轴孔对位：${stat}`)+(miss||extra?`（模板里 ${miss} 个键位没有孔，${extra} 个孔不在模板里${m.cov<m.n*.7?'，这个配列和轴孔对不上，可能选错了':'，可能是多配列定位板'}）`:'')+(S.flip?'。图纸前后方向已自动翻转。':'。')+(btNote?`底排按俯视形状核对为 ${BOTTOM_N[m.bottom]}（${btNote}）。`:'');
    $('alignNote').textContent=`键帽中心对准「${src.g.map(p=>p.name).join('、')}」的轴孔，倾角 ${tilt.toFixed(1)}°，键帽底面在板面上方 ${CAP_ABOVE} mm。`;}
  else{keyOffsets(null);const vis=S.parts.filter(p=>p.mesh.visible&&p.role!=='hide');const pl=vis.filter(p=>p.role==='plate');
    // 没有轴孔、也没标定位板时，键帽放进外壳顶部的开口：开口中心对位，键帽底面比边框顶面低 CAP_BELOW_RIM，倾角跟边框
    let open=null,omap=null;if(!pl.length){omap=surface(vis.map(p=>p.mesh));open=omap&&topOpening(omap);}const body=vis.filter(p=>p.role==='top'||p.role==='bot'||p.role==='other');
    if(auto){let why,u,rows;if(pl.length){const sc=plateScan(pl,0);u=sc.w/U;rows=sc.d/U;why=`图纸里没有找到轴孔，按定位板尺寸 ${sc.w.toFixed(0)}×${sc.d.toFixed(0)} mm 估计`;}
      else if(open){u=open.w/U;rows=open.d/U;why=`图纸里没有定位板和轴孔，按外壳顶部开口 ${open.w.toFixed(0)}×${open.d.toFixed(0)} mm 估计`;}
      else if(body.length){const b=new THREE.Box3();body.forEach(p=>b.expandByObject(p.mesh));const sz=b.getSize(new THREE.Vector3());u=(sz.x-22)/U;rows=(sz.z-22)/U;why=`图纸里没有定位板和轴孔，按外壳尺寸 ${sz.x.toFixed(0)}×${sz.z.toFixed(0)} mm 估计`;}
      let f=open&&fitOpening(open,omap,true),turned=false;
      if(f&&f.flip){turned=true;S.flip=!S.flip;normalize();model.updateMatrixWorld(true);omap=surface(vis.map(p=>p.mesh));open=omap&&topOpening(omap);f=open&&fitOpening(open,omap,true);if(f&&f.flip)f=null;}
      if(f){setLayout(f.size,f.bottom);open.fit=f;
        S.detect=`图纸里没有定位板和轴孔，按外壳顶部开口的形状识别为 ${layoutName(f.size,f.bottom)}（吻合度 ${f.note}${f.tied?`；${f.tied.join(' / ')} 在开口里外形一样，先用第一个`:''}）`+(turned?'，图纸前后方向已按开口形状自动翻转':'')+'。'+(f.hide.length?`有 ${f.hide.length} 个键位落在外壳实心处（铭牌等），不装键帽。`:'');}
      else if(why){const size=u<15.6?'60':u<17.2?(rows>5.6?'75':'65'):'tkl';setLayout(size,S.bottom);
        S.detect=`${why}为 ${SIZE_N[size]}（约 ${u.toFixed(1)}u 宽、${rows.toFixed(1)} 排）。底排要看轴孔或外壳开口才能判断，先用 ${BOTTOM_N[S.bottom]}。`;}
      else S.detect='没有定位板或外壳，没法判断配列，请手动选择。';}
    else S.detect='已选择 '+(S.custom?'自定义 KLE 配列':layoutName(S.size,S.bottom))+'。';
    const v=new THREE.Vector3();
    if(pl.length){let n=0,sz=0,sy=0,szz=0,szy=0;const box=new THREE.Box3();const pts=[];
      for(const p of pl){const g=p.mesh.geometry.attributes.position;box.expandByObject(p.mesh);const step=Math.max(1,Math.floor(g.count/20000));for(let i=0;i<g.count;i+=step){v.fromBufferAttribute(g,i).applyMatrix4(p.mesh.matrixWorld);pts.push(v.y,v.z);n++;sz+=v.z;sy+=v.y;szz+=v.z*v.z;szy+=v.z*v.y;}}
      const a=(n*szy-sz*sy)/(n*szz-sz*sz||1),b=(sy-a*sz)/n;let top=-1e9;for(let i=0;i<pts.length;i+=2)top=Math.max(top,pts[i]-(a*pts[i+1]+b));
      const c=box.getCenter(new THREE.Vector3());S.align={x:+c.x.toFixed(2),z:+c.z.toFixed(2),y:+(a*c.z+b+top+CAP_ABOVE).toFixed(2),tilt:+(-Math.atan(a)*180/Math.PI).toFixed(2)};
      $('alignNote').textContent=`图纸里没有轴孔，键帽按定位板板面居中放置（板面上方 ${CAP_ABOVE} mm），位置是估计的。`;}
    else if(open){const f=open.fit||fitOpening(open,omap,false);S.kitPlate=[S.layoutSize[0]+1,S.layoutSize[1]+1];S.hideKeys=f.hide;S.align={x:+f.cx.toFixed(2),z:+f.cz.toFixed(2),y:+(open.rim+open.slopeZ*(f.cz-open.cz)-CAP_BELOW_RIM).toFixed(2),tilt:+(-Math.atan(open.slopeZ)*180/Math.PI).toFixed(2)};
      $('alignNote').textContent=`图纸里没有轴孔和定位板，键帽按外壳顶部开口的形状对位（键帽底面比边框低 ${CAP_BELOW_RIM} mm），位置是估计的。把定位板零件设成「定位板」会更准。`;}
    else{S.kitPlate=[S.layoutSize[0]+1,S.layoutSize[1]+1];const b=new THREE.Box3();vis.forEach(p=>b.expandByObject(p.mesh));const c=b.getCenter(new THREE.Vector3());S.align={x:+c.x.toFixed(2),z:+c.z.toFixed(2),y:+(b.max.y-4).toFixed(2),tilt:0};
      $('alignNote').textContent='图纸里没有轴孔也没有定位板，键帽按整机顶部居中放置，位置是估计的。把定位板零件设成「定位板」会更准。';}}
  if(S.autoUp&&S.baked){const why={holes:'按轴孔和配列判断朝上的一面',plate:'按定位板位置判断朝上的一面',relief:'按外壳开口和平整的底面判断朝上的一面'}[S.upWhy]||'朝上的一面没法确定，按图纸原方向';$('alignNote').textContent=`图纸已自动转正（${why}；不对可在「朝上的轴」里手动选）。`+$('alignNote').textContent;}
  placeCaps();renderUI();}
// 字符
const GMK_MOD={'backspace':'⟵','tab':'⇤\n⇥','caps lock':'⇩','enter':'↵','shift':'⇧','ctrl':'Control','control':'Control','win':'Super','super':'Super','alt':'Alt','fn':'Fn','esc':'Esc','menu':'Menu','home':'Home','end':'End','pgup':'PgUp','pgdn':'PgDn','del':'Delete','delete':'Delete','ins':'Insert','insert':'Insert','prtsc':'Print','scrlk':'Scroll'};
const tokens=s=>String(s||'').split(/[,，]/).map(t=>t.trim()).filter(Boolean);
function kindOf(k,acc,alpha,mods=[],groups=[]){const lines=k.lab.split('\n').map(t=>t.trim()).filter(Boolean),low=lines.map(t=>t.toLowerCase());if(k.w>=4)low.push('space');
  const hit=list=>list.some(t=>low.includes(t.toLowerCase()));
  for(let i=0;i<groups.length;i++)if(hit(groups[i]))return'g'+i;
  if(hit(acc))return'acc';if(hit(alpha))return'base';if(hit(mods))return'mod';if(k.w>=4)return'base';if(k.last)return'mod';if(k.w>1)return'mod';
  if(lines.length===1&&(lines[0].length>1||/[←↑→↓]/.test(lines[0])))return'mod';return'base';}
function capColors(){const c={};let bad=[];for(const [k,n] of CODE_KEYS){const r=resolveCode(S.caps.colors[k]);if(r)c[k]=r.hex;else{c[k]='#cccccc';bad.push(n);}}
  (S.caps.groups||[]).forEach((g,i)=>{c['g'+i+'Bg']=resolveCode(g.bg)?.hex||c.modBg;c['g'+i+'Leg']=resolveCode(g.leg)?.hex||c.modLeg;});return{c,bad};}
function drawAtlas(){const g=atlas.getContext('2d');const {c}=capColors();const acc=tokens(S.caps.accent),alpha=tokens(S.caps.alpha),mods=tokens(S.caps.mods),groups=(S.caps.groups||[]).map(g=>tokens(g.keys));const F='"Helvetica Neue",Helvetica,Arial,sans-serif';
  g.fillStyle=c.baseBg;g.fillRect(0,0,atlas.width,atlas.height);
  for(const k of KEYS){const [x,y,w]=k.cell;const kind=kindOf(k,acc,alpha,mods,groups);k.kind=kind;g.fillStyle=c[kind+'Bg'];g.fillRect(x-PAD,y-PAD,w+2*PAD,CELL+2*PAD);if(!k.lab.trim())continue;
    g.fillStyle=c[kind+'Leg'];const wb=k.w*U-.89,mmx=w/wb,mmy=CELL/18.16,tx=wb-6.31;const raw=k.lab.split('\n').map(t=>t.trim()).filter(Boolean);
    const word=GMK_MOD[raw.join(' ').toLowerCase()];const lab=word||raw.join('\n');const lines=lab.split('\n');
    if(S.caps.legend==='center'){g.textAlign='center';g.textBaseline='middle';const cxp=x+w/2,cyp=y+(.042*18.16+7.3)*mmy;
      if(lines.length===1){g.font=`600 ${(lines[0].length===1?3.6:2.3)*mmy*1.38}px ${F}`;g.fillText(lines[0],cxp,cyp);}else{g.font=`600 ${2.5*mmy*1.38}px ${F}`;g.fillText(lines[0],cxp,cyp-2.4*mmy);g.fillText(lines[1],cxp,cyp+2.4*mmy);}continue;}
    const x0=x+((wb-tx)/2+1.7)*mmx,y0=y+(.042*18.16+1.5)*mmy;g.textAlign='left';g.textBaseline='top';
    if(word&&/^[A-Za-z]/.test(word)){g.font=`500 ${2.0*mmy*1.35}px ${F}`;g.fillText(word,x0,y0+7.2*mmy);}
    else if(word){g.font=`400 ${(lines.length>1?4.2:5.6)*mmy}px ${F}`;lines.forEach((t,i)=>g.fillText(t,x0,y0-.6*mmy+i*3.6*mmy));}
    else if(lines.length===1){g.font=`600 ${(lines[0].length>2||/^F\d+$/.test(lines[0])?2.2:3.3)*mmy*1.38}px ${F}`;g.fillText(lines[0],x0,y0);}
    else{g.font=`600 ${2.5*mmy*1.38}px ${F}`;g.fillText(lines[0],x0,y0);g.fillText(lines[1],x0,y0+4.4*mmy);}}
  atlasTex.needsUpdate=true;}
// ---------- 界面 ----------
function chips(el,list,on,fn,dis){el.innerHTML=list.map(([k,n])=>`<button type="button" class="chip${k===on?' on':''}" data-k="${esc(k)}"${dis&&dis(k)?' disabled':''}>${esc(n)}</button>`).join('');el.onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled)fn(b.dataset.k);};}
function renderUI(){
  const pk=PICKS.includes(S.sheet);root.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.id==='mlkr-pane-'+S.sheet));$('sheet').classList.toggle('open',pk);$('outPop').classList.toggle('open',S.sheet==='out');$('savePop').classList.toggle('open',S.sheet==='save');$('saveBtn').classList.toggle('on',S.sheet==='save');root.querySelectorAll('#mlkr-bar .pk').forEach(b=>{b.classList.toggle('on',b.dataset.s===S.sheet);b.setAttribute('aria-expanded',b.dataset.s===S.sheet);});
  if(pk){$('sheetT').textContent=SHEET_T[S.sheet][0];$('sheetS').textContent=SHEET_T[S.sheet][1];const b=root.querySelector(`#mlkr-bar .pk[data-s="${S.sheet}"]`),cw=$('card').clientWidth;$('sheet').style.left=Math.max(8,Math.min(b.offsetLeft-$('bar').scrollLeft,cw-468))+'px';}
  renderBar();
  $('fileInfo').textContent=S.sample?'示例：'+SAMPLE_NAME:`${(S.fileSize/1048576).toFixed(1)} MB · ${S.parts.length} 个零件 · ${S.remote?'已存到服务器':'仅本地预览，保存搭配时上传'}`;$('kbCurName').textContent=S.sample?'当前：示例 '+SAMPLE_NAME:S.fileName;$('kbCurImg').style.backgroundImage=S.thumb?`url(${S.thumb})`:'';$('sampleImg').style.backgroundImage=S.sampleThumb?`url(${S.sampleThumb})`:'';$('kbCur').classList.toggle('on',!S.sample);$('kbCur').hidden=S.sample;$('sample').classList.toggle('on',S.sample);
  $('title').textContent=(S.sample?SAMPLE_NAME:S.fileName)+' · '+(S.capsOn?S.caps.name:'不装键帽');$('showCaps').checked=S.capsOn;
  // 零件
  $('plist').innerHTML=S.parts.map((p,i)=>`<div class="prow${i===S.sel?' on':''}" data-i="${i}"><span class="dot" style="background:${p.role==='hide'?'transparent':'#'+(roleMats[p.role]||p.own).color.getHexString()}"></span><span class="nm" title="${esc(p.name+(p.mat?' · '+p.mat:''))}">${esc(p.name)}${p.mat&&p.role==='other'?'<span class="sub"> · '+esc(p.mat)+'</span>':''}</span><select data-i="${i}" aria-label="角色">${ROLES.map(([k,n])=>`<option value="${k}"${k===p.role?' selected':''}>${n}</option>`).join('')}</select></div>`).join('')||'<div class="prow"><span class="sub">还没有零件</span></div>';
  // 外观
  const used=new Set(S.parts.map(p=>p.role));const er=S.editRole;
  chips($('roles'),ROLES.filter(([k])=>roleMats[k]).map(([k,n])=>[k,n+(used.has(k)?'':'（未用）')]),er,k=>{S.editRole=k;renderUI();});
  const c=S.roles[S.link&&er==='bot'?'top':er];
  chips($('mats'),Object.entries(MATS).map(([k,v])=>[k,v.n]),c.mat,k=>{c.mat=k;if(!FINS[c.fin].m.includes(k))c.fin=Object.keys(FINS).find(f=>FINS[f].m.includes(k));assignMats();renderUI();});
  chips($('fins'),Object.entries(FINS).map(([k,v])=>[k,v.n]),c.fin,k=>{c.fin=k;c.col='';assignMats();renderUI();},k=>!FINS[k].m.includes(c.mat));
  const pal=palette(c.fin,c.mat);$('cols').innerHTML=pal.map(([n,h])=>`<button type="button" aria-label="${esc(n)}" title="${esc(n)}" class="${n===c.col&&!c.code?'on':''}" data-k="${esc(n)}" style="background:${h}"></button>`).join('');
  $('cols').onclick=e=>{const b=e.target.closest('button');if(b){c.col=b.dataset.k;c.code='';assignMats();renderUI();}};
  $('roleCode').value=c.code||'';const rc=c.code&&resolveCode(c.code);$('roleCodeInfo').textContent=FINS[c.fin].raw?'原色工艺显示材料本色，不用色号。':c.code?(rc?rc.name:'认不出这个色号'):(c.col||'');$('roleCodeInfo').className=c.code&&!rc?'kerr':'';
  $('roleDot').style.background=S.hx[S.link&&er==='bot'?'top':er]||'#ccc';$('roleNote').textContent=MATS[c.mat].n+' · '+FINS[c.fin].n;
  chips($('sizes'),SIZES,S.custom?'':S.size,k=>{setLayout(k,S.bottom);S.manual=true;fitCaps(false);});
  chips($('bottoms'),BOTTOMS,S.custom?'':S.bottom,k=>{setLayout(S.size,k);S.manual=true;fitCaps(false);},k=>k==='hhkb'&&S.size!=='60');
  $('detectNote').textContent=S.detect||'';
  // 键帽
  const all=capLib();$('capSel').innerHTML=all.map((p,i)=>`<option value="${i}"${p.name===S.caps.name?' selected':''}>${esc(p.name)}</option>`).join('');
  if(document.activeElement!==$('capName'))$('capName').value=S.caps.name;
  $('codes').innerHTML=CODE_KEYS.map(([k,n])=>{const r=resolveCode(S.caps.colors[k]);return`<div class="code"><label for="c-${k}">${n}</label><div><span class="dot" style="background:${r?r.hex:'repeating-linear-gradient(45deg,#eee 0 4px,#fff 4px 8px)'}"></span><input type="text" id="c-${k}" data-k="${k}" value="${esc(S.caps.colors[k]||'')}"></div><small class="${r?'':'bad'}">${r?esc(r.name):'认不出这个色号'}</small></div>`;}).join('');
  $('codeNote').textContent='RAL 色值按 RAL Classic 的常用 sRGB 近似，屏幕有偏差，以实物色卡为准。GMK 代码目前只收录 CP，其他请填 RAL 或十六进制。';
  if(document.activeElement!==$('accKeys'))$('accKeys').value=S.caps.accent||'';if(document.activeElement!==$('alphaKeys'))$('alphaKeys').value=S.caps.alpha||'';
  chips($('legStyle'),[['gmk','GMK 式（左上）'],['center','居中']],S.caps.legend,k=>{S.caps.legend=k;drawAtlas();renderUI();});
  renderScenes();renderCapGrid();renderQuick();renderExport();
  renderGal();
  $('kbList').innerHTML='<option value="">已保存的键盘档案…</option>'+store('mlkr.kb').map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('');
}
$('bar').onclick=e=>{const b=e.target.closest('.pk');if(b)openSheet(S.sheet===b.dataset.s?null:b.dataset.s);};
const card=$('card');let maxOn=false;
function syncFull(){const f=document.fullscreenElement===card||maxOn;card.classList.toggle('full',f);$('fs').setAttribute('aria-label',f?'退出全屏':'全屏');$('fs').title=f?'退出全屏':'全屏';}
function setMax(on){maxOn=on;document.body.style.overflow=on?'hidden':'';syncFull();}
$('fs').onclick=()=>{if(document.fullscreenElement){document.exitFullscreen();return;}if(maxOn){setMax(false);return;}if(card.requestFullscreen)card.requestFullscreen().then(syncFull,()=>setMax(true));else setMax(true);};
const onFs=()=>syncFull();document.addEventListener('fullscreenchange',onFs);
$('reset').onclick=()=>{resetSpin();setView('iso');};
$('saveBtn').onclick=()=>openSheet(S.sheet==='save'?null:'save');
$('svCancel').onclick=()=>openSheet(null);
$('svOk').onclick=()=>saveCombo();
$('svName').addEventListener('keydown',e=>{if(e.key==='Enter')saveCombo();});
const PICKS=['kb','cap','scene','case'];
$('openOut').onclick=()=>openSheet(S.sheet==='out'?null:'out');
$('sheetX').onclick=()=>openSheet(null);
const SHEET_T={kb:['键盘图纸','选一块键盘，或上传自己的图纸'],layout:['配列','大小和底排，默认按图纸轴孔自动识别'],cap:['键帽',`GMK 套装 ${BUILTIN_CAPS.length-1+CAT_CAPS.length} 套，可搜索；标「色号」的按 Matrix 资料的色号换算，「近似」的是社区取色`],scene:['场景','模拟真实拍摄的桌面和背景'],case:['外壳','按 STR 阳极色板 28 色（顺序同色板），整块外壳换色；「图纸原色」回到图纸里的材质'],out:['导出渲染图','按当前角度出图']};
function openSheet(k){S.sheet=k;if(k==='save')prepSave();if(!k&&selBox.visible){selBox.visible=false;S.sel=-1;}renderUI();if(k)setTimeout(()=>{const f=root.querySelector('#mlkr-pane-'+k+' .card.on, #mlkr-pane-'+k+' button, #mlkr-pane-'+k+' input');f&&f.focus({preventScroll:true});},0);}
const VIEW_N=[['iso','等轴'],['front','正面'],['top','顶面'],['side','侧面'],['back','背面'],['under','底面']];
function capHex(caps){const o={};for(const [k] of CODE_KEYS){const r=resolveCode(caps.colors[k]);o[k]=r?r.hex:'#cccccc';}return o;}
// 迷你键盘：按字母、修饰、点缀三色画三排
function miniKb(caps,big){const c=capHex(caps),acc=tokens(caps.accent).length?c.accBg:c.modBg,m=c.modBg,a=c.baseBg,h=big?11:6;
  const row=r=>`<span class="mk">${r.map(([w,col])=>`<i style="flex:${w};background:${col};height:${h}px"></i>`).join('')}</span>`;
  return row([[1,/esc/i.test(caps.accent)?c.accBg:m],[1,a],[1,a],[1,a],[1,a],[1,a],[1.6,m]])+row([[1.6,m],[1,a],[1,a],[1,a],[1,a],[1,a],[1,/enter/i.test(caps.accent)?c.accBg:m]])+row([[1.3,m],[1.3,m],[4.4,a],[1.3,m],[1,acc]]);}
function renderBar(){$('vKb').textContent=S.sample?'示例 '+SAMPLE_NAME:S.fileName.replace(/\.[^.]+$/,'');$('thKb').style.backgroundImage=S.thumb?`url(${S.thumb})`:'';
  if(S.capsOn){$('thCap').innerHTML='';$('thCap').style.background=`#e8e6e1 url(${capThumb(S.caps)}) center/cover no-repeat`;$('vCap').textContent=S.caps.name.replace(/（.*$/,'');}else{$('thCap').innerHTML='';$('thCap').style.background='#ecebe7';$('vCap').textContent='不装键帽';}
  const ch=caseHex();$('thCase').innerHTML=`<i style="display:block;width:20px;height:20px;margin:auto;border-radius:50%;background:${ch||'linear-gradient(135deg,#e7e7e7,#9a9a9a)'};box-shadow:inset 0 0 0 1px rgba(0,0,0,.14)"></i>`;$('thCase').style.background='#f1f0ed';$('vCase').textContent=S.caseCol?'阳极 '+S.caseCol:'图纸原色';
  const sc=SCENES.find(x=>x[0]===S.scene);$('vScene').textContent=sc[1];$('thScene').style.backgroundImage=`url(${sceneThumb(S.scene)})`;}
function renderScenes(){$('scenes').innerHTML=SCENES.map(([k,n,c])=>`<button type="button" class="card${k===S.scene?' on':''}" data-k="${k}"><span class="ci" style="background-image:url(${sceneThumb(k)})"></span><b>${n}</b><span class="sub">${c.d}</span></button>`).join('');}
$('scenes').onclick=e=>{const b=e.target.closest('.card');if(b){S.scene=b.dataset.k;setScene();renderUI();}};
function renderCapGrid(){const q=S.capQ.trim().toLowerCase();const all=capLib();
  $('capGrid').innerHTML=(q?'':`<button type="button" class="card${S.capsOn?'':' on'}" data-i="none"><span class="ci">无</span><b>不装键帽</b><span class="sub">只看外壳和定位板</span></button>`)+all.map((p,i)=>[p,i]).filter(([p])=>!q||p.name.toLowerCase().includes(q)).map(([p,i])=>{const c=capHex(p);return`<button type="button" class="card${S.capsOn&&p.name===S.caps.name?' on':''}" data-i="${i}"><span class="ci" data-ct="${i}" style="background:linear-gradient(160deg,#f3f2ee,#e3e1dc) center/cover no-repeat">${BUILTIN_CAPS.some(b=>b.name===p.name)?'':p.source==='matrix'?'<em title="按 Matrix 键帽资料的色号换算">色号</em>':CAT_CAPS.some(b=>b.name===p.name)?'<em class="ap" title="社区按渲染图取的近似色，不是 GMK 官方色号">近似</em>':'<em>我的</em>'}</span><b>${esc(p.name)}</b><span class="sub">${esc(p.designer?'设计：'+p.designer:[p.colors.baseBg,p.colors.modBg].filter(Boolean).join(' / '))}</span></button>`;}).join('')||'<span class="sub">没有找到这个名字的套装。</span>';fillCapThumbs();}
// 缩略图逐个渲染，不卡住面板打开
let ctJob=0;function fillCapThumbs(){const job=++ctJob,lib=capLib(),els=[...root.querySelectorAll('#mlkr-capGrid [data-ct]')];
  const step=()=>{if(job!==ctJob)return;const t0=performance.now();while(els.length&&performance.now()-t0<24){const el=els.shift(),p=lib[+el.dataset.ct];if(p)el.style.backgroundImage=`url(${capThumb(p)})`;}if(els.length)setTimeout(step,0);};step();}
$('capGrid').onclick=e=>{const b=e.target.closest('.card');if(!b)return;if(b.dataset.i==='none'){S.capsOn=false;}else{S.capsOn=true;S.caps=JSON.parse(JSON.stringify(capLib()[+b.dataset.i]));drawAtlas();}placeCaps();renderUI();};
$('capQ').addEventListener('input',e=>{S.capQ=e.target.value;renderCapGrid();});
// 外壳快捷色：把整块外壳（占满整机投影、不是定位板的零件）换成阳极色；「原色」回到图纸材质
const QUICK=ANO.map(a=>a[0]);
function caseHex(){if(S.caseCol)return(ANO.find(a=>a[0]===S.caseCol)||[])[1]||'';const p=caseParts()[0];return p?'#'+((roleMats[p.role]||p.own).color.getHexString()):'';}
function caseParts(){const vis=S.parts.filter(p=>p.mesh.visible&&p.role!=='hide');const all=new THREE.Box3();vis.forEach(p=>all.expandByObject(p.mesh));const A=all.getSize(new THREE.Vector3());
  return vis.filter(p=>{if(S.plate&&S.plate.includes(p))return false;if(p.role==='top'||p.role==='bot')return true;if(p.role!=='other')return false;const b=new THREE.Box3().setFromObject(p.mesh).getSize(new THREE.Vector3());return b.x>A.x*.85&&b.z>A.z*.85;});}
function renderQuick(){$('caseOrig').innerHTML=`<button type="button" class="chip${S.caseCol?'':' on'}" data-k="">图纸原色</button>`;$('caseNote').textContent=S.caseCol?'阳极 '+S.caseCol+'，喷砂阳极铝':'按图纸里的材质和颜色显示';$('quick').innerHTML=QUICK.map(k=>{const h=(ANO.find(a=>a[0]===k)||[])[1];const c=new THREE.Color(h),lt=.2126*c.r+.7152*c.g+.0722*c.b>.42;return`<button type="button" title="阳极 ${k}" aria-label="外壳阳极色 ${k}" class="${S.caseCol===k?'on':''}${lt?' lt':''}" data-k="${k}" style="background-color:${h}"><span>${k}</span></button>`;}).join('');}
$('quick').onclick=$('caseOrig').onclick=e=>{const b=e.target.closest('button');if(!b)return;applyQuick(b.dataset.k);renderUI();};
function applyQuick(k){const cp=caseParts();
  if(!k){for(const p of S.parts)if(p._caseQuick){p.role='other';p._caseQuick=false;}S.caseCol='';}
  else{for(const p of cp){if(p.role==='other'){p.role='top';p._caseQuick=true;}}Object.assign(S.roles.top,{mat:'al63',fin:'anoB',col:k,code:''});S.link=true;$('link').checked=true;S.caseCol=k;}
  assignMats();}
function renderExport(){const ex=S.exp;const RB={'3:2':[18,12],'1:1':[14,14],'4:5':[12,15],'16:9':[20,11]};
  $('expRatio').innerHTML=Object.keys(RB).map(k=>`<button type="button" class="chip${ex.ratio===k?' on':''}" data-k="${k}"><i class="rb" style="width:${RB[k][0]}px;height:${RB[k][1]}px"></i>${k}</button>`).join('');
  $('expRatio').onclick=e=>{const b=e.target.closest('button');if(b){ex.ratio=b.dataset.k;renderExport();}};
  chips($('expSize'),[['1600','1600 px'],['2400','2400 px'],['3600','3600 px']],String(ex.size),k=>{ex.size=+k;renderExport();});
  const [w,h]=expDims();$('sum').textContent=`${w} × ${h} · ${SCENES.find(x=>x[0]===S.scene)[1]} · ${S.caps.name.replace(/（.*$/,'')}`;}
function expDims(){const [a,b]=S.exp.ratio.split(':').map(Number);const L=S.exp.size;return a>=b?[L,Math.round(L*b/a)]:[Math.round(L*a/b),L];}
$('plist').addEventListener('change',e=>{const s=e.target.closest('select');if(!s)return;const p=S.parts[+s.dataset.i];p.role=s.value;if(roleMats[p.role])S.editRole=p.role;assignMats();fitCaps(!S.manual);});
$('plist').addEventListener('click',e=>{if(e.target.tagName==='SELECT')return;const r=e.target.closest('.prow');if(r&&r.dataset.i!=null)selectPart(+r.dataset.i);});
function selectPart(i){S.sel=i;const p=S.parts[i];if(p){selBox.setFromObject(p.mesh);selBox.visible=true;if(roleMats[p.role])S.editRole=p.role;}else selBox.visible=false;renderUI();const row=$('plist').querySelector(`.prow[data-i="${i}"]`);row&&row.scrollIntoView({block:'nearest'});}
$('roleCode').addEventListener('change',e=>{const er=S.editRole;const c=S.roles[S.link&&er==='bot'?'top':er];c.code=e.target.value.trim();assignMats();renderUI();});
$('link').onchange=e=>{S.link=e.target.checked;assignMats();renderUI();};
$('unit').onchange=e=>{S.unit=+e.target.value;autoYaw();fitCaps(!S.manual);};
$('up').onchange=e=>{const v=e.target.value;S.autoUp=v==='auto';if(!S.autoUp)S.up=v;else if(!S.sample)S.up=/\.(glb|gltf)$/i.test(S.fileName)?'y':'z';autoBase();autoYaw();fitCaps(!S.manual);};
$('file').onchange=e=>{const f=e.target.files[0];if(f)loadFile(f);e.target.value='';};
$('sample').onclick=loadSample;
$('kleApply').onclick=()=>{S.layout=$('kle').value;S.custom=true;buildCaps();if($('kleErr').textContent)return;S.manual=true;fitCaps(false);};
$('detect').onclick=()=>{S.manual=false;fitCaps(true);};
$('showCaps').onchange=e=>{S.capsOn=e.target.checked;placeCaps();};
$('codes').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k)return;S.caps.colors[k]=e.target.value.trim();drawAtlas();renderUI();});
$('accKeys').addEventListener('change',e=>{S.caps.accent=e.target.value;drawAtlas();renderUI();});
$('alphaKeys').addEventListener('change',e=>{S.caps.alpha=e.target.value;drawAtlas();renderUI();});
$('capName').addEventListener('change',e=>{S.caps.name=e.target.value.trim()||'未命名套装';renderUI();});
$('capSel').onchange=e=>{S.caps=JSON.parse(JSON.stringify(capLib()[+e.target.value]));drawAtlas();renderUI();};
// 画布点选零件
{let down=null;renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
 renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;const r=renderer.domElement.getBoundingClientRect();
  const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
  const hits=ray.intersectObjects(S.parts.filter(p=>p.mesh.visible).map(p=>p.mesh),false);if(hits.length&&S.sheet==='kb')selectPart(S.parts.findIndex(p=>p.mesh===hits[0].object));});}
// 拖放
stage.addEventListener('dragover',e=>{e.preventDefault();stage.classList.add('over');});
stage.addEventListener('dragleave',e=>{if(e.target===stage||!stage.contains(e.relatedTarget))stage.classList.remove('over');});
stage.addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('over');const f=e.dataTransfer.files[0];if(!f)return;if(/\.json$/i.test(f.name))importJSON(f);else loadFile(f);});
// ---------- 下载 ----------
let PENDING=null;const DL=true,DB=null,LISTS={};const colPath=()=>'';const docId=n=>n;
function saveFile(f){const u=URL.createObjectURL(f.data instanceof Blob?f.data:new Blob([f.data]));const a=document.createElement('a');a.href=u;a.download=f.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);}
$('dl').onclick=()=>{if(!PENDING)return;PENDING.forEach((f,i)=>setTimeout(()=>saveFile(f),i*350));};
function offer(filename,data){PENDING=[{filename,data}];$('dl').hidden=false;$('dl').textContent='下载';}
// ---------- 搭配方案 ----------
// 一套搭配 = 键盘档案 + 键帽 + 场景 + 外壳快捷色 + 相机角度 + 缩略图，先存在浏览器里（mlkr.combos）
const PRESETS=[]; // 2026-12-09 Wayne：去掉内置的默认搭配和「精选」
let GTAB='all',LOADED=null,BACK=null,SAVED=null;
function comboNow(){return{kb:kbProfile(),sample:S.sample,fileName:S.fileName,model:S.remote||null,capsOn:S.capsOn,caps:JSON.parse(JSON.stringify(S.caps)),scene:S.scene,caseCol:S.caseCol||'',cam:camera.position.toArray(),tgt:controls.target.toArray(),rot:[S.spinY||0,S.spinX||0]};}
function smallShot(w,h){const u=snap(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');const im=new Image();return new Promise(ok=>{im.onload=()=>{g.drawImage(im,0,0);ok(c.toDataURL('image/jpeg',.82));};im.onerror=()=>ok(u);im.src=u;});}
function sceneN(k){return(SCENES.find(x=>x[0]===k)||SCENES[0])[1];}
function prepSave(){$('svName').value=(S.capsOn?S.caps.name.replace(/^GMK\s*/,'').replace(/（.*$/,''):(S.sample?SAMPLE_NAME:S.fileName.replace(/\.[^.]+$/,''))+' 外壳')+' · '+sceneN(S.scene);$('svSum').textContent=(S.sample?'示例 '+SAMPLE_NAME:S.fileName)+' · '+(S.custom?'自定义 KLE':layoutName(S.size,S.bottom))+' · '+(S.capsOn?S.caps.name.replace(/（.*$/,''):'不装键帽')+(S.sample||S.remote?'':' · 图纸会存到服务器');$('svThumb').style.backgroundImage=`url(${snap(144,108)})`;setTimeout(()=>$('svName').select(),0);}
// 上传的图纸默认只在本地预览；保存搭配时才把显示用的网格（GLB，只有三角面和颜色，不含原文件）作为普通附件存到服务器
let saving=false;
async function saveCombo(){if(saving)return;saving=true;const name=$('svName').value.trim()||'未命名搭配';let warn='';
  try{if(!S.sample&&!S.remote){if(!opts.upload)warn='，图纸只在本机';else{busy('正在把图纸存到服务器…');try{const j=await uploadModel();S.remote={url:j.url,name:S.fileName};}catch(e){console.error(e);warn='；图纸没能存到服务器（'+(e.status===401||e.status===403?'请先登录':String(e.message||e).slice(0,60))+'），只在本机';}busy('');}}
    const c=Object.assign(comboNow(),{id:'m'+Date.now(),name,t:Date.now()});c.thumb=await smallShot(360,270);
    const ok=storePut('mlkr.combos',c);SAVED=ok?c.id:null;LOADED=null;BACK=null;GTAB='all';openSheet(null);toast(ok?'已保存，在下方「我的」里'+warn:'这个页面不允许本地保存');}
  finally{saving=false;}}
function uploadModel(){const parts=S.parts.filter(p=>p.mesh.visible&&p.role!=='hide');
  const bytes=unspun(()=>{model.updateMatrixWorld(true);return meshesToGlb(parts.map(p=>{p.mesh.name=p.name;return p.mesh;}),{name:S.fileName});})();
  return opts.upload(new File([bytes],S.fileName.replace(/\.[^.]+$/,'')+'.glb',{type:'model/gltf-binary'}));}
async function loadRemote(m){busy('正在从服务器载入图纸…');try{const r=await fetch(m.url,{credentials:'same-origin'});if(!r.ok)throw new Error('HTTP '+r.status);const buf=await r.arrayBuffer();
  await loadFile(new File([buf],m.name.replace(/\.[^.]+$/,'')+'.glb'));S.fileName=m.name;S.remote=m;return true;}catch(e){console.error(e);busy('');toast('服务器上的图纸载入失败');return false;}}
function toast(t){const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{el.hidden=true;},2600);}
async function applyCombo(c){let note='';
  if(c.sample&&!S.sample)loadSample();
  else if(!c.sample&&(S.sample||S.fileName!==c.fileName)){if(!(c.model&&c.model.url&&await loadRemote(c.model)))note=`这套搭配用的图纸是 ${c.fileName}，上传它才能看到同样的外壳`;}
  else if(c.kb){try{applyKb(c.kb);}catch(e){}}
  if(c.caps){S.caps=JSON.parse(JSON.stringify(c.caps));drawAtlas();}S.capsOn=c.capsOn!==false;placeCaps();
  if(c.scene){S.scene=c.scene;setScene();}
  if(c.caseCol!==undefined&&(c.caseCol||S.caseCol))applyQuick(c.caseCol);
  if(c.cam&&c.tgt){camera.position.fromArray(c.cam);controls.target.fromArray(c.tgt);controls.update();}else setView('iso');
  S.spinY=c.rot?.[0]||0;S.spinX=c.rot?.[1]||0;applySpin();
  resetBake();renderUI();if(note)toast(note);}
function comboList(){const mine=store('mlkr.combos');return GTAB==='mine'?mine:mine.concat(PRESETS);}
function renderGal(){const mine=store('mlkr.combos'),list=comboList();
  root.querySelectorAll('#mlkr-gtabs button').forEach(b=>b.classList.toggle('on',b.dataset.k===GTAB));$('gempty').hidden=!!list.length;
  $('gal').innerHTML=list.map(c=>{const h=capHex(c.caps),on=c.id===LOADED;const img=c.thumb?`background-image:url(${c.thumb})`:`background-image:url(${sceneThumb(c.scene)})`;
    const meta=(c.sample?SAMPLE_NAME+' 示例':String(c.fileName||'').replace(/\.[^.]+$/,''))+' · '+sceneN(c.scene);
    return`<button type="button" class="gc${on?' on':''}" data-id="${esc(c.id)}"><span class="gi" style="${img}">${c.thumb?'':`<span class="mkb">${miniKb(c.caps,true)}</span>`}${on?'<span class="gt">预览中</span>':c.id===SAVED?'<span class="gt new">刚保存</span>':''}</span><b>${esc(c.name)}</b><span class="gm"><i style="background:${h.baseBg}"></i><i style="background:${h.modBg}"></i><i style="background:${h.accBg}"></i><span>${esc(meta)}</span></span>${c.preset?'':`<span class="gdel" role="button" tabindex="0" aria-label="删除这套搭配" title="删除">×</span>`}</button>`;}).join('');
  const b=$('banner'),lc=LOADED&&comboList().concat(PRESETS,mine).find(c=>c.id===LOADED);b.hidden=!lc;if(lc)$('bnText').textContent=`正在看「${lc.name}」`;}
$('gtabs').onclick=e=>{const b=e.target.closest('button');if(b){GTAB=b.dataset.k;renderGal();}};
$('gal').onclick=e=>{const g=e.target.closest('.gc');if(!g)return;const id=g.dataset.id;
  if(e.target.closest('.gdel')){const a=store('mlkr.combos').filter(c=>c.id!==id);try{localStorage.setItem('mlkr.combos',JSON.stringify(a));}catch(err){}if(LOADED===id){LOADED=null;BACK=null;}renderGal();return;}
  const c=store('mlkr.combos').concat(PRESETS).find(x=>x.id===id);if(!c)return;
  if(LOADED===id){goBack();return;}if(!LOADED)BACK=comboNow();LOADED=id;SAVED=null;applyCombo(c);card.scrollIntoView({behavior:'smooth',block:'nearest'});};
function goBack(){const b=BACK;LOADED=null;BACK=null;if(b)applyCombo(b);else renderUI();}
$('bnBack').onclick=goBack;
$('bnFork').onclick=()=>{LOADED=null;BACK=null;renderUI();toast('已切换成你的编辑，改完可以保存成新的搭配');};
// ---------- 档案 ----------
function store(k){if(DB&&LISTS[k])return LISTS[k];try{return JSON.parse(localStorage.getItem(k)||'[]');}catch(e){return[];}}
function storePut(k,obj){obj=Object.assign({},obj,{_t:Date.now()});if(DB){LISTS[k]=[obj,...(LISTS[k]||[]).filter(p=>p.name!==obj.name)];DB.collection(colPath(k)).doc(docId(obj.name)).set({json:JSON.stringify(obj),name:obj.name}).catch(e=>{$('ioErr').textContent='云端保存失败：'+(e.message||e);});return true;}try{const a=store(k).filter(p=>p.name!==obj.name);a.unshift(obj);localStorage.setItem(k,JSON.stringify(a.slice(0,30)));return true;}catch(e){return false;}}
function capLib(){const saved=store('mlkr.caps');const names=new Set(saved.map(p=>p.name));const list=[...saved,...BUILTIN_CAPS.filter(p=>!names.has(p.name)),...CAT_CAPS.filter(p=>!names.has(p.name))];if(!list.some(p=>p.name===S.caps.name))list.unshift(S.caps);return list;}
function kbProfile(){return{type:'moaclab-keyboard',version:1,name:(S.sample?SAMPLE_NAME:S.fileName.replace(/\.[^.]+$/,'')),file:S.sample?null:{name:S.fileName,size:S.fileSize},unit:S.unit,up:S.up,
  parts:S.parts.map(p=>({name:p.name,role:p.role})),roles:S.roles,link:S.link,layout:S.layout,size:S.size,bottom:S.bottom,custom:S.custom,flip:S.flip,align:S.align,keycaps:S.caps.name};}
function applyKb(p){if(p.type!=='moaclab-keyboard')throw new Error('不是键盘档案');
  if(p.unit&&p.unit!==S.unit||p.up&&p.up!==S.up){S.unit=p.unit||S.unit;S.up=p.up||S.up;$('unit').value=String(S.unit);$('up').value=S.up;normalize();}
  if(Array.isArray(p.parts))S.parts.forEach((q,i)=>{const m=p.parts.find(x=>x.name===q.name)||p.parts[i];if(m&&ROLE_N[m.role])q.role=m.role;});
  S.roles=Object.assign(JSON.parse(JSON.stringify(DEF_ROLE)),p.roles||{});S.link=p.link!==false;$('link').checked=S.link;
  if(p.flip!==undefined&&!!p.flip!==S.flip){S.flip=!!p.flip;normalize();}if(p.layout){S.layout=p.layout;S.size=p.size||S.size;S.bottom=p.bottom||S.bottom;S.custom=p.custom!==false&&!p.size;$('kle').value=S.layout;S.detect='已按档案恢复配列 '+(S.custom?'（自定义 KLE）':layoutName(S.size,S.bottom))+'。';}assignMats();buildCaps();S.manual=!!p.layout;fitCaps(!p.layout);if(p.layout)S.detect='已按档案恢复配列，'+S.detect;
  const warn=p.file&&p.file.name!==S.fileName?`档案记录的图纸是 ${p.file.name}，当前是 ${S.sample?'示例':S.fileName}，零件按名称匹配。`:'';$('ioErr').textContent=warn;renderUI();}
function applyCaps(p){if(p.type!=='moaclab-keycaps')throw new Error('不是键帽套装档案');S.caps=Object.assign({legend:'gmk',accent:'',alpha:''},JSON.parse(JSON.stringify(p)));S.caps.colors=Object.assign({},S.caps.colors);drawAtlas();renderUI();}
function showJSON(obj,file){const t=JSON.stringify(obj,null,2);$('shotImg').hidden=true;$('shots').innerHTML='';$('jsonOut').hidden=false;$('jsonOut').value=t;offer(file,t);
  $('shotInfo').textContent=DL?'点「下载」保存为 .json，或全选复制上面的内容。':'全选复制上面的内容，另存为 .json 文件。';$('modal').classList.add('open');}
async function importJSON(f){try{const p=JSON.parse(await f.text());if(p.type==='moaclab-keyboard')applyKb(p);else applyCaps(p);$('ioErr').textContent=$('ioErr').textContent||('已导入 '+p.name);}catch(e){$('ioErr').textContent='导入失败：'+e.message;}}
$('kbSave').onclick=()=>{const p=kbProfile();$('ioErr').textContent=storePut('mlkr.kb',p)?'已保存键盘档案：'+p.name+'（存在这台浏览器里）':'这个页面不允许本地保存，请用导出 JSON。';renderUI();};
$('kbExport').onclick=()=>{const p=kbProfile();showJSON(p,p.name+'.keyboard.json');};
$('kbImport').onchange=e=>{const f=e.target.files[0];if(f)importJSON(f);e.target.value='';};
$('kbList').onchange=e=>{const p=store('mlkr.kb')[+e.target.value];if(p)try{applyKb(p);}catch(err){$('ioErr').textContent=err.message;}};
$('capSave').onclick=()=>{$('ioErr').textContent=storePut('mlkr.caps',S.caps)?'已保存键帽套装：'+S.caps.name:'这个页面不允许本地保存，请用导出 JSON。';renderUI();};
$('capExport').onclick=()=>showJSON(S.caps,S.caps.name+'.keycaps.json');
$('capImport').onchange=e=>{const f=e.target.files[0];if(f)importJSON(f);e.target.value='';};
// ---------- 实景场景：程序生成的桌面材质 ----------
function hash2(x,y){x|=0;y|=0;let h=(x*374761393+y*668265263)|0;h=(h^(h>>>13))*1274126177|0;return((h^(h>>>16))>>>0)/4294967295;}
// 可平铺噪声：格点按周期取模，贴图四边能无缝接上
function vnoise(x,y,px,py){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);const X0=((xi%px)+px)%px,Y0=((yi%py)+py)%py,X1=(X0+1)%px,Y1=(Y0+1)%py;
  const a=hash2(X0,Y0),b=hash2(X1,Y0),c=hash2(X0,Y1),d=hash2(X1,Y1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
// sx、sy 是第一层格子的像素尺寸，要能整除贴图边长
function fbm(x,y,sx,sy,o,N){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vnoise(x*f/sx,y*f/sy,N*f/sx,N*f/sy);f*=2;a*=.5;}return s/(1-Math.pow(.5,o));}
// 缩略图用 st 隔点采样同一张 1024 贴图
function texCanvas(N,fn,st){st=st||1;const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d'),d=g.createImageData(N,N),px=d.data,col=[0,0,0];
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){fn(x*st,y*st,col,N*st);const i=(y*N+x)*4;px[i]=col[0];px[i+1]=col[1];px[i+2]=col[2];px[i+3]=255;}g.putImageData(d,0,0);return c;}
function toTex(c,rep,srgb){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;}
const mix=(a,b,t)=>a+(b-a)*t;
const N0=1024;
const SURF={
  paper:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const n=fbm(x,y,128,128,3,N)*.6+hash2(x,y)*.4;const v=226+n*12;c[0]=v+2;c[1]=v;c[2]=v-3;},st),
  // 胡桃木：顺着长边的直纹 + 细导管 + 轻微色差
  walnut:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const w=fbm(x,y,512,64,3,N);const r=.5+.5*Math.sin((y/N*36+w*2.2)*Math.PI*2);const ring=Math.pow(r,2.2);
    const streak=fbm(x,y,256,2,2,N);const pore=hash2(x>>2,y)>.985?.7:1;const tone=fbm(x,y,1024,256,2,N);const t=Math.min(1,ring*.35+streak*.35+tone*.45);
    c[0]=mix(52,104,t)*pore;c[1]=mix(36,72,t)*pore;c[2]=mix(27,50,t)*pore;},st),
  felt:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const n=hash2(x,y)*.45+fbm(x,y,4,4,2,N)*.35+fbm(x,y,128,128,2,N)*.2;const v=96+n*34;c[0]=v;c[1]=v+2;c[2]=v+5;},st),
  concrete:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const n=fbm(x,y,256,256,5,N),f=fbm(x,y,8,8,2,N),pit=hash2(x*3,y*7)>.998?.6:1;const v=(140+(n-.5)*50+(f-.5)*20)*pit;c[0]=v;c[1]=v-1;c[2]=v-4;},st),
  slate:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const n=fbm(x,y,256,128,5,N),f=hash2(x,y);const v=24+n*16+f*5;c[0]=v;c[1]=v+1;c[2]=v+3;},st),
  // 浅橡木：比胡桃木浅、纹理更细
  oak:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const w=fbm(x,y,512,48,3,N);const r=.5+.5*Math.sin((y/N*52+w*2.6)*Math.PI*2);const streak=fbm(x,y,256,2,2,N);const tone=fbm(x,y,1024,256,2,N);
    const pore=hash2(x>>1,y)>.982?.86:1;const t=Math.min(1,Math.pow(r,3)*.12+streak*.45+tone*.43);c[0]=mix(172,214,t)*pore;c[1]=mix(134,176,t)*pore;c[2]=mix(94,132,t)*pore;},st),
  // 白色大理石：浅灰底 + 扭曲的细灰纹
  marble:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const w=fbm(x,y,256,256,5,N);const v1=Math.abs(Math.sin((x/N*3+y/N*2+w*4.5)*Math.PI));const v2=Math.abs(Math.sin((x/N*7-y/N*5+w*6)*Math.PI));
    const vein=Math.pow(1-v1,18)*.55+Math.pow(1-v2,30)*.3;const b=236+fbm(x,y,64,64,2,N)*10-vein*70;c[0]=b;c[1]=b+1;c[2]=b+3;},st),
  // 亚麻布：经纬交织 + 粗细不匀的纱线
  linen:(sz,st)=>texCanvas(sz,(x,y,c,N)=>{const wx=.5+.5*Math.sin(x*Math.PI/2),wy=.5+.5*Math.sin(y*Math.PI/2);const sl=fbm(x,y,2,96,2,N)*.6+fbm(x,y,96,2,2,N)*.4;
    const v=(x+y)&2?wx:wy;const t=v*.35+sl*.45+hash2(x,y)*.2;c[0]=mix(176,214,t);c[1]=mix(164,202,t);c[2]=mix(142,180,t);},st)
};
const thumbCache={};
function sceneThumb(k){if(thumbCache[k])return thumbCache[k];const c=SCENES.find(x=>x[0]===k)[2];const t=c.set==='mat'?'felt':c.set;const cv=SURF[t](128,8);const g=cv.getContext('2d');
  if(c.tint){g.globalCompositeOperation='multiply';g.fillStyle=c.tint;g.fillRect(0,0,128,128);g.globalCompositeOperation='source-over';}
  if(c.set==='mat'){const w=SURF.walnut(128,8);const g2=w.getContext('2d');g2.drawImage(cv,16,40,96,64);thumbCache[k]=w.toDataURL('image/jpeg',.85);return thumbCache[k];}
  const gr=g.createLinearGradient(0,0,0,128);gr.addColorStop(0,c.bg);gr.addColorStop(.42,c.bg+'00');g.fillStyle=gr;g.fillRect(0,0,128,128);thumbCache[k]=cv.toDataURL('image/jpeg',.85);return thumbCache[k];}
const surfCache={};function surfTex(k,rep){return surfCache[k]||(surfCache[k]=toTex(SURF[k](N0,1),rep,true));}
const set=new THREE.Group();scene.add(set);
// 无缝背景纸：地面 + 圆弧过渡 + 背板
function sweepGeo(){const prof=[[3500,0],[-1500,0]];for(let i=1;i<=16;i++){const a=i/16*Math.PI/2;prof.push([-1500-Math.sin(a)*900,900-Math.cos(a)*900]);}prof.push([-2400,4200]);
  const X=5000,pos=[],uv=[],idx=[];let L=0;prof.forEach((p,i)=>{if(i)L+=Math.hypot(p[0]-prof[i-1][0],p[1]-prof[i-1][1]);for(const x of [-X,X]){pos.push(x,p[1],p[0]);uv.push(x/700,-L/700);}});
  for(let i=0;i<prof.length-1;i++){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}
function floorMat(k,o){const m=new THREE.MeshPhysicalMaterial(Object.assign({map:surfTex(k,1),roughness:.6,metalness:0},o||{}));m.normalMap=blastN;m.normalScale=new THREE.Vector2(.05,.05);return m;}
function buildSet(c){const k=c.set;set.clear();const big=new THREE.PlaneGeometry(9000,9000);big.rotateX(-Math.PI/2);{const u=big.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*9000/700,u.getY(i)*9000/700);}
  if(k==='paper'){set.add(new THREE.Mesh(sweepGeo(),floorMat('paper',{roughness:.85,color:new THREE.Color(c.tint||'#ffffff')})));}
  else if(k==='mat'){const w=new THREE.Mesh(big,floorMat('walnut',{roughness:.5,clearcoat:.35,clearcoatRoughness:.3}));w.position.y=-4;set.add(w);
    const mg=new THREE.BoxGeometry(900,4,400);{const u=mg.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*900/300,u.getY(i)*400/300);}mg.translate(0,-2,30);
    const fm=floorMat('felt',{roughness:.95,sheen:.6,sheenRoughness:.8,sheenColor:new THREE.Color('#b8bcc2')}),em=new THREE.MeshStandardMaterial({color:'#2b2d31',roughness:.8});const felt=new THREE.Mesh(mg,[em,em,fm,em,em,em]);set.add(felt);
    }
  else{const m=k==='walnut'?floorMat('walnut',{roughness:.5,clearcoat:.35,clearcoatRoughness:.3}):k==='oak'?floorMat('oak',{roughness:.55,clearcoat:.2,clearcoatRoughness:.4}):k==='marble'?floorMat('marble',{roughness:.22,clearcoat:.5,clearcoatRoughness:.15}):k==='linen'?floorMat('linen',{roughness:.95,sheen:.4,sheenRoughness:.8,sheenColor:new THREE.Color('#e8e0d0')}):k==='slate'?floorMat('slate',{roughness:.42}):floorMat('concrete',{roughness:.8});set.add(new THREE.Mesh(big,m));}}
const SCENES=[
  ['studio','无缝背景纸',{d:'影棚弧形背景纸，干净的产品图',set:'paper',bg:'#e9e7e2',env:'neutral',ei:1,key:2.2,kc:'#ffffff',sh:.5,sc:'#3a3632',exp:.95}],
  ['walnut','胡桃木桌面',{d:'深色实木桌，暖色台灯感',set:'walnut',bg:'#3a2c23',env:'neutral',ei:.9,key:2.5,kc:'#fff1e0',sh:.62,sc:'#1b120c',exp:1}],
  ['mat','毛毡桌垫',{d:'灰色毛毡垫放在木桌上',set:'mat',bg:'#3a2c23',env:'neutral',ei:.95,key:2.5,kc:'#fff4e6',sh:.55,sc:'#141518',exp:1}],
  ['concrete','水泥台面',{d:'微水泥台面，冷调日光',set:'concrete',bg:'#9d9b96',env:'neutral',ei:.95,key:2.4,kc:'#f4f6ff',sh:.55,sc:'#24221f',exp:.98}],
  ['dark','暗调石材',{d:'黑色石材，高对比',set:'slate',bg:'#101012',env:'neutral',ei:.5,key:3.2,kc:'#ffffff',sh:.75,sc:'#000000',exp:1}],
  ['oak','浅橡木桌面',{d:'浅色橡木桌，北欧日光',set:'oak',bg:'#cdbfae',env:'neutral',ei:1,key:2.3,kc:'#fffaf2',sh:.5,sc:'#3a2a1a',exp:.98}],
  ['marble','白色大理石',{d:'白底灰纹大理石，带一点反光',set:'marble',bg:'#dedcd8',env:'neutral',ei:1,key:2.2,kc:'#ffffff',sh:.45,sc:'#3a3a3e',exp:.95}],
  ['linen','亚麻桌布',{d:'米色亚麻布，柔和暖调',set:'linen',bg:'#cfc6b6',env:'neutral',ei:1,key:2.3,kc:'#fff6e8',sh:.5,sc:'#3b3226',exp:.98}],
  ['sage','鼠尾草绿背景纸',{d:'灰绿色背景纸，清新',set:'paper',tint:'#c4cfb6',bg:'#b7c2a9',env:'neutral',ei:1,key:2.2,kc:'#ffffff',sh:.5,sc:'#2f3a2a',exp:.95}],
  ['blush','雾粉背景纸',{d:'低饱和粉色背景纸',set:'paper',tint:'#efd3cc',bg:'#e3c5be',env:'neutral',ei:1,key:2.2,kc:'#ffffff',sh:.5,sc:'#4a302c',exp:.95}],
  ['navy','深蓝背景纸',{d:'深蓝背景纸，适合浅色键帽',set:'paper',tint:'#4a5a7a',bg:'#2f3b55',env:'neutral',ei:.75,key:2.8,kc:'#ffffff',sh:.65,sc:'#0b1020',exp:1}]];
// ---------- 场景与视角 ----------
function setScene(){if(!SCENES.some(x=>x[0]===S.scene))S.scene='studio';const c=SCENES.find(x=>x[0]===S.scene)[2];buildSet(c);
  scene.background=new THREE.Color(c.bg);scene.environment=ENV[c.env];scene.environmentIntensity=c.ei;key.intensity=c.key;key.color.set(c.kc);
  S.shOp=c.sh;groundMat.uniforms.op.value=c.sh;groundMat.uniforms.col.value.set(c.sc);renderer.toneMappingExposure=c.exp;setFog();
  stage.style.background=c.bg;stage.classList.toggle('dark',scene.background.getHSL({}).l<.4);}
function setFog(){const s=S.scale||1;scene.fog=new THREE.Fog(scene.background,950*s,2900*s);}

// 拖动转键盘：左右绕竖轴转（接触阴影跟着转），上下绕键盘长边翻（看底面时键盘抬离桌面、阴影淡出）
const _q=new THREE.Quaternion(),_qy=new THREE.Quaternion(),_ax=new THREE.Vector3(),_bx=new THREE.Box3(),_c=new THREE.Vector3(),_Y=new THREE.Vector3(0,1,0),_X=new THREE.Vector3(1,0,0);
let spinHold=0;
function applySpin(){if(spinHold)return;const y=S.spinY||0,p=S.spinX||0;
  _qy.setFromAxisAngle(_Y,y);_q.setFromAxisAngle(_X,p);spin.quaternion.copy(_qy).multiply(_q);
  spin.position.set(0,0,0);spin.updateMatrixWorld(true);_bx.setFromObject(kb);
  if(Math.abs(p)<1e-4){spin.position.y=0;}else{_bx.getCenter(_c);const h=S.kbH||20;spin.position.set(-_c.x,h/2-_c.y,-_c.z);spin.updateMatrixWorld(true);_bx.setFromObject(kb);spin.position.y+=Math.max(0,4-_bx.min.y);}
  spin.updateMatrixWorld(true);
  ground.rotation.set(-Math.PI/2,0,y);ground.position.y=.4+spin.position.y;
  groundMat.uniforms.op.value=(S.shOp??.8)*Math.max(0,1-Math.abs(p)/.35);}
function kbHeight(){const q=spin.quaternion.clone(),ps=spin.position.clone();spin.quaternion.identity();spin.position.set(0,0,0);spin.updateMatrixWorld(true);_bx.setFromObject(kb);S.kbH=_bx.isEmpty()?20:_bx.max.y-_bx.min.y;spin.quaternion.copy(q);spin.position.copy(ps);spin.updateMatrixWorld(true);}
// 识别轴孔、转正、对位都用世界坐标（matrixWorld、Box3），要在键盘没被拖转的姿态下算，算完再转回去
function unspun(fn){return function(...a){spinHold++;const q=spin.quaternion.clone(),ps=spin.position.clone();spin.quaternion.identity();spin.position.set(0,0,0);spin.updateMatrixWorld(true);
  try{return fn.apply(this,a);}finally{spin.quaternion.copy(q);spin.position.copy(ps);spinHold--;if(!spinHold){spin.updateMatrixWorld(true);applySpin();}}};}
normalize=unspun(normalize);restOnBottom=unspun(restOnBottom);autoBase=unspun(autoBase);autoYaw=unspun(autoYaw);guessUnit=unspun(guessUnit);fitCaps=unspun(fitCaps);
function resetSpin(){S.spinY=0;S.spinX=0;applySpin();}
{const pts=new Map();let last=null;const el=renderer.domElement;
 el.addEventListener('pointerdown',e=>{pts.set(e.pointerId,1);last=pts.size===1?[e.clientX,e.clientY]:null;if(pts.size===1)el.setPointerCapture?.(e.pointerId);});
 el.addEventListener('pointermove',e=>{if(!last||pts.size!==1||!pts.has(e.pointerId))return;const dx=e.clientX-last[0],dy=e.clientY-last[1];last=[e.clientX,e.clientY];
   S.spinY=(S.spinY||0)+dx*.009;S.spinX=Math.min(Math.PI*.5,Math.max(-Math.PI,(S.spinX||0)+dy*.009));applySpin();});
 const up=e=>{pts.delete(e.pointerId);last=null;};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);}
const VIEWS={iso:[340,300,430],front:[0,90,560],top:[0,640,40],side:[600,120,0],back:[-260,200,-470],under:[220,-420,300]};
// 窄画面（手机、竖图）把相机拉远，整把键盘留在画面里
function setView(k,asp){S.view=k;const s=(S.scale||1)*Math.max(1,(asp||camera.aspect||1.5)<1?1.05/(asp||camera.aspect):1.45/(asp||camera.aspect||1.5));camera.position.set(...VIEWS[k].map(v=>v*s));controls.maxDistance=Math.max(1400*(S.scale||1),camera.position.length()*1.35);controls.target.set(0,18*s,0);controls.update();if(scene.background)setFog();
  root.querySelectorAll('#mlkr-views button').forEach(b=>b.className='pill'+(b.dataset.k===S.view?' on':''));}
function resize(){const r=stage.getBoundingClientRect();if(!r.width||!r.height)return;const a0=camera.aspect;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();if(Math.abs(camera.aspect-a0)/a0>.1&&S.scale)setView(S.view);}
const ro=new ResizeObserver(resize);ro.observe(stage);
// 相机转到桌面以下看底部时，藏起桌面和接触阴影，只留纯色背景
function floorVis(){const up=camera.position.y>1;ground.visible=up;set.visible=up;}
let raf=0,alive=true;function loop(){if(!alive)return;controls.update();if(bakeN<BAKE_MAX)bakeStep(6);floorVis();if(selBox.visible&&S.sel>=0)selBox.update();renderer.render(scene,camera);raf=requestAnimationFrame(loop);}
// ---------- 出图 ----------
function snap(w,h){floorVis();if(bakeN<BAKE_MAX)bakeStep(BAKE_MAX);const sv=selBox.visible;selBox.visible=false;const pr=renderer.getPixelRatio(),r=stage.getBoundingClientRect();const a=camera.aspect;renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);const url=renderer.domElement.toDataURL('image/png');renderer.setPixelRatio(pr);renderer.setSize(r.width,r.height,false);camera.aspect=a;camera.updateProjectionMatrix();selBox.visible=sv;return url;}
function dataBlob(url){const bin=atob(url.split(',')[1]),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);return new Blob([u8],{type:'image/png'});}
$('shot').onclick=()=>{const [w,h]=expDims();const base=$('title').textContent.replace(/[\\/:*?"<>|\s·]+/g,'_').replace(/_+/g,'_');busy('正在生成渲染图…');
  setTimeout(()=>{const k=Math.max(1,camera.aspect/(w/h)),p0=camera.position.clone(),t=controls.target;camera.position.sub(t).multiplyScalar(k).add(t);const url=snap(w,h);camera.position.copy(p0);controls.update();
    const files=[{filename:`${base}_${w}x${h}.png`,data:dataBlob(url),url}];busy('');$('jsonOut').hidden=true;$('shotImg').hidden=true;$('shots').innerHTML=files.map(f=>`<img src="${f.url}" alt="${esc(f.filename)}">`).join('');
    PENDING=files.map(({filename,data})=>({filename,data}));$('dl').hidden=false;$('dl').textContent='下载';openSheet(null);
    $('shotInfo').textContent=`${w} × ${h} PNG · 也可以右键（手机长按）另存。`;$('modal').classList.add('open');$('dl').focus();PENDING.forEach((f,i)=>setTimeout(()=>saveFile(f),i*350));},30);};
$('shotClose').onclick=()=>$('modal').classList.remove('open');
$('modal').onclick=e=>{if(e.target.id==='modal')$('modal').classList.remove('open');};
const onDoc=e=>{if(!S.sheet||e.target.closest('.pop,#mlkr-bar .pk,#mlkr-saveBtn,#mlkr-openOut'))return;if(e.target.closest('#mlkr-stage')&&S.sheet==='kb')return;openSheet(null);};document.addEventListener('pointerdown',onDoc);
const onKey=e=>{if(e.key!=='Escape')return;if($('modal').classList.contains('open'))$('modal').classList.remove('open');else if(maxOn)setMax(false);else if(S.sheet)openSheet(null);};document.addEventListener('keydown',onKey);
// ---------- 启动 ----------
setScene();resize();$('kle').value=S.layout;renderUI();loop();
{const cg=JSON.parse(JSON.stringify(CAPS_DATA));const bs=atob(cg._bin),u8=new Uint8Array(bs.length);for(let i=0;i<bs.length;i++)u8[i]=bs.charCodeAt(i);cg._buf=u8.buffer;CAPGEO=cg;
  buildCaps();loadSample();}


return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDoc); document.removeEventListener("fullscreenchange", onFs); document.body.style.overflow = "";  controls.dispose(); renderer.dispose(); pmrem.dispose(); root.innerHTML = ""; root.classList.remove("mlkr"); } };
}
