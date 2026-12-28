import * as T from "three";
import type { EcosystemUnitId } from "@/lib/home-ecosystem";

export const TAU = Math.PI * 2;
export const ISLAND_CENTER = 3.65;
const ivory = 0xfff4d5,
  trim = 0xfef9ed,
  pine = 0x135644,
  teal = 0x278176;
const slate = 0x345363,
  windowBlue = 0x406876,
  steel = 0xb3c7ca,
  gold = 0xe7a735;
const wood = 0xa76a3d,
  grass = 0x91b763,
  concrete = 0xe6dac1;
const box = new T.BoxGeometry();
const ball = new T.SphereGeometry(1, 9, 6);
const crown = new T.IcosahedronGeometry(1, 0);
const foliage = new T.SphereGeometry(1, 7, 5);
const blade = new T.ConeGeometry(1, 1, 3, 1, true);
const drum = new T.CylinderGeometry(1, 1, 1, 20);
const pole = new T.CylinderGeometry(1, 1, 1, 6);
const cone = new T.CylinderGeometry(0.12, 1, 1, 20);
const matrix = new T.Matrix4(),
  rotation = new T.Euler(),
  point = new T.Vector3();
const normal = new T.Matrix3(),
  tint = new T.Color();

// Bake each group of fixed details into one indexed mesh. Only moving parts need separate draws.
class Model {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private seed = 47;
  random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  add(
    geo: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const offset = this.positions.length / 3;
    matrix.makeRotationFromEuler(rotation.set(rx, ry, rz, "YXZ"));
    matrix.scale(point.set(sx, sy, sz)).setPosition(x, y, z);
    normal.getNormalMatrix(matrix);
    tint.setHex(color);
    const { position, normal: n } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.positions.push(point.x, point.y, point.z);
      point.fromBufferAttribute(n, i).applyNormalMatrix(normal);
      this.normals.push(point.x, point.y, point.z);
      // Darken the undersides and roots to retain depth even in diffuse light.
      const greenery = geo === foliage || geo === crown;
      const height = position.getY(i);
      const shade = greenery ? 0.78 + 0.32 * height : geo === box || geo === drum ? 0.86 + 0.27 * height : 1;
      this.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    const index = geo.index;
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      this.indices.push(offset + (index ? index.getX(i) : i));
    }
  }
  block(color: number, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    this.add(box, color, x, y, z, w, h, d, 0, ry);
  }
  cylinder(color: number, x: number, y: number, z: number, r: number, h: number) {
    this.add(r < 0.065 ? pole : drum, color, x, y, z, r, h, r);
  }
  band(color: number, radius: number, y: number, tube: number, x = 0, z = 0) {
    this.add(new T.TorusGeometry(radius, tube, 5, radius > 2 ? 96 : 40), color, x, y, z, 1, 1, 1, Math.PI / 2);
  }
  mesh(material: T.Material) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    const mesh = new T.Mesh(geo, material);
    mesh.receiveShadow = mesh.castShadow = true;
    return mesh;
  }
}

function tree(m: Model, x: number, z: number, h: number) {
  const greens = [0x396638, 0x507e3e, 0x87a346, 0x205c40, 0x47723a, 0x97b548];
  const c = Math.floor(m.random() * greens.length);
  m.cylinder(wood, x, h * 0.29, z, h * 0.049, h * 0.58);
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4,
      size = h * (i === 3 ? 0.245 : 0.195);
    const r = i === 3 ? 0 : h * 0.12;
    m.add(
      foliage,
      greens[(c + (i % 2)) % greens.length],
      x + r * Math.sin(a),
      h * (i === 3 ? 0.76 : 0.58),
      z + r * Math.cos(a),
      size,
      size * 1.33,
      size,
      0,
      a,
      0.22,
    );
  }
}

function shrubs(m: Model, x: number, z: number, length: number, angle = 0) {
  for (let i = 0; i < length; i += 0.17) {
    const r = 0.1 + m.random() * 0.048;
    m.add(
      crown,
      m.random() > 0.5 ? 0x72a334 : 0x97bc45,
      x + i * Math.cos(angle),
      0.09,
      z + i * Math.sin(angle),
      r,
      0.15,
      r,
    );
    if (m.random() > 0.58)
      m.add(crown, 0xffc546, x + i * Math.cos(angle), 0.21, z + i * Math.sin(angle), 0.04, 0.04, 0.04);
  }
}

function wedge(inside: number, outside: number, width: number, height: number) {
  const shape = new T.Shape();
  for (let i = 0; i <= 32; i++) {
    const a = width * (i / 16 - 1);
    const x = outside * Math.sin(a),
      z = -outside * Math.cos(a);
    if (i) shape.lineTo(x, z);
    else shape.moveTo(x, z);
  }
  for (let i = 32; i >= 0; i--) {
    const a = width * (i / 16 - 1);
    shape.lineTo(inside * Math.sin(a), -inside * Math.cos(a));
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: height,
    bevelSegments: 2,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  }).rotateX(-Math.PI / 2);
}

function landscape(id: EcosystemUnitId) {
  const m = new Model();
  m.add(wedge(1.94, 5.29, 0.576, 0.37), 0xae7240, 0, -0.54, 0);
  m.add(wedge(1.91, 5.32, 0.582, 0.085), ivory, 0, -0.185, 0);
  m.add(wedge(1.92, 5.31, 0.58, 0.055), grass, 0, -0.08, 0);
  m.add(wedge(1.91, 5.32, 0.579, 0.013), 0xf6c464, 0, -0.438, 0);
  for (let i = 0; i < 165; i++) {
    const r = 2.13 + m.random() * 3.07,
      a = (m.random() - 0.5) * 1.099;
    const x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (Math.abs(x) < 0.34 || (Math.abs(x) < 1.46 && z > 2.7 && z < 4.77)) continue;
    const h = 0.018 + m.random() * 0.063;
    m.add(blade, i % 3 ? 0x89ac45 : 0xc1c950, x, h / 2, z, 0.014, h, 0.009, 0.25);
  }
  m.block(concrete, 0, 0.012, 2.56, 0.56, 0.035, 1.26);
  m.block(concrete, 0, 0.012, 4.85, 0.62, 0.035, 0.9);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const r = 2.23 + i * 0.445,
        a = side * (0.491 - 0.044 * m.random());
      tree(m, r * Math.sin(a), r * Math.cos(a), 0.43 + m.random() * 0.43);
    }
    for (let i = 0; i < 18; i++) {
      const a = side * (0.1 + i * 0.025);
      m.add(crown, i % 3 ? 0x689b44 : 0xa6c74c, 5.1 * Math.sin(a), 0.066, 5.1 * Math.cos(a), 0.11, 0.12, 0.115);
    }
    tree(m, side * 1.81, 4.56, 0.73);
    tree(m, side * 1.47, 4.79, 0.52);
    shrubs(m, side * 0.43, 2.24, 0.65, side === 1 ? 0 : Math.PI);
  }
  if (id !== "farm") m.block(concrete, 0, 0.022, 3.75, 2.94, 0.048, 1.96);
  return m;
}

function shed(m: Model, x: number, z: number, w: number, h: number, d: number, roof: number) {
  m.block(ivory, x, h / 2, z, w, h, d);
  m.block(pine, x, 0.105, z, w + 0.02, 0.125, d + 0.02);
  for (const s of [-1, 1]) {
    m.block(windowBlue, x, h * 0.67, z + (s * d) / 2, w * 0.93, h * 0.27, 0.025);
    for (let i = -3; i <= 3; i++)
      m.block(trim, x + (i * w) / 7.7, h * 0.65, z + s * (d / 2 + 0.018), 0.035, h * 0.42, 0.03);
    m.add(box, roof, x, h + 0.07, z + s * d * 0.25, w + 0.16, 0.065, d * 0.58, s * 0.32);
    for (let i = -6; i <= 6; i++)
      m.add(box, 0xffffff, x + (i * w) / 12, h + 0.104, z + s * d * 0.25, 0.009, 0.012, d * 0.565, s * 0.32);
  }
  m.block(trim, x, h + 0.08 + d * 0.08, z, w + 0.16, 0.055, 0.062);
}

function silo(m: Model, x: number, z: number, h: number, r: number) {
  m.cylinder(steel, x, h / 2, z, r, h);
  m.add(cone, 0xc7d4d1, x, h + r * 0.23, z, r * 1.06, r * 0.47, r * 1.06);
  for (let i = 0; i < 6; i++)
    m.cylinder(i === 0 ? slate : 0x889fa2, x, 0.09 + (i * (h - 0.12)) / 5, z, r + 0.012, 0.027);
  m.cylinder(pine, x, h + r * 0.5, z, 0.048, 0.06);
  for (let i = 0; i < 8; i++) m.block(slate, x, 0.16 + i * h * 0.105, z + r, 0.12, 0.012, 0.025);
  for (const s of [-1, 1]) m.cylinder(slate, x + 0.056 * s, h * 0.5, z + r, 0.012, h);
}

function feedMill(m: Model) {
  shed(m, -0.48, 3.98, 1.76, 0.71, 0.88, teal);
  m.block(trim, -0.55, 0.98, 3.21, 1.1, 1.96, 0.86);
  m.block(teal, -0.55, 1.98, 3.21, 1.18, 0.1, 0.92);
  m.block(pine, -0.55, 1.3, 3.21, 1.11, 0.16, 0.88);
  m.block(teal, -0.8, 2.14, 3.19, 0.52, 0.24, 0.6);
  // The service side faces the viewer as the mill rises at the back of the ring.
  m.block(pine, -0.55, 0.19, 2.775, 1.11, 0.33, 0.03);
  for (let i = 0; i < 6; i++) {
    const x = -0.96 + i * 0.163;
    m.block(windowBlue, x, 0.96, 2.774, 0.133, 0.29, 0.025);
    m.block(trim, x, 1, 2.752, 0.13, 0.018, 0.018);
  }
  for (const x of [-0.96, -0.13]) m.block(ivory, x, 0.774, 2.751, 0.049, 0.86, 0.05);
  for (let i = 0; i < 4; i++) m.block(steel, -0.25, 2.06, 2.95 + i * 0.143, 0.16, 0.075, 0.085);
  for (const side of [-1, 1]) {
    m.block(windowBlue, -0.55 + side * 0.55, 1.43, 3.2, 0.02, 0.69, 0.56);
    for (let i = 0; i < 4; i++) m.block(trim, -0.55 + side * 0.56, 1.43, 3.01 + i * 0.13, 0.03, 0.72, 0.03);
  }
  for (let i = 0; i < 3; i++) silo(m, 0.27 + i * 0.45, 3.44, 1.17 + 0.12 * i, 0.207);
  m.block(slate, 0.57, 1.81, 3.44, 1.35, 0.09, 0.1);
  for (let i = 0; i < 3; i++) m.cylinder(steel, 0.27 + i * 0.45, 1.58, 3.44, 0.036, 0.48);
  for (let i = 0; i < 3; i++) {
    const x = -0.93 + i * 0.38;
    m.block(slate, x, 0.28, 4.43, 0.29, 0.46, 0.05);
    for (let j = 0; j < 6; j++) m.block(steel, x, 0.1 + j * 0.062, 4.46, 0.24, 0.055, 0.022);
    m.block(gold, x, 0.541, 4.445, 0.32, 0.041, 0.085);
  }
  for (let i = 0; i < 6; i++)
    m.block(0xe6b266, 0.6 + (i % 3) * 0.27, 0.136 + Math.floor(i / 3) * 0.19, 4.23, 0.25, 0.17, 0.35);
}

function farm(m: Model) {
  shed(m, 0, 2.98, 2.05, 0.6, 0.78, 0xc05231);
  m.block(wood, 0, 0.29, 3.387, 0.48, 0.57, 0.05);
  for (const s of [-1, 1]) m.add(box, ivory, 0, 0.3, 3.42, 0.035, 0.68, 0.03, 0, 0, s * 0.69);
  for (const z of [3.66, 4.77]) {
    for (let i = -4; i <= 4; i++) m.block(wood, i * 0.34, 0.156, z, 0.056, 0.315, 0.055);
    for (const y of [0.14, 0.245]) m.block(ivory, 0, y, z, 2.78, 0.045, 0.038);
  }
  for (const s of [-1, 1]) {
    for (const y of [0.14, 0.245]) m.block(ivory, s * 1.36, y, 4.22, 0.034, 0.045, 1.15);
    m.block(wood, s * 1.36, 0.15, 4.22, 0.055, 0.32, 0.06);
  }
  for (let i = 0; i < 3; i++)
    m.add(drum, 0xe1a93d, -0.84 + i * 0.245, 0.13, 3.58, 0.105, 0.2, 0.105, 0, 0, Math.PI / 2);
  shrubs(m, -1.22, 3.41, 0.65);
}

function processing(m: Model) {
  m.block(0xf4f5e9, -0.16, 0.61, 3.45, 2.06, 1.22, 1.18);
  m.block(teal, -0.16, 1.22, 3.45, 2.15, 0.085, 1.28);
  m.block(steel, -0.16, 1.27, 3.45, 2.02, 0.025, 1.13);
  for (let i = 0; i < 3; i++) {
    const x = -0.89 + i * 0.37;
    m.block(trim, x, 1.365, 3.3, 0.31, 0.18, 0.42);
    m.cylinder(slate, x, 1.46, 3.3, 0.115, 0.02);
  }
  for (const s of [-1, 1]) {
    m.block(windowBlue, -0.16, 1, 3.45 + s * 0.59, 2.02, 0.19, 0.03);
    m.block(windowBlue, -0.16 + s * 1.03, 1, 3.45, 0.03, 0.19, 1.19);
    for (let i = -4; i <= 4; i++) m.block(ivory, -0.16 + i * 0.21, 1, 3.45 + s * 0.608, 0.028, 0.2, 0.02);
  }
  m.block(pine, -0.16, 0.78, 4.2, 2.14, 0.065, 0.53);
  for (let i = 0; i < 3; i++) {
    const x = -0.82 + i * 0.62;
    m.block(slate, x, 0.39, 4.055, 0.49, 0.66, 0.06);
    for (let j = 0; j < 7; j++) m.block(0xabc5c2, x, 0.13 + j * 0.08, 4.095, 0.39, 0.07, 0.02);
    m.block(gold, x - 0.26, 0.19, 4.21, 0.032, 0.35, 0.032);
  }
  silo(m, 1.16, 3.76, 0.86, 0.19);
  shrubs(m, -1.4, 3.35, 0.74, Math.PI / 2);
}

function market(m: Model) {
  m.block(wood, 0, 0.545, 3.44, 2.3, 1.02, 1.19);
  for (const side of [-1, 1]) {
    m.block(windowBlue, 0, 0.48, 3.44 + side * 0.6, 2.15, 0.78, 0.032);
    m.block(windowBlue, side * 1.15, 0.48, 3.44, 0.02, 0.78, 1.08);
    for (let i = -3; i <= 3; i++) m.block(0xe3ae69, i * 0.33, 0.48, 3.44 + side * 0.622, 0.039, 0.8, 0.03);
  }
  m.block(pine, 0, 0.98, 4.065, 2.26, 0.25, 0.07);
  m.block(ivory, 0, 1.11, 3.44, 2.48, 0.095, 1.36);
  m.block(grass, 0, 1.18, 3.44, 2.34, 0.045, 1.23);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) m.block(trim, side * 1.17, 0.49, 3.44 + i * 0.192, 0.021, 0.8, 0.028);
    m.block(wood, side * 1.17, 0.94, 3.44, 0.041, 0.15, 1.2);
    for (let j = -6; j <= 6; j++)
      m.add(crown, 0x69943a, j * 0.155, 1.222, 3.44 + side * 0.452, 0.102, 0.087, 0.087);
  }
  for (let i = -2; i <= 2; i++) m.add(box, slate, i * 0.32, 1.24, 3.44, 0.296, 0.037, 0.55, 0.135);
  for (let i = -7; i <= 7; i++) {
    const c = i % 2 ? ivory : 0x389458;
    m.add(box, c, i * 0.15, 0.815, 4.24, 0.15, 0.035, 0.42, 0.28);
    m.block(c, i * 0.15, 0.722, 4.44, 0.15, 0.11, 0.035);
  }
  for (const s of [-1, 1]) {
    m.block(wood, s * 0.7, 0.16, 4.41, 0.71, 0.22, 0.29);
    for (let i = 0; i < 12; i++)
      m.add(
        crown,
        [0xe9491c, 0xffc31a, 0x8dbc41][Math.floor(i / 4)],
        s * 0.7 + ((i % 6) - 2.5) * 0.103,
        0.307,
        4.34 + 0.12 * Math.floor(i / 6),
        0.06,
        0.06,
        0.06,
      );
    shrubs(m, s * 1.29, 3.16, 0.92, Math.PI / 2);
  }
}

function greenhouse(m: Model) {
  const arch = new T.CylinderGeometry(0.5, 0.5, 1.37, 16, 1, false, -Math.PI / 2, Math.PI);
  m.block(0x81bcb4, -0.33, 0.3, 3.41, 1, 0.54, 1.34);
  m.add(arch, 0x93d6cb, -0.33, 0.56, 3.41, 1, 1, 1, -Math.PI / 2);
  for (let i = -3; i <= 3; i++) {
    const z = 3.41 + i * 0.22;
    m.add(new T.TorusGeometry(0.5, 0.02, 4, 14, Math.PI), trim, -0.33, 0.56, z);
    for (const s of [-1, 1]) m.block(trim, -0.33 + s * 0.5, 0.32, z, 0.037, 0.56, 0.032);
  }
  m.block(trim, -0.33, 1.06, 3.41, 0.035, 0.04, 1.37);
  for (const s of [-1, 1]) {
    m.block(teal, -0.33, 0.325, 3.41 + s * 0.692, 0.39, 0.59, 0.044);
    for (let j = -2; j <= 2; j++) m.block(trim, -0.33 + j * 0.191, 0.59, 3.41 + s * 0.696, 0.021, 0.44, 0.02);
  }
  for (let i = 0; i < 2; i++) silo(m, 0.69 + i * 0.44, 3.36, 0.67, 0.19);
  for (let i = 0; i < 3; i++) {
    m.block(wood, 0, 0.075, 4.21 + i * 0.2, 2.51, 0.1, 0.18);
    shrubs(m, -1.14, 4.21 + i * 0.2, 2.33);
  }
}

export function makeIsland(id: EcosystemUnitId, material: T.Material) {
  const land = landscape(id),
    works = new Model();
  ({ feed: feedMill, farm, food: processing, mart: market, bio: greenhouse })[id](works);
  const ground = land.mesh(material);
  const building = works.mesh(material);
  return { ground, building };
}

export function makeBase(material: T.Material) {
  const m = new Model();
  for (const [r, y, h, c] of [
    [6.19, -0.83, 0.27, 0x87522e],
    [6.24, -0.63, 0.23, 0xd6ae7a],
    [6.26, -0.5, 0.05, gold],
    [6.24, -0.36, 0.23, 0xf5d8a1],
    [6.18, -0.21, 0.1, ivory],
    [6.105, -0.175, 0.095, 0x52646b],
    [5.51, -0.145, 0.06, ivory],
  ]) {
    m.add(new T.CylinderGeometry(r, r, h, 128), c, 0, y, 0);
  }
  for (let i = 0; i < 104; i++) {
    const angle = (TAU * i) / 104;
    m.block(0xfff4ce, 5.83 * Math.sin(angle), -0.12, 5.83 * Math.cos(angle), 0.162, 0.012, 0.023, angle);
  }
  m.band(0xffe4a0, 6.195, -0.15, 0.027);
  m.band(ivory, 5.55, -0.12, 0.025);
  return m.mesh(material);
}

export function makeBridge(material: T.Material) {
  const m = new Model();
  m.block(wood, 0, 0.016, 0, 0.59, 0.085, 0.91);
  for (let i = -5; i <= 5; i++) m.block(0xf1c789, 0, 0.066, i * 0.08, 0.63, 0.03, 0.069);
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) m.cylinder(wood, s * 0.28, 0.13, i * 0.204, 0.019, 0.24);
    m.block(ivory, s * 0.28, 0.235, 0, 0.048, 0.044, 0.88);
  }
  return m.mesh(material);
}

export function makeHub(material: T.Material) {
  const m = new Model();
  m.cylinder(0xc48a51, 0, -0.21, 0, 1.42, 0.4);
  m.cylinder(ivory, 0, 0.035, 0, 1.44, 0.09);
  m.band(0xe0a432, 1.41, 0.087, 0.028);
  m.cylinder(grass, 0, 0.103, 0, 1.16, 0.081);
  m.cylinder(trim, 0, 0.17, 0, 0.94, 0.09);
  m.cylinder(pine, 0, 0.248, 0, 0.8, 0.08);
  m.band(gold, 0.78, 0.28, 0.034);
  for (let i = 0; i < 5; i++) {
    const angle = (TAU * i) / 5;
    m.block(concrete, 1.04 * Math.sin(angle), 0.145, 1.04 * Math.cos(angle), 0.5, 0.026, 0.59, angle);
    for (let j = -1; j <= 1; j++) {
      const a = angle + Math.PI / 5 + j * 0.155;
      m.add(crown, j ? 0x569334 : 0x9fc448, 1.15 * Math.sin(a), 0.193, 1.15 * Math.cos(a), 0.145, 0.159, 0.145);
    }
  }
  return m.mesh(material);
}

export function makeSprout(material: T.Material) {
  const m = new Model();
  m.cylinder(pine, 0, 0.33, 0, 0.037, 0.68);
  for (const s of [-1, 1]) {
    const shape = new T.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(-0.47, 0.41, -0.15, 0.78, 0, 1.01);
    shape.bezierCurveTo(0.41, 0.53, 0.31, 0.19, 0, 0);
    const leaf = new T.ExtrudeGeometry(shape, {
      depth: 0.067,
      bevelSegments: 2,
      bevelThickness: 0.032,
      bevelSize: 0.021,
    });
    m.add(
      leaf,
      s === 1 ? 0x2e8941 : 0xa0c336,
      0,
      s === 1 ? 0.44 : 0.26,
      0,
      s === 1 ? 1 : 0.82,
      s === 1 ? 1 : 0.83,
      1,
      0,
      0,
      -s * 0.79,
    );
    m.add(box, 0xe0ee8b, 0.25 * s, s === 1 ? 0.69 : 0.5, 0.104, 0.019, 0.68, 0.021, 0, 0, -s * 0.78);
  }
  m.add(new T.TorusGeometry(0.94, 0.027, 6, 64), gold, 0, 0.76, -0.11);
  return m.mesh(material);
}

export function makeTruck(material: T.Material, cab: number) {
  const m = new Model();
  m.block(slate, 0, 0.095, 0, 0.67, 0.077, 0.24);
  m.block(cab, 0.224, 0.206, 0, 0.212, 0.236, 0.246);
  m.block(windowBlue, 0.24, 0.254, 0, 0.195, 0.093, 0.253);
  m.block(trim, -0.128, 0.253, 0, 0.45, 0.283, 0.268);
  m.block(cab, -0.128, 0.213, 0, 0.452, 0.048, 0.274);
  m.block(slate, 0.339, 0.132, 0, 0.031, 0.047, 0.245);
  for (const s of [-1, 1]) {
    m.block(ivory, 0.348, 0.19, s * 0.084, 0.025, 0.039, 0.051);
    m.block(0xe63715, -0.36, 0.154, s * 0.091, 0.021, 0.039, 0.034);
  }
  for (const x of [-0.226, 0.22]) {
    m.add(pole, 0x233135, x, 0.07, 0, 0.077, 0.287, 0.077, Math.PI / 2);
    m.add(pole, steel, x, 0.07, 0, 0.039, 0.3, 0.039, Math.PI / 2);
  }
  return m.mesh(material);
}

export function makeAnimal(material: T.Material, pig: boolean) {
  const m = new Model();
  if (pig) {
    m.add(ball, 0xf5ad91, 0, 0.144, 0, 0.195, 0.121, 0.102);
    m.add(new T.TorusGeometry(0.028, 0.008, 4, 10, 5.4), 0xd1816c, -0.196, 0.182, 0);
    m.add(ball, 0xf6b496, 0.159, 0.149, 0, 0.107, 0.108, 0.107);
    m.add(pole, 0xe38374, 0.255, 0.132, 0, 0.053, 0.05, 0.053, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      m.add(cone, 0xe59381, 0.156, 0.243, s * 0.066, 0.045, 0.092, 0.053, s * 0.42);
      m.add(ball, 0x28231d, 0.221, 0.18, s * 0.076, 0.012, 0.012, 0.012);
      m.add(ball, 0x754031, 0.281, 0.136, s * 0.019, 0.009, 0.012, 0.008);
      for (const x of [-0.115, 0.115]) m.cylinder(0xd58a6e, x, 0.055, s * 0.057, 0.025, 0.11);
    }
  } else {
    m.add(ball, ivory, 0, 0.075, 0, 0.087, 0.064, 0.06);
    m.add(ball, trim, 0.058, 0.143, 0, 0.042, 0.065, 0.042);
    m.add(crown, 0xe85622, 0.058, 0.205, 0, 0.032, 0.033, 0.034);
    m.add(crown, gold, 0.106, 0.15, 0, 0.028, 0.015, 0.021);
    for (const s of [-1, 1]) {
      m.add(ball, 0x272721, 0.076, 0.156, s * 0.036, 0.008, 0.008, 0.008);
      m.cylinder(gold, 0, 0.021, s * 0.022, 0.009, 0.042);
    }
    m.add(crown, slate, -0.082, 0.115, 0, 0.049, 0.068, 0.034, 0, 0, 0.52);
  }
  return m.mesh(material);
}

export function makeVisitor(material: T.Material, shirt: number) {
  const m = new Model();
  m.cylinder(shirt, 0, 0.158, 0, 0.051, 0.128);
  m.add(ball, 0xd39a6c, 0, 0.254, 0, 0.044, 0.05, 0.044);
  m.cylinder(0xd3a750, 0, 0.297, 0, 0.068, 0.017);
  for (const s of [-1, 1]) m.cylinder(slate, s * 0.024, 0.055, 0, 0.016, 0.11);
  return m.mesh(material);
}
