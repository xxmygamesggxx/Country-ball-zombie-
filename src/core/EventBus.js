// Tiny synchronous event bus used to decouple simulation, view, audio and UI.
export class EventBus {
  constructor() { this.map = new Map(); }
  on(type, fn) {
    let list = this.map.get(type);
    if (!list) { list = []; this.map.set(type, list); }
    list.push(fn);
    return () => this.off(type, fn);
  }
  off(type, fn) {
    const list = this.map.get(type);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }
  emit(type, data) {
    const list = this.map.get(type);
    if (list) for (const fn of list.slice()) fn(data);
    const any = this.map.get('*');
    if (any) for (const fn of any.slice()) fn(type, data);
  }
  clear() { this.map.clear(); }
}
