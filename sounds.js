// Idle and full-throttle pitch, rev time and harmonic weights in toy order.
const engines = [
  { idle: 79, top: 171, rev: 0.26, wave: [0, 1, 0.72, 0.42, 0.19] }, // Rayo: warm growl
  { idle: 118, top: 284, rev: 0.16, wave: [0, 1, 0.08, 0.27] }, // Relámpago: electric zip
  { idle: 96, top: 222, rev: 0.36, wave: [0, 1, 0.15, 0.65, 0.1, 0.38, 0, 0.18] }, // Deportivo: raspy
  { idle: 49, top: 105, rev: 0.46, wave: [0, 0.7, 1, 0.15, 0.72, 0.4, 0.27] }, // Shark truck: low rumble
];

export function trackPasses() {
  let leader;
  let next = 0;
  return (distances, now) => {
    const front = Math.max(...distances);
    const car = distances.indexOf(front);
    if (car !== distances.lastIndexOf(front)) return false;
    const changed = leader !== undefined && leader !== car;
    leader = car;
    if (!changed || now < next) return false;
    next = now + 0.8;
    return true;
  };
}

let audio;
let motors = [];
let passed;
const playing = new Set();

export function stop() {
  motors = [];
  for (const source of playing) {
    source.disconnect();
    source.stop();
  }
  playing.clear();
}

// Create/resume synchronously from a tap for iPad Safari. Reuse that context
// for the entire game, including race events that don't have their own tap.
function play(build) {
  stop();
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio || document.hidden) return;
  try {
    audio ??= new Audio();
    if (audio.state !== 'running') audio.resume().catch(() => {});
    build(audio.currentTime);
  } catch {
    // The browser may expose Web Audio without allowing playback.
    stop();
  }
}

function voice(now, hz, level, duration, engine) {
  const source = audio.createOscillator();
  if (engine) {
    source.setPeriodicWave(audio.createPeriodicWave(
      new Float32Array(engine.wave.length), new Float32Array(engine.wave),
    ));
  }
  source.frequency.setValueAtTime(hz, now);
  const volume = audio.createGain();
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(level, now + (engine ? 0.06 : 0.012));
  source.connect(volume);
  volume.connect(audio.destination);
  source.onended = () => {
    playing.delete(source);
    source.disconnect();
    volume.disconnect();
  };
  source.start(now);
  playing.add(source);
  if (duration) {
    volume.gain.linearRampToValueAtTime(0, now + duration);
    source.stop(now + duration);
  }
  return source.frequency;
}

export function preview(index) {
  play(now => {
    const engine = engines[index];
    const pitch = voice(now, engine.idle, 0.055, 0.85, engine);
    pitch.exponentialRampToValueAtTime(engine.top, now + engine.rev);
    pitch.exponentialRampToValueAtTime(engine.idle, now + 0.8);
  });
}

export function workshop(action) {
  play(now => {
    if (action === 'paint') {
      voice(now, 370, 0.027, 0.19).exponentialRampToValueAtTime(930, now + 0.16);
    } else {
      const click = action === 'wheels' ? 320 : 520;
      voice(now, click, 0.032, 0.07);
      voice(now + 0.08, click * 1.5, 0.03, 0.1);
    }
  });
}

export function race(game, launch) {
  play(now => {
    if (launch) {
      voice(now, 440, 0.026, 0.14);
      voice(now + 0.15, 880, 0.026, 0.28);
    }
    passed = trackPasses();
    const grid = game.competition ? engines : [engines[game.selected]];
    const level = 0.05 / Math.sqrt(grid.length);
    motors = grid.map(engine => voice(now, engine.idle, level, null, engine));
  });
}

export function drive(game) {
  if (!motors.length) return;
  const now = audio.currentTime;
  if (game.competition && passed(game.distances, now)) {
    voice(now, 740, 0.018, 0.24).exponentialRampToValueAtTime(280, now + 0.22);
  }
  motors.forEach((pitch, lane) => {
    const { idle, top } = engines[game.competition ? lane : game.selected];
    // Rev through the straights and ease off twice per lap. On the slope,
    // stagger gear changes by lane so the four engines don't pulse in sync.
    const progress = game.competition ? game.distances[lane] * 3 : game.progress;
    const throttle = Math.min(1, progress * 6) * (0.78 + 0.21 * Math.sin(progress * 4 * Math.PI + lane));
    pitch.setTargetAtTime(idle + (top - idle) * throttle, now, 0.08);
  });
}

export function finish() {
  if (!motors.length) return;
  play(now => {
    [523, 659, 784, 1047].forEach((hz, i) => {
      voice(now + i * 0.14, hz, 0.026, i === 3 ? 0.55 : 0.21);
    });
  });
}
