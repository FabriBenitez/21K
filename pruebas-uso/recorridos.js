const { sql, user, abrir, correr, pause } = require('./lib');
const isoD = (n) => {
  const d = new Date(Date.now() - 3 * 36e5 - n * 864e5);
  return d.toISOString().slice(0, 10);
};
const hoy = isoD(0);
const run = (u, f, km, seg) =>
  sql(
    `insert into sesiones_running(user_id,fecha_sesion,distancia_km,duracion_segundos,tipo) values('${u.id}','${f}',${km},${seg},'rodaje_suave')`,
  );
const gym = (u, f, ej) => {
  const id = sql(
    `insert into sesiones_gym(user_id,fecha_sesion) values('${u.id}','${f}') returning id`,
  ).split('\n')[0];
  ej.forEach(([n, s, r, k], i) =>
    sql(
      `insert into ejercicios_gym(sesion_id,nombre_ejercicio,series,repeticiones,peso_kg,orden) values('${id}','${n}',${s},${r},${k},${i + 1})`,
    ),
  );
  return id;
};
const dur = async (p, h, m, s) => {
  await p.ph('00', 0).fill(h);
  await p.ph('00', 1).fill(m);
  await p.ph('00', 2).fill(s);
};
// el ultimo input 0.00 es la distancia de la sesion (el primero es la del plan semanal)
const dist = (p, v) => p.ph('0.00').fill(v);
// Imagen minima: la respuesta de la IA esta simulada, no gasta cuota de Gemini.
const foto = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const sacar = async (p) => {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.toca('ABRIR CÁMARA')]);
  await fc.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: foto });
};
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info',
};
const fn = (p, n, h) =>
  p.route('**/functions/v1/' + n, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const [st, b] = await h(r.request().postDataJSON());
    await r.fulfill({
      status: st,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify(b),
    });
  });
correr([
  [
    'cuenta: registro, salir, clave mala, entrar, recargar',
    async ({ b, ok }) => {
      const p = await abrir(b, null);
      const e = `n${Date.now()}@t.com`;
      await p.toca('Registrate');
      await p.ph('Nombre y apellido').fill('Ana Perez');
      await p.ph('correo@ejemplo.com').fill(e);
      await p.ph('......').fill('123456');
      await p.v(p.getByText('Crear cuenta')).click();
      let a = await p.al();
      ok(/exitoso/.test(a.t), 'registro: ' + JSON.stringify(a));
      await p.bt('Continuar').catch(() => {});
      await pause(800);
      ok(/Estadisticas semanales/.test(await p.cuerpo()), 'no llega al inicio');
      await p.toca('PERFIL');
      await p.toca('Salir');
      await p.t('Iniciar sesion').waitFor();
      await p.ph('nombre@ejemplo.com').fill(e);
      await p.ph('......').fill('zzzzzz');
      await p.toca('Iniciar sesion');
      a = await p.al();
      ok(/Credenciales/.test(a.m), JSON.stringify(a));
      await p.ph('......').fill('123456');
      await p.toca('Iniciar sesion');
      await p.t('Estadisticas semanales').waitFor();
      await p.reload();
      await p.t('Estadisticas semanales').waitFor();
    },
  ],
  [
    'correr: 1 km en 4:20 muestra ritmo 4:20 en todas las pantallas',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-running');
      await dist(p, '1');
      await dur(p, '00', '04', '20');
      await p.toca('Guardar entrenamiento');
      const a = await p.al();
      ok(a.t === 'Guardado', JSON.stringify(a));
      await p.bt('Ver historial');
      await p.t('Historial').waitFor();
      await pause(500);
      ok(/4:20/.test(await p.cuerpo()), 'historial sin 4:20');
      await p.ir('/');
      ok(
        /4:20 min/.test(await p.cuerpo()),
        'inicio muestra ' + ((await p.cuerpo()).match(/[\d:]+ min\/km/) || [])[0],
      );
      await p.ir('/estadisticas');
      ok(
        /4:20 min/.test(await p.cuerpo()),
        'estadisticas muestra ' + ((await p.cuerpo()).match(/[\d:]+ min\/km/) || [])[0],
      );
    },
  ],
  [
    'correr: distancia con coma, fecha imposible, editar y borrar',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-running');
      await dist(p, '10,5');
      await dur(p, '01', '02', '03');
      await p.ph('2026-03-26').fill('2026-02-31');
      await p.toca('Guardar entrenamiento');
      let a = await p.al();
      ok(
        /fecha/i.test(a.t + a.m) && !/out of range|syntax/.test(a.m),
        'fecha imposible: ' + JSON.stringify(a),
      );
      await p.ph('2026-03-26').fill(hoy);
      await p.toca('Guardar entrenamiento');
      a = await p.al();
      ok(a.t === 'Guardado', JSON.stringify(a));
      await p.bt('Ver historial');
      await p.toca('Editar');
      await p.t('Guardar cambios').waitFor();
      await pause(500);
      await dist(p, '11');
      await p.toca('Guardar cambios');
      a = await p.al();
      ok(a.t === 'Guardado', JSON.stringify(a));
      ok(sql(`select distancia_km from sesiones_running where user_id='${u.id}'`) === '11.00', 'no edito');
      await p.bt('Ver historial');
      await pause(600);
      await p.toca('Eliminar');
      await p.al();
      await p.bt('Eliminar');
      await pause(800);
      ok(sql(`select count(*) from sesiones_running where user_id='${u.id}'`) === '0', 'no borro');
    },
  ],
  [
    'correr de noche (22:30) queda en la fecha local',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-running', { reloj: hoy + 'T01:30:00Z' });
      const esp = isoD(1);
      await dist(p, '5');
      await dur(p, '00', '30', '00');
      await p.toca('Guardar entrenamiento');
      await p.clock.runFor(1500);
      await p.al();
      const f = sql(`select fecha_sesion from sesiones_running where user_id='${u.id}'`);
      ok(f === esp, `guardo ${f}, esperaba ${esp}`);
    },
  ],
  [
    'gym: mismo volumen al terminar, en historial, inicio y estadisticas',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/sesion-gym');
      await p.ph('Nombre del ejercicio (ej: Sentadilla)').fill('Sentadilla');
      await p.toca('Finalizar y Guardar Sesión');
      const a = await p.al();
      const v = a.m.match(/\((\d+) kg/)?.[1];
      ok(v === '1760', 'aviso ' + a.m);
      await p.bt('Ver historial');
      await p.t('Historial').waitFor();
      await pause(600);
      for (const r of [null, '/', '/estadisticas']) {
        if (r) await p.ir(r);
        const t = await p.cuerpo();
        ok(
          /1760 kg/.test(t),
          `${r || 'historial'} muestra ${(t.match(/volumen \d+ kg/) || t.match(/\d+ kg/) || [])[0]} en vez de 1760`,
        );
      }
    },
  ],
  [
    'gym: el descanso se reinicia al completar otra serie',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/sesion-gym');
      const chk = (n) =>
        p.evaluate((n) => {
          const f = [...document.querySelectorAll('input[placeholder="0"]')].filter((_, i) => i % 2 === 1);
          const fila = f[n].parentElement.parentElement;
          fila.children[4].click();
        }, n);
      await chk(0);
      await p.t('DESCANSO').waitFor();
      await pause(4500);
      const t1 = (await p.cuerpo()).match(/0\d:\d\d/)[0];
      await chk(1);
      await pause(600);
      const t2 = (await p.cuerpo()).match(/0\d:\d\d/)[0];
      ok(t1 < '01:28', 'no corre ' + t1);
      ok(t2 >= '01:29', `siguio en ${t2} (antes ${t1})`);
    },
  ],
  [
    'gym: el descanso sigue bien con el celular bloqueado 60 s',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/sesion-gym', { reloj: new Date().toISOString() });
      await p.evaluate(() => {
        const f = document.querySelectorAll('input[placeholder="0"]')[1];
        f.parentElement.parentElement.children[4].click();
      });
      await p.clock.runFor(1000);
      await p.clock.fastForward(60000);
      await p.clock.runFor(1500);
      const t = (await p.cuerpo()).match(/0\d:\d\d/)[0];
      ok(t <= '00:30', 'tras 62 s marca ' + t);
    },
  ],
  [
    'gym: un peso invalido al editar no borra los ejercicios',
    async ({ b, ok }) => {
      const u = await user();
      const id = gym(u, hoy, [
        ['Sentadilla', 3, 8, 60],
        ['Zancadas', 3, 10, 20],
      ]);
      const p = await abrir(b, u, '/sesion-gym?gymId=' + id);
      await p.ph('0', 0).fill('5000');
      await p.toca('Guardar cambios');
      const a = await p.al();
      ok(a.t !== '¡Entrenamiento Guardado! 🔥', 'acepto 5000 kg');
      ok(!/violates|constraint/.test(a.m), 'mensaje tecnico: ' + a.m);
      const n = sql(`select count(*) from ejercicios_gym where sesion_id='${id}'`);
      ok(n === '2', `quedaron ${n} de 2 ejercicios`);
    },
  ],
  [
    'gym: corte de red al guardar una edicion no borra los ejercicios',
    async ({ b, ok }) => {
      const u = await user();
      const id = gym(u, hoy, [
        ['Sentadilla', 3, 8, 60],
        ['Zancadas', 3, 10, 20],
      ]);
      const p = await abrir(b, u, '/sesion-gym?gymId=' + id);
      await p.route('**/rest/v1/ejercicios_gym*', (r) =>
        r.request().method() === 'POST' ? r.abort() : r.continue(),
      );
      await p.toca('Guardar cambios');
      await p.al();
      const n = sql(`select count(*) from ejercicios_gym where sesion_id='${id}'`);
      ok(n === '2', `quedaron ${n} de 2 ejercicios`);
    },
  ],
  [
    'gym: corte de red en sesion nueva no deja una sesion vacia',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/sesion-gym');
      await p.ph('Nombre del ejercicio (ej: Sentadilla)').fill('Sentadilla');
      await p.route('**/rest/v1/ejercicios_gym*', (r) =>
        r.request().method() === 'POST' ? r.abort() : r.continue(),
      );
      await p.toca('Finalizar y Guardar Sesión');
      await p.al();
      const n = sql(`select count(*) from sesiones_gym where user_id='${u.id}'`);
      ok(n === '0', `quedo ${n} sesion vacia`);
    },
  ],
  [
    'gym: plantilla y duplicado arrancan sin series hechas',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/sesion-gym');
      await p.ph('Nombre del ejercicio (ej: Sentadilla)').fill('Remo');
      await p.evaluate(() => {
        const f = document.querySelectorAll('input[placeholder="0"]')[1];
        f.parentElement.parentElement.children[4].click();
      });
      await p.toca('💾 Guardar esta sesión como plantilla');
      await p.ph('Nombre: Ej. Piernas Hipertrofia').fill('MiPlan');
      await p.toca('Guardar');
      let a = await p.al();
      ok(/guardada/.test(a.t), JSON.stringify(a));
      await p.toca('Finalizar y Guardar Sesión');
      await p.al();
      await p.ir('/sesion-gym');
      await p.toca('MiPlan');
      await p.al();
      await pause(300);
      ok(/0\/3/.test(await p.cuerpo()), 'plantilla: ' + (await p.cuerpo()).match(/\d\/\d/)[0]);
      await p.ir('/entrenamientos');
      await p.toca('Duplicar');
      await p.al();
      await p.bt('Editar copia');
      await p.t('Editar rutina').waitFor();
      await pause(1200);
      ok(/0\/3/.test(await p.cuerpo()), 'duplicado: ' + (await p.cuerpo()).match(/\d\/\d/)[0]);
    },
  ],
  [
    'gym: plan semanal se precarga el dia que toca',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/sesion-gym?tabInicial=semanal');
      await p.ph('Nombre del ejercicio (ej: Sentadilla)').fill('Hip thrust');
      await p
        .getByText(/^Guardar (Lunes|Martes|Miercoles|Jueves|Viernes|Sabado|Domingo)$/)
        .locator('visible=true')
        .last()
        .click();
      const a = await p.al();
      ok(/guardada/.test(a.t), JSON.stringify(a));
      await p.ir('/');
      ok(/Hip thrust/.test(await p.cuerpo()), 'inicio no lo muestra');
      await p.toca('Editar gym');
      await pause(1200);
      ok((await p.ph('Nombre del ejercicio (ej: Sentadilla)').inputValue()) === 'Hip thrust', 'no precarga');
    },
  ],
  [
    'gym: Sentadilla y sentadilla son el mismo ejercicio',
    async ({ b, ok }) => {
      const u = await user();
      gym(u, isoD(7), [['Sentadilla', 3, 8, 60]]);
      gym(u, hoy, [['sentadilla ', 3, 8, 70]]);
      const p = await abrir(b, u, '/estadisticas');
      ok(/\+10\.0 kg/.test(await p.cuerpo()), 'no muestra el progreso de 60 a 70');
    },
  ],
  [
    'comida: foto, corregir, guardar y ver en estadisticas',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-comida');
      await fn(p, 'estimar-calorias', () => [
        200,
        { comida: 'Milanesa', calorias: 650, carbohidratos: 50, proteinas: 40, ingredientes: ['carne'] },
      ]);
      await sacar(p);
      await p.t('Resultado IA').waitFor();
      await p.toca('GUARDAR EN MI DIARIO');
      const a = await p.al();
      ok(/Guardado/.test(a.t), JSON.stringify(a));
      ok(
        sql(
          `select descripcion,calorias_estimadas,proteinas_estimadas,fecha from food_logs where user_id='${u.id}'`,
        ) === `Milanesa|650|40|${hoy}`,
        'mal guardado',
      );
      await p.ir('/estadisticas');
      ok(/650/.test(await p.cuerpo()), 'no suma');
    },
  ],
  [
    'comida: si la IA falla se puede cargar a mano',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-comida');
      await fn(p, 'estimar-calorias', () => [
        429,
        { error: 'Se alcanzó el límite diario de la IA, probá más tarde.' },
      ]);
      await sacar(p);
      const a = await p.al();
      ok(/límite diario/.test(a.m), JSON.stringify(a));
      await pause(400);
      ok(/GUARDAR EN MI DIARIO/.test(await p.cuerpo()), 'queda sin forma de registrar la comida');
    },
  ],
  [
    'comida: foto que no es comida avisa',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-comida');
      await fn(p, 'estimar-calorias', () => [
        200,
        { comida: 'No es comida', calorias: 0, carbohidratos: 0, proteinas: 0, ingredientes: [] },
      ]);
      await sacar(p);
      const a = await p.al().catch(() => null);
      ok(a, 'no avisa nada, muestra "No es comida" con 0 kcal');
    },
  ],
  [
    'comida: valores raros no dan error tecnico',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-comida');
      await fn(p, 'estimar-calorias', () => [
        200,
        { comida: 'Pan', calorias: 200, carbohidratos: 40, proteinas: 5 },
      ]);
      await sacar(p);
      await p.t('Resultado IA').waitFor();
      const i = p.locator('input').locator('visible=true');
      await i.nth(2).fill('-5');
      await p.toca('GUARDAR EN MI DIARIO');
      const a = await p.al();
      ok(!/violates|constraint/.test(a.m), a.m);
    },
  ],
  [
    'comida: calorias semanales cuentan 7 dias, no 8',
    async ({ b, ok }) => {
      const u = await user();
      for (const [d, c] of [
        [0, 100],
        [6, 200],
        [7, 4000],
      ])
        sql(
          `insert into food_logs(user_id,fecha,descripcion,calorias_estimadas) values('${u.id}','${isoD(d)}','x',${c})`,
        );
      const p = await abrir(b, u, '/estadisticas');
      const t = await p.cuerpo();
      ok(
        /Calorias Semanales\s+300\b/.test(t),
        'muestra ' + t.match(/Calorias Semanales\s+(\d+)/)?.[1] + ' en vez de 300',
      );
    },
  ],
  [
    'perfil: el avance usa la distancia objetivo',
    async ({ b, ok }) => {
      const u = await user();
      run(u, hoy, 5, 1800);
      sql(
        `insert into objetivos_21k(user_id,fecha_objetivo,distancia_objetivo_km) values('${u.id}','2027-05-01',10)`,
      );
      const p = await abrir(b, u, '/perfil');
      const t = await p.cuerpo();
      ok(/50%/.test(t), 'perfil muestra ' + t.match(/\d+%/)?.[0] + ', estadisticas 50%');
    },
  ],
  [
    'perfil: ritmo mal escrito avisa en vez de perderse',
    async ({ b, ok }) => {
      const u = await user();
      sql(
        `insert into objetivos_21k(user_id,fecha_objetivo,ritmo_objetivo_seg_km) values('${u.id}','2027-05-01',330)`,
      );
      const p = await abrir(b, u, '/perfil');
      await p.ph('Ritmo objetivo (mm:ss) opcional').fill('5.20');
      await p.toca('Guardar objetivo');
      const a = await p.al();
      const r = sql(`select ritmo_objetivo_seg_km from objetivos_21k where user_id='${u.id}'`);
      ok(
        r === '320' || (r === '330' && /ritmo/i.test(a.t + a.m)),
        `dice "${a.t}" y el ritmo quedo en "${r}"`,
      );
    },
  ],
  [
    'perfil: guardar una frase no pisa el objetivo sin guardar',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/perfil');
      await p.ph('Ej: 21.1').fill('42.2');
      await p.ph('Escribe una frase personalizada').fill('Vamos con todo');
      await p.toca('Guardar frase');
      await p.al();
      await pause(500);
      ok(/Vamos con todo/.test(await p.cuerpo()), 'frase no aparece');
      ok(
        (await p.ph('Ej: 21.1').inputValue()) === '42.2',
        'volvio a ' + (await p.ph('Ej: 21.1').inputValue()),
      );
    },
  ],
  [
    'calendario: sensacion, dia anterior y volver del mes pasado',
    async ({ b, ok }) => {
      const u = await user();
      run(u, '2026-11-10', 8, 2800);
      const p = await abrir(b, u, '/plan-semanal');
      await p.toca('4');
      await p.ph('Como te sentiste hoy?').fill('bien');
      await p.toca('Guardar sensacion');
      await p.al();
      ok(
        sql(`select sensacion,notas from sensaciones_diarias where user_id='${u.id}'`).endsWith('|bien'),
        'sensacion no guardada',
      );
      await p.locator('[data-testid*="leftArrow"],[id*="leftArrow"]').first().click();
      await pause(900);
      await p.locator('[data-testid*="day_2026-11-10"]').first().click();
      await pause(700);
      ok(/8\.00 km/.test(await p.cuerpo()), 'no muestra la corrida de noviembre');
      ok(!/bien/.test(await p.ph('Como te sentiste hoy?').inputValue()), 'arrastra notas de otro dia');
    },
  ],
  [
    'coach: con mas de 50 mensajes muestra los ultimos',
    async ({ b, ok }) => {
      const u = await user();
      sql(
        `insert into coach_mensajes(user_id,rol,contenido,created_at) select '${u.id}',case when g%2=0 then 'assistant' else 'user' end,'mensaje-'||g||'.',now()-interval '1 day'+g*interval '1 minute' from generate_series(1,70) g`,
      );
      const p = await abrir(b, u, '/coach-ia');
      await pause(500);
      const t = await p.cuerpo();
      ok(
        /mensaje-70\./.test(t),
        'el mensaje mas nuevo que muestra es ' +
          Math.max(...[...t.matchAll(/mensaje-(\d+)/g)].map((x) => +x[1])) +
          ' de 70',
      );
      ok(t.indexOf('mensaje-69.') < t.indexOf('mensaje-70.'), 'orden');
    },
  ],
  [
    'coach: reintentar no duplica la pregunta',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/coach-ia');
      let n = 0,
        cuerpo2;
      await fn(p, 'ai-coach', (b) => {
        cuerpo2 = b;
        return ++n === 1
          ? [503, { ok: false, error: 'La IA está saturada' }]
          : [200, { ok: true, data: { respuesta: 'Dale tranqui', sugerenciasRapidas: [], propuesta: null } }];
      });
      await p.locator('textarea').fill('hola coach');
      await p.locator('textarea').press('Tab');
      await p.evaluate(() => {
        const t = document.querySelector('textarea');
        const c = t.parentElement;
        c.lastElementChild.click();
      });
      await p.t('Reintentar').click();
      await p.t('Dale tranqui').waitFor();
      const d = sql(`select count(*) from coach_mensajes where user_id='${u.id}' and rol='user'`);
      ok(d === '1', `guardo la pregunta ${d} veces`);
      ok(!cuerpo2.historial.some((h) => h.contenido === 'hola coach'), 'la IA recibe la pregunta repetida');
    },
  ],
  [
    'coach: aplicar adaptacion de hoy, verla en inicio y restaurar',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/coach-ia');
      await fn(p, 'ai-coach', () => [
        200,
        {
          ok: true,
          data: {
            respuesta: 'Te propongo algo suave',
            sugerenciasRapidas: ['Otra'],
            propuesta: {
              tipo: 'adaptar_hoy',
              titulo: 'Hoy suave',
              resumen: 'Bajamos la carga',
              estado: 'pendiente',
              adaptacionHoy: {
                modo: 'adaptado',
                gym_desactivado: false,
                gym_ejercicios: [{ nombre: 'Movilidad', series: 2, repeticiones: 10, pesoKg: 0 }],
                running_desactivado: true,
                sensacion_nivel: 2,
              },
            },
          },
        },
      ]);
      await p.toca('Qué comer hoy');
      await p.t('Te propongo algo suave').waitFor();
      await p
        .getByText(/^(Aplicar|Usar|Adaptar)/)
        .locator('visible=true')
        .last()
        .click();
      const a = await p.al();
      ok(/aplicado/.test(a.t), JSON.stringify(a));
      await p.ir('/');
      let t = await p.cuerpo();
      ok(/Movilidad/.test(t) && /Bajamos la carga/.test(t), 'inicio no refleja');
      await p.toca('Restaurar');
      await p.al();
      await p.bt('Restaurar');
      await pause(900);
      ok(!/Movilidad/.test(await p.cuerpo()), 'no restaura');
    },
  ],
  [
    'sin internet: las pantallas avisan en vez de mostrar todo en cero',
    async ({ b, ok }) => {
      const u = await user();
      run(u, hoy, 12, 4000);
      const p = await abrir(b, u, '/');
      ok(/12\.0 km/.test(await p.cuerpo()), 'inicio online');
      await p.route('**/rest/v1/**', (r) => r.abort());
      await p.toca('ESTAD.');
      await pause(6000);
      const t = await p.cuerpo();
      ok(/no (se )?pud|conexi|internet/i.test(t), 'estadisticas muestra ceros sin avisar');
    },
  ],
  [
    'sin internet: el inicio avisa y se recupera al reintentar',
    async ({ b, ok }) => {
      const u = await user();
      run(u, hoy, 12, 4000);
      const p = await abrir(b, u, '/registro-comida');
      await p.route('**/rest/v1/**', (r) => r.abort());
      await p.ir('/');
      await p.t('Reintentar').waitFor({ timeout: 20000 });
      await p.unroute('**/rest/v1/**');
      await p.toca('Reintentar');
      await p.t('12.0 km').waitFor({ timeout: 15000 });
      ok(!/Revisa tu conexion/.test(await p.cuerpo()), 'el aviso no se va');
    },
  ],
  [
    'comida: a mano y sin foto, con coma y punto de miles',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-comida');
      await p.toca('Cargar a mano, sin foto');
      const i = p.locator('input').locator('visible=true');
      await i.nth(0).fill('Asado');
      await i.nth(1).fill('1.200');
      await i.nth(3).fill('80,6');
      await p.toca('GUARDAR EN MI DIARIO');
      await p.al();
      const f = sql(
        `select descripcion,calorias_estimadas,carbohidratos_estimados,proteinas_estimadas from food_logs where user_id='${u.id}'`,
      );
      ok(f === 'Asado|1200|0|81', f);
    },
  ],
  [
    'comida: si saco otra foto rapido vale la ultima',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/registro-comida');
      let n = 0;
      await fn(p, 'estimar-calorias', async () => {
        const k = ++n;
        if (k === 1) await pause(2500);
        return [200, { comida: 'Plato' + k, calorias: 100 * k, carbohidratos: 1, proteinas: 1 }];
      });
      await sacar(p);
      await pause(500);
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.toca('Tomar otra foto')]);
      await fc.setFiles({ name: 'b.png', mimeType: 'image/png', buffer: foto });
      await p.t('Resultado IA').waitFor();
      await pause(3000);
      const v = await p.locator('input').locator('visible=true').nth(0).inputValue();
      ok(v === 'Plato2', 'quedo ' + v);
    },
  ],
  [
    'gym: plan semanal no se pierde si falla el guardado',
    async ({ b, ok }) => {
      const u = await user();
      const id = sql(
        `insert into rutinas_gym_semanales(user_id,dia_semana) values('${u.id}',extract(isodow from date '${hoy}')) returning id`,
      ).split('\n')[0];
      sql(
        `insert into rutina_gym_semanal_ejercicios(rutina_id,nombre_ejercicio,series,repeticiones,peso_kg,orden) values('${id}','Remo',3,8,40,1)`,
      );
      const p = await abrir(b, u, '/sesion-gym?tabInicial=semanal');
      await p.route('**/rest/v1/rutina_gym_semanal_ejercicios*', (r) =>
        r.request().method() === 'POST' ? r.abort() : r.continue(),
      );
      const g = p
        .getByText(/^Guardar (Lunes|Martes|Miercoles|Jueves|Viernes|Sabado|Domingo)$/)
        .locator('visible=true')
        .last();
      await g.click();
      const a = await p.al();
      ok(a.t === 'Error', JSON.stringify(a));
      ok(
        sql(`select count(*) from rutina_gym_semanal_ejercicios where rutina_id='${id}'`) === '1',
        'perdio el plan',
      );
      await p.unroute('**/rest/v1/rutina_gym_semanal_ejercicios*');
      await g.click();
      const c = await p.al();
      ok(/guardada/.test(c.t), JSON.stringify(c));
      ok(
        sql(`select count(*) from rutina_gym_semanal_ejercicios where rutina_id='${id}'`) === '1',
        'duplico el plan',
      );
    },
  ],
  [
    'perfil: carrera ya pasada no muestra dias negativos',
    async ({ b, ok }) => {
      const u = await user();
      sql(`insert into objetivos_21k(user_id,fecha_objetivo) values('${u.id}','2026-12-01')`);
      const p = await abrir(b, u, '/');
      for (const r of ['/', '/perfil']) {
        await p.ir(r);
        const t = await p.cuerpo();
        ok(!/-\d+ dias/.test(t) && /ya paso/.test(t), r + ' ' + (t.match(/-\d+ dias.*/) || [])[0]);
      }
    },
  ],
  [
    'cuenta: el boton Apple avisa que no esta disponible',
    async ({ b, ok }) => {
      const p = await abrir(b, null, '/login');
      await p.toca('Apple');
      const a = await p.al();
      ok(/Proximamente/.test(a.t), JSON.stringify(a));
    },
  ],
  [
    'inicio: el titulo no se corta a mitad de palabra en el celular',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/');
      const alto = (await p.t('Estadisticas semanales').boundingBox()).height;
      ok(alto < 80, `el titulo ocupa ${alto} px de alto`);
    },
  ],
  [
    'privacidad: otro usuario no ve ni edita mis datos',
    async ({ b, ok }) => {
      const u = await user(),
        o = await user();
      const id = gym(u, hoy, [['Secreto', 3, 8, 60]]);
      run(u, hoy, 12, 4000);
      const p = await abrir(b, o, '/entrenamientos');
      ok(/Aun no tienes/.test(await p.cuerpo()), 've datos ajenos');
      await p.ir('/sesion-gym?gymId=' + id);
      const a = await p.al();
      ok(/No encontramos/.test(a.t), JSON.stringify(a));
    },
  ],
  [
    'usuario nuevo: todas las pantallas abren sin errores',
    async ({ b, ok }) => {
      const u = await user();
      const p = await abrir(b, u, '/');
      for (const r of [
        '/',
        '/agregar',
        '/estadisticas',
        '/perfil',
        '/entrenamientos',
        '/plan-semanal',
        '/sesion-gym',
        '/registro-running',
        '/registro-comida',
        '/coach-ia',
        '/progreso-running',
      ]) {
        p.errs.length = 0;
        await p.ir(r);
        const t = await p.cuerpo();
        ok(t.length > 60, 'vacia ' + r);
        ok(
          !/Algo salio mal|undefined|NaN/.test(t),
          'texto raro en ' + r + ': ' + (t.match(/.*(undefined|NaN|Algo salio).*/) || [])[0],
        );
        /* 418: aviso de hidratacion del HTML estatico, solo existe en web */ const e = p.errs.filter(
          (x) => !x.includes('#418'),
        );
        ok(!e.length, r + ' ' + e[0]);
      }
    },
  ],
]);
