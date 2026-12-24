import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { imageTool } from './image.js';
import { enqueueDue } from './schedule.js';
import { runPending } from './worker.js';

const config = { ...loadConfig(), log: console.error };
const db = openDb(config.dbFile);
const app = createApp({ db, config, imageTool });
const mailer = { send: async (mail) => console.log(`mail to ${mail.to}: ${mail.subject}`) };
const post = async (url, body, headers) => {
  const res = await fetch(url, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
};

createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const url = new URL(req.url, 'http://localhost');
  const { status, headers, body } = await app.handle({
    method: req.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    headers: { 'x-forwarded-for': req.socket.remoteAddress, ...req.headers },
    rawBody: Buffer.concat(chunks),
  });
  res.writeHead(status, headers);
  res.end(typeof body === 'string' ? body : body === null ? '' : JSON.stringify(body));
}).listen(config.port, () => console.log(`listening on ${config.port}`));

const work = async () => {
  await runPending({ db, now: Date.now, imageTool, mailer, post, log: console.error });
  setTimeout(work, 1000);
};
work();
setInterval(() => enqueueDue(db, Date.now()), 60_000);
