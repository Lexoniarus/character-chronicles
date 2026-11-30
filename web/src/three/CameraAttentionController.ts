import { avatarHeadConfig as c } from './AvatarHeadConfig.ts';
import type { SceneUserContactRead } from '../bridge/scene.ts';

/** Presentation attention only: no perceived object, mood or relationship effects. */
export class CameraAttentionController {
  private episode = -1;
  private visualTime = Infinity;
  /** Core owns contact; this timer owns only the one visible acknowledgement. */
  present(
    contact: SceneUserContactRead,
    dt: number,
  ): { contact: boolean; reaction: number; proximityChange: null } {
    if (contact.id !== this.episode) {
      this.episode = contact.id;
      this.visualTime =
        contact.phase !== 'unnoticed' && contact.available ? 0 : Infinity;
    } else this.visualTime += dt;
    const t = this.visualTime;
    const reaction = Math.max(
      0,
      Math.min(
        1,
        t / c.attentionIn,
        (c.attentionIn + c.attentionHold + c.attentionOut - t) / c.attentionOut,
      ),
    );
    return {
      contact: contact.phase !== 'unnoticed' && contact.available,
      reaction,
      proximityChange: null,
    };
  }
  reset(): void {
    this.episode = -1;
    this.visualTime = Infinity;
  }
}
