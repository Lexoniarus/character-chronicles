import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { roomProtocol } from '../src/bridge/commands.ts';

test('actual worker queue blocks Python after failed flush and retries the cached result', async (t) => {
  const replies = [];
  let dispatches = 0,
    flushes = 0;
  const ports = {
    self: { postMessage: (reply) => replies.push(reply) },
    __qaPython: {
      FS: {
        syncfs: (_populate, done) => {
          flushes++;
          done(flushes === 1 ? new Error('Injected IDBFS failure') : null);
        },
      },
    },
    __qaSession: {
      dispatch_json: (message) => {
        dispatches++;
        const request = JSON.parse(message);
        return JSON.stringify({
          protocol: roomProtocol,
          requestId: request.requestId,
          ok: true,
          effect: dispatches,
        });
      },
    },
  };
  const previous = new Map(
    Object.keys(ports).map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  for (const [key, value] of Object.entries(ports))
    Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    for (const [key, value] of previous) {
      if (value) Object.defineProperty(globalThis, key, value);
      else delete globalThis[key];
    }
  });
  let source = readFileSync(
    new URL('../src/platforms/browser/python.worker.ts', import.meta.url),
    'utf8',
  );
  const contract = new URL('../src/bridge/commands.ts', import.meta.url).href;
  source = source.replace("'../../bridge/commands'", JSON.stringify(contract));
  source = source.replace(
    "'./ApplicationIdentity.ts'",
    JSON.stringify(
      new URL('../src/platforms/browser/ApplicationIdentity.ts', import.meta.url).href,
    ),
  );
  // Supply only the worker's already-initialized I/O ports in this isolated test.
  // The shipped worker receives no test hook or extra command.
  source += '\npython = globalThis.__qaPython; session = globalThis.__qaSession;';
  const javascript = stripTypeScriptTypes(source, { mode: 'strip' });
  await import(
    'data:text/javascript;base64,' + Buffer.from(javascript).toString('base64')
  );
  async function send(message, count) {
    ports.self.onmessage({ data: message });
    for (let i = 0; i < 100 && replies.length < count; i++) await setImmediate();
    assert.equal(replies.length, count);
    return replies.at(-1);
  }
  const command = { requestId: 1, name: 'debug_execute', args: { line: 'needs fill' } };
  const failed = await send(command, 1);
  assert.equal(failed.saved, false);
  assert.equal(dispatches, 1);
  const poll = await send({ requestId: 2, name: 'tick' }, 2);
  assert.equal(poll.ok, false);
  assert.equal(
    dispatches,
    1,
    'No later command may enter Python before durability recovers',
  );
  const retried = await send(command, 3);
  assert.equal(retried.saved, true);
  assert.equal(retried.effect, 1);
  assert.equal(dispatches, 1, 'Retry must not replay the setup effect');
  await send({ requestId: 3, name: 'tick' }, 4);
  assert.equal(dispatches, 2);
  assert.equal(flushes, 3);
});
