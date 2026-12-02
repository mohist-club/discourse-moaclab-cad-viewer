import assert from "node:assert/strict";
import test from "node:test";
import { ACCEPT, ALL_EXTENSIONS, EXTRA_EXTENSIONS, VIEWABLE_RE, fileExtension, gltfHasAnimations, sourceUnitFor } from "../javascripts/discourse/lib/cad-formats.js";
import { VIEWABLE } from "../javascripts/discourse/lib/cad-resources-data.js";

test("resource page and viewer accept the same extensions", () => {
  assert.equal(VIEWABLE.source, VIEWABLE_RE.source);
  for (const ext of ALL_EXTENSIONS) { assert.ok(ACCEPT.split(",").includes(`.${ext}`), ext); }
});

test("new formats are routed to the format loaders, runtime ones are not", () => {
  for (const ext of ["fbx", "ply", "3mf", "usdz", "dae", "3ds", "3dm", "ifc", "vox", "gcode"]) { assert.ok(EXTRA_EXTENSIONS.includes(ext), ext); }
  for (const ext of ["step", "dwg", "glb", "stl"]) { assert.ok(!EXTRA_EXTENSIONS.includes(ext), ext); }
  assert.ok(!VIEWABLE_RE.test("vrm"));
  assert.ok(!VIEWABLE_RE.test("dds"));
});

test("file extensions and source units", () => {
  assert.equal(fileExtension("Part.Final.3MF"), "3mf");
  assert.equal(fileExtension("/uploads/a/b.gcode?x=1"), "gcode");
  assert.equal(fileExtension("noext"), "");
  assert.equal(sourceUnitFor("3mf"), "mm");
  assert.equal(sourceUnitFor("ifc"), "m");
  assert.equal(sourceUnitFor("fbx"), "unknown");
});

function glb(json) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(text.length / 4) * 4;
  const buffer = new ArrayBuffer(20 + padded);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, padded, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buffer, 20).set(text);
  new Uint8Array(buffer, 20 + text.length).fill(0x20);
  return buffer;
}

test("detects animation clips in GLB and glTF", () => {
  assert.equal(gltfHasAnimations(glb({ asset: { version: "2.0" }, animations: [{ channels: [] }] }), "glb"), true);
  assert.equal(gltfHasAnimations(glb({ asset: { version: "2.0" } }), "glb"), false);
  assert.equal(gltfHasAnimations(new TextEncoder().encode('{"animations":[{}]}').buffer, "gltf"), true);
  assert.equal(gltfHasAnimations(new ArrayBuffer(8), "glb"), false);
});
