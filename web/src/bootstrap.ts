import type { DebugDrawer } from './debug/DebugDrawer';
import './room.css';
import './games/games.css';
import { BrowserRoomClient } from './platforms/browser/BrowserRoomClient';
import { BrowserLifecycle } from './platforms/browser/BrowserLifecycle';
import { browserRuntimeUpdates } from './platforms/browser/BrowserRuntimeUpdates';
import type { RoomReply } from './bridge/RoomClient';
import type { RoomHostOptions } from './bridge/RoomUpdates';
import type { AssetManifest } from './room/RoomAssets';
import type { RoomRenderer } from './room/RoomRenderer';
import { ObjectDragController } from './input/ObjectDragController';
import { protectRoomInteractions } from './input/NativeInteractionBoundary';
import { RoomUI } from './ui/RoomUI';
import { BrowserVoicePreferences } from './platforms/browser/BrowserVoicePreferences';
import { element } from './ui/dom';
import type { Command } from './ui/dom';
import { downloadDeviceReport } from './platforms/browser/DeviceReport';

export async function startRoom(
  host: HTMLElement,
  root: string,
  options?: RoomHostOptions,
): Promise<void> {
  const startedAt = performance.now();
  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('app/room.css', root).href;
  document.head.append(styles);
  const loading = element('p', 'runtime-loading', 'Aiko wird wach …');
  host.replaceChildren(loading);
  const client = new BrowserRoomClient();
  let releaseInteractionBoundary: (() => void) | undefined;
  let cleanupRoom: RoomRenderer | undefined;
  try {
    const response = await fetch(new URL('runtime-assets.json', root));
    if (!response.ok) throw new Error('Das Laufzeitverzeichnis fehlt.');
    const assets = (await response.json()) as AssetManifest;
    if (!assets.scene3d?.model || assets.scene3d.version !== 3)
      throw new Error('Das Paket enthält keine gültige 3D-Szene.');
    const first = await client.initialize(root);
    options = browserRuntimeUpdates(
      options,
      assets.packageVersion,
      assets.buildTimestamp,
    );
    const stage = element('section', 'room-stage');
    stage.setAttribute('aria-label', 'Aikos Zimmer – zum Umschauen wischen');
    host.className = 'aiko-room';
    releaseInteractionBoundary = protectRoomInteractions(host);
    host.replaceChildren(stage);
    const room: RoomRenderer = new (
      await import('./three/ThreeRoomView')
    ).ThreeRoomView(stage, root, assets);
    cleanupRoom = room;
    await room.initialize();
    let ui: RoomUI;
    let debug: DebugDrawer | undefined;
    let closing = false;
    let latest = 0;
    const receive = async (reply: RoomReply): Promise<void> => {
      if (closing || !reply.snapshot || reply.requestId < latest) return;
      latest = reply.requestId;
      options?.setGameOpen(!!reply.snapshot.game);
      ui.update(reply.snapshot);
      debug?.update(reply.snapshot);
      await room.update(reply.snapshot);
    };
    const command: Command = async (name, args = {}) => {
      if (closing) return;
      try {
        await receive(await client.command(name, args));
      } catch (error) {
        ui.message(error);
      }
    };
    const drag = new ObjectDragController(room, async (name, args = {}) => {
      if (closing) return;
      await receive(await client.command(name, args));
    });
    let startupMilliseconds: number | undefined;
    const downloadReport = async (): Promise<void> => {
      if (startupMilliseconds === undefined) return;
      await downloadDeviceReport({
        runtime: first.runtime,
        packageVersion: assets.packageVersion,
        buildTimestamp: assets.buildTimestamp,
        startupMilliseconds,
      });
    };
    ui = new RoomUI(
      host,
      room,
      drag,
      command,
      options?.updates,
      downloadReport,
      new BrowserVoicePreferences(),
    );
    drag.onError = (error) => ui.message(error);
    room.onAnimationError = (error) => ui.message(error);
    room.onGameCameraReady = (id) => {
      void command('game_camera_ready', { id });
    };
    room.onPetTap = () => {
      void command('contact');
    };
    room.onCameraObservation = (point) => {
      void command('camera_observation', point);
    };
    room.onTurnComplete = (id) => {
      void command('orientation_ready', { id });
    };
    await receive(first);
    await command('avatar_ready', { turns: room.turnsAvailable });
    if (assets.developerTools && first.snapshot?.developer) {
      const [{ DebugDrawer }, { DebugClient }] = await Promise.all([
        import('./debug/DebugDrawer'),
        import('./debug/DebugClient'),
      ]);
      debug = new DebugDrawer(
        host,
        new DebugClient(client, receive),
        assets.packageVersion,
      );
      debug.update(first.snapshot);
    }
    // Capture readiness once; downloading a report later must not inflate startup.
    startupMilliseconds = Math.round(performance.now() - startedAt);
    if (new URL(location.href).searchParams.has('diagnostics')) {
      const report = document.createElement('button');
      report.className = 'diagnostic-report';
      report.textContent = 'Gerätebericht';
      report.addEventListener('click', () => {
        void downloadReport().catch((error) => ui.message(error));
      });
      host.append(report);
    }
    const lifecycle = new BrowserLifecycle(client, receive, (error) =>
      ui.message(error),
    );
    lifecycle.start();
    options?.registerShutdown(async () => {
      if (closing) return;
      closing = true;
      lifecycle.stop();
      drag.cancel();
      try {
        await ui.dispose();
        await client.close(true);
        debug?.destroy();
        ui.clearMessage();
        room.destroy();
        releaseInteractionBoundary?.();
      } catch (error) {
        closing = false;
        lifecycle.start();
        throw error;
      }
    });
    window.addEventListener('pagehide', () => {
      drag.cancel();
      void ui.suspendVoice();
    });
  } catch (error) {
    cleanupRoom?.destroy();
    releaseInteractionBoundary?.();
    await client.close().catch(() => {});
    throw error;
  }
}
