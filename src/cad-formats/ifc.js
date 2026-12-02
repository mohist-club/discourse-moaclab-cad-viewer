// Source of assets/cad-formats-ifc.js (built by scripts/build-formats.mjs).
//
// IFC (BIM) support via web-ifc. Kept out of cad-formats.js because web-ifc
// is large; cad-formats.js loads this file only when an .ifc file is opened.
// It uses the three.js copy from cad-formats.js (window.MoaclabCadFormats.three)
// so the meshes match the other formats.
import { IfcAPI } from "web-ifc";

// Merging every placed geometry into its own mesh would create tens of
// thousands of meshes for a building; above this many products, geometry is
// merged by colour instead and the structure tree shows colour groups.
const MAX_PARTS = 3000;

async function api(wasmUrl) {
  const ifc = new IfcAPI();
  await ifc.Init(() => wasmUrl, true);
  return ifc;
}

function productName(ifc, modelID, expressID) {
  try {
    const line = ifc.GetLine(modelID, expressID);
    const name = line?.Name?.value || line?.LongName?.value;
    const type = ifc.GetNameFromTypeCode(ifc.GetLineType(modelID, expressID)) || "";
    const label = type.replace(/^IFC/, "");
    return name ? `${name} · ${label}` : `${label} #${expressID}`;
  } catch {
    return `#${expressID}`;
  }
}

function parse(buffer, name, { wasmUrl }) {
  const THREE = window.MoaclabCadFormats.three;
  return api(wasmUrl).then((ifc) => {
    const modelID = ifc.OpenModel(new Uint8Array(buffer), { COORDINATE_TO_ORIGIN: true });
    try {
      const products = [];
      ifc.StreamAllMeshes(modelID, (flatMesh) => {
        const parts = [];
        const placed = flatMesh.geometries;
        for (let i = 0; i < placed.size(); i++) {
          const item = placed.get(i);
          const geometry = ifc.GetGeometry(modelID, item.geometryExpressID);
          const vertices = ifc.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize());
          const indices = ifc.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize());
          if (vertices.length && indices.length) {
            const count = vertices.length / 6;
            const position = new Float32Array(count * 3);
            const normal = new Float32Array(count * 3);
            for (let v = 0; v < count; v++) {
              position[v * 3] = vertices[v * 6];
              position[v * 3 + 1] = vertices[v * 6 + 1];
              position[v * 3 + 2] = vertices[v * 6 + 2];
              normal[v * 3] = vertices[v * 6 + 3];
              normal[v * 3 + 1] = vertices[v * 6 + 4];
              normal[v * 3 + 2] = vertices[v * 6 + 5];
            }
            const bufferGeometry = new THREE.BufferGeometry();
            bufferGeometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
            bufferGeometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
            bufferGeometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
            bufferGeometry.applyMatrix4(new THREE.Matrix4().fromArray(item.flatTransformation));
            parts.push({ geometry: bufferGeometry, color: item.color });
          }
          geometry.delete?.();
        }
        if (parts.length) { products.push({ expressID: flatMesh.expressID, parts }); }
      });

      const group = new THREE.Group();
      group.name = name;
      const materials = new Map();
      const material = (color) => {
        const key = `${color.x.toFixed(3)},${color.y.toFixed(3)},${color.z.toFixed(3)},${color.w.toFixed(3)}`;
        if (!materials.has(key)) {
          materials.set(key, new THREE.MeshStandardMaterial({
            color: new THREE.Color(color.x, color.y, color.z),
            transparent: color.w < 1,
            opacity: color.w,
            depthWrite: color.w >= 1,
            roughness: 0.7,
            metalness: 0,
            side: THREE.DoubleSide,
          }));
        }
        return materials.get(key);
      };
      const merge = THREE.mergeGeometries;
      if (products.length <= MAX_PARTS) {
        for (const product of products) {
          const byColor = new Map();
          for (const part of product.parts) {
            const mat = material(part.color);
            if (!byColor.has(mat)) { byColor.set(mat, []); }
            byColor.get(mat).push(part.geometry);
          }
          const label = productName(ifc, modelID, product.expressID);
          for (const [mat, geometries] of byColor) {
            const mesh = new THREE.Mesh(geometries.length > 1 ? merge(geometries) : geometries[0], mat);
            mesh.name = label;
            mesh.userData.ifcExpressID = product.expressID;
            group.add(mesh);
          }
        }
      } else {
        const byColor = new Map();
        for (const product of products) {
          for (const part of product.parts) {
            const mat = material(part.color);
            if (!byColor.has(mat)) { byColor.set(mat, []); }
            byColor.get(mat).push(part.geometry);
          }
        }
        let index = 0;
        for (const [mat, geometries] of byColor) {
          index += 1;
          const mesh = new THREE.Mesh(merge(geometries), mat);
          mesh.name = `${name} · ${index}`;
          group.add(mesh);
        }
      }
      return { object: group };
    } finally {
      ifc.CloseModel(modelID);
      ifc.Dispose?.();
    }
  });
}

window.MoaclabCadIfc = { parse };
