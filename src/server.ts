import { ChatServer } from "./chat-server.js";

const host = process.env.CHAT_HOST ?? "0.0.0.0";
const port = parsePort(process.env.CHAT_PORT);
const chatServer = new ChatServer({ host, port });

await chatServer.listen();
console.log("Pressione Ctrl+C para encerrar.");

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.log("\nEncerrando servidor...");
  await chatServer.close();
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());

function parsePort(rawPort: string | undefined): number {
  const port = rawPort === undefined ? 3_000 : Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("CHAT_PORT deve ser um numero inteiro entre 1 e 65535.");
  }

  return port;
}
