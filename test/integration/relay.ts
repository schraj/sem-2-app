import { createServer, type Server, type Socket } from "node:net";

// A stand-in mail relay for the health check's tests, on a port of its own. It counts the connections made to it, so
// that a test can tell how many probes ran. "answers" speaks just enough SMTP for a connection check (greeting, EHLO,
// QUIT), offering neither STARTTLS nor AUTH; "silent" accepts the connection and never says anything.

export type FakeRelay = { port: number; connections: () => number; close: () => Promise<void> };

export function startFakeRelay(mode: "answers" | "silent"): Promise<FakeRelay> {
  let connections = 0;
  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    connections++;
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    if (mode === "silent") return;
    socket.write("220 fake-relay ESMTP\r\n");
    let pending = "";
    socket.on("data", (chunk) => {
      pending += chunk.toString("latin1");
      let end: number;
      while ((end = pending.indexOf("\r\n")) >= 0) {
        const line = pending.slice(0, end).toUpperCase();
        pending = pending.slice(end + 2);
        if (line.startsWith("EHLO")) socket.write("250-fake-relay\r\n250 8BITMIME\r\n");
        else if (line.startsWith("QUIT")) socket.end("221 bye\r\n");
        else socket.write("502 not implemented\r\n");
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      resolve({
        port,
        connections: () => connections,
        close: () =>
          new Promise<void>((done) => {
            for (const s of sockets) s.destroy();
            server.close(() => done());
          }),
      });
    });
  });
}
