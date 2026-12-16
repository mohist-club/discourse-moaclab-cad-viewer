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

// ---------- 没有轴孔时的通用判断（俯视和仰视的「第一层表面」高度图） ----------
// 键盘图纸的共性：底面是一整块封闭的平面（可以是楔形，斜的也是平面）；顶面是一圈边框围着往下凹的开口，
// 键帽就装在这个开口里。所以：
// - 哪面朝上：分别拟合两面外圈（边框）所在的平面，内部偏离这个平面越多的一面是顶面（凹进去的开口，或凸起的键帽）；
// - 键帽放哪：顶面开口的范围就是键位区，开口宽度估配列大小，键帽底面略低于边框顶面；
// - 前后：键盘后高前低，整机厚的一侧是后面。
export function surfaceMaps({ verts }, target = 160) {
  let x0 = 1e18, x1 = -1e18, z0 = 1e18, z1 = -1e18;
  for (let i = 0; i < verts.length; i += 3) { const x = verts[i], z = verts[i + 2]; if (x < x0) { x0 = x; } if (x > x1) { x1 = x; } if (z < z0) { z0 = z; } if (z > z1) { z1 = z; } }
  if (!(x1 > x0) || !(z1 > z0)) { return null; }
  const cell = Math.max(x1 - x0, z1 - z0) / target;
  const W = Math.ceil((x1 - x0) / cell) + 1, H = Math.ceil((z1 - z0) / cell) + 1;
  const top = new Float32Array(W * H).fill(-Infinity), bot = new Float32Array(W * H).fill(Infinity);
  for (let t = 0; t < verts.length; t += 9) {
    const ax = (verts[t] - x0) / cell, az = (verts[t + 2] - z0) / cell, bx = (verts[t + 3] - x0) / cell, bz = (verts[t + 5] - z0) / cell, cx = (verts[t + 6] - x0) / cell, cz = (verts[t + 8] - z0) / cell;
    const ay = verts[t + 1], by = verts[t + 4], cy = verts[t + 7];
    const gx0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), gx1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const gz0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), gz1 = Math.min(H - 1, Math.ceil(Math.max(az, bz, cz)));
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-12) {
      // 竖直的面：只记它的顶点
      for (const [x, z, y] of [[ax, az, ay], [bx, bz, by], [cx, cz, cy]]) { const k = Math.min(H - 1, Math.round(z)) * W + Math.min(W - 1, Math.round(x)); if (y > top[k]) { top[k] = y; } if (y < bot[k]) { bot[k] = y; } }
      continue;
    }
    for (let z = gz0; z <= gz1; z++) {
      for (let x = gx0; x <= gx1; x++) {
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2;
        if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) { continue; }
        const y = l1 * ay + l2 * by + l3 * cy, k = z * W + x;
        if (y > top[k]) { top[k] = y; }
        if (y < bot[k]) { bot[k] = y; }
      }
    }
  }
  // 外圈：每行、每列最外侧有东西的若干格
  const ring = new Uint8Array(W * H), filled = (k) => top[k] > -Infinity;
  const band = Math.max(2, Math.round(target * 0.015));
  for (let z = 0; z < H; z++) {
    let a = -1, b = -1;
    for (let x = 0; x < W; x++) { if (filled(z * W + x)) { if (a < 0) { a = x; } b = x; } }
    if (a < 0) { continue; }
    for (let i = 0; i < band; i++) { if (a + i <= b) { ring[z * W + a + i] = 1; } if (b - i >= a) { ring[z * W + b - i] = 1; } }
  }
  for (let x = 0; x < W; x++) {
    let a = -1, b = -1;
    for (let z = 0; z < H; z++) { if (filled(z * W + x)) { if (a < 0) { a = z; } b = z; } }
    if (a < 0) { continue; }
    for (let i = 0; i < band; i++) { if (a + i <= b) { ring[(a + i) * W + x] = 1; } if (b - i >= a) { ring[(b - i) * W + x] = 1; } }
  }
  return { x0, z0, cell, W, H, top, bot, ring };
}

// 最小二乘拟合 y = a·x + c·z + b
function fitPlane(map, arr, pick) {
  let n = 0, sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
  for (let z = 0; z < map.H; z++) {
    for (let x = 0; x < map.W; x++) {
      const k = z * map.W + x, y = arr[k];
      if (!Number.isFinite(y) || !pick(k)) { continue; }
      const X = map.x0 + (x + 0.5) * map.cell, Z = map.z0 + (z + 0.5) * map.cell;
      n++; sx += X; sz += Z; sy += y; sxx += X * X; szz += Z * Z; sxz += X * Z; sxy += X * y; szy += Z * y;
    }
  }
  if (n < 3) { return null; }
  // 正规方程 3×3（a, c, b）
  const M = [[sxx, sxz, sx], [sxz, szz, sz], [sx, sz, n]], v = [sxy, szy, sy];
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  if (Math.abs(D) < 1e-9) { return { a: 0, c: 0, b: sy / n }; }
  const col = (i) => M.map((r, j) => r.map((e, k) => (k === i ? v[j] : e)));
  return { a: det(col(0)) / D, c: det(col(1)) / D, b: det(col(2)) / D };
}

const planeAt = (p, map, x, z) => p.a * (map.x0 + (x + 0.5) * map.cell) + p.c * (map.z0 + (z + 0.5) * map.cell) + p.b;

// 外圈平面：先拟合一次，再只留最外侧那层（顶面取高的、底面取低的）重拟合，免得外圈里混进凹下去的板面
function ringPlane(map, arr, side) {
  let p = fitPlane(map, arr, (k) => map.ring[k]);
  for (let it = 0; p && it < 2; it++) {
    const keep = (k) => { if (!map.ring[k]) { return false; } const x = k % map.W, z = (k - x) / map.W, d = (arr[k] - planeAt(p, map, x, z)) * side; return d > -0.5; };
    p = fitPlane(map, arr, keep) || p;
  }
  return p;
}

// 两面内部相对各自外圈平面的平均偏离（mm）
export function faceRelief(map) {
  const out = {};
  for (const [key, arr] of [["top", map.top], ["bottom", map.bot]]) {
    const p = ringPlane(map, arr, key === "top" ? 1 : -1);
    let s = 0, n = 0;
    if (p) {
      for (let z = 0; z < map.H; z++) {
        for (let x = 0; x < map.W; x++) {
          const k = z * map.W + x;
          if (map.ring[k] || !Number.isFinite(arr[k])) { continue; }
          s += Math.abs(arr[k] - planeAt(p, map, x, z)); n++;
        }
      }
    }
    out[key] = n ? s / n : 0;
  }
  return out;
}

// 顶面开口：比外圈平面低 depth 以上的格子。分体外壳（F 行、主键区、方向键各开一个窗）会分成好几块，
// 所以不只取最大的一块，而是把所有够一个键大小的块合起来；铭牌凹槽、USB 口这类小凹坑不算。
// 铭牌、旋钮座这类浅凹槽也不算键位：键位开口要比最深那块开口深度的一半还深。
// 返回合起来的范围（cx/cz/w/d）、外圈平面和键位格子 low。
export function topOpening(map, depth = 1.5) {
  const p = ringPlane(map, map.top, 1);
  if (!p) { return null; }
  const N = map.W * map.H, dep = new Float32Array(N), low = new Uint8Array(N);
  for (let z = 0; z < map.H; z++) { for (let x = 0; x < map.W; x++) { const k = z * map.W + x; if (!map.ring[k] && Number.isFinite(map.top[k])) { dep[k] = planeAt(p, map, x, z) - map.top[k]; if (dep[k] > depth) { low[k] = 1; } } } }
  const comps = (mask) => {
    const seen = new Uint8Array(N), out = [];
    for (let s = 0; s < N; s++) {
      if (!mask[s] || seen[s]) { continue; }
      const st = [s], cells = []; seen[s] = 1;
      while (st.length) {
        const k = st.pop(), x = k % map.W, z = (k - x) / map.W; cells.push(k);
        for (const q of [x > 0 ? k - 1 : -1, x < map.W - 1 ? k + 1 : -1, z > 0 ? k - map.W : -1, z < map.H - 1 ? k + map.W : -1]) { if (q >= 0 && mask[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
      }
      out.push(cells);
    }
    return out;
  };
  // 最大那块的深度中位数当作键位开口深度，浅于一半的格子不算
  const first = comps(low).sort((a, b) => b.length - a.length);
  if (!first.length) { return null; }
  const ds = first[0].map((k) => dep[k]).sort((a, b) => a - b), deep = Math.max(depth, ds[ds.length >> 1] * 0.5);
  for (let k = 0; k < N; k++) { if (low[k] && dep[k] <= deep) { low[k] = 0; } }
  const minCells = (15 * 15) / (map.cell * map.cell); // 至少一个键大小
  const keep = new Uint8Array(N);
  let n = 0, gx0 = 1e9, gx1 = -1, gz0 = 1e9, gz1 = -1;
  for (const cells of comps(low)) {
    if (cells.length < minCells) { continue; }
    for (const k of cells) { keep[k] = 1; n++; const x = k % map.W, z = (k - x) / map.W; if (x < gx0) { gx0 = x; } if (x > gx1) { gx1 = x; } if (z < gz0) { gz0 = z; } if (z > gz1) { gz1 = z; } }
  }
  if (!n) { return null; }
  const w = (gx1 - gx0 + 1) * map.cell, d = (gz1 - gz0 + 1) * map.cell;
  // 开口合起来要占整机俯视面积的相当一部分才算
  if (n < 0.3 * N) { return null; }
  const cx = map.x0 + ((gx0 + gx1 + 1) / 2) * map.cell, cz = map.z0 + ((gz0 + gz1 + 1) / 2) * map.cell;
  return { cx, cz, w, d, rim: p.a * cx + p.c * cz + p.b, slopeZ: p.c, low: keep };
}

// 键位矩形（世界坐标 [x0,z0,x1,z1]）和开口格子的吻合分：键位里是开口 +1、是实心 −1（键帽压在外壳上），
// 开口里没有键位覆盖的格子 −1（漏了键）。键位之间的缝（矩形外扩 shrink 以内）不计。用积分图，一次 O(键数)。
export function openingScorer(map, low) {
  const W = map.W, H = map.H, I = new Int32Array((W + 1) * (H + 1));
  let total = 0;
  for (let z = 0; z < H; z++) { let row = 0; for (let x = 0; x < W; x++) { row += low[z * W + x]; I[(z + 1) * (W + 1) + x + 1] = I[z * (W + 1) + x + 1] + row; } total += row; }
  const idx = (v, o, n) => Math.min(n, Math.max(0, Math.round((v - o) / map.cell)));
  const sum = (r) => { const a = idx(r[0], map.x0, W), b = idx(r[2], map.x0, W), c = idx(r[1], map.z0, H), d = idx(r[3], map.z0, H); return b > a && d > c ? I[d * (W + 1) + b] - I[c * (W + 1) + b] - I[d * (W + 1) + a] + I[c * (W + 1) + a] : 0; };
  const cellA = map.cell * map.cell;
  return {
    total,
    // 每个键位里开口格子的比例
    frac(r, shrink = 1.2) { const q = [r[0] + shrink, r[1] + shrink, r[2] - shrink, r[3] - shrink], a = Math.max(0, q[2] - q[0]) * Math.max(0, q[3] - q[1]) / cellA; return a ? sum(q) / a : 0; },
    score(rects, shrink = 1.2) {
      let s = 0, cov = 0;
      for (const r of rects) {
        const q = [r[0] + shrink, r[1] + shrink, r[2] - shrink, r[3] - shrink], a = Math.max(0, q[2] - q[0]) * Math.max(0, q[3] - q[1]) / cellA, l = sum(q);
        s += 2 * l - a; cov += sum([r[0] - shrink, r[1] - shrink, r[2] + shrink, r[3] + shrink]);
      }
      return (s - Math.max(0, total - cov)) / (total || 1);
    },
  };
}

// 整机厚度（顶面 - 底面）在前后两条边上的平均值，厚的一侧是后面；返回 +1 表示后面在 -Z（不用翻），-1 表示在 +Z
export function backSign(map) {
  const rows = Math.max(2, Math.round(map.H * 0.12));
  const avg = (z0, z1) => { let s = 0, n = 0; for (let z = z0; z < z1; z++) { for (let x = 0; x < map.W; x++) { const k = z * map.W + x; if (Number.isFinite(map.top[k]) && Number.isFinite(map.bot[k])) { s += map.top[k] - map.bot[k]; n++; } } } return n ? s / n : 0; };
  const minZ = avg(0, rows), maxZ = avg(map.H - rows, map.H);
  if (Math.abs(minZ - maxZ) < 1.5) { return 0; }
  return minZ > maxZ ? 1 : -1;
}

// 底排判断：在键位区（region，世界坐标 [x0,z0,x1,z1]）里逐格比对「这里该有键」（落在某个键的矩形里）和
// 「这里是开口」（比边框低），返回吻合的比例。HHKB 底排两端没有键，外壳在那里留「门牙」（实心凸起）；
// WK、WK 7u、WKL 的键位排布不同，空位处也是实心。所以哪个底排和开口形状最吻合就是哪个。
export function layoutFit(map, low, rects, region, shrink = 1.2) {
  let hit = 0, n = 0;
  const gx0 = Math.max(0, Math.floor((region[0] - map.x0) / map.cell)), gx1 = Math.min(map.W - 1, Math.ceil((region[2] - map.x0) / map.cell));
  const gz0 = Math.max(0, Math.floor((region[1] - map.z0) / map.cell)), gz1 = Math.min(map.H - 1, Math.ceil((region[3] - map.z0) / map.cell));
  for (let z = gz0; z <= gz1; z++) {
    for (let x = gx0; x <= gx1; x++) {
      const X = map.x0 + (x + 0.5) * map.cell, Z = map.z0 + (z + 0.5) * map.cell;
      let inKey = false, nearEdge = false;
      for (const r of rects) {
        if (X > r[0] + shrink && X < r[2] - shrink && Z > r[1] + shrink && Z < r[3] - shrink) { inKey = true; break; }
        if (X > r[0] - shrink && X < r[2] + shrink && Z > r[1] - shrink && Z < r[3] + shrink) { nearEdge = true; }
      }
      if (!inKey && nearEdge) { continue; }
      n++;
      if (inKey === !!low[z * map.W + x]) { hit++; }
    }
  }
  return n ? hit / n : 0;
}
