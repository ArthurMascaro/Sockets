import net from "node:net";
import { createInterface } from "node:readline/promises";

import { encodeMessage, LineDecoder, parseServerEvent, ProtocolError, type ServerEvent } from "./protocol.js";

const host = process.env.CHAT_HOST ?? "127.0.0.1";
const port = parsePort(process.env.CHAT_PORT);
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const argumentName = process.argv.slice(2).join(" ").trim();
const username = argumentName || (await terminal.question("Seu nome: ")).trim();

if (username.length === 0) {
  console.error("O nome nao pode ficar vazio.");
  terminal.close();
  process.exitCode = 1;
} else {
  startClient(username);
}

function startClient(name: string): void {
  const socket = net.createConnection({ host, port });
  const decoder = new LineDecoder();
  let connected = false;

  socket.setEncoding("utf8");
  socket.setNoDelay(true);

  socket.on("connect", () => {
    connected = true;
    socket.write(encodeMessage({ type: "join", username: name }));
  });

  socket.on("data", (chunk: string) => {
    try {
      for (const line of decoder.push(chunk)) {
        printEvent(parseServerEvent(line));
      }
    } catch (error) {
      const message = error instanceof ProtocolError ? error.message : "Resposta invalida do servidor.";
      console.error(`[erro] ${message}`);
    }
  });

  socket.on("error", (error) => {
    console.error(`[erro] Nao foi possivel conectar a ${host}:${port}: ${error.message}`);
    process.exitCode = 1;
  });

  socket.on("close", () => {
    console.log("[sistema] Conexao encerrada.");
    terminal.close();
  });

  terminal.on("line", (line) => {
    const text = line.trim();

    if (text === "/sair") {
      terminal.close();
      socket.end();
      return;
    }

    if (text.length > 0 && connected) {
      socket.write(encodeMessage({ type: "message", text }));
    }
  });

  process.once("SIGINT", () => {
    terminal.close();
    socket.end();
  });
}

function printEvent(event: ServerEvent): void {
  if (event.type === "welcome") {
    console.log(`[sistema] Bem-vindo, ${event.username}!`);
    console.log(`[sistema] Usuarios online: ${event.users.join(", ")}`);
    console.log("Digite uma mensagem e pressione Enter. Use /sair para sair.");
    return;
  }

  if (event.type === "system") {
    console.log(`[sistema] ${event.text}`);
    return;
  }

  if (event.type === "error") {
    console.error(`[erro] ${event.message}`);
    return;
  }

  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(event.sentAt));
  console.log(`[${time}] ${event.username}: ${event.text}`);
}

function parsePort(rawPort: string | undefined): number {
  const port = rawPort === undefined ? 3_000 : Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("CHAT_PORT deve ser um numero inteiro entre 1 e 65535.");
  }

  return port;
}
