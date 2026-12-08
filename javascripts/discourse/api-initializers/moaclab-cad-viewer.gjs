import { apiInitializer } from "discourse/lib/api";
import { i18n } from "discourse-i18n";
import configureCadPreviewLighting from "../lib/cad-preview-lighting";
import installCadWorkbench from "../lib/cad-workbench";
import installDxfPolylines from "../lib/cad-dxf-polylines";
import { serializeDrawingSvg } from "../lib/cad-svg-snapshot";
import { installCadFileSnapshot, readUploadResponse, uploadErrorHint } from "../lib/cad-upload-errors";
import rememberDrawingLibrary, { drawingContext } from "../lib/cad-library-navigation";
import installLibraryActions, { lastLocalFile, openedFromList, setOpenedFromList, takePendingLocalFile } from "../lib/cad-library-actions";
import installLibrarySource from "../lib/cad-library-source";
import { meshesToGlb } from "../lib/cad-glb-export";
import installResourcePage from "../lib/cad-resources";
import installCategoryRedirect from "../lib/cad-category-redirect";
import { VIEWABLE_RE, canPreview, formatAssets, nativeFilePicker, pickPreviewFile } from "../lib/cad-formats";
import installKbRender, { isKbRenderRoute } from "../lib/cad-kb-render";

export default apiInitializer((api) => {
  const NS = "moaclab-cad-viewer";
  const PRIVATE_SOURCE_PREFIX = "moaclab-cad-private:";
  const ASSET_BASE = "/plugins/discourse-moaclab-tools/viewer/v055";
  const themeSettings = typeof settings !== "undefined" ? settings : {};
  const EMBED_RE = /\[moaclab-3d\s+([^\]]+)\]/g;
  const t = (key, fallback) => {
    try { return i18n(themePrefix(`moaclab_cad_viewer.${key}`), { defaultValue: fallback }); }
    catch { return fallback; }
  };
  const isRoute = () => {
    const url = new URL(window.location.href);
    return url.pathname === "/viewer" && url.searchParams.get("mode") !== "render" && (
      url.searchParams.get("mode") === "preview" || url.searchParams.get("embed") === "1" ||
      ["id", "upload", "url"].some((key) => url.searchParams.has(key))
    );
  };
  const isEmbed = () => new URLSearchParams(window.location.search).get("embed") === "1";
  // Opened from the resources page (online preview, a card's preview): the
  // viewer shows as a pop-up over that page instead of taking its place.
  const MODAL_CLASS = "mlcv-preview-modal";
  // In the desktop client (the Instagram theme's client mode) the viewer
  // opens full page in its own client tab instead; the theme opens the tab.
  const inClient = () => document.body.classList.contains("ig-desktop-app");
  const isModal = () => isRoute() && !isEmbed() && !inClient() && openedFromList();
  const routeClasses = () => {
    const modal = isModal();
    document.body.classList.toggle(MODAL_CLASS, modal);
    document.body.classList.toggle(`${NS}-route`, !modal);
    document.body.classList.toggle(`${NS}-embed`, isEmbed());
  };
  const closeModal = () => {
    try { api.container.lookup("service:router").transitionTo("/viewer"); }
    catch { window.location.assign("/viewer"); }
  };
  const onModalKey = (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || !document.body.classList.contains(MODAL_CLASS)) return;
    if (document.fullscreenElement || event.target?.closest?.("input, select, textarea, .mlcv-panel, .mlcv-wb-inspector")) return;
    closeModal();
  };
  document.addEventListener("keydown", onModalKey);
  // The viewer's own 打开模型 in the desktop client: the client's file panel,
  // which filters by format (the page's own panel does not on macOS).
  document.addEventListener("click", (event) => {
    const label = event.target?.closest?.(`#${NS}-page label.mlcv-open`);
    if (!label || !nativeFilePicker() || !state.instance) return;
    event.preventDefault();
    const refuse = () => setViewerRouteStatus(t("unsupportedFile", "This file type cannot be previewed."), true);
    pickPreviewFile(t).then((file) => {
      if (!file || !state.instance) return;
      if (!canPreview(file)) { refuse(); return; }
      showModelTitle(file.name);
      state.instance.loadFile(file);
    }, refuse);
  }, true);
  const state = {
    instance: null,
    opening: null,
    mounting: null,
    observer: null,
    frame: null,
    fitFrame: null,
    failed: false,
    currentFile: null,
    currentFileKey: "",
    shareButton: null,
    uploading: false,
    routeFileKey: "",
    loadingRouteFile: false,
    bridge: null,
  };
  rememberDrawingLibrary(api);
  installLibrarySource(api, Number(themeSettings.library_category_id ?? 9) || 0);
  const enhanceLibrary = installLibraryActions(api, t);
  const isLibrary = () => window.location.pathname === "/viewer" && !isRoute() && !isKbRenderRoute();
  const libraryCategoryId = Number(themeSettings.library_category_id ?? 9) || 0;
  const resources = (themeSettings.resources_page ?? true) && libraryCategoryId
    ? installResourcePage(api, { t, categoryId: libraryCategoryId, filePicker: enhanceLibrary.filePicker, openFile: enhanceLibrary.openFile })
    : null;
  if (resources && (themeSettings.category_opens_viewer ?? true)) installCategoryRedirect(api, libraryCategoryId);

  if (themeSettings.show_sidebar_link ?? false) {
    api.addCommunitySectionLink((BaseCommunitySectionLink) => class MoaclabCadViewerSectionLink extends BaseCommunitySectionLink {
      get name() { return NS; }
      get href() { return "/viewer"; }
      get currentWhen() { return "moaclab-viewer"; }
      get title() { return t("open", "3D Viewer"); }
      get text() { return t("open", "3D Viewer"); }
      get prefixValue() { return "cube"; }
    });
  }

  function parseShortcodeAttrs(raw = "") {
    const attrs = {};
    raw.replace(/([a-z0-9_-]+)\s*=\s*(?:"([^"]*)"|“([^”]*)”|'([^']*)'|‘([^’]*)’|([^\s]+))/gi, (_, key, v1, v2, v3, v4, v5) => {
      const value = v1 ?? v2 ?? v3 ?? v4 ?? v5 ?? "";
      attrs[key] = value;
      return "";
    });
    return attrs;
  }

  function resolveUploadLocator(locator = "") {
    if (!locator) return null;
    if (/^upload:\/\//.test(locator)) {
      const token = locator.replace(/^upload:\/\//, "");
      if (!/^[A-Za-z0-9._-]+$/.test(token)) return null;
      return new URL(`/uploads/short-url/${token}`, window.location.origin).toString();
    }
    try {
      const url = new URL(locator, window.location.origin);
      if (!/^https?:$/.test(url.protocol)) return null;
      if (/\/uploads\/short-url\//.test(url.pathname)) return url.toString();
      return null;
    } catch {
      return null;
    }
  }

  function concealedUploadLocator(upload) {
    const raw = upload?.short_url || upload?.short_path || "";
    if (/^upload:\/\//.test(raw)) return raw;
    try {
      const url = new URL(raw, window.location.origin);
      const match = url.pathname.match(/\/uploads\/short-url\/([^/?#]+)/);
      if (match?.[1]) return `upload://${match[1]}`;
    } catch {
      const match = String(raw).match(/\/uploads\/short-url\/([^/?#]+)/);
      if (match?.[1]) return `upload://${match[1]}`;
    }
    return "";
  }

  function viewerEmbedUrl(attrs) {
    const id = attrs.id || "";
    const ext = (attrs.ext || attrs.type || "").toLowerCase();
    const title = attrs.title || attrs.name || "";

    if (attrs.upload) {
      const fileUrl = resolveUploadLocator(attrs.upload);
      if (!fileUrl) return null;
      if (!VIEWABLE_RE.test(ext)) return null;
      const url = new URL("/viewer", window.location.origin);
      url.searchParams.set("embed", "1");
      url.searchParams.set("upload", attrs.upload);
      url.searchParams.set("ext", ext);
      if (title) url.searchParams.set("name", title);
      return url.toString();
    }

    if (attrs.url) {
      let fileUrl;
      try { fileUrl = new URL(attrs.url, window.location.origin); }
      catch { return null; }
      if (!/^https?:$/.test(fileUrl.protocol)) return null;
      if (!/\/uploads\//.test(fileUrl.pathname) && fileUrl.origin === window.location.origin && !attrs.allow_local_url) return null;
      if (!VIEWABLE_RE.test(ext)) return null;
      const url = new URL("/viewer", window.location.origin);
      url.searchParams.set("embed", "1");
      url.searchParams.set("url", fileUrl.toString());
      url.searchParams.set("ext", ext);
      if (title) url.searchParams.set("name", title);
      return url.toString();
    }

    if (!/^[a-f0-9]{16}$/.test(id)) return null;
    if (!VIEWABLE_RE.test(ext)) return null;
    const configuredBase = themeSettings.embed_viewer_base || "/viewer";
    const base = /\/tools\/3d\/embed\/?$/i.test(configuredBase) ? "/viewer" : configuredBase;
    const url = new URL(base, window.location.origin);
    url.searchParams.set("embed", "1");
    url.searchParams.set("id", id);
    url.searchParams.set("ext", ext);
    if (title) url.searchParams.set("name", title);
    return url.toString();
  }

  function renderPostEmbeds(root) {
    if (!root || root.dataset?.moaclabCadEmbedsReady === "1") return;
    hideRetentionLinks(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const targets = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeValue?.includes("[moaclab-3d")) targets.push(node);
    }
    targets.forEach((node) => {
      const text = node.nodeValue || "";
      EMBED_RE.lastIndex = 0;
      if (!EMBED_RE.test(text)) return;
      EMBED_RE.lastIndex = 0;
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      let match;
      while ((match = EMBED_RE.exec(text))) {
        fragment.append(document.createTextNode(text.slice(lastIndex, match.index)));
        const attrs = parseShortcodeAttrs(match[1]);
        const src = viewerEmbedUrl(attrs);
        if (src) {
          const card = document.createElement("div");
          card.className = `${NS}-post-embed`;
          const title = attrs.title || attrs.name || "Moaclab CAD 预览";
          const head = document.createElement("div");
          head.className = `${NS}-post-embed-head`;
          const label = document.createElement("span");
          label.textContent = title;
          const frame = document.createElement("iframe");
          frame.src = src;
          frame.title = title;
          frame.loading = "lazy";
          frame.allowFullscreen = true;
          head.append(label);
          card.append(head, frame);
          fragment.append(card);
        } else {
          fragment.append(document.createTextNode(match[0]));
        }
        lastIndex = EMBED_RE.lastIndex;
      }
      fragment.append(document.createTextNode(text.slice(lastIndex)));
      node.parentNode?.replaceChild(fragment, node);
    });
    hideRetentionLinks(root);
    renderPrivateSourceLinks(root);
    if (root.dataset) root.dataset.moaclabCadEmbedsReady = "1";
  }

  // [moaclab-cad-private:<name>](/moaclab-cad/sources/<id>) marks a source file
  // kept privately by the plugin. The server answers 403 to anyone outside the
  // download groups; the link is only shown to people it would work for.
  function renderPrivateSourceLinks(root) {
    const canDownload = Boolean(api.getCurrentUser()?.can_download_moaclab_cad_sources);
    root.querySelectorAll?.("a").forEach((link) => {
      const text = (link.textContent || "").trim();
      if (!text.startsWith(PRIVATE_SOURCE_PREFIX)) return;
      const name = text.slice(PRIVATE_SOURCE_PREFIX.length).trim();
      if (canDownload && /^\/moaclab-cad\/sources\/[a-f0-9]{32}$/.test(link.getAttribute("href") || "")) {
        link.textContent = `${t("downloadSource", "Download source file")}: ${name}`;
        link.title = t("privateSourceOnly", "Only visible to people allowed to download source files");
        link.setAttribute("download", name);
        link.classList.add(`${NS}-private-source`);
        return;
      }
      link.classList.add(`${NS}-source-retainer`);
      link.setAttribute("aria-hidden", "true");
      const paragraph = link.closest("p");
      if (paragraph && (paragraph.textContent || "").trim() === text) {
        paragraph.hidden = true;
        paragraph.classList.add(`${NS}-source-retainer-wrap`);
      } else {
        link.hidden = true;
      }
    });
  }

  function hideRetentionLinks(root) {
    root.querySelectorAll?.("a").forEach((link) => {
      const text = (link.textContent || "").trim();
      if (!text.startsWith("moaclab-cad-source:")) return;
      link.classList.add(`${NS}-source-retainer`);
      link.setAttribute("aria-hidden", "true");
      const paragraph = link.closest("p");
      if (paragraph && (paragraph.textContent || "").trim() === text) {
        paragraph.hidden = true;
        paragraph.classList.add(`${NS}-source-retainer-wrap`);
      } else {
        link.hidden = true;
      }
    });
  }

  if (api.decorateCookedElement) {
    api.decorateCookedElement((element) => renderPostEmbeds(element), { id: `${NS}-post-embeds` });
  }

  const labels = () => Object.fromEntries([
    ["title", "3D Engineering Viewer"], ["upload", "Open model"], ["formats", "STEP / IGES / DXF / DWG / GLB / STL / OBJ"], ["empty", "Drop STEP / IGES / DXF / DWG / GLB / STL / OBJ"],
    ["ready", "Drag to orbit · Scroll to zoom · Right-drag to pan"], ["loading", "Parsing model…"], ["error", "This model could not be opened"],
    ["parts", "Parts"], ["home", "Fit"], ["orbit", "Orbit"], ["pan", "Pan"], ["inspect", "Inspect"], ["selected", "Selected"], ["tree", "Tree"], ["section", "Section"],
    ["explode", "Explode"], ["style", "Style"], ["measure", "Measure"], ["info", "Info"], ["screenshot", "Capture"],
    ["fullscreen", "Fullscreen"], ["solid", "Solid"], ["wire", "Edges"], ["ghost", "Ghost"],
    ["viewOrientation", "View orientation"], ["top", "Top"], ["front", "Front"], ["right", "Right"],
    ["close", "Close"], ["visibility", "Visibility"], ["partColor", "Part color"],
    ["gmkPalette", "GMK stock colors"], ["colorPreview", "Screen preview · verify with physical samples"],
    ["demo", "MX SWITCH ASSEMBLY / DEMO"],
  ].map(([key, fallback]) => [key, t(key, fallback)]));

  function routeFileParams() {
    const params = new URLSearchParams(window.location.search);
    const upload = params.get("upload");
    const rawUrl = params.get("url");
    const id = params.get("id");
    const ext = (params.get("ext") || "").toLowerCase();
    if (!VIEWABLE_RE.test(ext)) return null;
    if (id) {
      if (!/^[a-f0-9]{16}$/.test(id)) return null;
      return { url: new URL(`/moaclab-cad/models/${id}`, window.location.origin).toString(), ext, name: params.get("name") || `Moaclab CAD.${ext}` };
    }
    if (upload) {
      const fileUrl = resolveUploadLocator(upload);
      if (!fileUrl) return null;
      return { url: fileUrl, ext, name: params.get("name") || upload.replace(/^upload:\/\//, "") || `Moaclab CAD.${ext}` };
    }
    if (!rawUrl) return null;
    try {
      const url = new URL(rawUrl, window.location.origin);
      if (!/^https?:$/.test(url.protocol)) return null;
      return { url: url.toString(), ext, name: params.get("name") || url.pathname.split("/").pop() || `Moaclab CAD.${ext}` };
    } catch {
      return null;
    }
  }

  function hasRouteFileRequest() {
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get("id") || params.get("upload") || params.get("url"));
  }

  function setViewerRouteStatus(message, isError = false, isLoading = false) {
    const mount = document.querySelector(`#${NS}-mount`);
    if (state.instance?.setStatus) {
      state.instance.setStatus(message, isError, isLoading);
    } else if (mount) {
      mount.textContent = message;
    }
  }

  // The model's name as the page title, so a browser tab or the desktop
  // client's tab names the model instead of the generic viewer title.
  function showModelTitle(name) {
    if (!name || isEmbed() || !isRoute()) return;
    const site = (document.querySelector("meta[property='og:site_name']")?.content || "").trim();
    const title = site ? `${name} - ${site}` : name;
    document.title = title;
    // Discourse sets the route's own title once the transition settles
    const path = window.location.pathname + window.location.search;
    setTimeout(() => {
      if (window.location.pathname + window.location.search === path) document.title = title;
    }, 600);
  }

  async function loadInitialFile() {
    // Coming back to the client's preview tab: reopen the last local file.
    const back = inClient() && new URLSearchParams(window.location.search).get("mode") === "preview";
    const localFile = takePendingLocalFile() || (back ? lastLocalFile() : null);
    if (localFile) {
      showModelTitle(localFile.name);
      await state.instance.loadFile(localFile);
    }
    else await loadRouteFile();
  }

  async function loadRouteFile() {
    if (!state.instance) return;
    const file = routeFileParams();
    if (!file) {
      if (hasRouteFileRequest()) {
        state.instance.clearModel?.();
        setViewerRouteStatus(t("error", "This model could not be opened"), true);
      }
      return;
    }
    const key = `${file.url}|${file.ext}|${file.name}`;
    if (state.routeFileKey === key) return;
    state.routeFileKey = key;
    showModelTitle(file.name);
    state.loadingRouteFile = true;
    try {
      state.instance.clearModel?.();
      setViewerRouteStatus(t("loading", "Parsing model…"), false, true);
      const response = await fetch(file.url, { credentials: "same-origin" });
      if (!response.ok) throw new Error(`fetch ${response.status}`);
      const blob = await response.blob();
      const remoteFile = new File([blob], file.name, { type: blob.type || "application/octet-stream" });
      await state.instance.loadFile(remoteFile);
    } catch (error) {
      console.error("Moaclab CAD Viewer failed to load shortcode upload", error);
      state.instance.clearModel?.();
      setViewerRouteStatus(t("error", "This model could not be opened"), true);
    } finally {
      state.loadingRouteFile = false;
    }
  }

  function fileExt(name = "") {
    return (name.split(".").pop() || "").toLowerCase();
  }

  function shortcodeForUpload(upload, file) {
    const ext = fileExt(file?.name || upload?.original_filename || upload?.filename || upload?.url || "");
    const locator = concealedUploadLocator(upload);
    if (!locator) throw new Error("upload response did not include a short upload locator");
    const title = (file?.name || upload?.original_filename || upload?.filename || `Moaclab CAD.${ext}`).replace(/"/g, "'");
    return `[moaclab-3d upload="${locator}" type="${ext}" title="${title}"]`;
  }

  function imageMarkdownForUpload(upload, file) {
    const locator = concealedUploadLocator(upload);
    if (!locator) return "";
    const title = (file?.name || upload?.original_filename || upload?.filename || "Moaclab CAD preview").replace(/[\[\]\n\r]/g, " ").trim();
    const width = Number(upload?.width) || 1280;
    const height = Number(upload?.height) || 720;
    return `![${title}|${width}x${height}](${locator})`;
  }

  function retentionMarkdownForUpload(upload, file) {
    const locator = concealedUploadLocator(upload);
    if (!locator) return "";
    const title = (file?.name || upload?.original_filename || upload?.filename || "Moaclab CAD source").replace(/[\]\[\n\r]/g, " ").trim();
    return `[moaclab-cad-source:${title}](${locator})`;
  }

  function privateSourceMarkdown(source) {
    const name = String(source?.name || "source").replace(/[\]\[\n\r]/g, " ").trim();
    return `[${PRIVATE_SOURCE_PREFIX}${name}](/moaclab-cad/sources/${source.id})`;
  }

  // Needs discourse-moaclab-tools 1.7.0. The plugin checks login, type and
  // size again; the front end only uploads.
  async function uploadPrivateSource(file) {
    const form = new FormData();
    form.append("source", file, file.name);
    form.append("name", file.name);
    const response = await fetch("/moaclab-cad/sources.json", {
      method: "POST",
      credentials: "same-origin",
      headers: csrfToken() ? { "X-CSRF-Token": csrfToken() } : undefined,
      body: form,
    });
    const json = await readUploadResponse(response);
    if (!json?.ok || !/^[a-f0-9]{32}$/.test(json?.id || "")) throw new Error(json?.error || "source upload failed");
    return json;
  }

  function csrfToken() {
    return document.querySelector("meta[name='csrf-token']")?.content || "";
  }

  async function uploadCurrentFile(file) {
    const form = new FormData();
    form.append("upload_type", "composer");
    form.append("synchronous", "true");
    form.append("file", file, file.name);
    const response = await fetch("/uploads.json", {
      method: "POST",
      credentials: "same-origin",
      headers: csrfToken() ? { "X-CSRF-Token": csrfToken() } : undefined,
      body: form,
    });
    return await readUploadResponse(response);
  }

  function blobFromCanvas(canvas, type = "image/png", quality) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("preview capture returned an empty blob")), type, quality);
      } catch (error) {
        reject(error);
      }
    });
  }

  function drawContain(ctx, source, sourceWidth, sourceHeight, targetWidth, targetHeight) {
    const scale = Math.min(targetWidth / Math.max(1, sourceWidth), targetHeight / Math.max(1, sourceHeight));
    const width = Math.max(1, sourceWidth * scale);
    const height = Math.max(1, sourceHeight * scale);
    const left = (targetWidth - width) / 2;
    const top = (targetHeight - height) / 2;
    ctx.drawImage(source, left, top, width, height);
  }

  async function captureSvgPreview(svg, targetCanvas) {
    const xml = serializeDrawingSvg(svg, targetCanvas.width, targetCanvas.height);
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const objectUrl = URL.createObjectURL(svgBlob);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = objectUrl;
      });
      const ctx = targetCanvas.getContext("2d");
      ctx.fillStyle = "#edf0f4";
      ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      drawContain(ctx, image, image.naturalWidth || 1280, image.naturalHeight || 720, targetCanvas.width, targetCanvas.height);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function captureCurrentPreview(file, { width = 1280, height = 720 } = {}) {
    const page = document.getElementById(`${NS}-page`);
    const target = document.createElement("canvas");
    target.width = width;
    target.height = height;
    const ctx = target.getContext("2d");
    ctx.fillStyle = "#edf0f4";
    ctx.fillRect(0, 0, target.width, target.height);

    const dxfSvg = page?.querySelector(".mlcv-dxf-layer svg");
    if (dxfSvg) {
      await captureSvgPreview(dxfSvg, target);
    } else {
      const sourceCanvas = page?.querySelector(".mlcv-canvas canvas");
      // An open side panel shifts the picture left; capture it centred.
      const viewer = state.instance;
      const shifted = Boolean(viewer?.camera?.view?.enabled);
      if (shifted) { viewer.camera.clearViewOffset(); viewer.renderer.render(viewer.scene, viewer.camera); }
      if (sourceCanvas) {
        drawContain(ctx, sourceCanvas, sourceCanvas.width || sourceCanvas.clientWidth || 1280, sourceCanvas.height || sourceCanvas.clientHeight || 720, target.width, target.height);
      } else {
        ctx.fillStyle = "#17191c";
        ctx.font = "600 42px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(file?.name || "Moaclab CAD Preview", 64, 360);
      }
      if (shifted) viewer.resize();
    }

    const blob = await blobFromCanvas(target, "image/png");
    const safeName = (file?.name || "moaclab-cad").replace(/\.[^.]+$/, "").replace(/[^\w\u4e00-\u9fa5.-]+/g, "-").slice(0, 90) || "moaclab-cad";
    return new File([blob], `${safeName}-preview.png`, { type: "image/png" });
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function composerModel(composer) {
    return composer?.model || composer?.composer || null;
  }

  function setComposerReplyOnModel(composer, text) {
    const model = composerModel(composer);
    if (!model) return false;
    if (typeof model.set === "function") {
      model.set("reply", text);
      return true;
    }
    if ("reply" in model) {
      model.reply = text;
      return true;
    }
    return false;
  }

  async function setComposerReplyInEditor(text) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const input = document.querySelector(".d-editor-input, textarea.d-editor-input, textarea[name='reply']");
      if (input) {
        input.value = text;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.focus?.();
        return true;
      }
      await sleep(80);
    }
    return false;
  }

  async function insertComposerBody(composer, text) {
    const normalized = `${text}\n\n`;
    setComposerReplyOnModel(composer, normalized);
    if (await setComposerReplyInEditor(normalized)) return true;
    await sleep(120);
    return setComposerReplyOnModel(composer, normalized);
  }

  async function openComposerWithShortcode(body, file) {
    const composer = api.container.lookup("service:composer");
    if (!composer?.open) throw new Error("composer service unavailable");
    const name = file?.name || "Moaclab CAD Preview";
    const title = name.replace(/\.[^.]+$/, "").slice(0, 255);
    await composer.open({
      action: "createTopic",
      draftKey: "new_topic",
      title,
      reply: `${body}\n\n`,
      composerBody: `${body}\n\n`,
    });
    await insertComposerBody(composer, body);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard?.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  function setShareButtonState(label, disabled = false) {
    if (!state.shareButton) return;
    state.shareButton.textContent = label;
    state.shareButton.disabled = disabled;
  }

  async function composeCurrentFile() {
    if (!state.currentFile || state.uploading) return;
    state.closeShareMenu?.();
    if (!api.getCurrentUser()) {
      api.container.lookup("route:application").send("showLogin");
      return;
    }
    state.uploading = true;
    setShareButtonState(t("posting", "Uploading…"), true);
    try {
      // Share, not download: the source file never leaves the browser.
      // A 3D model is posted as its display mesh (GLB, triangles only); a 2D
      // drawing as a high-resolution picture.
      const page = document.getElementById(`${NS}-page`);
      // Toolpaths and point clouds have no triangles to export: share a picture.
      const drawing2d = Boolean(page?.querySelector(".mlcv-dxf-layer svg")) || Boolean(state.instance.group?.userData?.mlcvLinesOnly);
      let body = "";
      if (!drawing2d) {
        const baseName = state.currentFile.name.replace(/\.[^.]+$/, "") || "moaclab-cad";
        state.instance.scene?.updateMatrixWorld?.(true);
        const glb = meshesToGlb(state.instance.meshes, { name: baseName });
        const meshFile = new File([glb], `${baseName}.glb`, { type: "model/gltf-binary" });
        const meshUpload = await uploadCurrentFile(meshFile);
        body = shortcodeForUpload(meshUpload, meshFile);
        const keep = retentionMarkdownForUpload(meshUpload, meshFile);
        if (keep) body = `${body}\n\n${keep}`;
      }
      try {
        setShareButtonState(t("capturingPreview", "Capturing…"), true);
        const previewFile = await captureCurrentPreview(state.currentFile, drawing2d ? { width: 2560, height: 1440 } : undefined);
        const previewUpload = await uploadCurrentFile(previewFile);
        const previewMarkdown = imageMarkdownForUpload(previewUpload, state.currentFile);
        if (previewMarkdown) body = body ? `${previewMarkdown}\n\n${body}` : previewMarkdown;
      } catch (previewError) {
        if (drawing2d) throw previewError; // the picture is all a 2D share has
        console.warn("Moaclab CAD Viewer preview capture failed; continuing with the 3D view only", previewError);
      }
      if (state.keepSourceInput?.checked && !state.keepSourceInput.closest("label")?.hidden) {
        setShareButtonState(t("uploadingSource", "Saving source…"), true);
        const source = await uploadPrivateSource(state.currentFile);
        body = `${body}\n\n${privateSourceMarkdown(source)}`;
      }
      await openComposerWithShortcode(body, state.currentFile);
      setShareButtonState(t("shareUpload", "Upload & share"), false);
    } catch (error) {
      console.error("Moaclab CAD Viewer composer upload failed", error);
      setShareButtonState(t("uploadFailed", "Upload failed"), false);
      window.alert?.(uploadErrorHint(error, t));
    } finally {
      state.uploading = false;
    }
  }

  function installComposerBridge(page) {
    const headerFile = page?.querySelector(".mlcv-file");
    if (!headerFile || state.shareButton) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mlcv-post";
    button.textContent = t("shareUpload", "Upload & share");
    button.title = t("shareHint", "Shares a view-only 3D mesh (2D drawings: a picture). The source file stays on your computer.");
    button.addEventListener("click", composeCurrentFile);
    // 发帖分享 and, when private sources are on, a ▾ that opens its options.
    const group = document.createElement("span");
    group.className = "mlcv-share";
    group.hidden = true;
    group.appendChild(button);
    headerFile.appendChild(group);
    state.shareButton = button;

    let keepLabel = null;
    let more = null;
    let menu = null;
    if (themeSettings.private_source_upload ?? false) {
      keepLabel = document.createElement("label");
      keepLabel.className = "mlcv-keep-source";
      keepLabel.hidden = true;
      keepLabel.title = t("privateSourceHint", "The original file is stored on the server. Only administrators can download it; everyone else sees the shared mesh.");
      const input = document.createElement("input");
      input.type = "checkbox";
      const text = document.createElement("span");
      text.textContent = t("privateSource", "Also keep the source privately");
      keepLabel.append(input, text);
      state.keepSourceInput = input;

      more = document.createElement("button");
      more.type = "button";
      more.className = "mlcv-share-more";
      more.hidden = true;
      more.title = t("shareOptions", "Share options");
      more.setAttribute("aria-label", more.title);
      more.setAttribute("aria-expanded", "false");
      more.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
      menu = document.createElement("div");
      menu.className = "mlcv-share-menu";
      menu.hidden = true;
      const hint = document.createElement("p");
      hint.textContent = keepLabel.title;
      menu.append(keepLabel, hint);
      const setMenu = (open) => {
        menu.hidden = !open;
        more.setAttribute("aria-expanded", String(open));
      };
      more.addEventListener("click", () => setMenu(menu.hidden));
      input.addEventListener("change", () => group.classList.toggle("is-keeping", input.checked));
      state.shareAbort?.abort();
      state.shareAbort = new AbortController();
      document.addEventListener("click", (event) => {
        if (!menu.hidden && !group.contains(event.target)) setMenu(false);
      }, { signal: state.shareAbort.signal });
      state.closeShareMenu = () => setMenu(false);
      group.append(more, menu);
    }

    state.bridge = {
      setFile(file, remote) {
        state.currentFile = remote ? null : file;
        state.currentFileKey = remote ? "" : `${file.name}:${file.size}:${file.lastModified}`;
        group.hidden = remote;
        if (keepLabel) {
          keepLabel.hidden = remote || !/^(step|stp|igs|iges|dxf|dwg)$/.test(fileExt(file?.name || ""));
          state.keepSourceInput.checked = false;
          group.classList.remove("is-keeping");
          more.hidden = keepLabel.hidden;
          state.closeShareMenu();
        }
        setShareButtonState(t("shareUpload", "Upload & share"), false);
      },
      clearFile() {
        state.currentFile = null;
        state.currentFileKey = "";
        group.hidden = true;
        if (keepLabel) {
          keepLabel.hidden = true;
          more.hidden = true;
          state.closeShareMenu();
        }
      },
    };
  }

  // The pop-up's close button, last in the viewer's header row.
  function installModalClose(page) {
    if (!isModal() || page.querySelector(".mlcv-modal-close")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mlcv-modal-close";
    button.setAttribute("aria-label", t("close", "Close"));
    button.title = t("close", "Close");
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    button.addEventListener("click", closeModal);
    page.querySelector(".mlcv-file")?.append(button);
  }

  function syncSidebar(active = isRoute()) {
    if (!(themeSettings.show_sidebar_link ?? false)) return;
    const viewer = document.querySelector(`.sidebar-section-link[data-link-name="${NS}"]`);
    if (viewer) {
      viewer.classList.toggle(`${NS}-selected`, active);
      if (active) viewer.setAttribute("aria-current", "page"); else viewer.removeAttribute("aria-current");
    }
  }

  function loadBundle() {
    if (window.MoaclabCadViewer) return Promise.resolve(window.MoaclabCadViewer);
    if (state.opening) return state.opening;

    const url = `${ASSET_BASE}/viewer-bundle-v055.js`;

    state.opening = new Promise((resolve, reject) => {
      const selector = `script[data-moaclab-cad-bundle="${url}"]`;
      document.querySelector(selector)?.remove();

      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.dataset.moaclabCadBundle = url;
      script.onload = () => {
        if (window.MoaclabCadViewer) resolve(window.MoaclabCadViewer);
        else reject(new Error("Viewer bundle loaded without its public API"));
      };
      script.onerror = () => reject(new Error(`Viewer bundle failed to load: ${url}`));
      document.head.appendChild(script);
    }).catch((error) => {
      state.opening = null;
      throw error;
    });

    return state.opening;
  }

  function fitPageToViewport(page = document.getElementById(`${NS}-page`)) {
    if (!page || !isRoute()) return;
    const outlet = document.getElementById("main-outlet");
    const outletRect = outlet?.getBoundingClientRect();
    const headerRect = document.querySelector(".d-header-wrap, .d-header")?.getBoundingClientRect();
    const embedded = isEmbed();
    const left = embedded ? 0 : Math.max(0, outletRect?.left || 0);
    const top = embedded ? 0 : Math.max(0, outletRect?.top || 0, headerRect?.bottom || 0);
    page.style.setProperty("--mlcv-page-left", `${left}px`);
    page.style.setProperty("--mlcv-page-top", `${top}px`);
    page.style.setProperty("--mlcv-page-width", `${Math.max(1, window.innerWidth - left)}px`);
    page.style.setProperty("--mlcv-page-height", `${Math.max(1, window.innerHeight - top)}px`);
  }

  function scheduleFit() {
    cancelAnimationFrame(state.fitFrame);
    state.fitFrame = requestAnimationFrame(() => fitPageToViewport());
  }

  async function open() {
    if (state.mounting) return state.mounting;
    if (state.failed) return false;
    state.mounting = (async () => {
    let page = document.getElementById(`${NS}-page`);
    if (page && state.instance) { await loadInitialFile(); return true; }
    if (state.instance) { state.instance.dispose(); state.instance = null; }
    const outlet = document.getElementById("main-outlet");
    if (!outlet || !document.body) return false;
    if (!page) {
      page = document.createElement("main");
      page.id = `${NS}-page`;
      page.className = `${NS}-page`;
      page.setAttribute("aria-label", t("open", "3D Viewer"));
      page.innerHTML = `<div id="${NS}-mount" class="${NS}-mount" role="application"><div class="${NS}-boot" role="status"><span aria-hidden="true"></span>${t("loading", "Loading viewer…")}</div></div>`;
      document.body.appendChild(page);
    }
    routeClasses();
    fitPageToViewport(page);
    try {
      const viewerApi = await loadBundle();
      if (!isRoute() || !page.isConnected) return false;
      if (state.instance) return true;
      page.querySelector(`.${NS}-boot`)?.remove();
      state.instance = viewerApi.mount(page.querySelector(`#${NS}-mount`), {
        occtScriptUrl: `${ASSET_BASE}/occt-import-js-v055.js`,
        occtWasmUrl: `${ASSET_BASE}/occt-import-js-v055.wasm`,
        dracoScriptUrl: `${ASSET_BASE}/draco-wasm-wrapper-v055.js`,
        dracoWasmUrl: `${ASSET_BASE}/draco-decoder-v055.wasm`,
        labels: labels(),
      });
      configureCadPreviewLighting(state.instance);
      installDxfPolylines(state.instance);
      installComposerBridge(page);
      installCadWorkbench(state.instance, {
        t,
        formatAssets: formatAssets(themeSettings, {
          dracoScriptUrl: `${ASSET_BASE}/draco-wasm-wrapper-v055.js`,
          dracoWasmUrl: `${ASSET_BASE}/draco-decoder-v055.wasm`,
        }),
        embedded: isEmbed(),
        context: drawingContext,
        isRemote: () => state.loadingRouteFile,
        onFile: (file, remote) => state.bridge?.setFile(file, remote),
        onFileError: () => state.bridge?.clearFile(),
      });
      // after the workbench, so the close button ends the header row (right of fullscreen)
      installModalClose(page);
      installCadFileSnapshot(state.instance, () => state.loadingRouteFile, t, () => state.bridge?.clearFile());
      await loadInitialFile();
      return true;
    } catch (error) {
      state.failed = true;
      console.error("Moaclab CAD Viewer failed to load", error);
      page.querySelector(`#${NS}-mount`).textContent = t("error", "This model could not be opened");
      return false;
    }
    })();
    try { return await state.mounting; }
    finally { state.mounting = null; }
  }

  function close() {
    cancelAnimationFrame(state.frame);
    cancelAnimationFrame(state.fitFrame);
    state.instance?.dispose?.(); state.instance = null;
    state.opening = null;
    state.failed = false;
    document.getElementById(`${NS}-page`)?.remove();
    state.shareButton = null;
    state.shareAbort?.abort();
    state.shareAbort = null;
    state.closeShareMenu = null;
    state.currentFile = null;
    state.currentFileKey = "";
    state.routeFileKey = "";
    state.loadingRouteFile = false;
    state.bridge = null;
    document.body.classList.remove(`${NS}-route`);
    document.body.classList.remove(`${NS}-embed`);
    document.body.classList.remove(MODAL_CLASS);
    setOpenedFromList(false);
  }

  function reconcile() {
    cancelAnimationFrame(state.frame);
    state.frame = requestAnimationFrame(() => { if (isRoute()) { syncSidebar(true); fitPageToViewport(); open(); } });
  }

  function syncRoute() {
    if (isKbRenderRoute()) {
      syncSidebar(true); close(); resources?.unmount(); kbRender.mount();
      return;
    }
    kbRender.unmount();
    if (isRoute()) {
      routeClasses();
      // the pop-up keeps the resources page underneath it
      if (isModal()) resources?.mount(); else resources?.unmount();
      syncSidebar(true); reconcile();
    } else {
      syncSidebar(false); close();
      if (isLibrary()) { enhanceLibrary(); resources?.mount(); } else { resources?.unmount(); }
    }
  }

  const kbRender = installKbRender({ themeSettings, assetBase: ASSET_BASE, t });
  window.addEventListener("popstate", syncRoute);
  window.addEventListener("resize", scheduleFit, { passive: true });
  state.observer = new MutationObserver(() => {
    cancelAnimationFrame(state.frame);
    state.frame = requestAnimationFrame(syncRoute);
  });
  if (document.body) state.observer.observe(document.body, { childList: true, subtree: true });
  api.onPageChange(() => {
    cancelAnimationFrame(state.frame);
    state.frame = requestAnimationFrame(syncRoute);
  });
  syncRoute();
});
