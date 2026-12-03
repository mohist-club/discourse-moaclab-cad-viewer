// Source of assets/cad-formats.js (built by scripts/build-formats.mjs).
//
// Parses the model formats that the plugin's viewer runtime (v055) does not
// read itself and returns three.js objects the runtime's setModel() accepts.
// Loaded on demand by the component, only when one of these formats is
// opened, so it does not add to the size of ordinary pages.
import {
  AnimationMixer,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LoadingManager,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  REVISION,
  Vector3,
} from "three";
import { ThreeMFLoader } from "three/examples/jsm/loaders/3MFLoader.js";
import { Rhino3dmLoader } from "three/examples/jsm/loaders/3DMLoader.js";
import { ColladaLoader } from "three/examples/jsm/loaders/ColladaLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GCodeLoader } from "three/examples/jsm/loaders/GCodeLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { TDSLoader } from "three/examples/jsm/loaders/TDSLoader.js";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";
import { VOXLoader } from "three/examples/jsm/loaders/VOXLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export const FORMATS = ["fbx", "ply", "3mf", "usdz", "usda", "usdc", "usd", "dae", "3ds", "3dm", "ifc", "vox", "gcode", "gco", "g", "nc", "tap"];

// Formats whose files are Z-up (CAD / printing conventions); turned to the
// runtime's Y-up so "top" and "front" views mean what users expect.
const Z_UP = new Set(["3mf", "3dm"]);

// A single file cannot carry the textures some formats reference by name
// (3DS, DAE, FBX, glTF with external images). Never request those from the
// site; give them a white pixel so the base colour shows instead of black.
const WHITE_PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/58BAwAI/AL+hc2rNAAAAABJRU5ErkJggg==";
function localOnlyManager() {
  const manager = new LoadingManager();
  manager.setURLModifier((url) => (/^(data|blob):/.test(url) ? url : WHITE_PIXEL));
  manager.settled = new Promise((resolve) => {
    manager.onLoad = resolve;
    manager.onError = () => {};
    // Nothing requested at all: onLoad never fires.
    setTimeout(resolve, 3000);
  });
  return manager;
}

const TEXTURE_SLOTS = ["map", "normalMap", "bumpMap", "specularMap", "alphaMap", "aoMap", "emissiveMap", "roughnessMap", "metalnessMap", "displacementMap", "lightMap"];

// Drops the stand-in textures from localOnlyManager(): a white normal or bump
// map would light the model wrongly (it renders black).
function dropMissingTextures(object) {
  object.traverse((child) => {
    for (const material of [].concat(child.material || [])) {
      let changed = false;
      for (const slot of TEXTURE_SLOTS) {
        const image = material?.[slot]?.image;
        if (image && (image.src === WHITE_PIXEL || image.currentSrc === WHITE_PIXEL)) {
          material[slot].dispose();
          material[slot] = null;
          changed = true;
        }
      }
      if (changed) { material.needsUpdate = true; }
    }
  });
}

const neutralMaterial = () => new MeshStandardMaterial({ color: 0xc7ccd1, roughness: 0.45, metalness: 0.08, side: DoubleSide });

function zUpToYUp(object) {
  const group = new Group();
  group.name = object.name;
  object.rotation.x -= Math.PI / 2;
  group.add(object);
  return group;
}

function plyObject(geometry, name) {
  const hasFaces = !!geometry.index;
  const colors = !!geometry.getAttribute("color");
  if (!hasFaces) {
    const extent = new Box3().setFromBufferAttribute(geometry.getAttribute("position")).getSize(new Vector3()).length();
    const points = new Points(geometry, new PointsMaterial({ size: Math.max(extent / 600, 1e-4), vertexColors: colors, color: colors ? 0xffffff : 0x6f7a83 }));
    points.name = name;
    return { object: points, linesOnly: true };
  }
  if (!geometry.getAttribute("normal")) { geometry.computeVertexNormals(); }
  const material = neutralMaterial();
  if (colors) { material.vertexColors = true; material.color.set(0xffffff); }
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return { object: mesh };
}

function gcodeObject(text, name) {
  const object = new GCodeLoader().parse(text);
  object.name = name;
  // The loader colours travel moves red and extrusion green. Drop travel
  // moves (they run to the machine origin and would skew the framing) and show
  // extrusion only, like a slicer preview.
  const travel = [];
  object.traverse((child) => {
    if (child.isLineSegments && child.material?.color) {
      if (child.material.color.r > child.material.color.g) { travel.push(child); }
      else { child.material.color.set(0x3b82f6); }
    }
  });
  for (const child of travel) { child.removeFromParent(); child.geometry.dispose(); child.material.dispose(); }
  return { object, linesOnly: true };
}

async function glbObject(buffer, ext, assets) {
  const manager = new LoadingManager();
  manager.setURLModifier((url) => {
    if (url.endsWith("draco_wasm_wrapper.js")) { return assets.dracoScriptUrl; }
    if (url.endsWith("draco_decoder.wasm")) { return assets.dracoWasmUrl; }
    return /^(data|blob):/.test(url) ? url : WHITE_PIXEL;
  });
  const draco = new DRACOLoader(manager).setDecoderPath("/");
  const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf = await loader.parseAsync(ext === "gltf" ? new TextDecoder().decode(buffer) : buffer, "");
    return { object: gltf.scene, animations: gltf.animations || [] };
  } finally {
    draco.dispose();
  }
}

async function rhinoObject(buffer, assets) {
  if (!assets.rhinoScriptUrl || !assets.rhinoWasmUrl) { throw new Error("3DM decoder assets are unavailable"); }
  const manager = new LoadingManager();
  manager.setURLModifier((url) => {
    if (url.endsWith("rhino3dm.js")) { return assets.rhinoScriptUrl; }
    if (url.endsWith("rhino3dm.wasm")) { return assets.rhinoWasmUrl; }
    return url;
  });
  const loader = new Rhino3dmLoader(manager).setLibraryPath("/").setWorkerLimit(1);
  try {
    // The decoder worker never answers if rhino3dm fails to start; give up
    // instead of showing "loading" forever.
    const object = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("3DM decoder did not respond")), 90000);
      loader.parse(buffer, (value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
    });
    // Rhino layers can be hidden in the file; points, curves and text are
    // shown but are not parts.
    object.traverse((child) => {
      if (child.isMesh && child.material && !child.material.side) { child.material.side = DoubleSide; }
    });
    const units = object.userData?.settings?.modelUnitSystem?.value ?? object.userData?.settings?.modelUnitSystem;
    return { object, unit: { 2: "mm", 3: "cm", 4: "m", 8: "in" }[units] || "unknown" };
  } finally {
    loader.dispose();
  }
}

async function ifcObject(buffer, name, assets) {
  if (!window.MoaclabCadIfc) {
    if (!assets.loadScript || !assets.ifcScriptUrl) { throw new Error("IFC decoder assets are unavailable"); }
    await assets.loadScript(assets.ifcScriptUrl);
  }
  return window.MoaclabCadIfc.parse(buffer, name, { wasmUrl: assets.ifcWasmUrl });
}

/**
 * Parses a file the runtime cannot read.
 * @returns {Promise<{object, animations?, linesOnly?, unit?}>}
 */
export async function parse(ext, buffer, name, assets = {}) {
  ext = ext.toLowerCase();
  let result;
  const manager = localOnlyManager();
  let external = false;
  if (ext === "fbx") {
    const object = new FBXLoader(manager).parse(buffer, "");
    result = { object, animations: object.animations || [] };
    external = true;
  } else if (ext === "ply") {
    result = plyObject(new PLYLoader().parse(buffer), name);
  } else if (ext === "3mf") {
    result = { object: new ThreeMFLoader(manager).parse(buffer), unit: "mm" };
  } else if (["usdz", "usda", "usdc", "usd"].includes(ext)) {
    const object = await new Promise((resolve, reject) => {
      const group = new USDLoader(manager).parse(buffer, "", resolve, reject);
      // Without textures the callback may never be needed; resolve on a timer too.
      setTimeout(() => resolve(group), 4000);
    });
    result = { object, unit: "m" };
  } else if (ext === "dae") {
    const collada = new ColladaLoader(manager).parse(new TextDecoder().decode(buffer), "");
    if (!collada) { throw new Error("invalid COLLADA file"); }
    external = true;
    result = { object: collada.scene, animations: collada.scene.animations || collada.animations || [] };
  } else if (ext === "3ds") {
    result = { object: new TDSLoader(manager).parse(buffer, "") };
    external = true;
  } else if (ext === "vox") {
    const vox = new VOXLoader().parse(buffer);
    if (!vox?.scene) { throw new Error("invalid VOX file"); }
    result = { object: vox.scene };
  } else if (["gcode", "gco", "g", "nc", "tap"].includes(ext)) {
    result = { ...gcodeObject(new TextDecoder().decode(buffer), name), unit: "mm" };
  } else if (ext === "3dm") {
    result = await rhinoObject(buffer, assets);
  } else if (ext === "ifc") {
    result = { ...(await ifcObject(buffer, name, assets)), unit: "m" };
  } else if (ext === "glb" || ext === "gltf") {
    result = await glbObject(buffer, ext, assets);
  } else {
    throw new Error("unsupported");
  }
  if (!result?.object) { throw new Error("empty file"); }
  if (external) { await manager.settled; dropMissingTextures(result.object); }
  if (Z_UP.has(ext)) { result.object = zUpToYUp(result.object); }
  result.object.name ||= name;
  // Give unnamed parts a readable name for the structure tree.
  let index = 0;
  result.object.traverse((child) => {
    // Skinned meshes move away from their bind-pose bounds while animating.
    if (child.isSkinnedMesh) { child.frustumCulled = false; }
    if (child.isMesh) {
      index += 1;
      if (!child.name) { child.name = `${name} · ${index}`; }
      for (const material of [].concat(child.material || [])) {
        if (material && !material.isMeshStandardMaterial && !material.isMeshPhysicalMaterial && material.color === undefined) {
          child.material = neutralMaterial();
        }
      }
    }
  });
  return result;
}

// Shared with assets/cad-formats-ifc.js so IFC meshes use the same three.js copy.
export const three = { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, mergeGeometries };

export { AnimationMixer, REVISION };
