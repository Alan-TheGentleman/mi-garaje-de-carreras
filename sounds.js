// Idle and full-throttle pitch, rev time and harmonic weights in toy order.
const engines = [
  { idle: 79, top: 171, rev: 0.26, wave: [0, 1, 0.8, 0.76, 0.55, 0.36] }, // Rayo: warm growl
  { idle: 118, top: 284, rev: 0.16, wave: [0, 1, 0.38, 0.58] }, // Relámpago: electric zip
  { idle: 96, top: 222, rev: 0.36, wave: [0, 1, 0.15, 0.9, 0.1, 0.58, 0, 0.3] }, // Deportivo: raspy
  { idle: 49, top: 105, rev: 0.46, wave: [0, 0.7, 1, 0.15, 0.85, 0.68, 0.6, 0.36, 0.48] }, // Shark truck: low rumble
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

// Eight bars at 120 bpm. A plucked melody over alternating roots and fifths.
export function renderMusic(rate) {
  const bars = [
    [48, [64, 67, 72, 0, 71, 67, 64, 0]],
    [53, [65, 69, 72, 69, 67, 0, 65, 0]],
    [48, [64, 67, 72, 0, 76, 72, 67, 0]],
    [55, [71, 0, 69, 67, 62, 0, 0, 67]],
    [57, [69, 72, 76, 0, 74, 72, 69, 0]],
    [53, [72, 0, 69, 65, 67, 69, 72, 0]],
    [55, [71, 74, 79, 0, 74, 71, 67, 0]],
    [48, [72, 0, 67, 64, 72, 0, 0, 0]],
  ];
  const samples = new Float32Array(bars.length * 2 * rate);
  function pluck(time, note, duration, level) {
    const start = Math.round(time * rate);
    const hz = 440 * 2 ** ((note - 69) / 12);
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate;
      const envelope = Math.min(1, t / 0.012) * (1 - t / duration) ** 2;
      samples[start + i] += level * envelope * Math.sin(2 * Math.PI * hz * t);
    }
  }
  bars.forEach(([root, melody], bar) => {
    melody.forEach((note, step) => {
      if (note) pluck(bar * 2 + step / 4, note, 0.24, 0.022);
    });
    for (let beat = 0; beat < 4; beat++) {
      pluck(bar * 2 + beat / 2, root + (beat % 2) * 7, 0.46, 0.016);
    }
  });
  return samples;
}

let audio;
let backing;
let music;
let motors = [];
let passed;
const playing = new Set();

export function stop() {
  stopEffects();
  if (music) {
    music.disconnect();
    music.stop();
    music = null;
  }
}

export function stopEffects() {
  motors = [];
  for (const source of playing) {
    source.disconnect();
    source.stop();
  }
  playing.clear();
}

// Only a user gesture can create the context. Visibility restoration can
// resume an existing session, but must never start music before the first tap.
export function activate() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio || document.hidden) return;
  if (!audio) {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      // Some Safari versions expose the session but disallow changing its type.
    }
    try {
      audio = new Audio();
    } catch {
      return;
    }
  }
  resume();
}

export function resume() {
  if (!audio || document.hidden) return;
  try {
    if (audio.state === 'suspended' || audio.state === 'interrupted') {
      audio.resume().catch(() => {});
    }
    if (music) return;
    if (!backing) {
      const samples = renderMusic(audio.sampleRate);
      backing = audio.createBuffer(1, samples.length, audio.sampleRate);
      backing.getChannelData(0).set(samples);
    }
    const loop = audio.createBufferSource();
    loop.buffer = backing;
    loop.loop = true;
    loop.connect(audio.destination);
    loop.start();
    music = loop;
  } catch {
    // A denied resume can be retried on the next tap. Keep effects independent.
  }
}

function play(build) {
  stopEffects();
  if (!audio || document.hidden) return;
  try {
    build(audio.currentTime);
  } catch {
    stopEffects();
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
    const pitch = voice(now, engine.idle, 0.21, 0.85, engine);
    pitch.exponentialRampToValueAtTime(engine.top, now + engine.rev);
    pitch.exponentialRampToValueAtTime(engine.idle, now + 0.8);
  });
}

export function workshop(action) {
  play(now => {
    if (action === 'paint') {
      voice(now, 370, 0.06, 0.19).exponentialRampToValueAtTime(930, now + 0.16);
    } else {
      const click = action === 'wheels' ? 320 : 520;
      voice(now, click, 0.07, 0.07);
      voice(now + 0.08, click * 1.5, 0.065, 0.1);
    }
  });
}

export function race(game, launch) {
  play(now => {
    if (launch) {
      voice(now, 440, 0.065, 0.14);
      voice(now + 0.15, 880, 0.065, 0.28);
    }
    passed = trackPasses();
    const grid = game.competition ? engines : [engines[game.selected]];
    const level = 0.18 / Math.sqrt(grid.length);
    motors = grid.map(engine => voice(now, engine.idle, level, null, engine));
  });
}

export function drive(game) {
  if (!motors.length) return;
  const now = audio.currentTime;
  if (game.competition && passed(game.distances, now)) {
    voice(now, 740, 0.05, 0.24).exponentialRampToValueAtTime(280, now + 0.22);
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
      voice(now + i * 0.14, hz, 0.065, i === 3 ? 0.55 : 0.21);
    });
  });
}
