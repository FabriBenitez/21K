const http = require('http');
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers':
    '*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, x-supabase-api-version, range',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};
http
  .createServer((q, r) => {
    if (q.method === 'OPTIONS') {
      r.writeHead(204, { ...cors, 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,HEAD' });
      return r.end();
    }
    const m = q.url.match(/^\/(auth|rest)\/v1(.*)/);
    if (!m) {
      r.writeHead(404, cors);
      return r.end('{"error":"nofn"}');
    }
    const h = { ...q.headers };
    delete h.host;
    if (m[1] === 'rest' && h.authorization === 'Bearer anonkey') delete h.authorization;
    const p = http.request(
      {
        host: '127.0.0.1',
        port: m[1] === 'auth' ? 9999 : 3001,
        path: m[2] || '/',
        method: q.method,
        headers: h,
      },
      (s) => {
        const hh = { ...s.headers };
        for (const k in hh) if (k.startsWith('access-control')) delete hh[k];
        r.writeHead(s.statusCode, { ...hh, ...cors });
        s.pipe(r);
      },
    );
    p.on('error', (e) => {
      r.writeHead(502, cors);
      r.end(String(e));
    });
    q.pipe(p);
  })
  .listen(54321);
