import { contest } from './contest.mjs';

export class Garage {
  selected = 0;
  colors = ['#ef343e', '#2088ef', '#252941', '#39bfd5'];
  parts = this.colors.map(() => ({ wheels: 0, wing: 0 }));
  screen = 'garage';
  progress = 0;

  get color() {
    return this.colors[this.selected];
  }

  select(index) {
    this.selected = index;
  }

  paint(hex) {
    this.colors[this.selected] = hex;
  }

  cycle(part) {
    const parts = this.parts[this.selected];
    parts[part] = (parts[part] + 1) % 3;
  }

  chooseTrack() {
    this.screen = 'tracks';
  }

  race(course = 2, random = Math.random) {
    this.screen = 'race';
    this.course = course;
    this.competition = course === 2 ? undefined : contest(course, random);
    this.progress = 0;
    if (this.competition) {
      this.seconds = 0;
      this.distances = this.competition.at(0);
    }
  }

  advanceDownhill(seconds) {
    if (this.screen !== 'race') return;
    this.seconds += seconds;
    this.distances = this.competition.at(this.seconds);
    if (this.distances[this.competition.winner] >= 1) this.screen = 'finish';
  }

  get lap() {
    return Math.min(3, Math.floor(this.progress) + 1);
  }

  advance(laps) {
    if (this.screen !== 'race') return;
    this.progress = Math.min(3, this.progress + laps);
    if (this.progress === 3) this.screen = 'finish';
  }

  back() {
    this.screen = 'garage';
  }
}
