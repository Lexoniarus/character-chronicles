import { button, element } from '../ui/dom';
import type { Command } from '../ui/dom';
import { GameFrame, record, values } from './GameView';
import type { GameView } from './GameView';
import type { RoomArtwork } from '../ui/RoomArtwork';

export class BlackjackView extends GameFrame implements GameView {
  private table = element('div', 'blackjack-table');
  private hit = button('Karte', () => this.action('hit'));
  private stand = button('Bleiben', () => this.action('stand'));
  private split = button('Teilen', () => this.action('split'));
  private signature = '';
  readonly headerActions?: HTMLElement;
  private nextButton = this.next();
  constructor(
    command: Command,
    private art: RoomArtwork,
  ) {
    super(command);
    this.element.dataset.game = 'blackjack';
    this.hit.classList.add('bj-hit');
    this.stand.classList.add('bj-stand');
    this.table.classList.add('bj-player');
    {
      this.headerActions = element('div', 'game-header-actions');
      this.headerActions.append(this.hit, this.stand, this.split, this.nextButton);
      this.nextButton.textContent = 'Neue Hand';
      this.content.append(this.table);
    }
  }
  update(data: Record<string, unknown>): void {
    this.scoreline(data.score);
    const table = record(data.table);
    const signature = JSON.stringify(table);
    if (signature !== this.signature) {
      this.signature = signature;
      this.table.replaceChildren();
      const hands = values(table.hands);
      this.element.classList.toggle('bj-split', hands.length === 2);
      for (const [handIndex, raw] of (hands.length
        ? hands
        : [{ cards: table.player, total: table.player_total }]
      ).entries()) {
        const data = record(raw);
        const hand = element('div', 'card-hand');
        hand.dataset.handIndex = String(handIndex);
        hand.classList.toggle(
          'bj-active-hand',
          table.active_hand === handIndex && !table.result,
        );
        const result =
          data.result === 'win'
            ? ' · gewonnen'
            : data.result === 'loss'
              ? ' · verloren'
              : data.result === 'draw'
                ? ' · gleich'
                : data.busted
                  ? ' · überkauft'
                  : data.done
                    ? ' · fertig'
                    : '';
        hand.append(
          element(
            'h3',
            '',
            `${hands.length === 2 ? `Hand ${handIndex + 1}` : 'Deine Karten'} · ${data.total ?? '–'}${result}`,
          ),
        );
        for (const [index, value] of values(data.cards).entries()) {
          const card = record(value),
            image = element('img');
          image.src = this.art.file(
            `playing_cards/${value ? `card_${card.suit}_${card.rank}.png` : 'card_back.png'}`,
          );
          image.dataset.cardIndex = String(index);
          image.style.setProperty('--card-index', String(index));
          image.draggable = false;
          image.alt = value ? `${card.rank} ${card.suit}` : 'Verdeckte Karte';
          hand.append(image);
        }
        this.table.append(hand);
      }
    }
    const allowed = table.phase === 'player' && !data.busy;
    this.hit.disabled = this.stand.disabled = !allowed;
    this.split.disabled = !allowed || !table.can_split;
    this.split.hidden = !table.can_split;
    this.hit.hidden = this.stand.hidden = !!table.result;
    this.nextButton.hidden = !table.result || !!data.busy;
    this.table.querySelector('.bj-card-target')?.remove();
    const motion = record(record(data.props).motion);
    if (motion.kind === 'player') {
      const target = element('span', 'bj-card-target');
      target.setAttribute('aria-hidden', 'true');
      const hand = this.table.querySelector(
        `[data-hand-index="${Number(motion.hand_index ?? 0)}"]`,
      );
      target.style.setProperty(
        '--card-index',
        String(hand?.querySelectorAll('img').length ?? 0),
      );
      hand?.append(target);
    }
    this.status.textContent = table.result
      ? table.result === 'win'
        ? 'Du gewinnst.'
        : table.result === 'loss'
          ? 'Aiko gewinnt.'
          : 'Unentschieden.'
      : allowed
        ? 'Noch eine Karte oder bleiben?'
        : 'Aiko gibt die Karten.';
  }
}
