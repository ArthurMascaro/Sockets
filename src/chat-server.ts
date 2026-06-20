import net, { type AddressInfo, type Socket } from "node:net";

import {
  encodeMessage,
  LineDecoder,
  parseClientCommand,
  ProtocolError,
  type ClientCommand,
  type ServerEvent,
} from "./protocol.js";

export interface ChatServerOptions {
  host?: string;
  port?: number;
  logger?: Pick<Console, "log" | "error">;
}

interface ClientSession {
  decoder: LineDecoder;
  username?: string;
}

export class ChatServer {
  private readonly host: string;
  private readonly port: number;
  private readonly logger: Pick<Console, "log" | "error">;
  private readonly sessions = new Map<Socket, ClientSession>();
  private readonly server = net.createServer((socket) => this.handleConnection(socket));

  constructor(options: ChatServerOptions = {}) {
    this.host = options.host ?? "0.0.0.0";
    this.port = options.port ?? 3_000;
    this.logger = options.logger ?? console;
    this.server.on("error", (error) => this.logger.error(`Erro no servidor: ${error.message}`));
  }

  async listen(): Promise<AddressInfo> {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => reject(error);
      this.server.once("error", onError);
      this.server.listen(this.port, this.host, () => {
        this.server.off("error", onError);
        resolve();
      });
    });

    const address = this.server.address();
    if (address === null || typeof address === "string") {
      throw new Error("Nao foi possivel obter o endereco do servidor.");
    }

    this.logger.log(`Servidor TCP escutando em ${address.address}:${address.port}`);
    return address;
  }

  async close(): Promise<void> {
    for (const socket of this.sessions.keys()) {
      socket.destroy();
    }

    if (!this.server.listening) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      this.server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  private handleConnection(socket: Socket): void {
    const session: ClientSession = { decoder: new LineDecoder() };
    this.sessions.set(socket, session);
    socket.setEncoding("utf8");
    socket.setNoDelay(true);
    socket.setKeepAlive(true);

    socket.on("data", (chunk: string) => this.handleData(socket, session, chunk));
    socket.on("close", () => this.handleDisconnect(socket, session));
    socket.on("error", (error) => this.logger.error(`Erro de conexao: ${error.message}`));
  }

  private handleData(socket: Socket, session: ClientSession, chunk: string): void {
    try {
      for (const line of session.decoder.push(chunk)) {
        this.handleCommand(socket, session, parseClientCommand(line));
      }
    } catch (error) {
      const message = error instanceof ProtocolError ? error.message : "Falha ao processar o pacote.";
      this.send(socket, { type: "error", message });
    }
  }

  private handleCommand(socket: Socket, session: ClientSession, command: ClientCommand): void {
    if (command.type === "join") {
      this.join(socket, session, command.username);
      return;
    }

    if (session.username === undefined) {
      this.send(socket, { type: "error", message: "Informe seu nome antes de enviar mensagens." });
      return;
    }

    this.broadcast({
      type: "message",
      username: session.username,
      text: command.text,
      sentAt: new Date().toISOString(),
    });
  }

  private join(socket: Socket, session: ClientSession, username: string): void {
    if (session.username !== undefined) {
      this.send(socket, { type: "error", message: "O nome deste cliente ja foi definido." });
      return;
    }

    const duplicate = [...this.sessions.values()].some(
      (candidate) => candidate.username?.toLocaleLowerCase("pt-BR") === username.toLocaleLowerCase("pt-BR"),
    );

    if (duplicate) {
      this.send(socket, { type: "error", message: "Esse nome ja esta em uso." });
      socket.end();
      return;
    }

    session.username = username;
    const users = [...this.sessions.values()]
      .flatMap((candidate) => (candidate.username === undefined ? [] : [candidate.username]))
      .sort((left, right) => left.localeCompare(right, "pt-BR"));

    this.send(socket, { type: "welcome", username, users });
    this.broadcast({ type: "system", text: `${username} entrou no chat.` }, socket);
    this.logger.log(`${username} conectou.`);
  }

  private handleDisconnect(socket: Socket, session: ClientSession): void {
    this.sessions.delete(socket);

    if (session.username !== undefined) {
      this.broadcast({ type: "system", text: `${session.username} saiu do chat.` });
      this.logger.log(`${session.username} desconectou.`);
    }
  }

  private broadcast(event: ServerEvent, except?: Socket): void {
    for (const [socket, session] of this.sessions) {
      if (socket !== except && session.username !== undefined && !socket.destroyed) {
        this.send(socket, event);
      }
    }
  }

  private send(socket: Socket, event: ServerEvent): void {
    if (!socket.destroyed) {
      socket.write(encodeMessage(event));
    }
  }
}
