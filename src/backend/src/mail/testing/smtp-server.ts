import { once } from 'node:events';
import { createServer, type AddressInfo, type Socket } from 'node:net';

export interface ReceivedMail {
  to: string;
  source: string;
}

export interface FakeSmtpServer {
  port: number;
  mails: ReceivedMail[];
  refuseRecipients(reply: string | null): void;
  close(): Promise<void>;
}

const END_OF_MAIL = '\r\n.\r\n';
const END_OF_COMMAND = '\r\n';

export async function startSmtpServer(): Promise<FakeSmtpServer> {
  const mails: ReceivedMail[] = [];
  const sockets = new Set<Socket>();
  let refusal: string | null = null;

  const server = createServer((socket) => {
    sockets.add(socket);
    let to = '';
    let unread = '';
    let readingMail = false;
    const reply = (line: string) => void socket.write(`${line}\r\n`);

    function answer(command: string): void {
      const verb = command.slice(0, 4).toUpperCase();
      if (verb === 'QUIT') socket.end('221 bye\r\n');
      else if (verb === 'DATA') {
        readingMail = true;
        reply('354 go on');
      } else if (verb === 'RCPT') {
        to = /<(.*)>/.exec(command)?.[1] ?? '';
        reply(refusal ?? '250 ok');
      } else reply('250 ok');
    }

    socket.setEncoding('utf8');
    socket.on('close', () => sockets.delete(socket));
    socket.on('data', (chunk: string) => {
      unread += chunk;
      for (;;) {
        const end = readingMail ? END_OF_MAIL : END_OF_COMMAND;
        const at = unread.indexOf(end);
        if (at < 0) return;
        const text = unread.slice(0, at);
        unread = unread.slice(at + end.length);
        if (readingMail) {
          readingMail = false;
          mails.push({ to, source: text });
          reply('250 queued');
        } else answer(text);
      }
    });
    reply('220 fake');
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    port: (server.address() as AddressInfo).port,
    mails,
    refuseRecipients: (line) => (refusal = line),
    close: async () => {
      for (const socket of sockets) socket.destroy();
      server.close();
      await once(server, 'close');
    },
  };
}

const decodeQuotedPrintable = (text: string): string =>
  Buffer.from(
    text.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
    'latin1',
  ).toString('utf8');

export function textOf({ source }: ReceivedMail): string {
  const bodyAt = source.indexOf('\r\n\r\n');
  const body = source.slice(bodyAt);
  if (/^Content-Transfer-Encoding: base64/im.test(source.slice(0, bodyAt))) return Buffer.from(body, 'base64').toString('utf8');
  return decodeQuotedPrintable(body);
}
