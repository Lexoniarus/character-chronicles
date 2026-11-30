import type { DebugCommandRead } from '../bridge/scene';
import { button, element } from '../ui/dom';

export class DebugConsole {
  readonly element = element('section', 'debug-console');
  private input = element('input');
  private history: string[] = [];
  private index = 0;
  private suggestions = element('datalist');
  constructor(run: (args: Record<string, unknown>, label: string) => Promise<void>) {
    const form = element('form');
    const label = element('label', '', 'Konsolenbefehl');
    this.input.id = 'debug-command-line';
    label.htmlFor = this.input.id;
    this.input.maxLength = 1024;
    this.input.autocomplete = 'off';
    this.suggestions.id = 'debug-command-suggestions';
    this.input.setAttribute('list', this.suggestions.id);
    const send = button('Ausführen', () => form.requestSubmit());
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const line = this.input.value.trim();
      if (!line) return;
      this.history.push(line);
      if (this.history.length > 200) this.history.shift();
      this.index = this.history.length;
      void run({ line }, line);
    });
    this.input.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      this.index = Math.max(
        0,
        Math.min(this.history.length, this.index + (event.key === 'ArrowUp' ? -1 : 1)),
      );
      this.input.value = this.history[this.index] ?? '';
    });
    form.append(label, this.input, send, this.suggestions);
    this.element.append(form);
  }
  commands(commands: DebugCommandRead[]): void {
    this.suggestions.replaceChildren(
      ...commands.map((command) => {
        const option = element('option');
        option.value = command.syntax;
        return option;
      }),
    );
  }
}
