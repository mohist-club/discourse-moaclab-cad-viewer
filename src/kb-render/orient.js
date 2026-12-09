// 图纸自动转正：只看几何，不看图纸用的是哪根轴朝上。
// 1) 按面积统计三角面法线（正反算同一方向），面积最大的方向就是键盘的厚度方向：
//    定位板、PCB、底壳、配重这些大平面都和它垂直；若这个方向并不是最薄的方向（曲面外壳等），改用主成分分析里最薄的轴；
// 2) 把整机投影到垂直于厚度的平面上，求最小外接矩形，长边转到左右（X），厚度方向转到上下（Y）；
// 3) 朝上还是朝下、前后方向由调用方用轴孔和配列再判断，这里先取离原来 +Y 最近的那一面朝上。
import * as THREE from "three";

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Vector3();

// meshes: [{ geometry, matrixWorld }]，返回采样后的三角面法线、面积和顶点
export function collectTriangles(meshes, maxTris = 400000) {
  let total = 0;
  for (const m of meshes) { const g = m.geometry; total += (g.index ? g.index.count : g.attributes.position.count) / 3; }
  const step = Math.max(1, Math.ceil(total / maxTris));
  const normals = [], areas = [], verts = [];
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, idx = g.index, M = m.matrixWorld, cnt = (idx ? idx.count : pos.count) / 3;
    for (let t = 0; t < cnt; t += step) {
      _a.fromBufferAttribute(pos, idx ? idx.getX(t * 3) : t * 3).applyMatrix4(M);
      _b.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 1) : t * 3 + 1).applyMatrix4(M);
      _c.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 2) : t * 3 + 2).applyMatrix4(M);
      _n.subVectors(_b, _a).cross(_e.subVectors(_c, _a));
      const L = _n.length();
      verts.push(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, _c.x, _c.y, _c.z);
      if (L < 1e-9) { continue; }
      normals.push(_n.x / L, _n.y / L, _n.z / L);
      areas.push((L / 2) * step);
    }
  }
  return { normals, areas, verts };
}

// 面积最大的法线方向（正反合并）
export function dominantAxis({ normals, areas }) {
  const bins = new Map();
  let total = 0;
  for (let i = 0, j = 0; j < areas.length; i += 3, j++) {
    let x = normals[i], y = normals[i + 1], z = normals[i + 2];
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    const s = (ax >= ay && ax >= az ? x : ay >= az ? y : z) < 0 ? -1 : 1;
    x *= s; y *= s; z *= s;
    const k = Math.round(x * 30) + "," + Math.round(y * 30) + "," + Math.round(z * 30);
    bins.set(k, (bins.get(k) || 0) + areas[j]);
    total += areas[j];
  }
  let bestK = null, bestA = -1;
  for (const [k, a] of bins) { if (a > bestA) { bestA = a; bestK = k; } }
  if (!bestK) { return null; }
  const u0 = new THREE.Vector3(...bestK.split(",").map(Number)).normalize();
  // 用落在 3° 以内的面把方向求准
  const u = new THREE.Vector3();
  let share = 0;
  for (let i = 0, j = 0; j < areas.length; i += 3, j++) {
    const d = normals[i] * u0.x + normals[i + 1] * u0.y + normals[i + 2] * u0.z;
    if (Math.abs(d) < 0.9986) { continue; }
    const s = d < 0 ? -areas[j] : areas[j];
    u.x += normals[i] * s; u.y += normals[i + 1] * s; u.z += normals[i + 2] * s;
    share += areas[j];
  }
  if (u.lengthSq() < 1e-12) { u.copy(u0); }
  return { axis: u.normalize(), share: total ? share / total : 0 };
}

// 顶点主成分里方差最小的轴
export function thinnestPrincipalAxis(verts) {
  const n = verts.length / 3;
  if (!n) { return new THREE.Vector3(0, 1, 0); }
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < verts.length; i += 3) { mx += verts[i]; my += verts[i + 1]; mz += verts[i + 2]; }
  mx /= n; my /= n; mz /= n;
  const C = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < verts.length; i += 3) {
    const x = verts[i] - mx, y = verts[i + 1] - my, z = verts[i + 2] - mz;
    C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z;
  }
  // Jacobi 求对称 3×3 的特征向量
  const A = [[C[0], C[1], C[2]], [C[1], C[3], C[4]], [C[2], C[4], C[5]]];
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(A[p][q]) < 1e-12) { continue; }
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = A[k][p], akq = A[k][q];
        A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = A[p][k], aqk = A[q][k];
        A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = V[k][p], vkq = V[k][q];
        V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq;
      }
    }
  }
  let m = 0;
  for (let k = 1; k < 3; k++) { if (A[k][k] < A[m][m]) { m = k; } }
  return new THREE.Vector3(V[0][m], V[1][m], V[2][m]).normalize();
}

function basisFor(u) {
  const ref = Math.abs(u.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const e1 = ref.sub(u.clone().multiplyScalar(ref.dot(u))).normalize();
  const e2 = new THREE.Vector3().crossVectors(u, e1);
  return [e1, e2];
}

function hull2d(pts) {
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) { lo.pop(); } lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) { up.pop(); } up.push(p); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

// 垂直于 u 的平面上，最小外接矩形的长边方向和长宽
export function footprint(verts, u) {
  const [e1, e2] = basisFor(u);
  const step = Math.max(1, Math.floor(verts.length / 3 / 60000));
  const pts = [];
  for (let i = 0; i < verts.length; i += 3 * step) {
    pts.push([verts[i] * e1.x + verts[i + 1] * e1.y + verts[i + 2] * e1.z, verts[i] * e2.x + verts[i + 1] * e2.y + verts[i + 2] * e2.z]);
  }
  const h = hull2d(pts);
  let best = null;
  for (let i = 0; i < h.length; i++) {
    const p = h[i], q = h[(i + 1) % h.length];
    let dx = q[0] - p[0], dy = q[1] - p[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-9) { continue; }
    dx /= L; dy /= L;
    let a0 = 1e18, a1 = -1e18, b0 = 1e18, b1 = -1e18;
    for (const r of h) { const a = r[0] * dx + r[1] * dy, b = -r[0] * dy + r[1] * dx; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) { best = { area, dx, dy, la: a1 - a0, lb: b1 - b0 }; }
  }
  if (!best) { return { long: e1, len: 0, wid: 0 }; }
  let { dx, dy } = best;
  if (best.lb > best.la) { [dx, dy] = [-dy, dx]; }
  const long = e1.clone().multiplyScalar(dx).addScaledVector(e2, dy).normalize();
  return { long, len: Math.max(best.la, best.lb), wid: Math.min(best.la, best.lb) };
}

function extent(verts, d) {
  let lo = 1e18, hi = -1e18;
  for (let i = 0; i < verts.length; i += 3) { const v = verts[i] * d.x + verts[i + 1] * d.y + verts[i + 2] * d.z; if (v < lo) { lo = v; } if (v > hi) { hi = v; } }
  return hi - lo;
}

// 返回把键盘厚度方向转到 +Y、长边转到 +X 的四元数（在 meshes 的世界坐标里）
export function uprightFrame(meshes) {
  const tri = collectTriangles(meshes);
  if (!tri.verts.length) { return { q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0) }; }
  const dom = dominantAxis(tri);
  let u = dom?.axis;
  let fp = u && footprint(tri.verts, u);
  let how = "faces";
  if (!u || extent(tri.verts, u) > 0.8 * fp.wid) {
    u = thinnestPrincipalAxis(tri.verts);
    fp = footprint(tri.verts, u);
    how = "pca";
  }
  if (u.y < 0 || (u.y === 0 && u.z < 0)) { u.negate(); }
  const long = fp.long.clone();
  if (long.x < 0 || (long.x === 0 && long.z < 0)) { long.negate(); }
  const w = new THREE.Vector3().crossVectors(long, u).normalize();
  const M = new THREE.Matrix4().makeBasis(long, u, w).transpose();
  return { q: new THREE.Quaternion().setFromRotationMatrix(M), up: u, long, how, share: dom?.share || 0 };
}

// 两个方向上「最外侧大平面」的面积，底面通常是一整块平板，顶面是边框加凹下去的定位板
export function supportAreas({ normals, areas, verts }, tol) {
  let lo = 1e18, hi = -1e18;
  for (let i = 1; i < verts.length; i += 3) { if (verts[i] < lo) { lo = verts[i]; } if (verts[i] > hi) { hi = verts[i]; } }
  let down = 0, upA = 0;
  // normals 和 verts 的下标不同步（零面积三角形没有法线），这里按三角形重新算
  for (let t = 0, j = 0; t < verts.length; t += 9) {
    const ax = verts[t], ay = verts[t + 1], az = verts[t + 2], bx = verts[t + 3], by = verts[t + 4], bz = verts[t + 5], cx = verts[t + 6], cy = verts[t + 7], cz = verts[t + 8];
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-9) { continue; }
    const a = areas[j++], y = (ay + by + cy) / 3, ry = ny / L;
    if (ry < -0.95 && y < lo + tol) { down += a; }
    if (ry > 0.95 && y > hi - tol) { upA += a; }
  }
  return { down, up: upA };
}
