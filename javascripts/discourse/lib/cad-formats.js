// Formats the plugin's viewer runtime does not read itself. The parsers live
// in assets/cad-formats.js (built from src/cad-formats/), a theme asset that
// is loaded only when one of these files is opened.

export const RUNTIME_EXTENSIONS = ["step", "stp", "igs", "iges", "dxf", "dwg", "glb", "gltf", "stl", "obj"];
export const EXTRA_EXTENSIONS = ["fbx", "ply", "3mf", "usdz", "dae", "3ds", "3dm", "ifc", "vox", "gcode", "gco", "g", "nc", "tap"];
export const ALL_EXTENSIONS = [...RUNTIME_EXTENSIONS, ...EXTRA_EXTENSIONS];
export const ACCEPT = ALL_EXTENSIONS.map((ext) => `.${ext}`).join(",");
// Lowercase extension test used everywhere a file name or ?ext= is checked.
export const VIEWABLE_RE = new RegExp(`^(${ALL_EXTENSIONS.join("|")})$`);
export const FORMAT_SUMMARY = "STEP · IGES · DWG · DXF · GLB · FBX · OBJ · STL · 3MF · PLY · USDZ · DAE · 3DS · 3DM · IFC · VOX · G-code";

// Line-only results (toolpaths, point clouds) have no parts to measure or export.
const LINE_FORMATS = new Set(["gcode", "gco", "g", "nc", "tap"]);

export const fileExtension = (name = "") => (String(name).split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();

export function sourceUnitFor(ext) {
  if (["step", "stp", "igs", "iges", "3mf", "gcode", "gco", "g", "nc", "tap"].includes(ext)) { return "mm"; }
  if (["glb", "gltf", "usdz", "dae", "ifc"].includes(ext)) { return "m"; }
  return "unknown";
}

export const isLineFormat = (ext) => LINE_FORMATS.has(ext);

/** Reads the JSON chunk of a GLB / glTF to see whether it carries animations. */
export function gltfHasAnimations(buffer, ext) {
  try {
    let json;
    if (ext === "gltf") {
      json = new TextDecoder().decode(buffer);
    } else {
      const view = new DataView(buffer);
      if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) { return false; }
      const length = view.getUint32(12, true);
      json = new TextDecoder().decode(new Uint8Array(buffer, 20, Math.min(length, buffer.byteLength - 20)));
    }
    return (JSON.parse(json).animations || []).length > 0;
  } catch {
    return false;
  }
}

const pending = new Map();
export function loadScript(url) {
  if (!url) { return Promise.reject(new Error("format loader asset is unavailable")); }
  if (pending.has(url)) { return pending.get(url); }
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.dataset.moaclabCadFormats = "";
    script.onload = () => resolve();
    script.onerror = () => { pending.delete(url); script.remove(); reject(new Error(`format loader failed to load: ${url}`)); };
    document.head.append(script);
  });
  pending.set(url, promise);
  return promise;
}

export async function loadFormats(assets) {
  if (!window.MoaclabCadFormats) { await loadScript(assets.formatsScriptUrl); }
  if (!window.MoaclabCadFormats?.parse) { throw new Error("format loader loaded without its API"); }
  return window.MoaclabCadFormats;
}

/**
 * Theme asset URLs for the loaders. `theme_uploads_local` serves JavaScript
 * assets from the site's own origin (allowed by the CSP); binary assets come
 * from `theme_uploads`.
 */
export function formatAssets(themeSettings, runtime) {
  const local = themeSettings?.theme_uploads_local || {};
  const uploads = themeSettings?.theme_uploads || {};
  return {
    formatsScriptUrl: local.cad_formats || uploads.cad_formats,
    ifcScriptUrl: local.cad_formats_ifc || uploads.cad_formats_ifc,
    // rhino3dm.js runs inside a worker built from its text, so any URL works.
    rhinoScriptUrl: uploads.rhino3dm_js || local.rhino3dm_js,
    rhinoWasmUrl: uploads.rhino3dm_wasm,
    ifcWasmUrl: uploads.web_ifc_wasm,
    dracoScriptUrl: runtime.dracoScriptUrl,
    dracoWasmUrl: runtime.dracoWasmUrl,
    loadScript,
  };
}

/**
 * Animation playback bar for models with clips. Returns a disposer.
 */
export function installAnimationBar(viewer, formats, object, clips, t) {
  if (!clips?.length) { return () => {}; }
  const mixer = new formats.AnimationMixer(object);
  let clipIndex = 0;
  let action = mixer.clipAction(clips[0]);
  let playing = true;
  let speed = 1;
  let last = performance.now();
  let frame = 0;
  action.play();
  // Frame the first animated pose, not the bind pose.
  mixer.update(0);
  object.updateMatrixWorld(true);
  object.traverse((child) => { if (child.isSkinnedMesh) { child.skeleton?.update(); child.computeBoundingBox(); child.computeBoundingSphere(); } });
  viewer.fit?.();

  const bar = document.createElement("div");
  bar.className = "mlcv-wb-anim";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", t("animation", "Animation"));
  const play = document.createElement("button");
  play.type = "button";
  play.className = "mlcv-wb-anim__play";
  const icon = () => {
    play.innerHTML = playing
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg>';
    const label = playing ? t("pause", "Pause") : t("play", "Play");
    play.title = label; play.setAttribute("aria-label", label);
  };
  icon();
  const scrub = document.createElement("input");
  scrub.type = "range"; scrub.min = "0"; scrub.max = "1000"; scrub.value = "0";
  scrub.className = "mlcv-wb-anim__scrub";
  scrub.setAttribute("aria-label", t("animationProgress", "Animation progress"));
  const time = document.createElement("output");
  time.className = "mlcv-wb-anim__time";
  const select = document.createElement("select");
  select.className = "mlcv-wb-anim__clip";
  select.setAttribute("aria-label", t("animationClip", "Animation clip"));
  clips.forEach((clip, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = clip.name || `${t("animation", "Animation")} ${index + 1}`;
    select.append(option);
  });
  select.hidden = clips.length < 2;
  const rate = document.createElement("select");
  rate.className = "mlcv-wb-anim__speed";
  rate.setAttribute("aria-label", t("animationSpeed", "Speed"));
  for (const value of [0.25, 0.5, 1, 1.5, 2]) {
    const option = document.createElement("option");
    option.value = String(value); option.textContent = `${value}×`;
    if (value === 1) { option.selected = true; }
    rate.append(option);
  }
  bar.append(play, scrub, time, select, rate);
  viewer.stage.append(bar);
  viewer.root.classList.add("mlcv-has-animation");

  const format = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const sync = () => {
    const duration = action.getClip().duration || 1;
    const current = action.time % duration;
    if (document.activeElement !== scrub) { scrub.value = String(Math.round(current / duration * 1000)); }
    time.textContent = `${format(current)} / ${format(duration)}`;
  };
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) { mixer.update(delta * speed); }
    sync();
  };
  frame = requestAnimationFrame(tick);

  play.addEventListener("click", () => { playing = !playing; icon(); });
  scrub.addEventListener("input", () => {
    const duration = action.getClip().duration || 1;
    mixer.setTime(Number(scrub.value) / 1000 * duration);
    sync();
  });
  select.addEventListener("change", () => {
    action.stop();
    clipIndex = Number(select.value);
    action = mixer.clipAction(clips[clipIndex]);
    action.reset().play();
  });
  rate.addEventListener("change", () => { speed = Number(rate.value) || 1; });

  return () => {
    cancelAnimationFrame(frame);
    mixer.stopAllAction();
    mixer.uncacheRoot(object);
    bar.remove();
    viewer.root.classList.remove("mlcv-has-animation");
  };
}

/**
 * Loads a file through the format loaders and hands the result to the
 * runtime, the same way the runtime's own loadFile() does for GLB / STL.
 * Returns the parse result, or null on failure (status already shown).
 */
// rhino3dm (3DM) is built with Emscripten embind, which generates code with
// new Function(). A Content Security Policy without 'unsafe-eval' (Discourse's
// default) blocks that inside the decoder worker, so check up front.
export function evalAllowed() {
  try { return new Function("return true")() === true; } catch { return false; }
}

export async function loadWithFormats(viewer, file, ext, buffer, assets, t = (_key, fallback) => fallback) {
  if (ext === "3dm" && !evalAllowed()) {
    const label = viewer.root.querySelector("[data-canvas-file-name]");
    if (label) { label.textContent = file.name; }
    viewer.setStatus(`${viewer.text.error} · ${t("rhinoBlocked", "3DM files cannot be opened on this site: its security policy blocks the Rhino decoder. Export the model as STEP, OBJ or GLB.")}`, true);
    return null;
  }
  viewer.setStatus(viewer.text.loading, false, true);
  const label = viewer.root.querySelector("[data-canvas-file-name]");
  if (label) { label.textContent = file.name; }
  try {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const formats = await loadFormats(assets);
    const result = await formats.parse(ext, buffer, file.name, assets);
    if (viewer.disposed) { return null; }
    const object = result.object;
    object.updateMatrixWorld(true);
    let linesOnly = !!result.linesOnly;
    let meshes = 0;
    object.traverse((child) => { if (child.isMesh) { meshes += 1; } });
    if (!meshes) { linesOnly = true; }
    object.userData.mlcvLinesOnly = linesOnly;
    // Centre like the runtime does before setModel().
    const bounds = boundsOf(object);
    if (bounds) {
      object.position.x -= (bounds.min.x + bounds.max.x) / 2;
      object.position.y -= (bounds.min.y + bounds.max.y) / 2;
      object.position.z -= (bounds.min.z + bounds.max.z) / 2;
    }
    viewer.setModel(object);
    return result;
  } catch (error) {
    console.error("Moaclab Viewer file load failed", error);
    const detail = error instanceof Error && error.message ? ` · ${error.message}` : "";
    viewer.setStatus(`${viewer.text.error}${detail}`, true);
    return null;
  }
}

// Axis-aligned bounds of everything visible (meshes, lines, points) without
// depending on a particular three.js copy's Box3.
export function boundsOf(object) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const point = object.position.clone();
  object.updateMatrixWorld(true);
  object.traverse((child) => {
    const position = child.geometry?.getAttribute?.("position");
    if (!position || child.visible === false) { return; }
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld);
      if (point.x < min[0]) { min[0] = point.x; } if (point.x > max[0]) { max[0] = point.x; }
      if (point.y < min[1]) { min[1] = point.y; } if (point.y > max[1]) { max[1] = point.y; }
      if (point.z < min[2]) { min[2] = point.z; } if (point.z > max[2]) { max[2] = point.z; }
    }
  });
  if (!Number.isFinite(min[0])) { return null; }
  return { min: { x: min[0], y: min[1], z: min[2] }, max: { x: max[0], y: max[1], z: max[2] } };
}

// The resources page's online preview: a local file it can open (3DM cannot
// open under the site's CSP).
// The desktop client's own file panel (client 0.1.9+), which filters by
// format: macOS's panel for <input type="file"> ignores the accept list there.
export function nativeFilePicker() {
  const app = typeof window !== "undefined" ? window.moaclabDesktop : null;
  // 0.1.9 hands the file over garbled (a JSON number array written as text)
  if (app?.version === "0.1.9") return null;
  return typeof app?.pickFile === "function" ? app : null;
}

// Pick a file the viewer can open with the client's panel. Resolves to a
// File, or null when cancelled; rejects when the client refuses the file.
export function pickPreviewFile(t) {
  return nativeFilePicker().pickFile({
    title: t("chooseFromComputer", "Choose from computer"),
    label: t("supportedFormats", "Supported formats"),
    extensions: ALL_EXTENSIONS.filter((ext) => ext !== "3dm"),
  });
}

export function canPreview(file) {
  return Boolean(file) && VIEWABLE_RE.test(fileExtension(file.name)) && fileExtension(file.name) !== "3dm";
}

// True while a drag carries files (not text or a link from the page).
export function dragHasFiles(event) {
  return Array.from(event.dataTransfer?.types || []).includes("Files");
}
