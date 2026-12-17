import * as THREE from './three.module.js';
import { makeCar } from './cars.js';
import { makeTrack, makeDrift } from './track.js?v=2';
import { makeDownhill } from './downhill.js?v=2';
import { Garage } from './play.mjs';
import * as sounds from './sounds.js?v=2';

const game = new Garage();
const byId = id => document.getElementById(id);
const stage = byId('stage');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const names = ['Rayo', 'Relámpago', 'Deportivo', 'Camioneta tiburón'];
const palette = [
  ['Rojo', game.colors[0]], ['Naranja', '#ff7928'],
  ['Amarillo', '#ffbf22'], ['Verde', '#39b873'],
  ['Celeste', game.colors[3]], ['Azul', game.colors[1]],
  ['Violeta', '#9953e5'], ['Negro', game.colors[2]],
];
let angle = 0;
let muted = false;

function silence() {
  sounds.stop();
  window.speechSynthesis?.cancel();
}

const sound = byId('sound');
function activateSound(event) {
  if (event.isTrusted && !muted && !sound.contains(event.target)) sounds.activate();
}
// Safari accepts touchend; click also covers keyboard and mouse controls.
document.addEventListener('touchend', activateSound, true);
document.addEventListener('click', activateSound, true);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) silence();
  else if (!muted) {
    sounds.resume();
    if (game.screen === 'race') sounds.race(game, false);
  }
});

function say(text) {
  if (muted || document.hidden || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = 'es-AR';
  speech.rate = 0.88;
  speechSynthesis.speak(speech);
}

sound.onclick = event => {
  muted = !muted;
  sound.setAttribute('aria-pressed', muted);
  sound.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar');
  if (muted) silence();
  else {
    if (event.isTrusted) sounds.activate();
    if (game.screen === 'race') sounds.race(game, false);
    say('¡Hola!');
  }
};

const canvas = document.createElement('canvas');
stage.append(canvas);
const options = { alpha: true, antialias: true };
const context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
const draw = context ? buildWorld() : drawFlat;

function buildWorld() {
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...options });
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff6df, 2.2);
  sun.position.set(4, 8, 5);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xffe6d5, 1.9));
  const close = new THREE.PerspectiveCamera();
  close.position.set(5, 2.7, 7);
  close.lookAt(0, 0.9, 0);
  const wide = new THREE.OrthographicCamera();
  wide.position.set(0, 15, 12);
  wide.lookAt(0, 0, 0);
  const toys = game.colors.map((hex, i) => makeCar(i, hex));
  scene.add(...toys);
  const tracks = [];
  const drift = makeDrift();
  scene.add(drift.group);
  const chase = new THREE.PerspectiveCamera();

  return (index, width, height, thumbnail, racing) => {
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    const aspect = width / height;
    const downhill = racing && game.competition;
    drift.group.visible = racing && game.screen === 'race' && !reduced.matches;
    if (!drift.group.visible || (downhill ? Math.max(...game.distances) : game.progress) === 0) drift.reset();
    toys.forEach((toy, i) => { toy.visible = Boolean(downhill) || index === i; });
    const car = toys[index];
    // Every edit regenerates the thumbnail using the same toy that races.
    if (thumbnail) {
      const { wheels, wing } = game.parts[index];
      car.userData.paint(game.colors[index]);
      car.userData.setParts(wheels, wing);
    }
    if (racing && !tracks[game.course]) {
      tracks[game.course] = downhill ? makeDownhill(game.course) : makeTrack();
      scene.add(tracks[game.course].group);
    }
    const track = tracks[game.course];
    tracks.forEach(course => { course.group.visible = racing && course === track; });
    if (downhill) {
      toys.forEach((toy, i) => {
        track.place(toy, i, game.distances[i]);
        if (drift.group.visible) drift.update(toy, i, game.distances[i]);
      });
      track.frame(chase, aspect, Math.max(...game.distances));
      renderer.render(scene, chase);
      return;
    }
    car.rotation.set(0, 0, 0);
    if (racing) {
      const halfHeight = Math.max(6, 9.5 / aspect);
      wide.top = halfHeight;
      wide.bottom = -halfHeight;
      wide.right = halfHeight * aspect;
      wide.left = -wide.right;
      wide.updateProjectionMatrix();
      car.scale.setScalar(0.54);
      track.place(car, game.progress);
      if (drift.group.visible) drift.update(car, index, game.progress);
      renderer.render(scene, wide);
    } else {
      car.scale.setScalar(1);
      car.position.set(0, 0, 0);
      car.rotation.y = thumbnail ? 0 : angle;
      close.aspect = aspect;
      close.fov = thumbnail ? 21 : Math.max(26, THREE.MathUtils.radToDeg(2 * Math.atan(0.32 / aspect)));
      close.updateProjectionMatrix();
      renderer.render(scene, close);
    }
  };
}

// Side-view toys keep the same controls usable without WebGL.
function drawFlat(index, width, height, thumbnail, racing) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  if (racing && game.competition) {
    drawDescent(ctx, width, height);
    return;
  }
  ctx.save();
  ctx.translate(width / 2, height / 2);
  if (racing) {
    const scale = Math.min(width / 900, height / 560);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.ellipse(0, 0, 350, 190, 0, 0, Math.PI * 2);
    ctx.lineWidth = 115;
    ctx.strokeStyle = '#516380';
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'white';
    ctx.setLineDash([22, 16]);
    ctx.stroke();
    ctx.setLineDash([]);
    const t = game.progress * Math.PI * 2;
    ctx.translate(350 * Math.sin(t), 190 * Math.cos(t));
    ctx.scale(Math.cos(t) >= 0 ? 0.6 : -0.6, 0.6);
  } else {
    const scale = Math.min(width / (thumbnail ? 220 : 285), height / 150);
    ctx.scale(scale, scale);
    if (!thumbnail) ctx.scale(Math.cos(angle) >= 0 ? 1 : -1, 1);
  }
  drawToy(ctx, index);
  ctx.restore();
}

function drawDescent(ctx, width, height) {
  const snow = game.course === 1;
  const lane = Math.min(width / 9, height / 7);
  const x = t => lane + t * (width - 2 * lane);
  const y = t => height * (0.36 + 0.28 * t + 0.085 * Math.sin(t * Math.PI * (snow ? 6 : 4)));
  ctx.save();
  ctx.fillStyle = snow ? '#dcf6ff' : '#97e489';
  ctx.fillRect(0, 0, width, height);
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) ctx.lineTo(x(i / 160), y(i / 160));
  ctx.lineWidth = lane * 4;
  ctx.lineCap = 'square';
  ctx.strokeStyle = snow ? '#738ab6' : '#516380';
  ctx.stroke();
  for (let row = 0; row < 16; row++) {
    ctx.fillStyle = row % 2 ? 'white' : '#233961';
    ctx.fillRect(x(1), y(1) + (row - 8) * lane / 4, lane / 4, lane / 4);
  }
  game.distances.forEach((t, i) => {
    ctx.save();
    ctx.translate(x(t), y(t) + (i - 1.5) * lane);
    ctx.scale(lane / 150, lane / 150);
    drawToy(ctx, i);
    ctx.restore();
  });
  ctx.restore();
}

function drawToy(ctx, index) {
  const { wheels, wing } = game.parts[index];
  ctx.fillStyle = game.colors[index];
  ctx.fill(new Path2D('M-97 23V-14L-65-19-40-45H23L59-15Q99-13 99 23Z'));
  if (wing) ctx.fillStyle = wing === 1 ? '#ffcb36' : '#7735f4';
  if (index === 3) {
    const fins = [
      'M-45-39L-56-69-12-39Z',
      'M-42-40Q-35-55-64-70Q-10-70 5-40Z',
      'M-52-40L-58-68-30-45-31-68-4-40Z',
    ];
    ctx.fill(new Path2D(fins[wing]));
  } else {
    ctx.fillRect(-90, -28 - wing * 10, 8, 17 + wing * 10);
    ctx.fillRect(-104, -34 - wing * 10, 34 + wing * 8, 10);
  }
  ctx.fillStyle = '#d7f6ff';
  ctx.fill(new Path2D('M-52-16-34-38H18L43-16Z'));
  ctx.fillStyle = ['#ffda4b', '#fff', '#219bff', '#fff'][index];
  ctx.fillRect(-94, -6, 187, 7);
  const rim = ['#a5bedd', '#ffcb36', '#ff4f91'][wheels];
  for (const x of [-59, 59]) {
    for (const [radius, color] of [[index === 3 ? 31 : 21, '#20304a'], [12 + wheels * 2, rim], [5, '#20304a']]) {
      ctx.beginPath();
      ctx.arc(x, 24, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
}

function render() {
  if (stage.hidden) return;
  const ratio = Math.min(devicePixelRatio, 2);
  draw(game.selected, Math.round(stage.clientWidth * ratio), Math.round(stage.clientHeight * ratio), false, game.screen !== 'garage');
}

function thumbnail(index) {
  draw(index, 320, 204, true, false);
  byId('cars').children[index].firstChild.src = canvas.toDataURL();
}

function updateSelection() {
  const selected = palette.findIndex(([, hex]) => hex === game.color);
  const shark = game.selected === 3;
  byId('wing').classList.toggle('shark', shark);
  byId('wing').setAttribute('aria-label', shark ? 'Cambiar aleta' : 'Cambiar alerón');
  stage.setAttribute('aria-label', `${names[game.selected]}: ${palette[selected][0]}`);
  for (const [id, active] of [['cars', game.selected], ['paints', selected]]) {
    Array.from(byId(id).children).forEach((button, i) => button.setAttribute('aria-pressed', i === active));
  }
  render();
}

names.forEach((name, i) => {
  const button = document.createElement('button');
  button.setAttribute('aria-label', name);
  const image = new Image();
  image.alt = '';
  button.append(image);
  byId('cars').append(button);
  thumbnail(i);
  button.onclick = () => {
    game.select(i);
    if (!muted) sounds.preview(i);
    angle = 0;
    updateSelection();
    say(name);
  };
});

palette.forEach(([name, hex]) => {
  const button = document.createElement('button');
  button.setAttribute('aria-label', name);
  button.style.setProperty('--paint', hex);
  byId('paints').append(button);
  button.onclick = () => {
    game.paint(hex);
    if (!muted) sounds.workshop('paint');
    thumbnail(game.selected);
    updateSelection();
    say(name);
  };
});

for (const part of ['wheels', 'wing']) {
  byId(part).onclick = () => {
    game.cycle(part);
    if (!muted) sounds.workshop(part);
    thumbnail(game.selected);
    render();
    say(part === 'wheels' ? '¡Ruedas!' : game.selected === 3 ? '¡Aleta!' : '¡Alerón!');
  };
}

function turn(delta) {
  angle += delta;
  render();
}
byId('left').onclick = () => turn(context ? -Math.PI / 4 : -Math.PI);
byId('right').onclick = () => turn(context ? Math.PI / 4 : Math.PI);
let lastX;
stage.onpointerdown = event => {
  if (game.screen !== 'garage' || !event.isPrimary) return;
  stage.setPointerCapture(event.pointerId);
  lastX = event.clientX;
};
stage.onpointermove = event => {
  if (!stage.hasPointerCapture(event.pointerId) || game.screen !== 'garage') return;
  turn((event.clientX - lastX) * 2 * Math.PI / stage.clientWidth);
  lastX = event.clientX;
};

function announceLap() {
  byId('laps').textContent = `Vuelta ${game.lap} de 3`;
  say(`¡Vuelta ${game.lap}!`);
}

function showScreen() {
  const home = game.screen === 'garage';
  const choosing = game.screen === 'tracks';
  stage.hidden = choosing;
  byId('tracks').hidden = !choosing;
  stage.classList.toggle('racing', !home);
  document.querySelector('h1').hidden = !home;
  byId('garage').hidden = !home;
  byId('laps').hidden = home;
  byId('back').hidden = home;
  byId('finish').hidden = game.screen !== 'finish';
  render();
}

let frame;
let previous;
function drive(now) {
  const lap = game.lap;
  const elapsed = Math.min(100, now - previous);
  previous = now;
  if (game.competition) game.advanceDownhill(elapsed / (reduced.matches ? 1600 : 1000));
  else game.advance(elapsed / (reduced.matches ? 8000 : 5000));
  if (game.screen === 'finish') {
    sounds.finish();
    const image = byId('winner');
    image.hidden = !game.competition;
    let message = '¡Muy bien!';
    if (game.competition) {
      const { winner } = game.competition;
      image.src = byId('cars').children[winner].firstChild.src;
      message = `¡Ganó ${names[winner]}!`;
    }
    document.querySelector('#finish h2').textContent = message;
    showScreen();
    say(game.competition ? message : `¡Tres vueltas! ${message}`);
    return;
  }
  sounds.drive(game);
  if (game.lap !== lap) announceLap();
  render();
  frame = requestAnimationFrame(drive);
}

byId('start').onclick = () => {
  sounds.stopEffects();
  game.chooseTrack();
  byId('laps').textContent = 'Elegí una pista';
  showScreen();
  say('¡Elegí una pista!');
};

const courses = [byId('sunny'), byId('snow'), byId('oval')];
function startRace(course) {
  game.race(course);
  if (!muted) sounds.race(game, true);
  if (game.competition) {
    byId('laps').textContent = courses[course].textContent.trim();
    say('¡Largaron!');
  } else announceLap();
  showScreen();
  previous = performance.now();
  frame = requestAnimationFrame(drive);
}
courses.forEach((button, i) => { button.onclick = () => startRace(i); });
byId('again').onclick = () => startRace(game.course);
byId('back').onclick = () => {
  cancelAnimationFrame(frame);
  sounds.stopEffects();
  window.speechSynthesis?.cancel();
  game.back();
  showScreen();
};
updateSelection();
new ResizeObserver(render).observe(stage);
