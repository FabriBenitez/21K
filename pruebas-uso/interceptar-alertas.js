const fs = require('fs');
const path = require('path');

const carpeta = path.join(process.env.DIR_PRUEBAS || '/tmp/21k-pruebas', 'dist/_expo/static/js/web');
const reemplazo =
  'static alert(t,m,b){(globalThis.__alerts=globalThis.__alerts||[]).push({t,m,b:(b||[]).map(x=>x.text)});globalThis.__btn=b||[]}';
let cambios = 0;

for (const archivo of fs.readdirSync(carpeta)) {
  const ruta = path.join(carpeta, archivo);
  const original = fs.readFileSync(ruta, 'utf8');
  const nuevo = original.replace(/static alert\(\)\{\}/g, () => {
    cambios += 1;
    return reemplazo;
  });
  if (nuevo !== original) fs.writeFileSync(ruta, nuevo);
}

if (cambios !== 1) {
  throw new Error(`Se esperaba reemplazar Alert una vez y se reemplazo ${cambios}.`);
}
