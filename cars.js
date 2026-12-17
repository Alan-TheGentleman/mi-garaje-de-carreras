import * as THREE from './three.module.js';

const tau = Math.PI * 2;
const ink = '#101827';
const gold = '#ffcb36';
const steel = '#9bafbf';
const rubber = '#202330';

// Round the longitudinal creases, keeping the bumper faces at the end stations.
function rounded(stations) {
  const result = [stations[0]];
  for (let i = 1; i < stations.length; i++) {
    for (const t of [0.25, 0.75]) {
      result.push(stations[i].map((n, k) => THREE.MathUtils.lerp(stations[i - 1][k], n, t)));
    }
  }
  result.push(stations.at(-1));
  return result;
}

// Sample the same superellipse as shell, interpolating between its actual rings.
function panel(stations, power = 0.48) {
  function section(x) {
    const i = stations.findIndex(row => row[0] >= x);
    if (i <= 0) return stations[i === 0 ? 0 : stations.length - 1];
    const a = stations[i - 1], b = stations[i];
    return a.map((n, k) => THREE.MathUtils.lerp(n, b[k], (x - a[0]) / (b[0] - a[0])));
  }
  const edge = t => Math.max(0, 1 - Math.abs(t) ** (2 / power)) ** (power / 2);
  return {
    top(x, z) {
      const [, low, high, width] = section(x);
      return [x, (low + high + (high - low) * edge(z / width)) / 2 + 0.009, z];
    },
    side(x, y, sign) {
      const [, low, high, width] = section(x);
      return [x, y, sign * (width * edge((2 * y - low - high) / (high - low)) + 0.009)];
    }
  };
}

// Each station along the car specifies x, bottom, top and half-width.
// A rounded rectangular section keeps broad toy-like panels between the curves.
function shell(stations, power = 0.48) {
  const points = [], indices = [];
  const curve = v => Math.sign(v) * Math.abs(v) ** power;
  stations.forEach(([x, bottom, top, width], i) => {
    for (let j = 0; j < 32; j++) {
      const a = tau * j / 32;
      points.push(x, (top + bottom + (top - bottom) * curve(Math.cos(a))) / 2,
        width * curve(Math.sin(a)));
      if (!i) continue;
      const k = i * 32 + j, next = i * 32 + (j + 1) % 32;
      indices.push(k - 32, next - 32, k, k, next - 32, next);
    }
  });
  const end = (stations.length - 1) * 32;
  for (let j = 1; j < 31; j++) {
    indices.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fill();
}

function label(ctx, text, size, fill, border = ink) {
  ctx.font = `italic 1000 ${size}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = border;
  ctx.strokeText(text, 256, 134, 465);
  ctx.fillStyle = fill;
  ctx.fillText(text, 256, 134, 465);
}

function eyes(ctx, sport, blue) {
  const brow = sport ? 186 : blue ? 46 : 84;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(6, 218);
  ctx.lineTo(32, 39);
  ctx.quadraticCurveTo(36, 8, 65, 16);
  ctx.quadraticCurveTo(256, brow, 447, 16);
  ctx.quadraticCurveTo(476, 8, 480, 39);
  ctx.lineTo(506, 218);
  ctx.quadraticCurveTo(510, 237, 481, 240);
  ctx.quadraticCurveTo(256, 258, 31, 240);
  ctx.closePath();
  ctx.fill();
  ctx.clip();
  ctx.lineWidth = 19;
  ctx.strokeStyle = ink;
  const glass = ctx.createLinearGradient(0, 30, 0, 230);
  glass.addColorStop(0, '#9ab9d4');
  glass.addColorStop(0.48, '#ffffff');
  glass.addColorStop(1, '#e1f3ff');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.stroke();
  const iris = ctx.createLinearGradient(0, 80, 0, 220);
  iris.addColorStop(0, '#0a2151');
  iris.addColorStop(1, sport ? '#20e4ff' : blue ? '#55ebbe' : '#48baff');
  for (const center of [179, 333]) {
    const x = center + (blue ? 14 : sport ? 0 : -9);
    oval(ctx, x, 146, 52, 84, ink);
    oval(ctx, x, 146, 48, 77, iris);
    oval(ctx, x - 5, 147, 32, 58, '#070c19');
    oval(ctx, x - 17, 114, 13, 21, 'white');
    oval(ctx, x + 12, 169, 5, 9, 'white');
  }
}

function smile(ctx) {
  ctx.fillStyle = '#391427';
  ctx.fill(new Path2D('M8 57 Q240 190 504 24 Q300 446 8 57'));
  ctx.fillStyle = 'white';
  ctx.fill(new Path2D('M40 84 Q260 192 473 57 Q280 322 40 84'));
}

function sponsor(ctx, blue) {
  ctx.translate(256, 128);
  ctx.rotate(-0.15);
  ctx.translate(-256, -128);
  if (!blue) {
    oval(ctx, 256, 128, 200, 116, gold);
    oval(ctx, 256, 128, 194, 109, '#a91b24');
  }
  ctx.fillStyle = gold;
  ctx.fill(new Path2D('M50 178 L453 178 L142 206 Z'));
  label(ctx, 'Rust-eze', 112, gold, blue ? '#102579' : '#791927');
}

function livery(ctx, sport, blue) {
  ctx.fillStyle = sport ? '#00c6fa' : blue ? '#f74e31' : '#ff8116';
  ctx.fill(new Path2D('M0 221 L180 22 L165 98 L505 2 L326 170 L348 112 Z'));
  ctx.fillStyle = sport ? '#2368dd' : gold;
  ctx.fill(new Path2D('M30 202 L163 48 L151 114 L474 16 L312 146 L322 103 Z'));
  label(ctx, sport ? 'XSDO' : '95', sport ? 132 : 188, 'white');
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = [gold, 'white', '#ed4056'][i % 3];
    ctx.fillRect(26 + i * 35, 229, 30, 12);
  }
}

// A single shared face per style keeps the small hardware to one draw per wheel.
function wheelFace(ctx, style, accent) {
  ctx.translate(128, 128);
  const circle = (r, color) => oval(ctx, 0, 0, r, r, color);
  circle(128, rubber);
  circle(115, style === 1 ? 'white' : accent);
  circle(style === 1 ? 93 : 111, rubber);
  circle(85, accent);
  circle(76, ink);
  circle(63, '#566375');
  circle(54, '#212633');
  for (let i = 0; i < 20; i++) {
    oval(ctx, 59, 0, 3, 3, ink);
    ctx.rotate(tau / 20);
  }
  const count = [8, 5, 3][style];
  const spoke = new Path2D([
    'M-6 0 L-9 -78 H9 L6 0Z',
    'M-10 0 L-19 -76 H19 L10 0Z',
    'M-15 0 Q-44 -33 -28 -75 L16 -80 Q-1 -44 20 0Z'
  ][style]);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = accent;
    ctx.fill(spoke);
    ctx.fillStyle = '#ffffff88';
    ctx.fillRect(-6, -72, 4, 48);
    ctx.rotate(tau / count);
  }
  circle(29, ink);
  for (let i = 0; i < 5; i++) {
    oval(ctx, 22, 0, 4, 4, steel);
    ctx.rotate(tau / 5);
  }
}

export function makeCar(index, color) {
  const car = new THREE.Group();
  const blue = index === 1, sport = index === 2, shark = index === 3;
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.19, metalness: 0.16 });
  car.userData.paint = hex => paint.color.set(hex);
  const finishes = new Map();
  function part(geometry, finish, x = 0, y = 0, z = 0) {
    if (typeof finish === 'string') {
      if (!finishes.has(finish)) finishes.set(finish, new THREE.MeshStandardMaterial({
        color: finish, roughness: finish === rubber ? 0.88 : 0.38,
        metalness: finish === steel ? 0.55 : 0.08
      }));
      finish = finishes.get(finish);
    }
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    car.add(mesh);
    return mesh;
  }
  function bar(x, y, z, length, height, width, finish, tilt = 0) {
    const mesh = part(new THREE.BoxGeometry(length, height, width), finish, x, y, z);
    mesh.rotation.z = tilt;
    return mesh;
  }
  function bead(x, y, z, rx, ry, rz, finish) {
    const mesh = part(new THREE.SphereGeometry(1, 20, 12), finish, x, y, z);
    mesh.scale.set(rx, ry, rz);
    return mesh;
  }

  function artwork(draw, width = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = 256;
    draw(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  // Place artwork on curved panels. u runs left to right as seen from outside.
  function decal(draw, surface) {
    const map = artwork(draw);
    const patch = new THREE.PlaneGeometry(1, 1, 24, 12);
    const { position, uv } = patch.attributes;
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, ...surface(uv.getX(i), uv.getY(i)));
    }
    patch.computeVertexNormals();
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    const mesh = part(patch, material);
    mesh.castShadow = false;
    return mesh;
  }

  // Keep the three sets attached for scene traversal and disposal. Swapping
  // only changes visibility; the tire, axle caps and tread never move.
  const wheels = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  const wings = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  car.add(...wheels, ...wings);
  car.userData.setParts = (wheel, wing) => {
    wheels.forEach((group, i) => { group.visible = i === wheel; });
    wings.forEach((group, i) => { group.visible = i === wing; });
  };
  car.userData.setParts(0, 0);

  const radius = shark ? 0.68 : 0.43;
  const track = shark ? 0.89 : 0.84;
  const half = shark ? 0.28 : 0.165;
  const hub = shark ? '#137dff' : sport ? '#626a81' : blue ? '#ed3549' : '#bd1727';
  const outer = shark ? 0.63 : radius;
  const tire = new THREE.LatheGeometry([
    [0, -half], [outer - 0.06, -half], [outer - 0.015, -half + 0.02],
    [outer, -half + 0.06], [outer, half - 0.06], [outer - 0.015, half - 0.02],
    [outer - 0.06, half], [0, half]
  ].map(p => new THREE.Vector2(...p)), 36);
  const disk = new THREE.CircleGeometry(outer - 0.045, 40);
  const rims = [hub, gold, '#32eeff'].map((accent, style) => {
    const map = artwork(ctx => wheelFace(ctx, style, accent), 256);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.3, metalness: 0.24 });
  });
  const lip = new THREE.TorusGeometry(radius * 0.57, radius * 0.038, 6, 32);
  for (const side of [-1, 1]) {
    for (const axle of [-1, 1]) {
      const x = axle * (shark ? 1.27 : 1.23);
      const z = side * track, face = z + side * half;
      part(tire, rubber, x, radius, z).rotation.x = Math.PI / 2;
      for (const [i, group] of wheels.entries()) {
        const wheel = part(disk, rims[i], x, radius, face + side * 0.005);
        wheel.rotation.y = side < 0 ? Math.PI : 0;
        group.add(wheel);
      }
      part(lip, steel, x, radius, face + side * 0.009);
      bead(x, radius, face + side * 0.016, 0.057, 0.057, 0.033, steel);
      if (shark) {
        const tread = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.08, 0.58), finishes.get(rubber), 22);
        for (let i = 0; i < tread.count; i++) {
          const a = tau * i / tread.count;
          const matrix = new THREE.Matrix4().makeRotationZ(a);
          matrix.setPosition(x - 0.64 * Math.sin(a), radius + 0.64 * Math.cos(a), z);
          tread.setMatrixAt(i, matrix);
        }
        car.add(tread);
      }
    }
  }

  if (shark) {
    bar(0, 1.03, 0, 3.08, 0.33, 1.08, ink);
    for (const side of [-1, 1]) {
      for (const angle of [-0.39, 0.39]) bar(0, 0.92, side * 0.57, 2.26, 0.075, 0.08, steel, angle);
      for (let i = 0; i < 4; i++) bar(-0.49 + i * 0.12, 1.31, side * 0.61, 0.075, 0.45, 0.08, steel, 0.33);
    }
    const head = rounded([
      [-1.59, 1.63, 1.84, 0.15], [-0.75, 1.43, 2.01, 0.59],
      [0.26, 1.41, 2.2, 0.79], [0.83, 1.55, 2.16, 0.78],
      [1.32, 1.68, 2.08, 0.73], [1.77, 1.76, 2.01, 0.53], [1.96, 1.79, 1.9, 0.23]
    ]);
    const skin = panel(head, 0.72);
    part(shell(head, 0.72), paint);
    part(shell(rounded([[-1.21, 1.42, 1.66, 0.29], [0.4, 1.31, 1.67, 0.71],
      [1.24, 1.39, 1.55, 0.69], [1.72, 1.46, 1.61, 0.54], [1.87, 1.53, 1.61, 0.26]])), '#d5e3eb');
    const jaw = rounded([[0.66, 1.51, 1.67, 0.69], [1.29, 1.46, 1.82, 0.71],
      [1.72, 1.54, 1.87, 0.54], [1.9, 1.56, 1.84, 0.22]]);
    part(shell(jaw), '#38182b');
    function fin(points, z, thickness, finish = paint) {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      return part(new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelSegments: 2,
        bevelSize: 0.025, bevelThickness: 0.025 }), finish, 0, 0, z - thickness / 2);
    }
    wings[0].add(fin([[-0.59, 1.95], [-0.63, 2.45], [-0.72, 2.72],
      [-0.47, 2.62], [-0.28, 2.49], [0.11, 2.08]], 0, 0.13));
    for (const z of [-0.26, 0.26]) {
      wings[1].add(fin([[-0.65, 1.93], [-1, 2.54], [-0.56, 2.44], [0.1, 2.03]], z, 0.08, gold));
    }
    for (let i = 0; i < 3; i++) {
      const x = -1 + i * 0.43, y = 1.87 + i * 0.095;
      wings[2].add(fin([[x, y], [x - 0.1, y + 0.36 + i * 0.12], [x + 0.48, y]], 0, 0.15, ink));
    }
    fin([[-1.41, 1.73], [-1.97, 2.35], [-1.83, 1.77], [-1.96, 1.27]], 0, 0.1);
    const mouth = panel(jaw);
    const teeth = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6),
      new THREE.MeshStandardMaterial({ color: '#fff9e6' }), 28);
    let tooth = 0;
    for (const side of [-1, 1]) {
      fin([[-0.82, 1.42], [-0.16, 1.68], [0.15, 1.62]], side * 0.83, 0.51);
      bead(0.85, 1.92, side * 0.736, 0.21, 0.115, 0.05, ink).rotation.z = -0.3;
      bead(0.91, 1.91, side * 0.782, 0.09, 0.073, 0.025, '#ffbe37');
      bead(0.94, 1.91, side * 0.805, 0.043, 0.057, 0.017, ink);
      bead(0.96, 1.938, side * 0.82, 0.017, 0.017, 0.008, 'white');
      bead(1.76, 1.961, side * 0.32, 0.066, 0.026, 0.043, ink);
      decal(ctx => {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = '#133457';
          ctx.fill(new Path2D('M72 12 Q-24 110 72 244 Q34 112 102 12Z'));
          ctx.translate(168, 0);
        }
      }, (u, v) => skin.side(0.04 + (side > 0 ? u : 1 - u) * 0.45, 1.66 + v * 0.35, side));
      for (let i = 0; i < 7; i++) {
        for (const upper of [true, false]) {
          const x = 0.86 + i * 0.153 - (upper ? 0 : 0.073);
          const y = (upper ? 1.63 : 1.55) + i * 0.016;
          const matrix = new THREE.Matrix4().makeRotationZ(upper ? Math.PI : 0);
          matrix.scale(new THREE.Vector3(0.081, upper ? 0.19 : 0.14, 0.055));
          matrix.setPosition(...mouth.side(x, y, side));
          teeth.setMatrixAt(tooth++, matrix);
        }
      }
    }
    car.add(teeth);
    return car;
  }

  const roof = sport ? 1.27 : 1.48;
  const body = rounded([
    [-1.98, 0.31, 0.8, 0.73], [-1.89, 0.26, 0.91, 0.88], [-1.7, 0.23, 0.95, 0.93],
    [-1.24, 0.24, 1.035, 0.97], [-0.75, 0.2, 0.94, 0.9], [0, 0.2, 0.93, 0.88],
    [0.68, 0.2, 0.94, 0.9], [1.24, 0.23, 0.955, 0.97], [1.7, 0.24, 0.83, 0.93],
    [1.92, 0.27, 0.78, 0.86], [1.98, 0.31, 0.72, 0.76]
  ]);
  const cabin = rounded([
    [-1.54, 0.8, 0.95, 0.72], [-1.16, 0.83, roof - 0.22, 0.78],
    [-0.69, 0.85, roof, 0.76], [-0.36, 0.85, roof + 0.022, 0.75],
    [0.02, 0.85, roof, 0.75], [0.22, 0.85, roof - 0.09, 0.77],
    [0.79, 0.84, 0.93, 0.78]
  ]);
  part(shell(body), paint);
  part(shell(cabin, 0.56), paint);
  const panels = panel(body), canopy = panel(cabin, 0.56);
  decal(ctx => eyes(ctx, sport, blue), (u, v) =>
    canopy.top(0.73 - 0.68 * v, (0.5 - u) * (1.43 - 0.15 * v)));
  decal(smile, (u, v) => [1.986, 0.333 + 0.31 * v, (0.5 - u) * 1.26]);
  if (!sport) {
    decal(ctx => sponsor(ctx, blue), (u, v) =>
      panels.top(1.71 - v * 0.89, (0.5 - u) * 1.23));
    decal(ctx => label(ctx, '95', 209, gold), (u, v) =>
      canopy.top(-0.02 - 0.64 * v, 0.5 - u));
  } else {
    decal(ctx => {
      ctx.fillStyle = '#00c6fa';
      ctx.fillRect(141, 0, 25, 256);
      ctx.fillRect(346, 0, 25, 256);
      label(ctx, 'X', 188, 'white');
    }, (u, v) => panels.top(1.79 - v * 0.96, 0.5 - u));
  }
  function windowGlass(ctx) {
    const tint = ctx.createLinearGradient(0, 0, 60, 256);
    tint.addColorStop(0, '#5894b8');
    tint.addColorStop(0.42, '#244668');
    tint.addColorStop(0.44, '#19344d');
    tint.addColorStop(1, '#101e37');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 512, 256);
  }
  decal(windowGlass, (u, v) => canopy.top(-0.8 - v * 0.49, (0.5 - u) * (1.15 + 0.09 * v)));
  for (const side of [-1, 1]) {
    decal(ctx => livery(ctx, sport, blue), (u, v) =>
      panels.side((u - 0.5) * 1.56 * side, 0.273 + v * 0.59, side));
    decal(ctx => {
      windowGlass(ctx);
      ctx.fillStyle = ink;
      ctx.fillRect(side > 0 ? 168 : 320, 0, 24, 256);
    }, (u, v) => {
      const left = -1.14 + 0.52 * v, right = 0.54 - 0.58 * v;
      const x = THREE.MathUtils.lerp(left, right, side > 0 ? u : 1 - u);
      return canopy.side(x, 0.987 + (roof - 1.07) * v, side);
    });
    bead(1.878, 0.696, side * 0.632, 0.125, 0.087, 0.213, '#e2f6ff').rotation.y = side * 0.51;
    bead(1.963, 0.68, side * 0.711, 0.042, 0.055, 0.053, gold);
    bar(-1.978, 0.62, side * 0.51, 0.035, 0.12, 0.33, '#ff3348');
    bar(0, 0.225, side * 0.9, 1.69, 0.076, 0.092, sport ? '#0085d2' : ink);
  }

  // Factory wing, low ducktail and a tall two-plane racing wing.
  for (const side of [-1, 1]) {
    wings[0].add(bar(-1.72, 0.982, side * 0.59, 0.1, 0.31, 0.08, sport ? ink : paint, 0.18));
    wings[0].add(bar(-1.78, 1.122, side * 0.911, 0.37, 0.182, 0.065, paint, -0.12));
    wings[2].add(bar(-1.68, 1.14, side * 0.46, 0.092, 0.55, 0.085, ink, 0.26));
    wings[2].add(bar(-1.75, 1.36, side * 0.925, 0.43, 0.29, 0.053, gold, -0.18));
  }
  wings[0].add(bar(-1.78, 1.12, 0, 0.34, 0.093, 1.86, sport ? ink : paint, -0.12));
  if (!sport) wings[0].add(decal(ctx => label(ctx, 'Rust-eze', 174, gold), (u, v) =>
    [-1.63 - v * 0.3, 1.158 + v * 0.037, (0.5 - u) * 1.47]));
  wings[1].add(bar(-1.8, 0.95, 0, 0.36, 0.125, 1.78, gold, -0.36));
  wings[2].add(bar(-1.74, 1.28, 0, 0.32, 0.07, 1.85, paint, -0.19));
  wings[2].add(bar(-1.78, 1.445, 0, 0.34, 0.06, 1.85, ink, -0.19));
  return car;
}
