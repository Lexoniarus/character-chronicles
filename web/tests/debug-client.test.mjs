import test from 'node:test';
import assert from 'node:assert/strict';
import { DebugClient } from '../src/debug/DebugClient.ts';
import { RoomCommandError } from '../src/bridge/RoomClient.ts';
import { roomProtocol } from '../src/bridge/commands.ts';
import { BrowserRoomClient } from '../src/platforms/browser/BrowserRoomClient.ts';

test('inspection reads a dedicated projection without applying a game snapshot', async () => {
  let received = 0;
  const calls = [];
  const client = new DebugClient(
    {
      command: async (name) => {
        calls.push(name);
        return { debug: { paused: true } };
      },
    },
    async () => {
      received++;
    },
  );
  assert.equal((await client.inspect()).paused, true);
  assert.deepEqual(calls, ['debug_inspect']);
  assert.equal(received, 0);
});

test('failed durability requires retry of the same request rather than another effect', async () => {
  let attempts = 0,
    received = 0;
  const raw = {
    command: async () => {
      attempts++;
      throw new RoomCommandError('flush failed', 17, false);
    },
    retry: async (id) => {
      assert.equal(id, 17);
      return { saved: true, debugResult: { summary: 'saved' } };
    },
  };
  const client = new DebugClient(raw, async () => {
    received++;
  });
  await assert.rejects(client.execute({ line: 'needs fill' }), /flush failed/);
  assert.equal(client.needsRetry, true);
  await assert.rejects(client.execute({ line: 'needs fill' }), /Zuerst/);
  assert.equal(attempts, 1);
  assert.equal(received, 0);
  assert.equal((await client.retry()).saved, true);
  assert.equal(received, 1);
  assert.equal(client.needsRetry, false);
});

test('validated command errors propagate without applying a result or forcing a retry', async () => {
  const client = new DebugClient(
    {
      command: async () => {
        throw new RoomCommandError('invalid argument', 2, true);
      },
    },
    async () => {
      assert.fail('Failed operation must not apply a snapshot');
    },
  );
  await assert.rejects(client.execute({ line: 'need energy nan' }), /invalid argument/);
  assert.equal(client.needsRetry, false);
});

test('browser client pins the original unsaved message across later rejected polls', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  const messages = [];
  let worker;
  class FakeWorker {
    constructor() {
      worker = this;
    }
    postMessage(message) {
      messages.push(message);
    }
    terminate() {}
  }
  Object.defineProperty(globalThis, 'Worker', {
    configurable: true,
    value: FakeWorker,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'Worker', previous);
    else delete globalThis.Worker;
  });
  const client = new BrowserRoomClient();
  const first = client.command('debug_execute', { line: 'needs fill' });
  worker.onmessage({
    data: {
      protocol: roomProtocol,
      requestId: 1,
      ok: false,
      saved: false,
      error: 'flush failed',
    },
  });
  await assert.rejects(first, /flush failed/);
  const poll = client.command('tick');
  worker.onmessage({
    data: {
      protocol: roomProtocol,
      requestId: 2,
      ok: false,
      saved: false,
      error: 'unsaved',
    },
  });
  await assert.rejects(poll, /unsaved/);
  const retry = client.retry(1);
  assert.deepEqual(messages[2], messages[0]);
  worker.onmessage({
    data: { protocol: roomProtocol, requestId: 1, ok: true, saved: true },
  });
  assert.equal((await retry).saved, true);
  await assert.rejects(client.retry(1), /Keine passende/);
  await client.close();
});
