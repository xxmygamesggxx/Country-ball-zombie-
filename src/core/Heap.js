// Binary min-heap over (priority, int value) pairs using typed arrays; used by A* and flow fields.
export class MinHeap {
  constructor(cap = 1024) {
    this.pri = new Float64Array(cap);
    this.val = new Int32Array(cap);
    this.size = 0;
  }
  clear() { this.size = 0; }
  _grow() {
    const p = new Float64Array(this.pri.length * 2); p.set(this.pri); this.pri = p;
    const v = new Int32Array(this.val.length * 2); v.set(this.val); this.val = v;
  }
  push(pri, val) {
    if (this.size >= this.pri.length) this._grow();
    let i = this.size++;
    const P = this.pri, V = this.val;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (P[parent] <= pri) break;
      P[i] = P[parent]; V[i] = V[parent]; i = parent;
    }
    P[i] = pri; V[i] = val;
  }
  // Returns the value; priority of popped item available as this.lastPri.
  pop() {
    const P = this.pri, V = this.val;
    const topV = V[0]; this.lastPri = P[0];
    const n = --this.size;
    if (n > 0) {
      const lp = P[n], lv = V[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && P[c + 1] < P[c]) c++;
        if (P[c] >= lp) break;
        P[i] = P[c]; V[i] = V[c]; i = c;
      }
      P[i] = lp; V[i] = lv;
    }
    return topV;
  }
}
