import './styles.css';
import {
  activePackage,
  activatePendingPackage,
  packageRoot,
  supportsRuntime,
} from './platforms/browser/PackageStore';
import type { InstalledPackage } from './platforms/browser/PackageStore';
import { BrowserUpdates } from './platforms/browser/BrowserUpdates';
import { isLocalLaunch, selectLocalPackage } from './platforms/browser/LocalLaunch';
import { importPackage } from './platforms/browser/PackageImporter';
import {
  publishedPackage,
  installPublishedPackage,
} from './platforms/browser/PublishedPackage';

const host = document.querySelector<HTMLElement>('#app')!;
host.innerHTML = `<section class="installer"><h1>Character Chronicles</h1>
  <p id="install-status" role="status">Installation vorbereiten …</p>
  <p id="install-help">Aiko prüft, ob ihr Paket schon auf diesem Gerät eingerichtet ist.</p>
  <button id="retry" hidden>Einrichtung erneut versuchen</button>
  <label id="manual" class="button" hidden>Character-Chronicles-Paket auswählen<input id="package" type="file" accept=".zip,application/zip"></label>
  <button id="start" hidden>Zimmer öffnen</button></section>`;

const installer = host.firstElementChild!;

const status = document.querySelector<HTMLElement>('#install-status')!;

const input = document.querySelector<HTMLInputElement>('#package')!;

const start = document.querySelector<HTMLButtonElement>('#start')!;

const retry = document.querySelector<HTMLButtonElement>('#retry')!;

const manual = document.querySelector<HTMLElement>('#manual')!;

const help = document.querySelector<HTMLElement>('#install-help')!;

let installing = false;

const report = (text: string) => {
  status.textContent = text;
};

async function launch(selected?: InstalledPackage): Promise<void> {
  const installed = selected ?? (await activePackage());
  if (!installed) return;
  if (!supportsRuntime(installed))
    throw new Error('Bitte das aktuelle 3D-Paket auswählen.');
  start.disabled = true;
  try {
    const root = packageRoot(installed.id);
    const module = await import(/* @vite-ignore */ new URL(installed.entry, root).href);
    const updates = new BrowserUpdates(installed.version);
    await module.startRoom(host, root.href, updates.host);
    // Show staged updates outside #app, whose children the runtime owns.
    const notice = document.createElement('aside');
    notice.className = 'update-notice';
    notice.setAttribute('aria-label', 'App-Update');
    const message = document.createElement('p');
    const restart = document.createElement('button');
    restart.textContent = 'Jetzt neu starten';
    restart.onclick = () => {
      void updates.apply();
    };
    notice.append(message, restart);
    document.body.append(notice);
    updates.subscribe((state) => {
      notice.hidden = !['ready', 'applying'].includes(state.phase);
      message.textContent = state.message;
      restart.hidden = !state.canRestart;
    });
    const locationURL = new URL(location.href);
    locationURL.searchParams.delete('install');
    if (isLocalLaunch(locationURL)) locationURL.searchParams.delete('local-launch');
    history.replaceState(null, '', locationURL);
  } catch (error) {
    host.replaceChildren(installer);
    start.disabled = false;
    if (isLocalLaunch(new URL(location.href))) retry.hidden = false;
    report(
      `Character Chronicles konnte nicht starten: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function prepareLocalLaunch(): Promise<void> {
  retry.textContent = 'Erneut prüfen';
  start.textContent = 'Installierte Version öffnen';
  retry.hidden = true;
  start.hidden = true;
  report('Lokales Character-Chronicles-Paket wird geprüft …');
  help.textContent = 'Aiko prüft das Paket, das der lokale Starter bereitstellt.';
  const selection = await selectLocalPackage(report);
  if (selection.state === 'ready') {
    await launch(selection.installed);
    return;
  }
  retry.hidden = false;
  if (selection.state === 'busy') {
    report('Anderes Character-Chronicles-Fenster schließen');
    help.textContent =
      'Prüfe das lokale Paket erneut, sobald der andere Tab geschlossen ist.';
    return;
  }
  report(selection.reason);
  help.textContent = `Installiert: ${selection.installed?.version ?? 'keine Version'} · Lokal angeboten: ${selection.offered ?? 'unbekannt'}`;
  start.hidden = !selection.installed || !supportsRuntime(selection.installed);
}

async function prepare(): Promise<void> {
  if (!isSecureContext || !('serviceWorker' in navigator) || !navigator.locks) {
    throw new Error(
      'Die geschützte App-Umgebung mit lokalem Speicher ist nicht verfügbar.',
    );
  }
  await navigator.serviceWorker.register('./sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise<void>((resolve) =>
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
        once: true,
      }),
    );
  }
  if (isLocalLaunch(new URL(location.href))) {
    await prepareLocalLaunch();
    return;
  }
  await activatePendingPackage();
  const installed = await activePackage();
  start.hidden = !installed;
  report(
    installed
      ? `Character Chronicles ${installed.version} ist bereit.`
      : 'Wähle dein Character-Chronicles-Paket.',
  );
  if (installed && !supportsRuntime(installed)) {
    start.hidden = true;
    manual.hidden = false;
    report('Bitte das aktuelle 3D-Paket auswählen.');
    help.textContent =
      'Dein Spielstand bleibt erhalten. Öffne den lokalen Raum-Eintrag erneut oder wähle das neue 3D-Paket aus.';
    return;
  }
  if (installed && !new URL(location.href).searchParams.has('install')) {
    await launch();
    return;
  }
  if (!installed) {
    const published = await publishedPackage();
    if (published) {
      if (installing) return;
      installing = true;
      retry.hidden = true;
      manual.hidden = true;
      help.textContent =
        'Das lokale Paket wird eingerichtet. Spiel und Spielstand bleiben auf diesem Gerät verfügbar.';
      try {
        await installPublishedPackage(published, report);
        report('Character Chronicles ist eingerichtet und wird gestartet …');
        start.hidden = false;
        await launch();
      } finally {
        installing = false;
      }
      return;
    }
  }
  manual.hidden = false;
  help.textContent =
    'Wähle für diese Installation die heruntergeladene Character-Chronicles-Paketdatei aus. Die ZIP-Datei bleibt unverändert; du musst sie nicht entpacken.';
}
input.addEventListener('change', async () => {
  const file = input.files?.[0];
  if (!file) return;
  input.disabled = true;
  start.disabled = true;
  try {
    const installed = await importPackage(file, report);
    report(`Character Chronicles ${installed.version} ist installiert.`);
    start.hidden = false;
    start.disabled = false;
    await launch();
  } catch (error) {
    report(error instanceof Error ? error.message : String(error));
    start.disabled = false;
  } finally {
    input.disabled = false;
    input.value = '';
  }
});
start.addEventListener('click', () => {
  void launch();
});

function setup(): void {
  retry.disabled = true;
  void prepare()
    .catch((error) => {
      retry.hidden = false;
      report(
        `Einrichtung nicht abgeschlossen: ${error instanceof Error ? error.message : String(error)} Bitte das lokale Serverfenster und das angebotene Paket prüfen und erneut versuchen.`,
      );
    })
    .finally(() => {
      retry.disabled = false;
    });
}
retry.addEventListener('click', setup);
setup();
