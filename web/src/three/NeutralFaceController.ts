import { avatarHeadConfig as c } from './AvatarHeadConfig.ts';

/** Slow neutral lid/brow changes; never opens the mouth or selects a mood. */
export class NeutralFaceController {
  private elapsed = 0;
  private duration = 0;
  private from = { lid: 0.04, brow: 0 };
  private to = { lid: 0.04, brow: 0 };
  private random: () => number;
  constructor(random: () => number = Math.random) {
    this.random = random;
    this.reset();
  }
  reset(): void {
    this.elapsed = 0;
    this.from = { lid: 0.04, brow: 0 };
    this.choose();
  }
  private choose(): void {
    this.duration =
      c.neutralChangeMin + this.random() * (c.neutralChangeMax - c.neutralChangeMin);
    this.to = {
      lid: c.neutralLidMin + this.random() * (c.neutralLidMax - c.neutralLidMin),
      brow: this.random() * c.neutralBrowMax,
    };
  }
  update(dt: number): { lid: number; brow: number } {
    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / this.duration);
    const ease = t * t * (3 - 2 * t);
    const value = {
      lid: this.from.lid + (this.to.lid - this.from.lid) * ease,
      brow: this.from.brow + (this.to.brow - this.from.brow) * ease,
    };
    if (t === 1) {
      this.from = value;
      this.elapsed = 0;
      this.choose();
    }
    return value;
  }
}
