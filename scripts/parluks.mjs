// Neliels headless Edge/Chrome vadītājs ekrānuzņēmumiem caur DevTools protokolu (bez papildu pakotnēm).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));

export async function palaistParluku({ izpildamais, ports = 9333, mape = '.' }) {
  const profils = mkdtempSync(path.join(tmpdir(), 'parluks-'));
  const process_ = spawn(izpildamais, ['--headless=new', `--remote-debugging-port=${ports}`, `--user-data-dir=${profils}`, 'about:blank'], { stdio: 'ignore' });
  const saraksts = () => fetch(`http://127.0.0.1:${ports}/json/list`).then((x) => x.json());
  let pirma;
  for (let i = 0; i < 50 && !pirma; i++) {
    await gaidit(200);
    pirma = await saraksts().then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!pirma) throw new Error('Pārlūks nepalaidās.');

  async function pievienotLapai(merkis) {
    const ws = new WebSocket(merkis.webSocketDebuggerUrl);
    await new Promise((ok) => ws.addEventListener('open', ok));
    let nr = 0;
    const gaida = new Map();
    ws.addEventListener('message', (e) => {
      const z = JSON.parse(e.data);
      if (z.id && gaida.has(z.id)) { gaida.get(z.id)(z.result ?? z); gaida.delete(z.id); }
    });
    const cdp = (method, params = {}) => new Promise((ok) => { const id = ++nr; gaida.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Network.enable');
    return {
      cdp,
      async izmers(platums, augstums, telefons) {
        await cdp('Emulation.setDeviceMetricsOverride', { width: platums, height: augstums, deviceScaleFactor: telefons ? 2 : 1, mobile: telefons });
      },
      async atvert(adrese, pagaidit = 1500) {
        await cdp('Page.navigate', { url: adrese });
        await gaidit(pagaidit);
      },
      async izpildit(izteiksme) {
        const r = await cdp('Runtime.evaluate', { expression: izteiksme, awaitPromise: true, returnByValue: true });
        return r.result?.value;
      },
      async sikdatne(nosaukums, vertiba, url) {
        await cdp('Network.setCookie', { name: nosaukums, value: vertiba, url });
      },
      async uznemt(fails) {
        await cdp('Page.bringToFront'); // fona cilnei ekrānuzņēmums var neizdoties
        const atb = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        if (!atb.data) throw new Error(`Ekrānuzņēmums neizdevās: ${JSON.stringify(atb.error ?? atb)}`);
        const { data } = atb;
        writeFileSync(path.join(mape, fails), Buffer.from(data, 'base64'));
        console.log('saglabāts', fails);
      },
      aizvert: () => ws.close(),
    };
  }

  const lapas = [await pievienotLapai(pirma)];
  return {
    lapa: lapas[0],
    async jaunaLapa() {
      const m = await fetch(`http://127.0.0.1:${ports}/json/new?about:blank`, { method: 'PUT' }).then((x) => x.json());
      const l = await pievienotLapai(m);
      lapas.push(l);
      return l;
    },
    aizvert() {
      for (const l of lapas) l.aizvert();
      process_.kill();
    },
  };
}
