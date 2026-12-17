export const grades = [0.23, 0.29];

export function contest(index, random = Math.random) {
  const winner = Math.floor(random() * 4);
  // Gravity along the ramp with linear rolling drag. Use toy units and
  // normalize each course to twelve seconds, independent of frame rate.
  const acceleration = 9.81 * Math.sin(Math.atan(grades[index]));
  const terminalSpeed = 6;
  const tau = terminalSpeed / acceleration;
  const distance = t => terminalSpeed * (t + tau * Math.expm1(-t / tau));
  const length = distance(12);

  function at(seconds) {
    const t = Math.max(0, seconds);
    const progress = distance(t) / length;
    // Phase the passes a quarter cycle apart. The selected lane peaks at
    // the line; taper the gaps at launch so all four start at zero speed.
    const gap = 0.009 * (1 - Math.exp(-progress * 12));
    const phase = (t - 12) * (index ? 1.65 : 1.35);
    return [0, 1, 2, 3].map(lane => {
      const lag = gap * (1 - Math.cos(phase + (lane - winner) * Math.PI / 2));
      return Math.min(1, progress - lag);
    });
  }

  return { winner, at };
}
