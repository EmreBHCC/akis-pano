// Başsız Chrome'u CDP ile (remote-debugging-pipe, bağımlılıksız) sürer. Yalnız kendi başlattığı süreçleri kapatır.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const CHROME = process.env.AKIS_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const live = new Set();
let counter = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { sleep };

export class Browser {
  constructor() { this.id = 0; this.pending = new Map(); this.handlers = []; this.buf = ''; this.closed = false; this.downloads = []; }

  async start() {
    if (!existsSync(CHROME)) throw new Error(`Chrome bulunamadı: ${CHROME}`);
    this.profile = path.resolve(os.tmpdir(), `akis-kapi-${process.pid}-${++counter}`);
    mkdirSync(this.profile, { recursive: true });
    this.downloadDir = path.resolve(this.profile, 'indirilenler');
    mkdirSync(this.downloadDir, { recursive: true });
    const args = ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${this.profile}`, '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-component-update', '--allow-file-access-from-files',
      '--window-size=1280,900', 'about:blank'];
    this.proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
    this.proc.stderr.on('data', () => {});
    this.proc.on('exit', () => { this.closed = true; for (const [, p] of this.pending) p.reject(new Error('Chrome kapandı')); this.pending.clear(); });
    this.proc.on('error', (e) => { this.closed = true; this.startError = e; });
    live.add(this);
    this.out = this.proc.stdio[3]; this.inp = this.proc.stdio[4];
    this.inp.on('data', (d) => this._onData(d.toString('utf8')));
    this.inp.on('error', () => {}); this.out.on('error', () => {});
    await this.send('Browser.getVersion');
    return this;
  }

  _onData(chunk) {
    this.buf += chunk;
    let i;
    while ((i = this.buf.indexOf('\0')) >= 0) {
      const raw = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1);
      if (!raw) continue;
      let m; try { m = JSON.parse(raw); } catch { continue; }
      if (m.id !== undefined) {
        const p = this.pending.get(m.id);
        if (p) { this.pending.delete(m.id); if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result || {}); }
      } else for (const h of this.handlers) h(m);
    }
  }

  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error('Chrome kapalı'));
    const id = ++this.id;
    const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      try { this.out.write(JSON.stringify(msg) + '\0'); } catch (e) { this.pending.delete(id); reject(e); }
    });
  }

  on(h) { this.handlers.push(h); return () => { this.handlers = this.handlers.filter((x) => x !== h); }; }

  async newPage(opts = {}) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, targetId, sessionId, opts);
    await page.init();
    return page;
  }

  async close() {
    if (this.dead) return;
    this.dead = true;
    try { await Promise.race([this.send('Browser.close'), sleep(1500)]); } catch { /* */ }
    if (this.proc && this.proc.exitCode === null) {
      await Promise.race([new Promise((r) => this.proc.once('exit', r)), sleep(2000)]);
      if (this.proc.exitCode === null) { try { spawnSync('taskkill', ['/PID', String(this.proc.pid), '/T', '/F'], { windowsHide: true }); } catch { /* */ } }
    }
    live.delete(this);
    for (let k = 0; k < 5; k++) { try { rmSync(this.profile, { recursive: true, force: true }); break; } catch { await sleep(300); } }
  }
}

export async function launch() { return new Browser().start(); }
export async function closeAll() { for (const b of [...live]) await b.close(); }
process.on('exit', () => { for (const b of live) { try { spawnSync('taskkill', ['/PID', String(b.proc.pid), '/T', '/F'], { windowsHide: true }); } catch { /* */ } } });

const KEYS = {
  Enter: { code: 'Enter', vk: 13, text: '\r' }, Escape: { code: 'Escape', vk: 27 }, Tab: { code: 'Tab', vk: 9 }, Backspace: { code: 'Backspace', vk: 8 },
  Delete: { code: 'Delete', vk: 46 }, ArrowLeft: { code: 'ArrowLeft', vk: 37 }, ArrowUp: { code: 'ArrowUp', vk: 38 }, ArrowRight: { code: 'ArrowRight', vk: 39 }, ArrowDown: { code: 'ArrowDown', vk: 40 },
  ' ': { code: 'Space', vk: 32, text: ' ' }, Home: { code: 'Home', vk: 36 }, End: { code: 'End', vk: 35 },
};

export class Page {
  constructor(browser, targetId, sessionId, opts = {}) {
    this.b = browser; this.targetId = targetId; this.sid = sessionId; this.opts = opts;
    this.errors = []; this.dialogs = []; this.seedScript = null; this.downloads = [];
  }
  send(m, p) { return this.b.send(m, p, this.sid); }

  async init() {
    this.b.on((m) => {
      if (m.sessionId !== this.sid) return;
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; this.errors.push(`yakalanmamış istisna: ${(d.exception && d.exception.description) || d.text}`.slice(0, 300)); }
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') this.errors.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 300));
      else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') this.errors.push(`log: ${m.params.entry.text} ${m.params.entry.url || ''}`.slice(0, 300));
      else if (m.method === 'Page.javascriptDialogOpening') { this.dialogs.push(m.params.message); this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); }
      else if (m.method === 'Browser.downloadWillBegin' || m.method === 'Page.downloadWillBegin') this.downloads.push(m.params);
    });
    await Promise.all([this.send('Page.enable'), this.send('Runtime.enable'), this.send('Log.enable'), this.send('DOM.enable')]);
    await this.b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: this.b.downloadDir, eventsEnabled: true }).catch(() => {});
    await this.setViewport(this.opts.width || 1280, this.opts.height || 800, this.opts.mobile || false);
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: this.opts.scheme || 'light' }, { name: 'prefers-reduced-motion', value: this.opts.reducedMotion === false ? 'no-preference' : 'reduce' }] });
  }

  async setViewport(w, h, mobile = false) { await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); this.vw = w; this.vh = h; }
  async setScheme(s) { await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: s }, { name: 'prefers-reduced-motion', value: 'reduce' }] }); }

  /** Sayfa yüklenmeden önce localStorage doldurur (yalnız ilk yüklemede; yeniden yüklemede ezmez). entries: {anahtar: metin} */
  async seedStorage(entries) {
    if (this.seedId) await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.seedId }).catch(() => {});
    const src = `try{ if(location.protocol==='file:' && !sessionStorage.getItem('__akis_seeded')){ const e=${JSON.stringify(entries)}; localStorage.clear(); for(const k in e) localStorage.setItem(k,e[k]); sessionStorage.setItem('__akis_seeded','1'); } }catch(x){}`;
    const r = await this.send('Page.addScriptToEvaluateOnNewDocument', { source: src });
    this.seedId = r.identifier;
  }
  async clearSeed() { if (this.seedId) { await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.seedId }).catch(() => {}); this.seedId = null; } }

  async open(file, query = '') {
    this.errors.length = 0;
    const url = (file.startsWith('file:') || file.startsWith('about:') ? file : pathToFileURL(path.resolve(file)).href) + query;
    await this.send('Page.navigate', { url });
    await this.waitLoad();
    return url;
  }
  async reload() { this.errors.length = 0; await this.send('Page.reload'); await this.waitLoad(); }
  async waitLoad(timeout = 15000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { try { if ((await this.eval('document.readyState')) === 'complete') return; } catch { /* gezinme sürüyor */ } await sleep(40); }
    throw new Error('sayfa 15 sn içinde yüklenmedi');
  }

  async eval(expr, { await: aw = true } = {}) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: aw });
    if (r.exceptionDetails) throw new Error(`eval hatası: ${(r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text}`.slice(0, 300));
    return r.result.value;
  }
  /** fn: işlev kaynağı ya da işlev; arg JSON olarak geçilir */
  async call(fn, arg) { return this.eval(`(${fn.toString()})(${JSON.stringify(arg === undefined ? null : arg)})`); }

  async waitFor(expr, { timeout = 10000, what = expr, every = 50 } = {}) {
    const end = Date.now() + timeout; let last;
    while (Date.now() < end) {
      try { const v = await this.eval(expr); if (v) return v; } catch (e) { last = e; }
      await sleep(every);
    }
    throw new Error(`${what} ${Math.round(timeout / 1000)} sn içinde ${last ? 'çıkmadı (' + last.message.slice(0, 80) + ')' : 'çıkmadı'}`);
  }
  async waitSel(sel, opts = {}) { return this.waitFor(`!!document.querySelector(${JSON.stringify(sel)})`, { what: opts.what || sel, ...opts }); }
  async waitGone(sel, opts = {}) { return this.waitFor(`!document.querySelector(${JSON.stringify(sel)})`, { what: `${opts.what || sel} kaybolmadı; kaybolması`, ...opts }); }
  async exists(sel) { return this.eval(`!!document.querySelector(${JSON.stringify(sel)})`); }
  async count(sel) { return this.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`); }
  async text(sel) { return this.eval(`(document.querySelector(${JSON.stringify(sel)})||{}).textContent`); }

  /** görünür öğenin sayfa içi (viewport) kutusu */
  async rect(sel, index = 0) {
    const r = await this.eval(`(()=>{const e=document.querySelectorAll(${JSON.stringify(sel)})[${index}]; if(!e) return null; e.scrollIntoView({block:'nearest',inline:'nearest'}); const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height};})()`);
    if (!r) throw new Error(`${sel} bulunamadı`);
    return { ...r, cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
  }

  async move(x, y) { await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); }
  async click(selOrXY, index = 0) {
    const r = typeof selOrXY === 'string' ? await this.rect(selOrXY, index) : { cx: selOrXY.x, cy: selOrXY.y };
    await this.move(r.cx, r.cy);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.cx, y: r.cy, button: 'left', buttons: 1, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.cx, y: r.cy, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(30);
  }

  // sürükleme ilkelleri (kapı B12 ortada durup ölçer)
  async dragStart(x, y) {
    await this.move(x, y);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    this._dx = x; this._dy = y;
  }
  async dragMove(x, y, steps = 12) {
    const sx = this._dx, sy = this._dy;
    for (let i = 1; i <= steps; i++) {
      await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx + (x - sx) * i / steps, y: sy + (y - sy) * i / steps, button: 'left', buttons: 1 });
      await sleep(8);
    }
    this._dx = x; this._dy = y;
  }
  async dragEnd() { await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: this._dx, y: this._dy, button: 'left', buttons: 0, clickCount: 1 }); await sleep(60); }
  /** from/to: CSS seçici ya da {x,y}; index: aynı seçiciden kaçıncısı */
  async drag(from, to, { fromIndex = 0, toIndex = 0, toOffset = null } = {}) {
    const a = typeof from === 'string' ? await this.rect(from, fromIndex) : { cx: from.x, cy: from.y };
    await this.dragStart(a.cx, a.cy);
    await this.dragMove(a.cx + 4, a.cy + 4, 3); // sürüklemeyi başlat
    const b = typeof to === 'string' ? await this.rect(to, toIndex) : { cx: to.x, cy: to.y, y: to.y, h: 0 };
    await this.dragMove(b.cx, toOffset === null ? b.cy : b.y + toOffset, 14);
    await sleep(80);
    await this.dragEnd();
  }

  async key(key, { ctrl = false, shift = false, alt = false } = {}) {
    const mods = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0);
    const k = KEYS[key] || { code: /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : key, vk: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0, text: key.length === 1 ? key : undefined };
    const base = { key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: mods };
    const printable = k.text !== undefined && !ctrl && !alt;
    await this.send('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', ...base, ...(printable ? { text: k.text, unmodifiedText: k.text } : {}) });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    await sleep(30);
  }
  async type(text) { await this.send('Input.insertText', { text }); await sleep(20); }
  async focus(sel) { await this.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) throw new Error('yok'); e.focus();})()`); }
  async setFile(sel, file) {
    const { result } = await this.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)})` });
    if (!result.objectId) throw new Error(`${sel} bulunamadı`);
    await this.send('DOM.setFileInputFiles', { files: [path.resolve(file)], objectId: result.objectId });
  }
  async screenshot() { const r = await this.send('Page.captureScreenshot', { format: 'png' }); return Buffer.from(r.data, 'base64'); }
  async bringToFront() { await this.send('Page.bringToFront'); }
  async close() { try { await this.b.send('Target.closeTarget', { targetId: this.targetId }); } catch { /* */ } }
}

export function tmpFile(name) { const d = mkdtempSync(path.join(os.tmpdir(), 'akis-kapi-dosya-')); return path.join(d, name); }
