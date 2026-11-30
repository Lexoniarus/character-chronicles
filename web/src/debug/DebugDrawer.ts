import './debug.css';
import type { RoomReply, RoomSnapshot } from '../bridge/RoomClient';
import type { DebugRead, DebugResult } from '../bridge/scene';
import { button, element } from '../ui/dom';
import { DebugClient } from './DebugClient';
import { DebugConsole } from './DebugConsole';

/** Independent from the ordinary menu, game panel and their inert toolbar. */
export class DebugDrawer {
  private toggle = button('Entwickler', () => this.open());
  private drawer = element('aside', 'debug-drawer');
  private status = element('p', 'debug-status');
  private values = element('div', 'debug-values');
  private facts = element('dl', 'debug-facts');
  private moodlets = element('select');
  private level = element('input');
  private duration = element('input');
  private moodletInfo = element('p');
  private log = element('textarea', 'debug-log');
  private pause = button('Pausieren', () => {
    void this.run({ action: 'simulation.pause', arguments: {} }, 'Pausieren');
  });
  private resume = button('Fortsetzen', () => {
    void this.run({ action: 'simulation.resume', arguments: {} }, 'Fortsetzen');
  });
  private retry = button('Speichern erneut bestätigen', () => {
    void this.retrySave();
  });
  private console: DebugConsole;
  private rows: Array<{ time: string; command: string; result: unknown }> = [];
  private state?: DebugRead;
  private poll?: ReturnType<typeof setTimeout>;
  private busy = false;
  private destroyed = false;
  private notice = '';
  private titleSignature = '';
  constructor(
    private host: HTMLElement,
    private client: DebugClient,
    private version: string,
  ) {
    this.toggle.className = 'debug-toggle';
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.setAttribute('aria-controls', 'room-debug-drawer');
    this.drawer.id = 'room-debug-drawer';
    this.drawer.setAttribute('aria-label', 'Entwicklerwerkzeuge');
    this.drawer.hidden = true;
    this.status.setAttribute('role', 'status');
    const header = element('header');
    header.append(
      element('h2', '', 'Entwicklerwerkzeuge'),
      button('Debug schließen', () => this.close()),
    );
    const controls = element('div', 'debug-controls');
    controls.append(
      this.pause,
      this.resume,
      button('Ablauf beenden', () => {
        void this.run(
          { action: 'interaction.cancel', arguments: {} },
          'Ablauf beenden',
        );
      }),
      this.setupButton('Bedürfnisse auffüllen', () => {
        void this.run({ action: 'needs.fill', arguments: {} }, 'Bedürfnisse auffüllen');
      }),
    );
    this.level.type = this.duration.type = 'number';
    this.level.min = this.duration.min = '1';
    this.level.value = '1';
    this.duration.max = '86400';
    this.duration.placeholder = 'Katalog';
    const moodletSection = element('section');
    moodletSection.append(
      element('h3', '', 'Moodlets'),
      this.field('Moodlet', this.moodlets),
      this.field('Stufe', this.level),
      this.field('Restzeit dieser Stufe (Sekunden)', this.duration),
      this.moodletInfo,
      this.setupButton('Moodlet setzen', () => {
        const args: Record<string, unknown> = {
          name: this.moodlets.value,
          level: Number(this.level.value),
        };
        if (this.duration.value) args.stage_seconds = Number(this.duration.value);
        void this.run({ action: 'moodlet.set', arguments: args }, 'Moodlet setzen');
      }),
      this.setupButton('Moodlet entfernen', () => {
        void this.run(
          { action: 'moodlet.remove', arguments: { name: this.moodlets.value } },
          'Moodlet entfernen',
        );
      }),
      this.setupButton('Aktive Moodlets leeren', () => {
        void this.run(
          { action: 'moodlets.clear', arguments: {} },
          'Aktive Moodlets leeren',
        );
      }),
    );
    this.level.addEventListener('input', () => this.moodletDetails());
    this.moodlets.addEventListener('change', () => this.moodletDetails());
    this.console = new DebugConsole((args, label) => this.run(args, label));
    this.log.readOnly = true;
    this.log.setAttribute('aria-label', 'Befehlsverlauf und Ergebnisse');
    this.drawer.append(
      header,
      this.status,
      controls,
      this.values,
      moodletSection,
      element('h3', '', 'Zustand'),
      this.facts,
      element('h3', '', 'Konsole'),
      this.console.element,
      this.retry,
      this.log,
      button('Debugbericht herunterladen', () => this.download()),
    );
    for (const type of [
      'pointerdown',
      'pointermove',
      'pointerup',
      'pointercancel',
      'wheel',
      'click',
      'keydown',
      'keyup',
      'dblclick',
    ])
      this.drawer.addEventListener(type, (event) => event.stopPropagation());
    this.retry.hidden = true;
    host.append(this.toggle, this.drawer);
  }
  private setupButton(label: string, action: () => void): HTMLButtonElement {
    const control = button(label, action);
    control.dataset.debugSetup = 'true';
    return control;
  }
  private field(label: string, control: HTMLElement): HTMLLabelElement {
    control.setAttribute('aria-label', label);
    const node = element('label', '', label);
    node.append(control);
    return node;
  }
  update(snapshot: RoomSnapshot): void {
    const paused = snapshot.developer?.paused ?? false;
    this.toggle.textContent = paused ? 'Debug · pausiert' : 'Entwickler';
    this.toggle.classList.toggle('debug-paused', paused);
    const controls = this.host.querySelector<HTMLElement>('.three-view-controls');
    const bottom = controls?.getBoundingClientRect().bottom ?? 28;
    this.toggle.style.top = `${Math.min(this.host.clientHeight - 110, bottom + 8)}px`;
  }
  private open(): void {
    this.drawer.hidden = false;
    this.toggle.setAttribute('aria-expanded', 'true');
    void this.refresh();
  }
  private close(): void {
    this.drawer.hidden = true;
    this.toggle.setAttribute('aria-expanded', 'false');
    clearTimeout(this.poll);
    this.toggle.focus();
  }
  private async refresh(): Promise<void> {
    clearTimeout(this.poll);
    if (this.destroyed || this.drawer.hidden) return;
    if (!this.busy && !this.client.needsRetry) {
      try {
        this.render(await this.client.inspect());
      } catch (error) {
        this.status.textContent =
          error instanceof Error ? error.message : String(error);
      }
    }
    if (!this.destroyed && !this.drawer.hidden)
      this.poll = setTimeout(() => {
        void this.refresh();
      }, 250);
  }
  private render(state: DebugRead): void {
    this.state = state;
    this.status.textContent = `${state.paused ? 'Pausiert' : 'Läuft'} · Revision ${state.revision}. ${state.blocker || 'Testwerte können gesetzt werden.'} ${this.notice}`;
    this.pause.disabled = state.paused;
    this.resume.disabled = !state.paused;
    if (!this.values.childElementCount)
      for (const item of state.values) {
        const input = element('input');
        input.type = 'number';
        input.step = 'any';
        input.min = String(item.minimum);
        input.max = String(item.maximum);
        input.dataset.valueName = item.name;
        const row = element('div', 'debug-value');
        row.append(
          this.field(item.label, input),
          this.setupButton(`${item.label} setzen`, () => {
            const action =
              item.name === 'mood'
                ? 'mood.set'
                : item.name === 'friendship'
                  ? 'friendship.set'
                  : 'need.set';
            void this.run(
              {
                action,
                arguments:
                  action === 'need.set'
                    ? {
                        name: item.name,
                        value: input.value === '' ? null : Number(input.value),
                      }
                    : { value: input.value === '' ? null : Number(input.value) },
              },
              `${item.label} setzen`,
            );
          }),
        );
        this.values.append(row);
      }
    for (const item of state.values) {
      const input = this.values.querySelector<HTMLInputElement>(
        `[data-value-name="${item.name}"]`,
      )!;
      if (document.activeElement !== input)
        input.value = String(Math.round(item.value * 1000) / 1000);
    }
    const signature = JSON.stringify(state.moodlets.map((m) => [m.name, m.label]));
    if (signature !== this.titleSignature) {
      this.titleSignature = signature;
      this.moodlets.replaceChildren(
        ...state.moodlets.map((m) => {
          const o = element('option', '', m.label);
          o.value = m.name;
          return o;
        }),
      );
      this.console.commands(state.commands);
    }
    this.moodletDetails();
    this.facts.replaceChildren(
      ...state.facts.flatMap((f) => [
        element('dt', '', f.name),
        element('dd', '', f.value),
      ]),
    );
    for (const control of this.drawer.querySelectorAll<HTMLButtonElement>(
      '[data-debug-setup]',
    ))
      control.disabled = !!state.blocker || this.client.needsRetry;
    this.retry.hidden = !this.client.needsRetry && !this.state?.unsaved;
  }
  private moodletDetails(): void {
    const m = this.state?.moodlets.find((m) => m.name === this.moodlets.value);
    if (!m) return;
    this.level.max = String(m.maximum_level);
    this.duration.max = String(
      m.stage_limits[Number(this.level.value) - 1] ?? m.stage_limits[0],
    );
    if (Number(this.level.value) > m.maximum_level)
      this.level.value = String(m.maximum_level);
    this.moodletInfo.textContent = m.level
      ? `Aktiv: Stufe ${m.level}, ${m.stage_seconds.toFixed(1)} s · Herkunft: ${m.origin} · Abbau ${m.decay_paused ? 'angehalten' : 'läuft'} · Untere Stufen: ${m.lower_seconds.join(', ') || 'keine'}`
      : 'Derzeit nicht aktiv.';
  }
  private record(command: string, result: unknown): void {
    this.rows.push({ time: new Date().toISOString(), command, result });
    if (this.rows.length > 200) this.rows.shift();
    this.log.value = this.rows
      .map(
        (row) => `${row.time} > ${row.command}\n${JSON.stringify(row.result, null, 2)}`,
      )
      .join('\n\n');
    this.log.scrollTop = this.log.scrollHeight;
  }
  private async accept(reply: RoomReply, label: string): Promise<void> {
    if (!reply.debug || !reply.debugResult || reply.saved !== true)
      throw new Error('Speicherbestätigung fehlt.');
    this.render(reply.debug);
    this.record(label, reply.debugResult);
    this.notice = reply.debugResult.summary;
    this.status.textContent = `${reply.debugResult.summary} ${reply.debug.paused ? 'Simulation pausiert.' : 'Simulation läuft.'}`;
  }
  private async run(args: Record<string, unknown>, label: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = '';
    try {
      await this.accept(await this.client.execute(args), label);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      this.record(label, { error: text, unsaved: this.client.needsRetry });
      this.notice = text;
      this.status.textContent = text;
      this.retry.hidden = !this.client.needsRetry && !this.state?.unsaved;
    } finally {
      this.busy = false;
    }
  }
  private async retrySave(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.accept(
        this.client.needsRetry
          ? await this.client.retry()
          : await this.client.execute({ action: 'state.save', arguments: {} }),
        'Speichern erneut bestätigen',
      );
    } catch (error) {
      this.status.textContent = String(error);
    } finally {
      this.busy = false;
    }
  }
  private download(): void {
    const data = { version: this.version, state: this.state, commands: this.rows };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const link = element('a');
    link.href = url;
    link.download = 'aiko-debug-report.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  destroy(): void {
    this.destroyed = true;
    clearTimeout(this.poll);
    this.drawer.remove();
    this.toggle.remove();
  }
}
