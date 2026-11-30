import type { GameRulesRead } from '../bridge/scene';
import { button, element } from '../ui/dom';
import type { Command } from '../ui/dom';

/** Only visible rule choices are editable; daily form has no UI control. */
export function gameRuleSettings(
  id: string,
  rules: GameRulesRead,
  command: Command,
): HTMLElement {
  const details = element('details', 'game-rule-settings');
  details.append(
    element('summary', '', id === 'quiz' ? 'Quiz-Regeln' : 'Mastermind-Regeln'),
  );
  const choice = element('select');
  const label = element('label', '', id === 'quiz' ? 'Fragen pro Runde ' : 'Versuche ');
  choice.id = `game-rule-${id}`;
  label.htmlFor = choice.id;
  for (const value of id === 'quiz' ? [5, 10, 20] : [8, 10, 12]) {
    const option = element('option', '', String(value));
    option.value = String(value);
    choice.append(option);
  }
  choice.value = String(
    id === 'quiz' ? rules.quiz_questions : rules.mastermind_attempts,
  );
  details.append(label, choice);
  const duplicates = element('input');
  duplicates.type = 'checkbox';
  duplicates.checked = rules.mastermind_duplicates;
  if (id === 'mastermind') {
    const duplicateLabel = element('label', '', 'Doppelte Farben im geheimen Code');
    duplicateLabel.prepend(duplicates);
    details.append(
      duplicateLabel,
      element(
        'p',
        '',
        'Vier Plätze, sechs Farben. In deinen Versuchen dürfen Farben immer mehrfach vorkommen.',
      ),
    );
  }
  const status = element('p');
  status.setAttribute('role', 'status');
  const save = button('Regeln speichern', () => {
    save.disabled = true;
    status.textContent = '';
    void command(
      'game_settings',
      id === 'quiz'
        ? { id, questions: Number(choice.value) }
        : { id, attempts: Number(choice.value), allow_duplicates: duplicates.checked },
    )
      .then(() => {
        status.textContent = 'Gespeichert. Gilt ab dem nächsten Spiel.';
      })
      .catch(() => {
        status.textContent = 'Die Regeln wurden nicht gespeichert.';
      })
      .finally(() => {
        save.disabled = false;
      });
  });
  details.append(save, status);
  return details;
}
