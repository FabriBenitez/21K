const { chromium } = require('playwright');
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const { execFileSync } = require('child_process');
const DIR = process.env.DIR_PRUEBAS || '/tmp/21k-pruebas',
  D = DIR + '/dist',
  T = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.png': 'image/png',
    '.ttf': 'font/ttf',
    '.css': 'text/css',
    '.ico': 'image/x-icon',
  };
exports.serve = () =>
  new Promise((r) => {
    const s = http
      .createServer((q, w) => {
        let u = decodeURIComponent(q.url.split('?')[0]);
        let f = path.join(D, u === '/' ? 'index.html' : u);
        if (!fs.existsSync(f) || fs.statSync(f).isDirectory())
          f = fs.existsSync(f + '.html') ? f + '.html' : path.join(D, '+not-found.html');
        w.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(w);
      })
      .listen(PUERTO, () => r(s));
  });
exports.sql = (q) =>
  execFileSync('psql', ['-h', '/tmp', '-p', '5499', '-U', 'postgres', '-d', 'app', '-At', '-c', q])
    .toString()
    .trim();
const API = 'http://localhost:54321';
exports.user = async () => {
  const email = `u${Date.now()}${Math.random().toString(36).slice(2, 7)}@t.com`;
  const r = await fetch(API + '/auth/v1/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: '123456', data: { nombre_mostrado: 'Marce' } }),
  });
  const s = await r.json();
  return { email, id: s.user.id, s };
};
const PUERTO = 8090 + Number((process.env.PARTE || '1/1').split('/')[0]);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
exports.pause = pause;
exports.abrir = async (b, u, ruta = '/', o = {}) => {
  const c = await b.newContext({
    viewport: { width: 400, height: 860 },
    timezoneId: 'America/Argentina/Buenos_Aires',
    locale: 'es-AR',
    permissions: ['camera'],
    ...o,
  });
  if (u)
    await c.addInitScript((s) => {
      if (!sessionStorage.x) {
        sessionStorage.x = 1;
        localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s));
      }
    }, u.s);
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push('pageerror ' + e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') p.errs.push(m.text().slice(0, 200));
  });
  if (o.reloj) await p.clock.install({ time: new Date(o.reloj) });
  p.v = (l) => l.locator('visible=true').last();
  p.t = (x, e = true) => p.v(p.getByText(x, { exact: e }));
  p.toca = async (x, e = true) => {
    await p.t(x, e).click();
  };
  p.ph = (x, n) =>
    n === undefined
      ? p.v(p.getByPlaceholder(x, { exact: true }))
      : p.getByPlaceholder(x, { exact: true }).locator('visible=true').nth(n);
  p.al = async () => {
    await p.waitForFunction(() => globalThis.__alerts?.length, null, { timeout: 8000 });
    return p.evaluate(() => {
      const a = globalThis.__alerts;
      globalThis.__alerts = [];
      return a[a.length - 1];
    });
  };
  p.bt = async (x) => p.evaluate((x) => globalThis.__btn.find((b) => b.text === x).onPress?.(), x);
  p.cuerpo = () => p.evaluate(() => document.body.innerText);
  p.ir = async (r) => {
    await p.goto(`http://localhost:${PUERTO}` + r);
    await p.waitForLoadState('networkidle');
    await pause(300);
  };
  await p.ir(ruta);
  return p;
};
exports.correr = async (casos, nombre) => {
  const s = await exports.serve();
  const b = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  const f = process.argv[2];
  const L = casos.filter((c) => !f || new RegExp(f).test(c[0]));
  const [parte, partes] = (process.env.PARTE || '1/1').split('/').map(Number);
  L.splice(0, L.length, ...L.filter((_, k) => k % partes === parte - 1));
  let i = 0;
  const R = [];
  const w = async () => {
    while (i < L.length) {
      const [n, fn] = L[i++];
      const ps = [];
      const fallas = [];
      const ok = (c, m) => {
        if (!c) fallas.push(m);
      };
      try {
        await Promise.race([
          fn({
            b: {
              newContext: async (o) => {
                const c = await b.newContext(o);
                ps.push(c);
                return c;
              },
            },
            ok,
          }),
          pause(50000).then(() => {
            throw Error('timeout 50s');
          }),
        ]);
      } catch (e) {
        fallas.push('EXC ' + e.message.split('\n').slice(0, 4).join(' | '));
      }
      if (fallas.length) {
        const pg = ps.at(-1)?.pages()[0];
        await pg?.screenshot({ path: `${DIR}/falla-${n.replace(/\W+/g, '_')}.png` }).catch(() => {});
      }
      R.push([n, fallas]);
      console.log((fallas.length ? 'FALLA ' : 'OK    ') + n + fallas.map((x) => '\n        - ' + x).join(''));
      for (const c of ps) await c.close().catch(() => {});
    }
  };
  await Promise.all([w(), w(), w()]);
  await b.close();
  s.close();
  process.exitCode = R.some((r) => r[1].length) ? 1 : 0;
  console.log(`${R.filter((r) => !r[1].length).length}/${R.length} ok`);
};
