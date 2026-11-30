import test from 'node:test';
import assert from 'node:assert/strict';
import { StreamingAudioPlayer } from '../src/speech/StreamingAudioPlayer.ts';
import {
  SpeechTextTimeline,
  speechSections,
} from '../src/speech/SpeechTextTimeline.ts';
import { SpeechPresentationController } from '../src/speech/SpeechPresentationController.ts';
import { ZonosSpeechProvider } from '../src/speech/ZonosSpeechProvider.ts';

function audioContext() {
  return {
    currentTime: 0,
    state: 'running',
    destination: {},
    createDynamicsCompressor() {
      return {
        connect() {},
        disconnect() {},
        threshold: {},
        knee: {},
        ratio: {},
        attack: {},
        release: {},
      };
    },
    createWaveShaper() {
      return { connect() {}, disconnect() {} };
    },
    createGain() {
      return {
        connect() {},
        disconnect() {},
        gain: {
          value: 1,
          cancelScheduledValues() {},
          setValueAtTime(value) {
            this.value = value;
          },
          linearRampToValueAtTime(value) {
            this.value = value;
          },
        },
      };
    },
    createBuffer() {
      return { copyToChannel() {} };
    },
    createBufferSource() {
      return { connect() {}, disconnect() {}, start() {}, stop() {} };
    },
    async resume() {
      this.state = 'running';
    },
    async suspend() {
      this.state = 'suspended';
    },
    async close() {
      this.state = 'closed';
    },
  };
}
const flush = async () => {
  for (let i = 0; i < 16; i++) await Promise.resolve();
};

test('startup preparation loads once before any bubble without unlocking or producing audio', async (t) => {
  let initialized = 0,
    createdPlayers = 0,
    streams = 0,
    ready;
  const gate = new Promise((resolve) => (ready = resolve));
  const events = [];
  const provider = {
    async initialize() {
      initialized++;
      await gate;
    },
    async *stream() {
      streams++;
      yield new Float32Array(4410);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (name, args) => events.push({ name, args }),
    () => {},
    () => {
      createdPlayers++;
      return new StreamingAudioPlayer(audioContext());
    },
  );
  t.after(() => presentation.dispose());
  const startup = presentation.prepare();
  await flush();
  assert.equal(createdPlayers, 0);
  assert.equal(streams, 0);
  const enabled = presentation.enable();
  await flush();
  assert.equal(initialized, 1);
  assert.equal(streams, 0);
  assert.deepEqual(events, [{ name: 'speech_mode', args: { external: true } }]);
  ready();
  await Promise.all([startup, enabled]);
  await presentation.prepare();
  assert.equal(initialized, 1);
  assert.equal(createdPlayers, 1);
  presentation.present({ id: 7, text: 'Guten Tag.', external: true }, true);
  await flush();
  assert.equal(streams, 1);
  assert.equal(initialized, 1);
});

test('closing during startup invalidates late engine readiness', async () => {
  let complete;
  const provider = {
    initialize: () => new Promise((resolve) => (complete = resolve)),
    async *stream() {},
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async () => {},
    () => {},
  );
  const startup = presentation.prepare();
  const rejected = assert.rejects(startup, { name: 'AbortError' });
  await presentation.dispose();
  complete();
  await rejected;
});

test('voice off releases the audio context even if the host rejects its command', async () => {
  const clock = audioContext();
  const provider = {
    async initialize() {},
    async *stream() {},
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (_name, args) => {
      if (!args.external) throw new Error('Host unavailable');
    },
    () => {},
    () => new StreamingAudioPlayer(clock),
  );
  await presentation.enable();
  await assert.rejects(presentation.disable(), /Host unavailable/);
  assert.equal(clock.state, 'closed');
  assert.equal(presentation.enabled, false);
});

test('browser audio permission cannot delay model preparation or reveal silent words', async (t) => {
  const clock = audioContext();
  clock.state = 'suspended';
  clock.resume = () => new Promise(() => {});
  let initialized = 0;
  const provider = {
    async initialize() {
      initialized++;
    },
    async *stream() {
      yield new Float32Array(44100).fill(0.1);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async () => {},
    () => {},
    () => new StreamingAudioPlayer(clock),
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  assert.equal(initialized, 1);
  const speech = { id: 1, text: 'Hallo Welt.', external: true };
  presentation.present(speech, true, true);
  await flush();
  assert.equal(presentation.present(speech, true, true).text, '');
  clock.resume = async () => {
    clock.state = 'running';
  };
  await presentation.unlock();
  clock.currentTime = 0.2;
  assert.ok(presentation.present(speech, true, true).text.startsWith('Hallo'));
});

test('all dialogue uses the approved combined German Sakura profile and complete initial audio frames', async () => {
  const provider = new ZonosSpeechProvider('unused', 'unused');
  const requests = [];
  const pcm = new Float32Array([0.125, -0.25, 0.5]);
  const bytes = new Uint8Array(pcm.buffer);
  provider.instance = {
    async localFetch(_url, options) {
      requests.push(JSON.parse(options.body));
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(bytes.slice(0, 3));
            controller.enqueue(bytes.slice(3));
            controller.close();
          },
        }),
      );
    },
  };
  const texts = [
    'Schere, Stein, Papier!',
    'Du bist dran. Setze dein Kreuz.',
    'Vier in einer Reihe. Du hast gewonnen.',
    'Die Erde braucht ungefähr ein Jahr für einen Umlauf um die Sonne.',
    'Da bist du ja. Bleibst du eine Weile?',
    'Danke.',
  ];
  for (const text of texts) {
    const chunks = [];
    for await (const chunk of provider.stream(text, new AbortController().signal))
      chunks.push(...chunk);
    assert.deepEqual(chunks, [...pcm]);
  }
  assert.deepEqual(
    requests.map((request) => request.text),
    texts,
  );
  for (const request of requests) {
    assert.equal(request.language, 'de');
    assert.equal(request.speaker_embedding_id, 'default_c5e098c322aae901');
    assert.equal(request.speaker_mode, 'embedding');
    assert.equal(request.temperature, 0.5);
    assert.deepEqual(request.condition_values, { loudness: -21 });
    assert.deepEqual(request.controls, {
      'accents_l1.deu': 1,
      'delivery.conversational': 0.5,
      'delivery.whisper': -0.5,
      'delivery.tempo': 0.25,
    });
    assert.equal('seed' in request, false);
    assert.equal(request.laci, true);
    assert.equal(request.short_text, 'auto');
    assert.equal(request.stream_codebooks, 10);
  }
});

test('short delivery changes only approved sentence joins and preserves full-bubble context', async () => {
  const provider = new ZonosSpeechProvider('unused', 'unused');
  const requests = [];
  provider.instance = {
    async localFetch(_url, options) {
      requests.push(JSON.parse(options.body));
      return new Response(new Float32Array([0.1]).buffer);
    },
  };
  const cases = [
    [
      'Also gut. Zeig mal, wie du spielst.',
      undefined,
      'Also gut, zeig mal, wie du spielst.',
      0.5,
    ],
    ['Alles klar. Ich bin bereit.', undefined, 'Alles klar, ich bin bereit.', 0.5],
    ['Danke. Das ist nett von dir.', undefined, 'Danke, das ist nett von dir.', 0.5],
    ['Danke. Hina ist hier.', undefined, 'Danke. Hina ist hier.', 0.5],
    [
      'Also gut. Zeig mal.',
      { utteranceText: 'Eine längere Erklärung. '.repeat(20) },
      'Also gut. Zeig mal.',
      0.6,
    ],
    ['x'.repeat(120), undefined, 'x'.repeat(120), 0.5],
    ['x'.repeat(121), undefined, 'x'.repeat(121), 0.6],
  ];
  for (const [text, context, expected, temperature] of cases) {
    for await (const _chunk of provider.stream(
      text,
      new AbortController().signal,
      context,
    )) {
      /* consume */
    }
    const request = requests.at(-1);
    assert.equal(request.text, expected);
    assert.equal(request.temperature, temperature);
    assert.deepEqual(request.condition_values, { loudness: -21 });
  }
});

test('playback drains compressor look-ahead without changing raw mouth amplitude or audio time', () => {
  const clock = audioContext();
  const player = new StreamingAudioPlayer(clock);
  player.begin();
  player.push(new Float32Array(44100).fill(0.1));
  player.end();
  clock.currentTime = 0.5;
  assert.equal(player.amplitude, 1);
  assert.equal(player.time, 0.48);
  clock.currentTime = 1.023;
  assert.equal(player.time, 1);
  assert.equal(player.finished, false);
  clock.currentTime = 1.027;
  assert.equal(player.finished, true);
  player.stop();
  assert.equal(player.time, 0);
  assert.equal(player.amplitude, 0);
});

test('PCM playback clock freezes in real buffer gaps and excludes silence added by scheduling', () => {
  const clock = audioContext(),
    player = new StreamingAudioPlayer(clock);
  player.begin();
  player.push(new Float32Array(8820).fill(0.1));
  clock.currentTime = 0.12;
  assert.ok(Math.abs(player.time - 0.1) < 1e-5);
  assert.ok(player.amplitude > 0.9);
  clock.currentTime = 0.5;
  assert.equal(player.time, 0.2);
  assert.equal(player.active, false);
  player.push(new Float32Array(8820).fill(0.1));
  clock.currentTime = 0.62;
  assert.ok(Math.abs(player.time - 0.3) < 1e-5);
  player.end();
  clock.currentTime = 0.73;
  assert.equal(player.finished, true);
});

test('text progresses on audio time and the final duration does not retract shown words', () => {
  const timeline = new SpeechTextTimeline('Hallo du schöne Welt.');
  assert.equal(timeline.update(0).text, '');
  const first = timeline.update(0.5).text;
  const fitted = timeline.update(0.5, 3).text;
  assert.ok(fitted.startsWith(first));
  assert.equal(timeline.update(3, 3).text, 'Hallo du schöne Welt.');
  assert.deepEqual(speechSections('Hallo! Schön, dich zu sehen.'), [
    'Hallo! Schön, dich zu sehen.',
  ]);
});

test('voice sections preserve short-bubble context and bound longer dialogue without dropping text', () => {
  const short = 'Also gut. Zeig mal, wie du spielst.';
  assert.deepEqual(speechSections(short), [short]);
  const sentence = 'Ein zusammenhängender Satz mit ausreichend vielen Wörtern. ';
  const long = sentence.repeat(18);
  const sections = speechSections(long);
  assert.equal(sections.join(''), long);
  assert.ok(sections.length > 1);
  assert.ok(sections.every((part) => part.length <= 320));
  assert.ok(sections.every((part) => /\.\s*$/.test(part)));
  const unpunctuated = 'lange Erklärung '.repeat(80);
  const bounded = speechSections(unpunctuated);
  assert.equal(bounded.join(''), unpunctuated);
  assert.ok(bounded.every((part) => part.length <= 320));
});

test('one streaming utterance emits completion only after audible playback, never on chunk receipt', async (t) => {
  const clock = audioContext(),
    player = new StreamingAudioPlayer(clock),
    events = [],
    requests = [];
  const provider = {
    async initialize() {},
    async *stream(text) {
      requests.push(text);
      yield new Float32Array(44100).fill(0.1);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (name, args) => events.push({ name, args }),
    () => {},
    () => player,
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  const speech = {
    id: 4,
    text: 'Also gut. Zeig mal, wie du spielst.',
    external: true,
  };
  presentation.present(speech, true);
  await flush();
  assert.deepEqual(requests, [speech.text]);
  assert.equal(events.filter((e) => e.args.phase === 'ended').length, 0);
  clock.currentTime = 0.2;
  const state = presentation.present(speech, true);
  assert.ok(state.text.startsWith('Also'));
  assert.equal(state.playback.active, true);
  presentation.setPaused(true);
  assert.equal(presentation.present(speech, true).playback.active, false);
  presentation.setPaused(false);
  await flush();
  clock.currentTime = 1.1;
  presentation.present(speech, true);
  await flush();
  assert.equal(events.filter((e) => e.args.phase === 'ended').length, 1);
  presentation.present(speech, true);
  await flush();
  assert.equal(events.filter((e) => e.args.phase === 'ended').length, 1);
});

test('long dialogue prefetches bounded sections and finishes only after every section is played', async (t) => {
  const clock = audioContext(),
    events = [],
    requests = [];
  const presentation = new SpeechPresentationController(
    {
      async initialize() {},
      async *stream(text, _signal, context) {
        assert.ok(context.utteranceText.length > 320);
        requests.push(text);
        yield new Float32Array(44100).fill(0.1);
      },
      dispose() {},
    },
    async (name, args) => events.push({ name, args }),
    () => {},
    () => new StreamingAudioPlayer(clock),
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  const speech = {
    id: 11,
    text: 'Eine längere Erklärung besteht aus mehreren Sätzen. '.repeat(20),
    external: true,
  };
  presentation.present(speech, true);
  await flush();
  const count = speechSections(speech.text).length;
  for (let index = 0; index < count; index++) {
    assert.equal(
      events.some((event) => event.args.phase === 'ended'),
      false,
    );
    clock.currentTime += 1.2;
    presentation.present(speech, true);
    await flush();
  }
  assert.ok(requests.length > 1);
  assert.equal(requests.join(''), speech.text);
  assert.ok(requests.every((text) => text.length <= 320));
  assert.equal(events.filter((event) => event.args.phase === 'ended').length, 1);
});

test('replacing a text ID invalidates its old audio completion', async (t) => {
  const clock = audioContext(),
    player = new StreamingAudioPlayer(clock),
    events = [];
  const provider = {
    async initialize() {},
    async *stream() {
      yield new Float32Array(44100);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (name, args) => events.push({ name, args }),
    () => {},
    () => player,
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  presentation.present({ id: 1, text: 'Alt.', external: true }, true);
  await flush();
  presentation.present({ id: 2, text: 'Neu.', external: true }, true);
  await flush();
  clock.currentTime = 1.2;
  presentation.present({ id: 2, text: 'Neu.', external: true }, true);
  await flush();
  assert.equal(
    events.some((e) => e.args.id === 1 && e.args.phase === 'ended'),
    false,
  );
  assert.equal(
    events.some((e) => e.args.id === 2 && e.args.phase === 'ended'),
    true,
  );
});

test('clearing a bubble cancels its audio even when its presentation ID stays the same', async (t) => {
  const clock = audioContext(),
    player = new StreamingAudioPlayer(clock),
    events = [];
  const provider = {
    async initialize() {},
    async *stream() {
      yield new Float32Array(44100).fill(0.1);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (name, args) => events.push({ name, args }),
    () => {},
    () => player,
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  presentation.present({ id: 1, text: 'Hallo Welt.', external: true }, true);
  await flush();
  clock.currentTime = 0.2;
  assert.equal(player.active, true);
  presentation.present({ id: 1, text: '', external: false }, false);
  await flush();
  assert.equal(player.active, false);
  assert.equal(
    events.some((e) => e.args.phase === 'ended'),
    false,
  );
});

test('looking away nearby keeps speech running; leaving fades and dismisses without replay', async (t) => {
  const clock = audioContext(),
    player = new StreamingAudioPlayer(clock),
    events = [];
  let streams = 0;
  const provider = {
    async initialize() {},
    async *stream() {
      streams++;
      yield new Float32Array(44100).fill(0.1);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (name, args) => events.push({ name, args }),
    () => {},
    () => player,
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  const speech = { id: 1, text: 'Hallo Welt.', external: true };
  presentation.present(speech, false, true);
  await flush();
  clock.currentTime = 0.2;
  assert.equal(presentation.present(speech, false, true).playback.active, true);
  assert.equal(
    events.some((e) => e.args.phase === 'started'),
    true,
  );
  assert.equal(presentation.present(speech, false, false).text, '');
  presentation.present(speech, true, true);
  await new Promise((resolve) => setTimeout(resolve, 270));
  assert.equal(player.active, false);
  assert.equal(streams, 1);
  assert.equal(events.filter((e) => e.args.phase === 'cancelled').length, 1);
  assert.equal(
    events.some((e) => e.args.phase === 'ended'),
    false,
  );
});

test('an old fade cannot stop a replacement utterance', async (t) => {
  const clock = audioContext(),
    player = new StreamingAudioPlayer(clock),
    events = [];
  const provider = {
    async initialize() {},
    async *stream() {
      yield new Float32Array(44100).fill(0.1);
    },
    dispose() {},
  };
  const presentation = new SpeechPresentationController(
    provider,
    async (name, args) => events.push({ name, args }),
    () => {},
    () => player,
  );
  t.after(() => presentation.dispose());
  await presentation.enable();
  presentation.present({ id: 1, text: 'Alt.', external: true }, true, true);
  await flush();
  clock.currentTime = 0.2;
  presentation.present({ id: 1, text: 'Alt.', external: true }, false, false);
  presentation.present({ id: 2, text: 'Neu.', external: true }, true, true);
  await flush();
  clock.currentTime = 0.4;
  await new Promise((resolve) => setTimeout(resolve, 270));
  assert.equal(player.active, true);
  assert.equal(
    events.some((e) => e.args.id === 2 && e.args.phase === 'cancelled'),
    false,
  );
});

test('a distant text is dismissed without starting inference or requiring enabled voice', async () => {
  let streams = 0;
  const events = [];
  const presentation = new SpeechPresentationController(
    {
      async initialize() {},
      async *stream() {
        streams++;
      },
      dispose() {},
    },
    async (name, args) => events.push({ name, args }),
    () => {},
  );
  const speech = { id: 4, text: 'Ein alter Kommentar.', external: false };
  presentation.present(speech, false, false);
  presentation.present(speech, false, false);
  await flush();
  assert.equal(streams, 0);
  assert.equal(events.filter((e) => e.args.phase === 'cancelled').length, 1);
  await presentation.dispose();
});
