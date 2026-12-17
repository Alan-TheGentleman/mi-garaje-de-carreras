import * as THREE from './three.module.js';
import { grades } from './contest.mjs';

const step = 0.5;
const laneWidth = 3.5;
const edge = 2 * laneWidth;
const cream = 0xfff8dd;
const ink = 0x18263e;

// A straight launch, alternating hairpins and a short run-out. Ease the
// steering at both ends of a turn so even the inside lane rolls in smoothly.
function route(snow, grade) {
  const sections = snow ? [24, 66, 32, 58, 18, 74, 30] : [20, 60, 16, 60, 16, 60, 16, 60, 20];
  const samples = [];
  let x = 0;
  let z = 0;
  let heading = snow ? Math.PI : 0;
  let turn = snow ? -1 : 1;
  function record(angle) {
    const mid = (heading + angle) / 2;
    x += step * Math.cos(mid);
    z += step * Math.sin(mid);
    samples.push({ x, z, angle });
    heading = angle;
  }
  record(heading);
  sections.forEach((length, i) => {
    const start = heading;
    for (let j = 1; j <= length / step; j++) {
      const t = j * step / length;
      const bend = i % 2 ? turn * Math.PI * t * t * (3 - 2 * t) : 0;
      record(start + bend);
    }
    if (i % 2) turn *= -1;
  });

  const total = (samples.length - 1) * step;
  const run = total - 12;
  function point(distance, offset = 0) {
    const i = Math.min(Math.floor(distance / step), samples.length - 2);
    const a = samples[i];
    const b = samples[i + 1];
    const t = distance / step - i;
    const angle = THREE.MathUtils.lerp(a.angle, b.angle, t);
    return {
      x: THREE.MathUtils.lerp(a.x, b.x, t) - offset * Math.sin(angle),
      y: (total - distance) * grade,
      z: THREE.MathUtils.lerp(a.z, b.z, t) + offset * Math.cos(angle),
      angle,
    };
  }
  return { point, total, run };
}

function ribbon({ point, total, run }, snow) {
  const positions = [];
  const colors = [];
  const color = new THREE.Color();
  const rail = snow ? 0x00bcd4 : 0xff5441;
  const side = snow ? 0x3056ae : 0xd33938;
  const track = snow ? [0x455b91, 0x506ba2] : [0x485166, 0x535e74];
  const finish = run + 7;

  for (let s = 0; s < total; s += step) {
    const a = point(s);
    const b = point(s + step);
    function vertex(p, offset, h) {
      positions.push(p.x - offset * Math.sin(p.angle), p.y + h, p.z + offset * Math.cos(p.angle));
      colors.push(color.r, color.g, color.b);
    }
    function strip(left, right, paint, low = 0, high = low) {
      color.set(paint);
      vertex(a, left, low);
      vertex(a, right, high);
      vertex(b, right, high);
      vertex(b, right, high);
      vertex(b, left, low);
      vertex(a, left, low);
    }
    if (s >= finish && s < finish + 2) {
      for (let j = -edge; j < edge; j++) {
        strip(j, j + 1, (j + Math.floor(s)) % 2 ? ink : cream);
      }
    } else if (s === 8) {
      strip(-edge, edge, 0xffda38);
    } else {
      for (let lane = 0; lane < 4; lane++) {
        const left = lane * laneWidth - edge;
        strip(left, left + laneWidth, track[lane % 2]);
        if (lane && s % 4 < 2.5) strip(left - 0.11, left + 0.11, cream, 0.025);
      }
    }
    for (const sign of [-1, 1]) {
      const inner = sign * edge;
      const outer = sign * (edge + 0.65);
      strip(inner, inner, rail, 0, 0.52);
      strip(inner, outer, s % 4 < 2 ? cream : rail, 0.52);
      strip(outer, outer, side, 0.52, -1.1);
    }
    strip(-edge - 0.65, edge + 0.65, side, -1.1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

// Bake wind streaks and soft contact shadows into the slope once. This keeps
// the shadows flush with the snow without shadow maps or extra draw calls.
function snowSurface(hill, contacts) {
  const size = 512;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const drift = row + 4 * Math.sin(col * 0.07 + row * 0.04);
      const light = 0.5 + 0.3 * Math.sin(drift * 0.35) + 0.2 * Math.sin(drift * 1.2 + col * 0.19);
      const i = (row * size + col) * 4;
      pixels[i] = 146 + 80 * light;
      pixels[i + 1] = 200 + 50 * light;
      pixels[i + 2] = 255;
      pixels[i + 3] = 255;
    }
  }

  const { width, height } = hill.geometry.parameters;
  for (const [x, y, z, radius] of contacts) {
    const center = hill.worldToLocal(new THREE.Vector3(x, y, z));
    const u = (center.x / width + 0.5) * size - 0.5;
    const v = (center.y / height + 0.5) * size - 0.5;
    const rx = radius * size / width;
    const ry = radius * size / height;
    for (let row = Math.ceil(v - ry); row <= v + ry; row++) {
      for (let col = Math.ceil(u - rx); col <= u + rx; col++) {
        const distance = ((col - u) / rx) ** 2 + ((row - v) / ry) ** 2;
        if (distance >= 1) continue;
        const shade = 0.8 * (1 - distance) ** 2;
        const i = (row * size + col) * 4;
        pixels[i] *= 1 - shade;
        pixels[i + 1] *= 1 - shade * 0.85;
        pixels[i + 2] *= 1 - shade * 0.5;
      }
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map });
}

function landscape(group, { point, total, run }, snow) {
  const posts = [];
  const cones = [];
  const stones = [];
  const blocks = [];
  const accent = snow ? 0x007ed1 : 0xff6042;
  const contacts = [];
  const depth = point(total).z;
  const slope = point(0).y / depth;
  const ground = z => (depth - z) * slope - (snow ? 24 : 16);
  const hill = new THREE.Mesh(new THREE.PlaneGeometry(360, 420), null);
  hill.rotation.x = Math.atan(slope) - Math.PI / 2;
  hill.position.set(0, ground(depth / 2), depth / 2);
  group.add(hill);

  for (let s = 2; s < total; s += 9) {
    for (const sign of [-1, 1]) {
      const { x, y, z } = point(s, sign * 5.6);
      const h = y - ground(z);
      if (snow) contacts.push([x, ground(z), z, 3.6]);
      posts.push([x, y - 0.7 - h / 2, z, 0.76, h, 0.76, cream]);
      posts.push([x, y - 2, z, 1.1, 2, 1.1, accent]);
    }
  }

  // Paired pennants mark the launch; checkered flags flank the line
  // instead of an overhead gantry that would hide the photo finish.
  for (const s of [8, run + 7]) {
    for (const sign of [-1, 1]) {
      const { x, y, z } = point(s, sign * 7.4);
      posts.push([x, y + 2.4, z, 0.16, 5, 0.16, cream]);
      stones.push([x, y + 5, z, 0.36, 0.36, 0.36, 0xffc72b]);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 3; j++) {
          const paint = s === 8 ? accent : (i + j) % 2 ? ink : cream;
          blocks.push([x + 0.35 + i * 0.7, y + 4.4 - j * 0.7, z, 0.7, 0.7, 0.15, paint]);
        }
      }
    }
  }

  function tree(x, z, h) {
    const y = ground(z);
    if (snow) contacts.push([x, y, z, h * 0.8]);
    posts.push([x, y, z, 0.55, h, 0.55, 0x995435]);
    cones.push([x, y + h * 0.56, z, h * 0.34, h * 0.75, h * 0.34, snow ? 0x147e89 : 0x20985a]);
    cones.push([x, y + h * 0.84, z, h * 0.26, h * 0.65, h * 0.26, snow ? 0xfaffff : 0x48cb64]);
    if (!snow) {
      for (let i = 0; i < 3; i++) {
        stones.push([x + i - 1, y + h * 0.52 + i % 2, z + h * 0.19, 0.52, 0.52, 0.52, 0xff5434]);
      }
    }
  }

  for (let s = 0; s < total; s += 6) {
    for (const sign of [-1, 1]) {
      const { x, z } = point(s, sign * (11.5 + s % 5));
      tree(x, z, 5 + (s / 3 + sign) % 5);
      if (snow) contacts.push([x + 3, ground(z), z, 5]);
      stones.push([x + 3, ground(z), z, 2.4, 2.5, 2, snow ? 0x98badd : 0x57b961]);
    }
  }
  for (let i = -2; i < 6; i++) {
    for (const sign of [-1, 1]) {
      const x = sign * (60 + 6 * Math.cos(i)) + (snow ? -10 : 10);
      const z = i * 28;
      const y = ground(z);
      const height = 28 + 9 * Math.sin(i * 5);
      if (snow) contacts.push([x, y, z, 26]);
      cones.push([x, y, z, 21, height * 2, 21, snow ? 0x7197c7 : 0x2cab85]);
      cones.push([x, y + height * 0.82, z, 7.8, height * 0.37, 7.8, snow ? 0xffffff : 0xb8ed60]);
    }
  }

  hill.material = snow ? snowSurface(hill, contacts) : new THREE.MeshLambertMaterial({ color: 0x88d768 });
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  function batch(geometry, pieces) {
    const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
    const matrix = new THREE.Matrix4();
    pieces.forEach(([x, y, z, width, height, depth, color], i) => {
      matrix.makeScale(width, height, depth).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(color));
    });
    group.add(mesh);
  }
  batch(new THREE.CylinderGeometry(1, 1, 1, 8), posts);
  batch(new THREE.ConeGeometry(1, 1, 8), cones);
  batch(new THREE.IcosahedronGeometry(), stones);
  batch(new THREE.BoxGeometry(), blocks);
}

export function makeDownhill(index) {
  const snow = index === 1;
  const course = route(snow, grades[index]);
  const group = new THREE.Group();
  group.add(ribbon(course, snow));
  landscape(group, course, snow);

  function place(car, lane, progress) {
    const s = 6 + progress * course.run;
    const offset = (lane - 1.5) * laneWidth;
    const p = course.point(s, offset);
    const a = course.point(s - 1, offset);
    const b = course.point(s + 1, offset);
    const pitch = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
    car.position.set(p.x, p.y + 0.06, p.z);
    car.rotation.set(0, -p.angle, pitch, 'YXZ');
    car.scale.setScalar(0.96);
  }

  function frame(camera, aspect, progress) {
    // Stay on the valley side rather than spinning the camera at every
    // switchback. Aim about half the maximum pack spread behind the leader.
    const s = 6 + progress * course.run;
    const p = course.point(s - 2 * Math.min(1, progress * 12));
    const radius = Math.max(12, 13 / aspect) / Math.tan(Math.PI / 9);
    camera.aspect = aspect;
    camera.fov = 40;
    camera.position.set(p.x + radius * 0.15, p.y + radius * 0.81, p.z + radius * 0.57);
    camera.lookAt(p.x, p.y, p.z);
    camera.updateProjectionMatrix();
  }

  return { group, place, frame };
}
