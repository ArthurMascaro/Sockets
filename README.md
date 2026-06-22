# Sockets - Chat público TCP em terminal

Aplicação cliente-servidor de chat público desenvolvida em TypeScript e Node.js com o módulo nativo `net`. O servidor aceita vários clientes TCP simultaneamente, identifica cada participante e distribui as mensagens recebidas para todos os usuários conectados.

## Integrantes

- Arthur Mascaro
- Gustavo Trizotti
- Fernando de Riggi
- Raul Souza

## Vídeo

📽️ Acesse o vídeo da apresentação e demonstração do chat [aqui](https://youtu.be/kL6tziLCBfk?is=Bec4QBQvBXZ664NE).

## Objetivo

O projeto demonstra os fundamentos da comunicação por sockets:

- criação de um servidor TCP;
- associação do servidor a um endereço e uma porta;
- espera e aceitação de conexões;
- comunicação bidirecional entre cliente e servidor;
- atendimento simultâneo de vários clientes;
- definição de um protocolo de aplicação;
- validação dos dados recebidos;
- encerramento e liberação das conexões.

O escopo contém somente um chat público. Não existem cadastro, banco de dados, mensagens privadas ou interface gráfica. Dessa forma, o funcionamento dos sockets permanece como o foco principal da aplicação.

## Tecnologias

- TypeScript;
- Node.js 20 ou superior;
- módulo nativo `net`;
- módulo nativo `readline`;
- executor de testes nativo do Node.js.

## Por que TCP?

O chat utiliza TCP porque as mensagens precisam chegar completas e na ordem em que foram enviadas. TCP é orientado a conexão e oferece entrega confiável, controle de fluxo e comunicação nos dois sentidos.

Com UDP, a aplicação precisaria implementar confirmações, reenvios e ordenação. Como esses mecanismos já são fornecidos pelo TCP, ele é a escolha mais direta para este projeto.

## Arquitetura

```mermaid
flowchart LR
    A[Cliente Arthur] <-->|TCP| S[Servidor TCP<br/>porta 3000]
    G[Cliente Gustavo] <-->|TCP| S
    F[Cliente Fernando] <-->|TCP| S
    R[Cliente Raul] <-->|TCP| S
```

O servidor mantém uma sessão para cada socket conectado. A sessão armazena o buffer de leitura e o nome do usuário após sua entrada no chat.

Quando um cliente envia uma mensagem, o servidor valida o pacote e o retransmite para todas as sessões identificadas. Quando uma conexão é encerrada, a sessão é removida e os demais usuários recebem uma notificação.

## Protocolo

TCP transporta um fluxo contínuo de bytes. Uma leitura pode receber apenas parte de uma mensagem ou várias mensagens juntas. Por isso, cada pacote da aplicação é representado por um objeto JSON terminado por uma quebra de linha.

A classe `LineDecoder` acumula os dados recebidos e entrega somente linhas completas para processamento.

### Comandos enviados pelo cliente

Entrada no chat:

```json
{"type":"join","username":"Arthur"}
```

Mensagem pública:

```json
{"type":"message","text":"Olá, turma!"}
```

### Eventos enviados pelo servidor

Confirmação de entrada:

```json
{
  "type": "welcome",
  "username": "Arthur",
  "users": ["Arthur", "Gustavo"]
}
```

Mensagem pública:

```json
{
  "type": "message",
  "username": "Gustavo",
  "text": "Olá, turma!",
  "sentAt": "2026-06-20T20:07:46.901Z"
}
```

Notificação do sistema:

```json
{"type":"system","text":"Gustavo entrou no chat."}
```

Erro de validação:

```json
{"type":"error","message":"Esse nome já está em uso."}
```

## Validações

O servidor aplica as seguintes regras:

- nomes devem ter entre 2 e 24 caracteres;
- mensagens devem ter entre 1 e 500 caracteres;
- caracteres de controle não são aceitos;
- dois clientes não podem utilizar o mesmo nome;
- nomes duplicados são detectados sem diferenciar maiúsculas e minúsculas;
- o cliente precisa enviar `join` antes de enviar mensagens;
- pacotes precisam ser objetos JSON válidos;
- tipos de comando desconhecidos são rejeitados.

## Estrutura

```text
src/
  chat-server.ts  servidor, sessões, validação e distribuição
  client.ts       cliente interativo executado no terminal
  protocol.ts     tipos, codificação JSON e reconstrução das linhas
  server.ts       configuração e inicialização do servidor
test/
  chat-server.test.ts  testes de integração com sockets TCP reais
```

## Requisitos

- Node.js 20 ou superior;
- npm;
- um terminal para o servidor;
- um terminal para cada cliente.

Verifique as versões instaladas:

```bash
node --version
npm --version
```

## Instalação

Na pasta do projeto, execute:

```bash
npm install
```

## Execução local

### Servidor

Abra um terminal na pasta do projeto:

```bash
npm run server
```

Saída esperada:

```text
Servidor TCP escutando em 0.0.0.0:3000
Pressione Ctrl+C para encerrar.
```

### Clientes

Abra outro terminal para cada usuário:

```bash
npm run client -- "Arthur"
npm run client -- "Gustavo"
npm run client -- "Fernando"
npm run client -- "Raul"
```

Também é possível executar o cliente sem informar o nome no comando:

```bash
npm run client
```

Nesse caso, o nome será solicitado pelo terminal.

Digite uma mensagem e pressione Enter para enviá-la. Utilize `/sair` para encerrar o cliente.

## Execução em rede local

O servidor escuta em `0.0.0.0`, permitindo conexões pelas interfaces de rede do computador.

1. Conecte os computadores à mesma rede.
2. Descubra o endereço IPv4 do computador que executará o servidor.
3. Inicie o servidor com `npm run server`.
4. Informe o endereço do servidor na variável `CHAT_HOST` dos clientes.

macOS ou Linux:

```bash
CHAT_HOST=192.168.0.10 npm run client -- "Gustavo"
```

Windows PowerShell:

```powershell
$env:CHAT_HOST="192.168.0.10"
npm run client -- "Gustavo"
```

Substitua `192.168.0.10` pelo endereço real do servidor. Se necessário, permita conexões de entrada na porta TCP `3000` no firewall.

## Configuração

| Variável | Processo | Valor padrão | Descrição |
|---|---|---:|---|
| `CHAT_HOST` | servidor | `0.0.0.0` | Interface utilizada pelo servidor. |
| `CHAT_HOST` | cliente | `127.0.0.1` | Endereço do servidor. |
| `CHAT_PORT` | ambos | `3000` | Porta TCP compartilhada pelo servidor e clientes. |

Exemplo utilizando outra porta:

```bash
CHAT_PORT=4000 npm run server
CHAT_PORT=4000 npm run client -- "Arthur"
```

## Scripts

| Comando | Finalidade |
|---|---|
| `npm run server` | Executa o servidor em TypeScript. |
| `npm run client -- "Nome"` | Executa um cliente interativo. |
| `npm run typecheck` | Verifica os tipos sem gerar arquivos. |
| `npm test` | Compila e executa os testes. |
| `npm run build` | Compila o projeto para a pasta `dist`. |
| `npm run start:server` | Executa o servidor compilado. |
| `npm run start:client -- "Nome"` | Executa o cliente compilado. |

## Testes

Execute:

```bash
npm test
```

Os testes criam sockets TCP reais em `127.0.0.1` e verificam:

1. distribuição de mensagens públicas entre clientes;
2. rejeição de nomes duplicados;
3. notificação de desconexão.

Também é possível executar separadamente:

```bash
npm run typecheck
npm run build
```

## Solução de problemas

### `ECONNREFUSED`

O cliente não encontrou um servidor no endereço e na porta informados. Confirme que o servidor está em execução e que `CHAT_HOST` e `CHAT_PORT` estão corretos.

### `EADDRINUSE`

A porta já está sendo utilizada por outro processo. Encerre esse processo ou escolha outra porta com `CHAT_PORT`.

### Nome já está em uso

Encerre o cliente anterior ou utilize outro nome.

### Conexão entre computadores não funciona

Confirme que os computadores estão na mesma rede, que o endereço pertence ao servidor e que o firewall permite conexões na porta TCP configurada.
