import { gameRuleSettings } from '../games/GameRuleSettings';
import type { GameRulesRead } from '../bridge/scene';
import type { RoomSnapshot } from '../bridge/RoomClient';
import type { RoomRenderer } from '../room/RoomRenderer';
import type { ObjectDragController } from '../input/ObjectDragController';
import { FoodPanel } from './FoodPanel';
import { FoodTray } from './FoodTray';
import { SocialPanel } from './SocialPanel';
import { MoodletStrip } from './MoodletStrip';
import { StatusPanel } from './StatusPanel';
import { WishPanel } from './WishPanel';
import { SettingsPanel } from './SettingsPanel';
import { CreditsPanel } from './CreditsPanel';
import { UpdateControls } from './UpdateControls';
import { SpeechBubbles } from './SpeechBubbles';
import { RoomArtwork } from './RoomArtwork';
import { RoomMessage } from './RoomMessage';
import type { RoomUpdates } from '../bridge/RoomUpdates';
import { RockPaperScissorsView } from '../games/RockPaperScissorsView';
import { TicTacToeView } from '../games/TicTacToeView';
import { BlackjackView } from '../games/BlackjackView';
import { ConnectFourView } from '../games/ConnectFourView';
import { MastermindView } from '../games/MastermindView';
import { QuizView } from '../games/QuizView';
import type { GameView } from '../games/GameView';
import { GamePreparationView } from '../games/GamePreparationView';
import { GameProps } from '../games/GameProps';
import { button, element } from './dom';
import type { Command } from './dom';
import { ZonosSpeechProvider } from '../speech/ZonosSpeechProvider';
import { SpeechPresentationController } from '../speech/SpeechPresentationController';
import type { VoicePreferences } from '../room/VoicePreferences';

export class RoomUI {
  private voice?: SpeechPresentationController;
  private voiceButton?: HTMLButtonElement;
  private voicePreferred = true;
  private events = new AbortController();
  private toolbar = element('nav', 'room-toolbar');
  private speech: SpeechBubbles;
  private artwork: RoomArtwork;
  private props: GameProps;
  private moodlets: MoodletStrip;
  private foodTray: FoodTray;
  private find = button('Aiko finden', () => {
    if (this.room.petPosition) this.room.camera.lookAt(this.room.petPosition);
  });
  private fix = button('Aiko fixieren', () => {
    if (this.room.camera.following) this.room.camera.releaseFollow();
    else this.room.camera.followPet();
  });
  private panel = element('dialog', 'room-panel');
  private panelBody = element('div', 'panel-body');
  private title = element('h2');
  private snapshot?: RoomSnapshot;
  private panelName = '';
  private activePanel: StatusPanel | WishPanel | undefined;
  private game: GameView | undefined;
  private gameId = '';
  private gameStage = '';
  private gameSignature = '';
  private updates?: UpdateControls;
  private pet = button('Streicheln', () => {
    void this.command('care', { action: 'pet' });
  });
  private sleep = button('Schlafen', () => {
    void this.command('care', { action: 'sleep' });
  });
  private status = new RoomMessage();
  constructor(
    private host: HTMLElement,
    private room: RoomRenderer,
    private drag: ObjectDragController,
    private command: Command,
    updates?: RoomUpdates,
    private downloadReport?: () => Promise<void>,
    private voicePreferences?: VoicePreferences,
  ) {
    this.artwork = new RoomArtwork(room.root, room.assets.ui);
    this.artwork.apply(host);
    this.moodlets = new MoodletStrip(this.artwork);
    this.moodlets.element.classList.add('room-moodlets');
    if (room.assets.voice) {
      const voice = room.assets.voice;
      this.voice = new SpeechPresentationController(
        new ZonosSpeechProvider(new URL(voice.engine, room.root).href, voice.models),
        command,
        (message) => this.message(message),
      );
      this.voicePreferred = voicePreferences?.enabled ?? true;
      this.voiceButton = button(
        this.voicePreferred ? 'Stimme ausschalten' : 'Stimme einschalten',
        () => {
          this.voicePreferred = !this.voicePreferred;
          this.voicePreferences?.setEnabled(this.voicePreferred);
          this.voiceButton!.textContent = this.voicePreferred
            ? 'Stimme ausschalten'
            : 'Stimme einschalten';
          if (this.voicePreferred) this.resumeVoice();
          else void this.voice!.disable().catch((error) => this.message(error));
        },
      );
    }
    this.speech = new SpeechBubbles(host, room, command, this.voice);
    this.props = new GameProps(host, room, this.artwork, command);
    this.foodTray = new FoodTray(room, drag);
    room.onFridgeTap = () => this.open('food');
    if (updates) this.updates = new UpdateControls(updates);
    this.toolbar.setAttribute('aria-label', 'Aikos Zimmer');
    const play = button('Spielen', () => this.open('games'));
    const talk = button('Plaudern', () => this.open('social'));
    play.classList.add('room-wide-action');
    talk.classList.add('room-wide-action');
    this.toolbar.append(
      button('Aiko rufen', () => {
        void command('call', room.callArguments());
      }),
      button('Füttern', () => this.open('food')),
      play,
      talk,
      button('Mehr', () => this.open('more')),
    );
    const header = element('header', 'panel-header');
    header.append(
      this.title,
      button('Schließen', () => {
        this.close();
      }),
    );
    this.panel.append(header, this.panelBody);
    this.panel.setAttribute('aria-label', 'Aikos Zimmermenü');
    this.panel.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    drag.onDragBegin = () => this.dismissPanel();
    host.append(
      this.toolbar,
      this.panel,
      this.foodTray.element,
      this.status.element,
      this.moodlets.element,
    );
    room.followPet(() => {
      this.find.hidden = room.petVisible;
      this.fix.setAttribute('aria-pressed', String(room.camera.following));
      this.fix.textContent = room.camera.following
        ? 'Fixierung lösen'
        : 'Aiko fixieren';
      this.moodlets.element.hidden = this.panel.open;
      this.foodTray.setPanning(room.camera.panning);
    });
    const unlock = () => {
      void this.voice?.unlock().catch((error) => this.message(error));
    };
    host.addEventListener('pointerdown', unlock, {
      capture: true,
      signal: this.events.signal,
    });
    host.addEventListener('keydown', unlock, {
      capture: true,
      signal: this.events.signal,
    });
    document.addEventListener(
      'visibilitychange',
      () => {
        this.voice?.setPaused(document.hidden || !!this.snapshot?.developer?.paused);
      },
      { signal: this.events.signal },
    );
    window.addEventListener(
      'pageshow',
      (event) => {
        if (event.persisted) this.resumeVoice();
      },
      { signal: this.events.signal },
    );
    this.resumeVoice();
  }
  resumeVoice(): void {
    if (this.voicePreferred)
      void this.voice?.enable().catch((error) => this.message(error));
  }
  async suspendVoice(): Promise<void> {
    await this.voice?.dispose();
  }
  private open(name: string): void {
    const snapshot = this.snapshot;
    if (!snapshot || (name === 'food' && this.panelName === 'food')) return;
    if (this.gameId && name !== 'games') {
      void this.command('game_close').then(() => {
        if (!this.gameId) this.open(name);
      });
      return;
    }
    this.foodTray.clear();
    this.panelName = name;
    this.activePanel = undefined;
    this.panelBody.replaceChildren();
    this.panel.querySelector('.game-header-actions')?.remove();
    const titles: Record<string, string> = {
      food: 'Kühlschrank',
      games: 'Spielen',
      social: 'Plaudern',
      status: 'Befinden',
      wishes: 'Wünsche',
      settings: 'Einstellungen',
      credits: 'Quellen und Bildrechte',
      more: 'Mehr',
    };
    this.title.textContent = titles[name] ?? name;
    this.panel.classList.toggle('fridge-panel', name === 'food');
    if (name === 'more') {
      const play = button('Spielen', () => this.open('games'));
      const talk = button('Plaudern', () => this.open('social'));
      play.classList.add('room-compact-action');
      talk.classList.add('room-compact-action');
      this.panelBody.append(
        play,
        talk,
        this.pet,
        this.sleep,
        this.find,
        this.fix,
        button('Befinden', () => this.open('status')),
        button('Wünsche', () => this.open('wishes')),
        button('Einstellungen', () => this.open('settings')),
      );
    }
    if (name === 'food') {
      const fridgeX = this.room.frameFridge();
      this.panel.classList.toggle(
        'fridge-panel-left',
        fridgeX > this.host.clientWidth / 2,
      );
      this.panelBody.append(
        new FoodPanel(snapshot, this.room, (food) => {
          this.dismissPanel();
          this.room.framePetForFeeding();
          this.foodTray.select(food);
          this.foodTray.setPanning(this.room.camera.panning);
        }).element,
      );
    }
    if (name === 'social')
      this.panelBody.append(
        new SocialPanel(async (action, args) => {
          this.close();
          await this.command(action, args);
        }).element,
      );
    if (name === 'status') {
      this.activePanel = new StatusPanel(this.artwork);
      this.activePanel.update(snapshot);
      this.panelBody.append(this.activePanel.element);
    }
    if (name === 'wishes') {
      this.activePanel = new WishPanel(this.command, this.artwork, this.room);
      this.activePanel.update(snapshot);
      this.panelBody.append(this.activePanel.element);
    }
    if (name === 'settings') {
      if (this.voiceButton) this.panelBody.append(this.voiceButton);
      this.panelBody.append(
        new SettingsPanel(snapshot, this.command).element,
        button('Quellen und Bildrechte', () => this.open('credits')),
        button('Paket aus Datei importieren', () => {
          void this.command('suspend').then(() =>
            location.assign(new URL('./', location.href).href + '?install=1'),
          );
        }),
      );
      if (this.updates) this.panelBody.prepend(this.updates.element);
      if (this.downloadReport)
        this.panelBody.append(
          button('Gerätebericht herunterladen', () => {
            void this.downloadReport!().catch((error) => this.message(error));
          }),
        );
    }
    if (name === 'credits')
      this.panelBody.append(new CreditsPanel(snapshot, this.room.root).element);
    if (name === 'games') {
      const games = [
        ['rock_paper_scissors', 'Schere–Stein–Papier'],
        ['tic_tac_toe', 'Tic-Tac-Toe'],
        ['blackjack', 'Blackjack'],
        ['connect_four', 'Vier gewinnt'],
        ['mastermind', 'Mastermind'],
        ['quiz', 'Quiz'],
      ];
      if (this.game) {
        this.title.textContent =
          games.find(([id]) => id === this.gameId)?.[1] ?? 'Spielen';
        this.panelBody.append(this.game.element);
        if (this.game.headerActions) {
          this.game.headerActions.classList.add('game-header-actions');
          const header = this.panel.querySelector('.panel-header')!;
          header.insertBefore(this.game.headerActions, header.lastElementChild);
        }
      } else {
        const menu = element('div', 'game-menu');
        const icons: Record<string, string> = {
          rock_paper_scissors: this.artwork.icon('game_rps', 64),
          tic_tac_toe: this.artwork.icon('game_tic_tac_toe', 64),
          blackjack: this.artwork.game('blackjack-table'),
          connect_four: this.artwork.game('c4-board'),
          mastermind: this.artwork.game('mm-blue'),
          quiz: this.artwork.game('quiz-emblem'),
        };
        for (const [id, label] of games) {
          const control = button(label!, () => {
            void this.command('game_open', { id });
          });
          control.prepend(this.artwork.image(icons[id!]!));
          menu.append(control);
          if (id === 'mastermind' || id === 'quiz')
            menu.append(
              gameRuleSettings(
                id,
                snapshot.catalog.game_rules as GameRulesRead,
                this.command,
              ),
            );
        }
        this.panelBody.append(menu);
      }
    }
    if (!this.panel.open) this.panel.show();
  }
  private close(): void {
    if (this.gameId) void this.command('game_close');
    this.dismissPanel();
  }
  private dismissPanel(): void {
    this.panel.close();
    this.panelName = '';
    this.activePanel = undefined;
  }
  update(snapshot: RoomSnapshot): void {
    this.voice?.setPaused(!!snapshot.developer?.paused || document.hidden);
    this.snapshot = snapshot;
    this.host.classList.toggle('debug-simulation-paused', !!snapshot.developer?.paused);
    const settings = snapshot.catalog.settings as Record<string, unknown>;
    this.host.style.setProperty(
      '--ui-scale',
      String((Number(settings.ui_scale_percent) || 100) / 100),
    );
    this.sleep.textContent = snapshot.pet.sleeping ? 'Aufwecken' : 'Schlafen';
    this.toolbar.inert = !!snapshot.game || !!snapshot.developer?.paused;
    this.foodTray.element.inert = !!snapshot.game || !!snapshot.developer?.paused;
    this.pet.disabled = !!snapshot.game;
    this.sleep.disabled = !!snapshot.game;
    this.speech.update(snapshot);
    this.moodlets.update(snapshot);
    this.props.update(snapshot);
    if (this.activePanel) this.activePanel.update(snapshot);
    const id = String(snapshot.game?.id ?? '');
    this.panel.dataset.game = id;
    const preparation = snapshot.game?.preparation;
    const stage = id ? `${id}:${preparation?.id ?? 'play'}` : '';
    if (stage !== this.gameStage) {
      if (id) this.drag.cancel();
      const previousId = this.gameId;
      this.gameStage = stage;
      this.game?.destroy?.();
      this.game = undefined;
      this.gameId = id;
      this.gameSignature = '';
      const types: Record<string, () => GameView> = {
        rock_paper_scissors: () =>
          new RockPaperScissorsView(this.command, this.artwork),
        tic_tac_toe: () => new TicTacToeView(this.command, this.artwork),
        blackjack: () => new BlackjackView(this.command, this.artwork),
        connect_four: () =>
          new ConnectFourView(this.command, this.artwork, this.room, this.host),
        mastermind: () => new MastermindView(this.command, this.artwork),
        quiz: () => new QuizView(this.command, this.artwork),
      };
      if (id && types[id]) {
        if (id !== previousId || preparation) this.room.frameForGame(id);
        this.game = preparation ? new GamePreparationView() : types[id]!();
        this.open('games');
      } else {
        this.room.camera.setGame(false);
        if (this.panelName === 'games') this.open('games');
      }
    }
    this.panel.classList.toggle('game-panel', !!id);
    this.panel.classList.toggle('game-preparing', !!preparation);
    this.panel.classList.toggle('table-game-panel', id === 'connect_four');
    this.host.classList.toggle('table-game-active', id === 'connect_four');
    if (this.game && snapshot.game) {
      this.game.element.inert = !!snapshot.developer?.paused;
      const game = { ...snapshot.game, paused: !!snapshot.developer?.paused };
      const signature = JSON.stringify(game);
      if (signature !== this.gameSignature) {
        this.game.update(game);
        this.gameSignature = signature;
      }
    }
  }
  message(error: unknown): void {
    this.status.show(error);
  }
  clearMessage(): void {
    this.status.clear();
  }
  async dispose(): Promise<void> {
    this.events.abort();
    await this.voice?.dispose();
  }
}
