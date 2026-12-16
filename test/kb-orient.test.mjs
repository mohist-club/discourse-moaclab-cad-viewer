import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { backSign, collectTriangles, faceRelief, openingScorer, surfaceMaps, topOpening, uprightFrame } from "../src/kb-render/orient.js";

// 简化的键盘：整块底壳、边框上壳、带 61 个轴孔的定位板，长 300、深 110、高 30
function keyboard() {
  const parts = [];
  const add = (g) => parts.push({ geometry: g, matrixWorld: new THREE.Matrix4() });
  const ext = (shape, depth, y0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, y0 + depth, 0); return g; };
  const rect = (w, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); s.closePath(); return s; };
  const plate = rect(288, 98);
  for (let r = 0; r < 5; r++) { for (let c = 0; c < 12; c++) { const h = new THREE.Path(); const x = -130 + c * 19.05 + r * 4, z = -38 + r * 19.05; h.moveTo(x - 7, z - 7); h.lineTo(x - 7, z + 7); h.lineTo(x + 7, z + 7); h.lineTo(x + 7, z - 7); h.closePath(); plate.holes.push(h); } }
  const frame = rect(300, 110); frame.holes.push(rect(289, 99));
  add(ext(rect(300, 110), 4, 0));
  add(ext(frame, 12, 18));
  add(ext(plate, 1.5, 22));
  return parts;
}

function rotated(parts, q) {
  const M = new THREE.Matrix4().makeRotationFromQuaternion(q);
  return parts.map((p) => ({ geometry: p.geometry, matrixWorld: M }));
}

const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180));

for (const [name, q] of Object.entries({ upright: E(0, 0, 0), standing: E(-90, 0, 0), sideways: E(0, 0, 90), upsideDown: E(180, 0, 0), yawed: E(0, 90, 0), random1: E(37, -61, 113), random2: E(-128, 22, -47) })) {
  test(`uprightFrame puts the thickness on Y and the long side on X (${name})`, () => {
    const kb = keyboard();
    const f = uprightFrame(rotated(kb, q));
    const total = f.q.clone().multiply(q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(total);
    const long = new THREE.Vector3(1, 0, 0).applyQuaternion(total);
    assert.ok(Math.abs(up.y) > 0.999, `up axis ${up.toArray()}`);
    assert.ok(Math.abs(long.x) > 0.999, `long axis ${long.toArray()}`);
  });
}

test("faceRelief: the framed, recessed top deviates more than the closed bottom", () => {
  const r = faceRelief(surfaceMaps(collectTriangles(keyboard())));
  assert.ok(r.top > r.bottom * 1.5 + 0.3, JSON.stringify(r));
  const flipped = faceRelief(surfaceMaps(collectTriangles(rotated(keyboard(), E(180, 0, 0)))));
  assert.ok(flipped.bottom > flipped.top * 1.5 + 0.3, JSON.stringify(flipped));
});

test("topOpening finds the key area inside the frame", () => {
  const o = topOpening(surfaceMaps(collectTriangles(keyboard())));
  assert.ok(o, "no opening");
  assert.ok(Math.abs(o.w - 289) < 6 && Math.abs(o.d - 99) < 6, JSON.stringify(o));
  assert.ok(Math.abs(o.cx) < 2 && Math.abs(o.cz) < 2);
  assert.ok(Math.abs(o.rim - 30) < 0.5, `rim ${o.rim}`);
});

test("backSign: the thicker edge of a wedge case is the back", () => {
  const wedge = keyboard().map((p) => ({ geometry: p.geometry.clone(), matrixWorld: p.matrixWorld }));
  // 把底壳改成楔形：后侧（-Z）厚、前侧薄
  const pos = wedge[0].geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { if (pos.getY(i) < 1 && pos.getZ(i) < 0) { pos.setY(i, -10); } }
  assert.equal(backSign(surfaceMaps(collectTriangles(wedge))), 1);
  assert.equal(backSign(surfaceMaps(collectTriangles(rotated(wedge, E(0, 180, 0))))), -1);
});

test("openingScorer: keys on the opening score higher than keys shifted onto the frame", () => {
  const map = surfaceMaps(collectTriangles(keyboard()));
  const o = topOpening(map);
  const sc = openingScorer(map, o.low);
  const grid = (dx) => { const r = []; for (let z = 0; z < 5; z++) { for (let x = 0; x < 15; x++) { r.push([o.cx - o.w / 2 + x * 19.05 + dx, o.cz - o.d / 2 + z * 19.05, o.cx - o.w / 2 + (x + 1) * 19.05 + dx, o.cz - o.d / 2 + (z + 1) * 19.05]); } } return r; };
  assert.ok(sc.score(grid(0)) > sc.score(grid(19.05)) + 0.05);
  assert.ok(sc.frac(grid(0)[20]) > 0.9);
});
