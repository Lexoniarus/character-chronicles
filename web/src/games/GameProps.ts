import type { RoomSnapshot } from '../bridge/RoomClient';
import type { RoomRenderer } from '../room/RoomRenderer';
import type { PetScreenBounds } from '../room/RoomAssets';
import { element } from '../ui/dom';
import type { Command } from '../ui/dom';
import type { RoomArtwork } from '../ui/RoomArtwork';
import { record, values } from './GameView';
import { cardHandFrame } from './CardHandLayout';

/** Character-side game artwork, separate from speech and from World objects. */
export class GameProps {
  private root = element('section', 'pet-game-props');
  private rps = element('div', 'pet-rps-hand');
  private hand: HTMLImageElement;
  private dealer = element('div', 'bj-dealer');
  private flight = element('div', 'game-flight');
  private game?: Record<string, unknown>;
  private received = 0;
  private paused = false;
  private motionKey = '';
  private motionImages: HTMLImageElement[] = [];
  private gathered: DOMRect[] = [];
  private handSignature = '';

  constructor(
    private host: HTMLElement,
    room: RoomRenderer,
    private art: RoomArtwork,
    command: Command,
  ) {
    this.root.setAttribute('aria-label', 'Aikos Spielgegenstände');
    this.hand = art.image('', '');
    this.rps.append(element('small', '', 'Aikos Hand'), this.hand);
    this.root.append(this.rps, this.dealer, this.flight);
    host.append(this.root);
    room.followPet((bounds) => this.draw(bounds));
  }

  update(snapshot: RoomSnapshot): void {
    this.paused = !!snapshot.developer?.paused;
    const previous = this.game?.id;
    this.game = snapshot.game?.preparing ? undefined : (snapshot.game ?? undefined);
    this.received = performance.now();
    if (previous !== this.game?.id) {
      this.handSignature = '';
      this.motionKey = '';
      this.motionImages = [];
      this.flight.replaceChildren();
    }
    const game = this.game;
    this.rps.hidden =
      game?.id !== 'rock_paper_scissors' || typeof game.aiko !== 'string';
    if (!this.rps.hidden) {
      const move = String(game!.aiko),
        labels: Record<string, string> = {
          rock: 'Stein',
          paper: 'Papier',
          scissors: 'Schere',
        };
      this.hand.src = this.art.icon(`play_rps_${move}`);
      this.hand.alt = labels[move] ?? move;
    }
    this.dealer.hidden = game?.id !== 'blackjack';
    if (!this.dealer.hidden) {
      const cards = values(record(game!.hand).cards),
        total = record(game!.table).dealer_total,
        signature = JSON.stringify([cards, total]);
      if (signature !== this.handSignature) {
        this.handSignature = signature;
        this.dealer.replaceChildren(
          element(
            'strong',
            '',
            `Aikos Karten${total === null || total === undefined ? '' : ` · ${total}`}`,
          ),
        );
        for (const [index, value] of cards.entries()) {
          const card = record(value);
          const image = this.art.image(
            this.card(value),
            value ? `${card.rank} ${card.suit}` : 'Verdeckte Karte',
          );
          image.dataset.dealerIndex = String(index);
          image.style.setProperty('--card-index', String(index));
          this.dealer.append(image);
        }
        this.dealer.style.setProperty(
          '--card-count',
          String(Math.max(1, cards.length)),
        );
      }
      this.dealer.classList.toggle('flipping', !!game!.flip);
    }
    this.host.dataset.gameMotion = String(
      record(record(game?.props).motion).kind ?? '',
    );
  }

  private card(value: unknown): string {
    const card = record(value);
    return this.art.file(
      `playing_cards/${value ? `card_${card.suit}_${card.rank}.png` : 'card_back.png'}`,
    );
  }

  private place(node: HTMLElement, x: number, y: number, width?: number): void {
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    if (width !== undefined) node.style.width = `${width}px`;
  }

  private draw(bounds: PetScreenBounds): void {
    const game = this.game;
    const inline =
      this.host.classList.contains('three-game-active') &&
      this.host.clientHeight <= 480 &&
      this.host.clientWidth > this.host.clientHeight
        ? this.host.querySelector<HTMLElement>('.game-view .game-content')
        : null;
    for (const [prop, owner] of [
      [this.rps, 'rock_paper_scissors'],
      [this.dealer, 'blackjack'],
    ] as const) {
      const gameContent =
        (owner === 'blackjack' || owner === 'rock_paper_scissors') &&
        game?.id === owner &&
        this.host.classList.contains('three-game-active')
          ? this.host.querySelector<HTMLElement>('.game-view .game-content')
          : null;
      const embedded = gameContent ?? (inline && game?.id === owner ? inline : null);
      const target = embedded ?? this.root;
      if (prop.parentElement !== target) {
        const status = embedded?.querySelector('.game-state');
        if (status) status.after(prop);
        else target.append(prop);
      }
      prop.classList.toggle('game-inline-prop', !!embedded);
    }
    this.root.hidden =
      !game ||
      game.id === 'connect_four' ||
      bounds.x + bounds.width < 0 ||
      bounds.x > this.host.clientWidth;
    if (!game || this.root.hidden) return;
    if (game.id === 'blackjack' && this.host.classList.contains('three-room')) {
      const view = this.host.querySelector<HTMLElement>('.game-view');
      const hands = [
        ...this.host.querySelectorAll<HTMLElement>('.bj-dealer,.bj-player .card-hand'),
      ];
      const many = hands.some(
        (hand) => hand.querySelectorAll('img,.bj-card-target').length > 6,
      );
      view?.classList.toggle('bj-many-cards', many);
      for (const hand of hands) {
        const count = hand.querySelectorAll('img,.bj-card-target').length;
        const content = this.host.querySelector<HTMLElement>(
          '.game-view .game-content',
        );
        const available = content?.clientHeight ?? 200;
        const stacked =
          many ||
          (this.host.clientHeight > this.host.clientWidth &&
            this.host.clientWidth < 650);
        const split = view?.classList.contains('bj-split');
        const rows = stacked ? 2 : 1;
        const maximum = Math.max(
          48,
          Math.min(
            this.host.clientHeight <= 480 ? 96 : 112,
            (available - (split ? 12 : 24)) / rows - 32,
          ),
        );
        const frame = cardHandFrame(hand.clientWidth, count, maximum);
        hand.style.setProperty('--card-size', `${frame.card}px`);
        hand.style.setProperty('--card-step', `${frame.step}px`);
        hand.style.setProperty('--card-inset', `${frame.inset}px`);
      }
    }
    const right = bounds.x + bounds.width,
      bottom = bounds.y + bounds.height;
    const panel = this.host.querySelector('.room-panel[open]')?.getBoundingClientRect();
    const limit =
      panel && panel.top < bounds.y + bounds.height / 2
        ? panel.left
        : this.host.clientWidth;
    const speech = this.host
      .querySelector<HTMLElement>('.room-speech:not([hidden])')
      ?.getBoundingClientRect();
    const handX = Math.min(
      limit - 126,
      Math.max(right + 10, (speech?.right ?? 0) + 12),
    );
    this.place(this.rps, Math.max(8, handX), Math.max(90, bounds.y - 148), 120);
    const pending = record(record(game.props).motion);
    const count = Math.max(
        values(record(game.hand).cards).length,
        pending.kind === 'dealer' ? Number(pending.index) + 1 : 0,
      ),
      dealerWidth = 96 + Math.max(0, count - 1) * 32;
    this.place(
      this.dealer,
      Math.max(8, bounds.x - dealerWidth - 12),
      Math.min(this.host.clientHeight - 134, bounds.y + bounds.height * 0.35),
      dealerWidth,
    );
    const motion = record(record(game.props).motion),
      key = `${game.id}:${motion.id ?? ''}`;
    if (key !== this.motionKey) {
      this.motionKey = key;
      this.flight.replaceChildren();
      this.motionImages = [];
      this.gathered =
        motion.kind === 'gather'
          ? [
              ...this.host.querySelectorAll(
                '.bj-player img[data-card-index], .bj-dealer img[data-dealer-index]',
              ),
            ].map((node) => node.getBoundingClientRect())
          : [];
      const amount =
        motion.kind === 'shuffle'
          ? 6
          : motion.kind === 'gather'
            ? this.gathered.length
            : motion.kind
              ? 1
              : 0;
      for (let i = 0; i < amount; i++) {
        const image = this.art.image(this.card(null));
        this.motionImages.push(image);
        this.flight.append(image);
      }
    }
    if (!motion.kind) return;
    const duration = Number(motion.duration),
      fraction = Math.min(
        1,
        Number(motion.fraction) +
          (this.paused ? 0 : performance.now() - this.received) / duration,
      );
    const deck = (
        this.host.querySelector('.bj-hit') ?? this.dealer
      ).getBoundingClientRect(),
      start = { x: deck.left + deck.width / 2, y: deck.top + deck.height / 2 };
    if (motion.kind === 'shuffle') {
      this.motionImages.forEach((image, i) => {
        const spread =
          Math.sin(Math.PI * fraction) * Math.sin(fraction * 6 * Math.PI + i);
        this.place(
          image,
          start.x + spread * 38,
          start.y - Math.abs(spread) * 16 - i,
          96,
        );
      });
    } else if (motion.kind === 'gather') {
      this.motionImages.forEach((image, i) => {
        const from = this.gathered[i]!;
        this.place(
          image,
          from.x + from.width / 2 + (start.x - from.x - from.width / 2) * fraction,
          from.y + from.height / 2 + (start.y - from.y - from.height / 2) * fraction,
          96,
        );
      });
    } else {
      const player = this.host.querySelector('.bj-player')?.getBoundingClientRect();
      if (!player) return;
      const index = Number(motion.index),
        dealer = this.dealer.getBoundingClientRect();
      const dealerCard = this.dealer
        .querySelector(`[data-dealer-index="${index}"]`)
        ?.getBoundingClientRect();
      const placeholder = this.host
        .querySelector('.bj-card-target')
        ?.getBoundingClientRect();
      const target =
        motion.kind === 'dealer'
          ? dealerCard
            ? {
                x: dealerCard.left + dealerCard.width / 2,
                y: dealerCard.top + dealerCard.height / 2,
              }
            : { x: dealer.left + 48 + index * 32, y: dealer.top + 72 }
          : placeholder
            ? {
                x: placeholder.left + placeholder.width / 2,
                y: placeholder.top + placeholder.height / 2,
              }
            : {
                x: player.left + 60 + index * 62,
                y: player.top + player.height * 0.55,
              };
      const ease = fraction * fraction * (3 - 2 * fraction),
        image = this.motionImages[0];
      if (!image) return;
      image.src = this.card(fraction >= 0.5 ? motion.card : null);
      const flip = Math.min(7, Math.max(0, Math.floor(((fraction - 0.2) / 0.6) * 8))),
        compression = motion.card ? [1, 2, 4, 8, 8, 4, 2, 1][flip]! : 1;
      const width =
        motion.kind === 'player' && placeholder
          ? 80 + (placeholder.width - 80) * ease
          : 96;
      this.place(
        image,
        start.x + (target.x - start.x) * ease,
        start.y + (target.y - start.y) * ease - 28 * Math.sin(Math.PI * fraction),
        width / compression,
      );
    }
  }
}
