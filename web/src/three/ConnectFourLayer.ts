import type { TableScene } from '../room/RoomRenderer';
import type { PetScreenBounds } from '../room/RoomAssets';
import type { TableGameFrame } from '../games/ConnectFourGeometry';
import type { Application } from 'pixi.js';
import type { ConnectFourScene } from '../games/ConnectFourScene';

/** Owns only temporary board artwork/resources; never camera or game rules. */
export class ConnectFourLayer implements TableScene {
  readonly ready: Promise<void>;
  private app?: Application;
  private scene?: ConnectFourScene;
  private pending: Record<string, unknown> = {};
  private disposed = false;
  constructor(host: HTMLElement, root: string) {
    this.ready = this.initialize(host, root);
  }
  private async initialize(host: HTMLElement, root: string): Promise<void> {
    const [{ Application, Container }, { ConnectFourScene }] = await Promise.all([
      import('pixi.js'),
      import('../games/ConnectFourScene'),
    ]);
    const app = new Application();
    await app.init({ resizeTo: host, backgroundAlpha: 0, preference: 'webgl' });
    if (this.disposed) {
      app.destroy(true);
      return;
    }
    this.app = app;
    app.canvas.className = 'three-game-layer';
    host.append(app.canvas);
    const world = new Container({ sortableChildren: true });
    app.stage.addChild(world);
    const scene = new ConnectFourScene(world, root);
    this.scene = scene;
    await scene.ready;
    if (!this.disposed) scene.update(this.pending);
  }
  update(data: Record<string, unknown>): void {
    this.pending = data;
    this.scene?.update(data);
  }
  draw(
    frame: TableGameFrame,
    bounds: PetScreenBounds,
    held: boolean,
    cell?: number,
    drag?: { x: number; y: number },
  ): void {
    this.scene?.draw(frame, bounds, held, cell, drag);
  }
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene?.destroy();
    this.app?.destroy(true, { children: true });
  }
}
