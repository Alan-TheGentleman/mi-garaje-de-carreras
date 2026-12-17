import * as THREE from './three.module.js';

const radiusX = 6;
const radiusZ = 3.6;
const halfRoad = 1.15;
const lap = Math.PI * 2;
const start = Math.PI / 2;

// Follow the ellipse by distance so the car doesn't slow down on the bends.
const course = new THREE.EllipseCurve(0, 0, radiusX, radiusZ, start, start - lap, true);

function place(car, progress) {
  const point = course.getPointAt(progress % 1);
  car.position.set(point.x, 0, point.y);
  car.rotation.y = Math.atan2(point.x / radiusX ** 2, point.y / radiusZ ** 2);
}

export function makeDrift() {
  const group = new THREE.Group();
  const cloud = new THREE.IcosahedronGeometry(1, 1);
  const lanes = Array.from({ length: 4 }, () => {
    const trail = Array.from({ length: 5 }, () => {
      const material = new THREE.MeshBasicMaterial({
        color: 0xe3e6e9, transparent: true, depthWrite: false,
      });
      const tires = [new THREE.Mesh(cloud, material), new THREE.Mesh(cloud, material)];
      group.add(...tires);
      return { tires, material, age: 1 };
    });
    return { position: new THREE.Vector3(), trail };
  });

  function reset() {
    for (const lane of lanes) {
      lane.progress = null;
      lane.slide = 0;
      lane.next = 0;
      lane.spacing = 0;
      for (const pair of lane.trail) {
        pair.age = 1;
        for (const puff of pair.tires) puff.visible = false;
      }
    }
  }
  reset();

  // Called after place: remember only the road pose, never the offset pose.
  function update(car, index, progress) {
    const lane = lanes[index];
    const yaw = car.rotation.y;
    const scale = car.scale.x;
    const distance = lane.progress === null ? 0 : car.position.distanceTo(lane.position);
    if (distance > 0 && progress > lane.progress) {
      const delta = yaw - lane.yaw;
      const curvature = Math.atan2(Math.sin(delta), Math.cos(delta)) / distance;
      // Even the long sides of the flat oval curve more than the broad switchbacks.
      const strength = car.rotation.z === 0
        ? (Math.abs(curvature) - 0.12) * 1.2
        : (Math.abs(curvature) - 0.015) * 3.8;
      lane.slide = Math.sign(curvature) * THREE.MathUtils.clamp(strength, 0, 0.21);
    }
    lane.yaw = yaw;
    lane.position.copy(car.position);
    lane.progress = progress;

    // Hold the front axle on its line while swinging the rear outward.
    const pivot = 1.23 * scale * Math.cos(car.rotation.z);
    car.rotation.y += lane.slide;
    car.position.x += pivot * (Math.cos(yaw) - Math.cos(car.rotation.y));
    car.position.z += pivot * (Math.sin(car.rotation.y) - Math.sin(yaw));

    // Age by travel in car units. Each pair stays at its own road elevation.
    const travel = distance / scale;
    for (const pair of lane.trail) pair.age += travel / 4;
    lane.spacing -= travel;
    if (Math.abs(lane.slide) > 0.06 && lane.spacing <= 0) {
      const pair = lane.trail[lane.next];
      lane.next = (lane.next + 1) % lane.trail.length;
      lane.spacing = 0.8;
      pair.age = 0;
      for (const [i, puff] of pair.tires.entries()) {
        puff.position.set(-1.85, 0.22, i ? 0.85 : -0.85)
          .multiplyScalar(scale).applyQuaternion(car.quaternion).add(car.position);
      }
    }
    for (const pair of lane.trail) {
      pair.material.opacity = 0.58 * Math.max(0, 1 - pair.age);
      for (const puff of pair.tires) {
        puff.visible = pair.age < 1;
        if (puff.visible) puff.scale.setScalar(scale * (0.25 + 0.32 * pair.age));
      }
    }
  }
  return { group, update, reset };
}

function road() {
  const positions = [];
  const colors = [];
  const color = new THREE.Color();
  const segments = 160;

  // Offset along the normal, not the radius, for constant-width painted bands.
  function vertex(angle, offset, height) {
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    const normal = Math.hypot(x / radiusX, z / radiusZ);
    positions.push(
      radiusX * x + offset * x / radiusX / normal,
      height,
      radiusZ * z + offset * z / radiusZ / normal,
    );
    colors.push(color.r, color.g, color.b);
  }

  function tile(a, b, inner, outer, paint, height = 0) {
    color.set(paint);
    vertex(a, inner, height);
    vertex(a, outer, height);
    vertex(b, outer, height);
    vertex(b, outer, height);
    vertex(b, inner, height);
    vertex(a, inner, height);
  }

  const cream = 0xfff8dd;
  for (let i = 0; i < segments; i++) {
    const a = i * lap / segments;
    const b = (i + 1) * lap / segments;
    const curb = i % 4 < 2 ? 0xff625a : cream;
    tile(a, b, -halfRoad, halfRoad, 0x465269);
    tile(a, b, -halfRoad - 0.18, -halfRoad, curb);
    tile(a, b, halfRoad, halfRoad + 0.18, curb);
    if (i % 4 < 2 && i > 1 && i < segments - 2) {
      tile(a, b, -0.035, 0.035, cream, 0.008);
    }
  }

  const square = 2 * halfRoad / 10;
  for (let row = 0; row < 10; row++) {
    const edge = -halfRoad + row * square;
    for (let col = -1; col <= 0; col++) {
      tile(col * square / radiusX, (col + 1) * square / radiusX,
        edge, edge + square, (row + col) % 2 ? cream : 0x202838, 0.01);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

export function makeTrack() {
  const group = new THREE.Group();
  group.add(road());

  // One draw per primitive shape, including all the little flower petals.
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const cylinders = [];
  const pebbles = [];
  const cones = [];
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

  // Stacked painted wooden layers. The grass sits just below the tarmac.
  cylinders.push(
    [0, -0.43, 0, 8.35, 0.48, 5.85, 0x349d93],
    [0, -0.13, 0, 8.45, 0.22, 5.95, 0x8be4b4],
  );

  function tree(x, z, size, foliage) {
    pebbles.push([x, -0.01, z, size * 0.6, 0.015, size * 0.46, 0x60c698]);
    cylinders.push([x, size * 0.32, z, size * 0.13, size * 0.68, size * 0.13, 0xa66444]);
    cones.push(
      [x, size * 0.94, z, size * 0.6, size, size * 0.6, 0x168c79],
      [x, size * 1.38, z, size * 0.46, size * 1.1, size * 0.46, foliage],
    );
  }

  tree(-5.4, -3.72, 0.84, 0x49c377);
  tree(5.3, -3.78, 0.72, 0x39c59d);
  tree(-3.1, 0.26, 0.78, 0x48ba76);
  tree(-2.2, 0.48, 1.08, 0x21ae93);
  tree(2.65, 0.32, 0.96, 0x49c377);
  tree(3.46, 0.42, 0.65, 0x25b89c);

  for (const [x, z] of [[-1.6, 0.82], [2, 0.6], [7.6, 0.5], [-7.7, -0.45]]) {
    pebbles.push(
      [x, 0.09, z, 0.29, 0.23, 0.23, 0x849eac],
      [x + 0.29, 0.05, z + 0.14, 0.16, 0.15, 0.17, 0xb9cbd1],
    );
  }

  function flower(x, z, paint) {
    for (let i = 0; i < 5; i++) {
      const a = i * lap / 5;
      pebbles.push([x + Math.sin(a) * 0.11, 0.04, z + Math.cos(a) * 0.11,
        0.09, 0.065, 0.09, paint]);
    }
    pebbles.push([x, 0.09, z, 0.085, 0.075, 0.085, 0xffbf32]);
  }

  for (const side of [-1, 1]) {
    flower(side * 3, 1.16, 0xfffaf0);
    flower(side * 2.5, 1.4, 0xff7796);
    flower(side * 1.1, -0.68, 0xfffaf0);
    flower(side * 5.48, 3.74, 0xff7796);
    flower(side * 5.9, 3.45, 0xfffaf0);
  }

  batch(new THREE.CylinderGeometry(1, 1, 1, 96), cylinders);
  batch(new THREE.IcosahedronGeometry(1, 0), pebbles);
  batch(new THREE.ConeGeometry(1, 1, 10), cones);
  return { group, place };
}
