// Klien WebSocket dengan sambung-ulang otomatis.
import { store } from './util.js';

export class Net {
  constructor() {
    this.ws = null; this.handlers = {}; this.retry = 0; this.manual = false; this.pingTimer = null; this.state = 'closed';
  }

  url() {
    let base = (store.get('psa.server', '') || '').trim();
    if (base) {
      if (!/^[a-z]+:\/\//i.test(base)) base = (location.protocol === 'https:' ? 'https://' : 'http://') + base;
      return base.replace(/^http/i, 'ws').replace(/\/+$/, '') + '/ws';
    }
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return null;
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }

  on(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); return this; }
  emit(t, d) { (this.handlers[t] || []).forEach((fn) => fn(d)); }

  connect() {
    const u = this.url();
    if (!u) { this.emit('nourl'); return; }
    this.manual = false;
    this.state = 'connecting';
    this.emit('status', 'connecting');
    let ws;
    try { ws = new WebSocket(u); } catch (e) { this.scheduleRetry(); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0; this.state = 'open';
      this.emit('status', 'open');
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.send({ t: 'ping' }), 25000);
    };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      this.emit(m.t, m);
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      this.state = 'closed';
      this.emit('status', 'closed');
      if (!this.manual) this.scheduleRetry();
    };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* */ } };
  }

  scheduleRetry() {
    const d = Math.min(800 * Math.pow(1.7, this.retry++), 8000);
    setTimeout(() => { if (!this.manual && this.state !== 'open') this.connect(); }, d);
  }

  reconnect() { this.manual = true; try { this.ws && this.ws.close(); } catch (e) { /* */ } setTimeout(() => this.connect(), 50); }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(obj)); return true; }
    return false;
  }
}
