// Base class for campaign missions: objective tracking, radio messages, timers and end conditions.
// Missions are pure simulation logic (no rendering) so they can be unit-tested headlessly.
export const OBJ = { PENDING: 'pending', ACTIVE: 'active', COMPLETE: 'complete', FAILED: 'failed' };

export class Mission {
  constructor(world, opts = {}) {
    this.world = world;
    this.events = world.events;
    this.objectives = [];
    this.status = 'running';     // running | victory | defeat
    this.phase = 'setup';
    this.time = 0;
    this.statusLine = '';
    this.reinforcementLine = '';
    this.timers = [];
    this.opts = opts;
    this.result = null;
  }
  addObjective(o) {
    const obj = { primary: true, status: OBJ.ACTIVE, progress: '', hidden: false, ...o };
    this.objectives.push(obj);
    this.changed();
    return obj;
  }
  obj(id) { return this.objectives.find((o) => o.id === id); }
  setObjective(id, status, progress) {
    const o = this.obj(id);
    if (!o) return;
    const prev = o.status;
    if (status) o.status = status;
    if (progress !== undefined) o.progress = progress;
    if (status && prev !== status) {
      o.hidden = false;
      this.events.emit('objectiveStatus', { objective: o, prev });
    }
    this.changed();
  }
  progress(id, text) {
    const o = this.obj(id);
    if (o && o.progress !== text) { o.progress = text; this.changed(); }
  }
  changed() { this.events.emit('objectivesChanged', { mission: this }); }
  radio(speaker, text, kind = 'radio', dur = 6) { this.events.emit('radio', { speaker, text, kind, dur, time: this.time }); }
  after(delay, fn) { this.timers.push({ t: this.time + delay, fn }); }
  end(status, reason) {
    if (this.status !== 'running') return;
    this.status = status;
    this.result = { status, reason, ...this.summary() };
    this.events.emit('missionEnd', { mission: this, result: this.result });
  }
  summary() { return {}; }
  update(dt) {
    this.time += dt;
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.t <= this.time);
      if (due.length) { this.timers = this.timers.filter((t) => t.t > this.time); due.forEach((t) => t.fn()); }
    }
  }
}
