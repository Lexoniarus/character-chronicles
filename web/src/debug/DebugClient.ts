import type { RoomClient, RoomReply } from '../bridge/RoomClient.ts';
import { RoomCommandError } from '../bridge/RoomClient.ts';
import type { DebugRead } from '../bridge/scene';

/** Preserve result/error identity instead of using the ordinary toast wrapper. */
export class DebugClient {
  private unsavedId?: number;
  private client: RoomClient;
  private receive: (reply: RoomReply) => Promise<void>;
  constructor(client: RoomClient, receive: (reply: RoomReply) => Promise<void>) {
    this.client = client;
    this.receive = receive;
  }
  get needsRetry(): boolean {
    return this.unsavedId !== undefined;
  }
  async inspect(): Promise<DebugRead> {
    const reply = await this.client.command('debug_inspect');
    if (!reply.debug) throw new Error('Entwicklerzustand fehlt.');
    return reply.debug;
  }
  async execute(args: Record<string, unknown>): Promise<RoomReply> {
    if (this.needsRetry)
      throw new Error('Zuerst die ungespeicherte Aktion erneut bestätigen.');
    try {
      const reply = await this.client.command('debug_execute', args);
      await this.receive(reply);
      return reply;
    } catch (error) {
      if (error instanceof RoomCommandError && !error.saved)
        this.unsavedId = error.requestId;
      throw error;
    }
  }
  async retry(): Promise<RoomReply> {
    if (this.unsavedId === undefined || !this.client.retry)
      throw new Error('Keine Aktion zum erneuten Speichern.');
    const reply = await this.client.retry(this.unsavedId);
    this.unsavedId = undefined;
    await this.receive(reply);
    return reply;
  }
}
