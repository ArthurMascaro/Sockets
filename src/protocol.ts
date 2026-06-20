export const MAX_USERNAME_LENGTH = 24;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_LINE_LENGTH = 2_048;

export type ClientCommand =
  | { type: "join"; username: string }
  | { type: "message"; text: string };

export type ServerEvent =
  | { type: "welcome"; username: string; users: string[] }
  | { type: "system"; text: string }
  | { type: "message"; username: string; text: string; sentAt: string }
  | { type: "error"; message: string };

export class ProtocolError extends Error {}

export class LineDecoder {
  private buffer = "";

  push(chunk: string): string[] {
    this.buffer += chunk;

    if (this.buffer.length > MAX_LINE_LENGTH && !this.buffer.includes("\n")) {
      this.buffer = "";
      throw new ProtocolError("Mensagem recebida excede o limite permitido.");
    }

    const parts = this.buffer.split("\n");
    this.buffer = parts.pop() ?? "";

    return parts.filter((line) => line.trim().length > 0);
  }
}

export function encodeMessage(message: ClientCommand | ServerEvent): string {
  return `${JSON.stringify(message)}\n`;
}

export function parseClientCommand(line: string): ClientCommand {
  const value = parseJsonObject(line);

  if (value.type === "join") {
    const username = requireString(value.username, "Nome de usuario invalido.").trim();

    if (username.length < 2 || username.length > MAX_USERNAME_LENGTH || hasControlCharacters(username)) {
      throw new ProtocolError(`O nome deve ter entre 2 e ${MAX_USERNAME_LENGTH} caracteres.`);
    }

    return { type: "join", username };
  }

  if (value.type === "message") {
    const text = requireString(value.text, "Mensagem invalida.").trim();

    if (text.length === 0 || text.length > MAX_MESSAGE_LENGTH || hasControlCharacters(text)) {
      throw new ProtocolError(`A mensagem deve ter entre 1 e ${MAX_MESSAGE_LENGTH} caracteres.`);
    }

    return { type: "message", text };
  }

  throw new ProtocolError("Tipo de comando desconhecido.");
}

export function parseServerEvent(line: string): ServerEvent {
  return parseJsonObject(line) as unknown as ServerEvent;
}

function parseJsonObject(line: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(line);

    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new ProtocolError("O pacote deve ser um objeto JSON.");
    }

    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ProtocolError) {
      throw error;
    }

    throw new ProtocolError("Pacote JSON invalido.");
  }
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== "string") {
    throw new ProtocolError(message);
  }

  return value;
}

function hasControlCharacters(value: string): boolean {
  return /[\u0000-\u001F\u007F]/u.test(value);
}
