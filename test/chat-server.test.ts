import assert from "node:assert/strict";
import net, { type Socket } from "node:net";
import { afterEach, describe, it } from "node:test";

import { ChatServer } from "../src/chat-server.js";
import { encodeMessage, LineDecoder, parseServerEvent, type ClientCommand, type ServerEvent } from "../src/protocol.js";

const silentLogger = { log: (): void => undefined, error: (): void => undefined };
const openServers: ChatServer[] = [];
const openClients: TestClient[] = [];

afterEach(async () => {
  for (const client of openClients.splice(0)) {
    client.close();
  }

  for (const server of openServers.splice(0)) {
    await server.close();
  }
});

describe("ChatServer", () => {
  it("distribui mensagens publicas entre clientes conectados", async () => {
    const port = await startServer();
    const arthur = await connectClient(port);
    const gustavo = await connectClient(port);

    arthur.send({ type: "join", username: "Arthur" });
    await arthur.waitFor((event) => event.type === "welcome");

    gustavo.send({ type: "join", username: "Gustavo" });
    await gustavo.waitFor((event) => event.type === "welcome");
    await arthur.waitFor((event) => event.type === "system" && event.text.includes("Gustavo entrou"));

    gustavo.send({ type: "message", text: "Ola, turma!" });
    const received = await arthur.waitFor((event) => event.type === "message");

    assert.equal(received.type, "message");
    assert.equal(received.username, "Gustavo");
    assert.equal(received.text, "Ola, turma!");
  });

  it("rejeita nomes duplicados sem diferenciar maiusculas", async () => {
    const port = await startServer();
    const first = await connectClient(port);
    const second = await connectClient(port);

    first.send({ type: "join", username: "Raul" });
    await first.waitFor((event) => event.type === "welcome");

    second.send({ type: "join", username: "raul" });
    const error = await second.waitFor((event) => event.type === "error");

    assert.equal(error.type, "error");
    assert.match(error.message, /ja esta em uso/i);
  });

  it("informa os demais clientes quando alguem sai", async () => {
    const port = await startServer();
    const fernando = await connectClient(port);
    const raul = await connectClient(port);

    fernando.send({ type: "join", username: "Fernando" });
    await fernando.waitFor((event) => event.type === "welcome");
    raul.send({ type: "join", username: "Raul" });
    await raul.waitFor((event) => event.type === "welcome");
    await fernando.waitFor((event) => event.type === "system" && event.text.includes("Raul entrou"));

    raul.close();
    const notification = await fernando.waitFor(
      (event) => event.type === "system" && event.text.includes("Raul saiu"),
    );

    assert.equal(notification.type, "system");
  });
});

async function startServer(): Promise<number> {
  const server = new ChatServer({ host: "127.0.0.1", port: 0, logger: silentLogger });
  openServers.push(server);
  return (await server.listen()).port;
}

async function connectClient(port: number): Promise<TestClient> {
  const socket = net.createConnection({ host: "127.0.0.1", port });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });

  const client = new TestClient(socket);
  openClients.push(client);
  return client;
}

class TestClient {
  private readonly decoder = new LineDecoder();
  private readonly events: ServerEvent[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(private readonly socket: Socket) {
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      for (const line of this.decoder.push(chunk)) {
        this.events.push(parseServerEvent(line));
      }

      for (const listener of this.listeners) {
        listener();
      }
    });
  }

  send(command: ClientCommand): void {
    this.socket.write(encodeMessage(command));
  }

  close(): void {
    this.socket.destroy();
  }

  async waitFor(predicate: (event: ServerEvent) => boolean): Promise<ServerEvent> {
    const existing = this.events.find(predicate);
    if (existing !== undefined) {
      return existing;
    }

    return await new Promise<ServerEvent>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.listeners.delete(check);
        reject(new Error("Tempo esgotado aguardando evento do servidor."));
      }, 2_000);

      const check = (): void => {
        const event = this.events.find(predicate);
        if (event !== undefined) {
          clearTimeout(timeout);
          this.listeners.delete(check);
          resolve(event);
        }
      };

      this.listeners.add(check);
    });
  }
}
