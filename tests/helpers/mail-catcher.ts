import { createServer, type Server, type Socket } from "node:net";

/** The site under test sends here (playwright.config.ts). Nothing is ever passed on to a real mailbox. */
export const CATCHER_PORT = 3199;
export const CATCHER_ENV = {
  MAIL_HOST: "127.0.0.1", MAIL_PORT: String(CATCHER_PORT), MAIL_USER: "cup@test.local", MAIL_APP_PASSWORD: "abcd efgh ijkl mnop", MAIL_FROM_NAME: "",
};

export interface CaughtMail { to: string; raw: string; subject: string; link: string; token: string }

/** A mail server just good enough for nodemailer. It keeps every mail in memory. */
export class MailCatcher {
  readonly mails: CaughtMail[] = [];
  /** How often someone logged in, with or without sending. */
  logins = 0;
  /** Set to refuse every mail. */
  broken = false;
  private server: Server | undefined;
  private sockets = new Set<Socket>();

  async start(port = CATCHER_PORT) {
    this.server = createServer((s) => this.talk(s));
    await new Promise<void>((done, fail) => this.server!.once("error", fail).listen(port, "127.0.0.1", done));
  }
  async stop() {
    for (const s of this.sockets) s.destroy();
    await new Promise((done) => (this.server ? this.server.close(done) : done(null)));
  }

  private talk(socket: Socket) {
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket)).on("error", () => {});
    const say = (line: string) => socket.write(`${line}\r\n`);
    let buffer = "", to = "", inMail = false;
    say("220 catcher");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        const end = buffer.indexOf(inMail ? "\r\n.\r\n" : "\r\n");
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (inMail ? 5 : 2));
        if (inMail) {
          inMail = false;
          this.keep(to, part);
          say("250 kept");
          continue;
        }
        const command = part.slice(0, 4).toUpperCase();
        if (command === "EHLO") socket.write("250-catcher\r\n250 AUTH PLAIN\r\n");
        else if (command === "AUTH") {
          this.logins++;
          const [, user, password] = Buffer.from(part.split(" ")[2] ?? "", "base64").toString().split("\0");
          say(user === CATCHER_ENV.MAIL_USER && password === "abcdefghijklmnop" ? "235 welcome" : "535 wrong password");
        } else if (command === "MAIL") say(this.broken ? "451 broken" : "250 ok");
        else if (command === "RCPT") { to = /<(.*)>/.exec(part)?.[1] ?? ""; say("250 ok"); }
        else if (command === "DATA") { inMail = true; say("354 go on"); }
        else if (command === "QUIT") { say("221 bye"); socket.end(); }
        else say("250 ok");
      }
    });
  }

  private keep(to: string, raw: string) {
    const plain = raw.replace(/=\r\n/g, "").replace(/=3D/g, "=");
    const [link = "", token = ""] = /https?:\/\/[^\s"<>]+#([\w-]{43})/.exec(plain) ?? [];
    this.mails.push({ to, raw, subject: /^Subject: (.*)$/m.exec(raw)?.[1]?.trim() ?? "", link, token });
  }
}
