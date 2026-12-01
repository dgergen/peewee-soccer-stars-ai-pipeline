/**
 * Pipeline Stage 2 — Automated Binary glTF 2.0 (.glb) 3D Asset Compiler
 * Compiles real, spec-compliant binary .glb meshes directly from AI-approved
 * cosmetic specs and updates public/assetOverrides.json for zero-touch Three.js GLTFLoader import.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function hexToRgbLinear(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return [Number(toLinear(r).toFixed(4)), Number(toLinear(g).toFixed(4)), Number(toLinear(b).toFixed(4)), 1.0];
}

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function createBoxGeometry(w, h, d, offset = [0, 0, 0]) {
  const [ox, oy, oz] = offset;
  const hx = w / 2;
  const hy = h / 2;
  const hz = d / 2;
  const faces = [
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  for (const face of faces) {
    const base = positions.length / 3;
    for (const pt of face.v) {
      positions.push(pt[0] + ox, pt[1] + oy, pt[2] + oz);
      normals.push(face.n[0], face.n[1], face.n[2]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions, normals, indices };
}

function createOctahedronGeometry(radius, offset = [0, 0, 0]) {
  const [ox, oy, oz] = offset;
  const verts = [
    [0, radius, 0],
    [radius, 0, 0],
    [0, 0, radius],
    [-radius, 0, 0],
    [0, 0, -radius],
    [0, -radius, 0],
  ];
  const tris = [
    [0, 2, 1], [0, 1, 4], [0, 4, 3], [0, 3, 2],
    [5, 1, 2], [5, 4, 1], [5, 3, 4], [5, 2, 3],
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  for (const [a, b, c] of tris) {
    const va = verts[a];
    const vb = verts[b];
    const vc = verts[c];
    const ux = vb[0] - va[0], uy = vb[1] - va[1], uz = vb[2] - va[2];
    const vx = vc[0] - va[0], vy = vc[1] - va[1], vz = vc[2] - va[2];
    const [nx, ny, nz] = normalize3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const base = positions.length / 3;
    for (const v of [va, vb, vc]) {
      positions.push(v[0] + ox, v[1] + oy, v[2] + oz);
      normals.push(nx, ny, nz);
    }
    indices.push(base, base + 1, base + 2);
  }
  return { positions, normals, indices };
}

function createUvSphereGeometry(radius, widthSegs = 14, heightSegs = 10, offset = [0, 0, 0]) {
  const [ox, oy, oz] = offset;
  const positions = [];
  const normals = [];
  const indices = [];
  for (let y = 0; y <= heightSegs; y += 1) {
    const v = y / heightSegs;
    const phi = v * Math.PI;
    for (let x = 0; x <= widthSegs; x += 1) {
      const u = x / widthSegs;
      const theta = u * Math.PI * 2;
      const nx = -Math.cos(theta) * Math.sin(phi);
      const ny = Math.cos(phi);
      const nz = Math.sin(theta) * Math.sin(phi);
      positions.push(nx * radius + ox, ny * radius + oy, nz * radius + oz);
      normals.push(nx, ny, nz);
    }
  }
  const stride = widthSegs + 1;
  for (let y = 0; y < heightSegs; y += 1) {
    for (let x = 0; x < widthSegs; x += 1) {
      const a = y * stride + x;
      const b = a + 1;
      const c = (y + 1) * stride + x;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { positions, normals, indices };
}

function createCylinderGeometry(radiusTop, radiusBottom, height, radialSegs = 16, offset = [0, 0, 0], rotateX90 = false) {
  const [ox, oy, oz] = offset;
  const positions = [];
  const normals = [];
  const indices = [];
  const halfH = height / 2;

  const transform = (x, y, z) => (rotateX90 ? [x + ox, -z + oy, y + oz] : [x + ox, y + oy, z + oz]);
  const transformN = (x, y, z) => (rotateX90 ? [x, -z, y] : [x, y, z]);

  // Side walls
  for (let i = 0; i <= radialSegs; i += 1) {
    const theta = (i / radialSegs) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const [nx, ny, nz] = transformN(cos, 0, sin);
    const topP = transform(cos * radiusTop, halfH, sin * radiusTop);
    const botP = transform(cos * radiusBottom, -halfH, sin * radiusBottom);
    positions.push(...topP, ...botP);
    normals.push(nx, ny, nz, nx, ny, nz);
  }
  for (let i = 0; i < radialSegs; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, c, b, d);
  }

  // Caps
  for (const isTop of [true, false]) {
    const r = isTop ? radiusTop : radiusBottom;
    const y = isTop ? halfH : -halfH;
    const n = transformN(0, isTop ? 1 : -1, 0);
    const centerIdx = positions.length / 3;
    positions.push(...transform(0, y, 0));
    normals.push(...n);
    for (let i = 0; i <= radialSegs; i += 1) {
      const theta = (i / radialSegs) * Math.PI * 2;
      positions.push(...transform(Math.cos(theta) * r, y, Math.sin(theta) * r));
      normals.push(...n);
    }
    for (let i = 0; i < radialSegs; i += 1) {
      const c1 = centerIdx + 1 + i;
      const c2 = centerIdx + 2 + i;
      if (isTop) indices.push(centerIdx, c2, c1);
      else indices.push(centerIdx, c1, c2);
    }
  }

  return { positions, normals, indices };
}

function createTorusGeometry(majorR, tubeR, radialSegs = 8, tubularSegs = 20, offset = [0, 0, 0], tiltRad = 0) {
  const [ox, oy, oz] = offset;
  const positions = [];
  const normals = [];
  const indices = [];
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);

  const rotateZ = (x, y, z) => [x * cosT - y * sinT, x * sinT + y * cosT, z];

  for (let j = 0; j <= radialSegs; j += 1) {
    const v = (j / radialSegs) * Math.PI * 2;
    for (let i = 0; i <= tubularSegs; i += 1) {
      const u = (i / tubularSegs) * Math.PI * 2;
      const cx = majorR * Math.cos(u);
      const cz = majorR * Math.sin(u);
      const px = (majorR + tubeR * Math.cos(v)) * Math.cos(u);
      const py = tubeR * Math.sin(v);
      const pz = (majorR + tubeR * Math.cos(v)) * Math.sin(u);
      const [rx, ry, rz] = rotateZ(px, py, pz);
      const [nx, ny, nz] = normalize3(...rotateZ(px - cx, py, pz - cz));
      positions.push(rx + ox, ry + oy, rz + oz);
      normals.push(nx, ny, nz);
    }
  }
  const stride = tubularSegs + 1;
  for (let j = 0; j < radialSegs; j += 1) {
    for (let i = 0; i < tubularSegs; i += 1) {
      const a = j * stride + i;
      const b = (j + 1) * stride + i;
      const c = (j + 1) * stride + i + 1;
      const d = j * stride + i + 1;
      indices.push(a, b, d, b, c, d);
    }
  }
  return { positions, normals, indices };
}

function mergeGeometries(geos) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (const g of geos) {
    const base = positions.length / 3;
    positions.push(...g.positions);
    normals.push(...g.normals);
    for (const idx of g.indices) {
      indices.push(idx + base);
    }
  }
  return { positions, normals, indices };
}

function padBuffer4(buf, padByte = 0x00) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, padByte)]);
}

/**
 * Serializes an array of { name, geometry, baseColorHex, metallic, roughness, emissiveHex }
 * parts into a strictly valid glTF 2.0 Binary (.glb) Buffer.
 */
function buildGlbBuffer(assetName, parts) {
  const binChunks = [];
  let binOffset = 0;
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const primitives = [];

  let totalVertices = 0;
  let totalTriangles = 0;

  const appendTyped = (typedArray, target) => {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const padded = padBuffer4(raw, 0x00);
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: binOffset,
      byteLength: raw.length,
      ...(target ? { target } : {}),
    });
    binChunks.push(padded);
    binOffset += padded.length;
    return viewIndex;
  };

  for (const part of parts) {
    const posArr = new Float32Array(part.geometry.positions);
    const normArr = new Float32Array(part.geometry.normals);
    const idxArr = new Uint16Array(part.geometry.indices);

    totalVertices += posArr.length / 3;
    totalTriangles += idxArr.length / 3;

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < posArr.length; i += 3) {
      if (posArr[i] < minX) minX = posArr[i];
      if (posArr[i] > maxX) maxX = posArr[i];
      if (posArr[i + 1] < minY) minY = posArr[i + 1];
      if (posArr[i + 1] > maxY) maxY = posArr[i + 1];
      if (posArr[i + 2] < minZ) minZ = posArr[i + 2];
      if (posArr[i + 2] > maxZ) maxZ = posArr[i + 2];
    }

    const posView = appendTyped(posArr, 34962);
    const normView = appendTyped(normArr, 34962);
    const idxView = appendTyped(idxArr, 34963);

    const posAcc = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: posArr.length / 3,
      type: "VEC3",
      min: [Number(minX.toFixed(4)), Number(minY.toFixed(4)), Number(minZ.toFixed(4))],
      max: [Number(maxX.toFixed(4)), Number(maxY.toFixed(4)), Number(maxZ.toFixed(4))],
    });

    const normAcc = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: normArr.length / 3,
      type: "VEC3",
    });

    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxView,
      componentType: 5123,
      count: idxArr.length,
      type: "SCALAR",
    });

    const matIndex = materials.length;
    const mat = {
      name: part.name,
      pbrMetallicRoughness: {
        baseColorFactor: hexToRgbLinear(part.baseColorHex),
        metallicFactor: part.metallic ?? 0.12,
        roughnessFactor: part.roughness ?? 0.55,
      },
    };
    if (part.emissiveHex) {
      mat.emissiveFactor = hexToRgbLinear(part.emissiveHex).slice(0, 3).map((v) => Number((v * 0.35).toFixed(4)));
    }
    materials.push(mat);

    primitives.push({
      attributes: { POSITION: posAcc, NORMAL: normAcc },
      indices: idxAcc,
      material: matIndex,
    });
  }

  const binBuffer = Buffer.concat(binChunks);
  const gltfJson = {
    asset: {
      version: "2.0",
      generator: "PeeweeSoccerStars-AI-Pipeline-v1.0",
      copyright: "The Sporting Spirit! Peewee Soccer Stars! (GDD v2.3.2)",
    },
    scene: 0,
    scenes: [{ name: assetName, nodes: [0] }],
    nodes: [{ name: assetName, mesh: 0 }],
    meshes: [{ name: assetName, primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  const jsonBytes = padBuffer4(Buffer.from(JSON.stringify(gltfJson), "utf8"), 0x20);
  const totalByteLength = 12 + 8 + jsonBytes.length + 8 + binBuffer.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalByteLength, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binBuffer.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  const glb = Buffer.concat([header, jsonChunkHeader, jsonBytes, binChunkHeader, binBuffer]);
  return { glb, totalVertices, totalTriangles };
}

export function compileGlbAssetsStage({ rootDir, contentArtifacts, log = console.log }) {
  const stageStart = performance.now();
  const modelsDir = path.join(rootDir, "public", "assets", "models");
  fs.mkdirSync(modelsDir, { recursive: true });

  const cosmeticItems = contentArtifacts?.cosmetic_bundle?.items || [];
  const hasItem = (id) => cosmeticItems.some((item) => item.id === id);

  const compiledAssets = [];
  const overrides = {};

  log(`[Stage 2/5] Automated 3D glTF 2.0 (.glb) Compiler -> public/assets/models/`);

  // 1. Sporting Spirit Trophy Ball (ball_sunburst_toon)
  if (hasItem("ball_sunburst_toon")) {
    const { glb, totalVertices, totalTriangles } = buildGlbBuffer("ball_sunburst_toon", [
      {
        name: "TrophyBallCore",
        geometry: createUvSphereGeometry(1.04, 16, 12, [0, 1.06, 0]),
        baseColorHex: "#FFE047",
        emissiveHex: "#FFE047",
        metallic: 0.25,
        roughness: 0.38,
      },
      {
        name: "NeonBlueEquatorialBand",
        geometry: createTorusGeometry(0.98, 0.14, 8, 22, [0, 1.06, 0], 0.35),
        baseColorHex: "#00A8FF",
        emissiveHex: "#00A8FF",
        metallic: 0.15,
        roughness: 0.42,
      },
      {
        name: "DarkPentagonBand",
        geometry: createTorusGeometry(0.98, 0.13, 8, 22, [0, 1.06, 0], -1.15),
        baseColorHex: "#0F172A",
        metallic: 0.1,
        roughness: 0.65,
      },
      {
        name: "CrownStarTop",
        geometry: createOctahedronGeometry(0.32, [0, 2.22, 0]),
        baseColorHex: "#FFE047",
        emissiveHex: "#FFE047",
        metallic: 0.35,
        roughness: 0.3,
      },
    ]);

    const fileName = "ball_sunburst_toon.glb";
    const absPath = path.join(modelsDir, fileName);
    fs.writeFileSync(absPath, glb);
    const sha256 = crypto.createHash("sha256").update(glb).digest("hex").slice(0, 16);
    overrides["ball_ball_sunburst_toon"] = `./assets/models/${fileName}`;
    compiledAssets.push({
      overrideKey: "ball_ball_sunburst_toon",
      cosmeticId: "ball_sunburst_toon",
      file: `public/assets/models/${fileName}`,
      bytes: glb.length,
      vertices: totalVertices,
      triangles: totalTriangles,
      sha256,
    });
    log(`  ✓ ${fileName.padEnd(28)} | ${glb.length} bytes | ${totalTriangles} tris | sha256:${sha256}`);
  }

  // 2. Scoreboard Blimp Pilot Goggles (headgear_blimp_goggles)
  if (hasItem("headgear_blimp_goggles")) {
    const { glb, totalVertices, totalTriangles } = buildGlbBuffer("headgear_blimp_goggles", [
      {
        name: "BrassGoggleRims",
        geometry: mergeGeometries([
          createCylinderGeometry(0.34, 0.34, 0.24, 14, [-0.4, 0, 0], true),
          createCylinderGeometry(0.34, 0.34, 0.24, 14, [0.4, 0, 0], true),
          createBoxGeometry(0.32, 0.12, 0.16, [0, 0.04, 0]),
        ]),
        baseColorHex: "#FACC15",
        metallic: 0.55,
        roughness: 0.32,
      },
      {
        name: "NeonBlueLenses",
        geometry: mergeGeometries([
          createCylinderGeometry(0.25, 0.25, 0.28, 12, [-0.4, 0, 0.02], true),
          createCylinderGeometry(0.25, 0.25, 0.28, 12, [0.4, 0, 0.02], true),
        ]),
        baseColorHex: "#00A8FF",
        emissiveHex: "#00A8FF",
        metallic: 0.1,
        roughness: 0.2,
      },
      {
        name: "StrapBand",
        geometry: createBoxGeometry(1.52, 0.16, 0.14, [0, 0, -0.14]),
        baseColorHex: "#FF6B1A",
        metallic: 0.05,
        roughness: 0.7,
      },
    ]);

    const fileName = "headgear_blimp_goggles.glb";
    const absPath = path.join(modelsDir, fileName);
    fs.writeFileSync(absPath, glb);
    const sha256 = crypto.createHash("sha256").update(glb).digest("hex").slice(0, 16);
    overrides["headgear_headgear_blimp_goggles"] = `./assets/models/${fileName}`;
    compiledAssets.push({
      overrideKey: "headgear_headgear_blimp_goggles",
      cosmeticId: "headgear_blimp_goggles",
      file: `public/assets/models/${fileName}`,
      bytes: glb.length,
      vertices: totalVertices,
      triangles: totalTriangles,
      sha256,
    });
    log(`  ✓ ${fileName.padEnd(28)} | ${glb.length} bytes | ${totalTriangles} tris | sha256:${sha256}`);
  }

  // 3. Mascot Castle Star-Spark Trail Halo (trail_castle_stars)
  if (hasItem("trail_castle_stars")) {
    const goldStars = [];
    const blueStars = [];
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const r = 1.18;
      const offset = [Math.cos(angle) * r, 0.34 + (i % 2) * 0.14, Math.sin(angle) * r];
      if (i % 2 === 0) goldStars.push(createOctahedronGeometry(0.18, offset));
      else blueStars.push(createOctahedronGeometry(0.16, offset));
    }
    const { glb, totalVertices, totalTriangles } = buildGlbBuffer("trail_castle_stars", [
      {
        name: "CastleGoldStars",
        geometry: mergeGeometries(goldStars),
        baseColorHex: "#FFE047",
        emissiveHex: "#FFE047",
        metallic: 0.3,
        roughness: 0.3,
      },
      {
        name: "NeonBlueStars",
        geometry: mergeGeometries(blueStars),
        baseColorHex: "#00A8FF",
        emissiveHex: "#00A8FF",
        metallic: 0.2,
        roughness: 0.35,
      },
    ]);

    const fileName = "trail_castle_stars.glb";
    const absPath = path.join(modelsDir, fileName);
    fs.writeFileSync(absPath, glb);
    const sha256 = crypto.createHash("sha256").update(glb).digest("hex").slice(0, 16);
    overrides["trail_trail_castle_stars"] = `./assets/models/${fileName}`;
    compiledAssets.push({
      overrideKey: "trail_trail_castle_stars",
      cosmeticId: "trail_castle_stars",
      file: `public/assets/models/${fileName}`,
      bytes: glb.length,
      vertices: totalVertices,
      triangles: totalTriangles,
      sha256,
    });
    log(`  ✓ ${fileName.padEnd(28)} | ${glb.length} bytes | ${totalTriangles} tris | sha256:${sha256}`);
  }

  // Automatically write public/assetOverrides.json for zero-touch GLTFLoader discovery
  const overridesPath = path.join(rootDir, "public", "assetOverrides.json");
  fs.writeFileSync(overridesPath, JSON.stringify(overrides, null, 2) + "\n", "utf8");
  log(`  ✓ Updated public/assetOverrides.json (${Object.keys(overrides).length} GLB override hooks)`);

  return {
    stage: "COMPILE_GLB_ASSETS",
    elapsedMs: Math.round(performance.now() - stageStart),
    overrideManifest: "public/assetOverrides.json",
    assets: compiledAssets,
    totalBytes: compiledAssets.reduce((sum, a) => sum + a.bytes, 0),
  };
}
