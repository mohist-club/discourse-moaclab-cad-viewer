// The keyboard render page: /viewer?mode=render. It reuses the plugin's
// /viewer route (no new server route, no rebuild) and mounts the on-demand
// asset assets/kb-render.js (built from src/kb-render/) into #main-outlet.
// STEP / IGES files are converted in the browser by the plugin runtime's
// occt-import-js, the same one the viewer uses.
import { formatAssets } from "./cad-formats";
import { readUploadResponse } from "./cad-upload-errors";

// 「保存搭配」时把显示用的网格（GLB）作为普通附件上传，需要登录，站点 authorized_extensions 要包含 glb
async function uploadFile(file) {
  const form = new FormData();
  form.append("upload_type", "composer");
  form.append("synchronous", "true");
  form.append("file", file, file.name);
  const token = document.querySelector("meta[name='csrf-token']")?.content || "";
  const response = await fetch("/uploads.json", { method: "POST", credentials: "same-origin", headers: token ? { "X-CSRF-Token": token } : undefined, body: form });
  return await readUploadResponse(response);
}

const BODY_CLASS = "mlcv-kb-render-on";

export function isKbRenderRoute() {
  return window.location.pathname === "/viewer" && new URLSearchParams(window.location.search).get("mode") === "render";
}

export default function installKbRender({ themeSettings, assetBase, t }) {
  let host = null;
  let app = null;

  function unmount() {
    try { app?.destroy(); } catch { /* already torn down */ }
    app = null;
    host?.remove();
    host = null;
    document.body.classList.remove(BODY_CLASS);
  }

  // 和资源页（cad-resources.js）同样的挂法：放在插件图纸列表前面、只藏那个列表，
  // 不再藏 #main-outlet 里的其他东西，客户端标签栏这类主题挂件照常显示
  function place(library, outlet) {
    if (library) {
      if (host.nextElementSibling !== library) { library.before(host); }
    } else if (host.parentElement !== outlet) {
      outlet.append(host);
    }
  }

  function mount() {
    const library = document.querySelector(".moaclab-cad-library");
    const outlet = document.querySelector("#main-outlet");
    if (host?.isConnected) { if (outlet) { place(library, outlet); } return; }
    if (host) { unmount(); }
    if (!outlet) { return; }
    document.body.classList.add(BODY_CLASS);
    host = document.createElement("div");
    host.className = "mlcv-kb-render";
    const status = document.createElement("div");
    status.className = "mlcv-kb-render__status";
    status.textContent = t("kbRenderLoading", "Loading the keyboard renderer…");
    host.append(status);
    place(library, outlet);
    const mine = host;
    const assets = formatAssets(themeSettings, {});
    const url = themeSettings?.theme_uploads_local?.kb_render || themeSettings?.theme_uploads?.kb_render;
    const ready = window.MoaclabKbRender ? Promise.resolve() : url ? assets.loadScript(url) : Promise.reject(new Error("kb_render asset missing"));
    ready.then(() => {
      if (host !== mine || !mine.isConnected) { return; }
      mine.textContent = "";
      app = window.MoaclabKbRender.mount(mine, {
        loadScript: assets.loadScript,
        occtScriptUrl: `${assetBase}/occt-import-js-v055.js`,
        occtWasmUrl: `${assetBase}/occt-import-js-v055.wasm`,
        upload: uploadFile,
      });
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.error("[moaclab-cad-viewer] keyboard render", error);
      if (host === mine) { status.textContent = t("kbRenderFailed", "The keyboard renderer could not load. Refresh the page and try again."); }
    });
  }

  return { mount, unmount };
}
