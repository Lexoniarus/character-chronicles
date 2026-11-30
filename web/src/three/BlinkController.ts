import { avatarHeadConfig as c } from './AvatarHeadConfig.ts';

/** Variable blink envelopes, with at most one secondary blink per interval. */
export class BlinkController {
  private random: () => number;
  private remaining = 0;
  private phase = -1;
  private sleeping = false;
  private close = 0;
  private hold = 0;
  private open = 0;
  private second = false;
  constructor(random: () => number = Math.random) {
    this.random = random;
    this.reset();
  }
  reset(): void {
    this.remaining = this.interval(true);
    this.phase = -1;
    this.sleeping = false;
    this.second = false;
  }
  private between(min: number, max: number): number {
    return min + (max - min) * Math.max(0, Math.min(1, this.random()));
  }
  private interval(first: boolean): number {
    const min = first ? c.blinkFirstMin : c.blinkMin;
    const max = first ? c.blinkFirstMax : c.blinkMax;
    return min + (max - min) * Math.max(0, Math.min(1, this.random()));
  }
  update(dt: number, sleeping: boolean): number {
    if (sleeping) {
      this.sleeping = true;
      this.phase = -1;
      return 0;
    }
    if (this.sleeping) this.reset();
    if (this.phase < 0) {
      this.remaining -= dt;
      if (this.remaining > 0) return 0;
      this.phase = -this.remaining;
      this.close = this.between(c.blinkCloseMin, c.blinkCloseMax);
      this.hold = this.between(c.blinkHoldMin, c.blinkHoldMax);
      this.open = this.between(c.blinkOpenMin, c.blinkOpenMax);
    } else this.phase += dt;
    if (this.phase < this.close) return this.phase / this.close;
    if (this.phase < this.close + this.hold) return 1;
    if (this.phase < this.close + this.hold + this.open)
      return 1 - (this.phase - this.close - this.hold) / this.open;
    this.phase = -1;
    if (!this.second && this.random() < c.doubleBlinkChance) {
      this.second = true;
      this.remaining = this.between(c.doubleBlinkGapMin, c.doubleBlinkGapMax);
    } else {
      this.second = false;
      this.remaining = this.interval(false);
    }
    return 0;
  }
}
