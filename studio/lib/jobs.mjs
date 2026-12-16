// Render queue for the PC worker. One heavy job at a time (protects RAM/GPU), persisted so the phone
// can reconnect and see results after a restart. Progress is pushed over Server-Sent Events.
import path from 'node:path';
import { readJson, writeJson, id } from './util.mjs';

export class Queue {
  constructor(dataDir, { concurrency = 1 } = {}) {
    this.file = path.join(dataDir, 'jobs.json');
    this.jobs = new Map(); this.handlers = new Map(); this.listeners = new Set();
    this.running = 0; this.concurrency = concurrency; this.pending = [];
  }
  async load() {
    for (const j of await readJson(this.file, [])) {
      if (j.status === 'running' || j.status === 'queued') { j.status = 'failed'; j.error = 'worker restarted: run it again'; }
      this.jobs.set(j.id, j);
    }
  }
  on(type, fn) { this.handlers.set(type, fn); }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(j) { for (const fn of this.listeners) fn(j); }
  list() { return [...this.jobs.values()].sort((a, b) => b.created - a.created).slice(0, 100); }
  get(jid) { return this.jobs.get(jid); }
  async save() { await writeJson(this.file, this.list()); }
  add(type, input, project) {
    if (!this.handlers.has(type)) throw new Error(`unknown job type ${type}`);
    const j = { id: id(5), type, project, input, status: 'queued', progress: 0, created: Date.now(), log: [] };
    this.jobs.set(j.id, j); this.pending.push(j.id); this.emit(j); this.save(); this.pump();
    return j;
  }
  cancel(jid) {
    const j = this.jobs.get(jid);
    if (j?.status === 'queued') { j.status = 'cancelled'; this.pending = this.pending.filter((x) => x !== jid); this.emit(j); this.save(); }
    return j;
  }
  pump() {
    while (this.running < this.concurrency && this.pending.length) {
      const j = this.jobs.get(this.pending.shift());
      if (!j || j.status !== 'queued') continue;
      this.running++; j.status = 'running'; j.started = Date.now(); this.emit(j);
      let last = 0;
      const progress = (p, msg) => {
        j.progress = Math.round(Math.min(1, p) * 100) / 100; if (msg) j.log.push(msg);
        if (Date.now() - last > 400 || p >= 1) { last = Date.now(); this.emit(j); }
      };
      Promise.resolve().then(() => this.handlers.get(j.type)(j.input, progress, j))
        .then((result) => { j.status = 'done'; j.result = result; j.progress = 1; })
        .catch((e) => { j.status = 'failed'; j.error = String(e.message || e).slice(0, 2000); })
        .finally(() => { j.finished = Date.now(); this.running--; this.emit(j); this.save(); this.pump(); });
    }
  }
}
