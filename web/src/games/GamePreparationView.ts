import { element } from '../ui/dom';
import type { GameView } from './GameView';
import type { GamePreparationRead } from '../bridge/scene';

/** Reserve the final panel without constructing game controls or table artwork. */
export class GamePreparationView implements GameView {
  readonly element = element('section', 'game-preparation');
  private status = element('p');
  constructor() {
    this.element.setAttribute('role', 'status');
    this.element.append(this.status);
  }
  update(data: Record<string, unknown>): void {
    const preparation = data.preparation as GamePreparationRead;
    this.status.textContent =
      preparation.phase === 'intro'
        ? 'Aiko erzählt.'
        : preparation.arrived
          ? 'Aiko macht sich bereit.'
          : 'Aiko geht zum Spieltisch.';
  }
}
