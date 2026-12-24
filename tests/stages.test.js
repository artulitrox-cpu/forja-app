const test = require('node:test');
const assert = require('node:assert/strict');
const { load, LOGIC, sampleProfile } = require('./helpers');

const c = load([...LOGIC, 'js/injuries.js', 'js/activities.js']);
const g = (n) => c.get(n), X = g('X');
const WS = new Date(2026, 11, 21).getTime(), DAY = 864e5;

function mkUser(over = {}, extra = {}) {
  const profile = sampleProfile({ level: 'beg', goal: 'maint', sessionMin: 45, avail: [0, 2, 4], sports: [], ...over });
  const u = { profile, swaps: {}, prog: {}, history: [], next: 0, weeks: {}, cprog: {}, injuries: [], activities: [], created: WS - 60 * DAY,
    cycle: { start: WS - 7 * DAY, len: 6, seen: -1, applied: 0, nextBoost: 1 }, ...extra };
  u.plan = g('genPlan')(profile);
  return u;
}
const sessions = (u) => g('weekSchedule')(u, WS).filter((e) => e.type === 'strength').map((e) => g('buildSession')(u, e, { ws: WS, now: WS + e.wd * DAY }));

test('86 años en casa con mancuernas y banco: sin suelo, sin colgarse, sin equilibrio exigente, con equilibrio en cada sesión', () => {
  const u = mkUser({ age: 86, height: 168, weight: 70, equip: 'home', gear: ['db', 'bench'] });
  for (const s of sessions(u)) {
    for (const it of s.items) {
      const e = X(it.ex);
      assert.ok(!e.floor && !e.hang && !e.bal && !e.skill && !e.spine, `${s.name}: ${e.n}`);
      assert.ok(['db', 'body'].includes(e.eq), `material en casa: ${e.n}`);
      assert.ok(it.p.rpe <= 6 && it.p.sets === 2, `${e.n}: esfuerzo suave`);
    }
    assert.ok(s.items.some((it) => it.slot === 'balance'), `${s.name}: equilibrio`);
    for (const m of [...s.mob, ...s.stretch]) assert.ok(!m.floor && !m.hang && !m.impact && !m.bal, `${s.name}: ${m.n}`);
    assert.ok(!s.cond || s.cond.kind === 'liss', 'sin intervalos desde los 80');
  }
  assert.ok(u.plan.days[0].items.some((it) => it.ex === 'sit_stand'), 'levantarse de la silla');
  assert.ok(g('startW')(X('ohp_db'), u.profile) <= 3, 'mancuernas muy ligeras');
});

test('niño de 9 años: peso corporal y mancuernas ligeras, 2 series sin llegar al fallo y sin calorías', () => {
  const u = mkUser({ age: 9, height: 135, weight: 30, equip: 'home', gear: ['db', 'bench', 'rope'] });
  for (const s of sessions(u)) for (const it of s.items) {
    const e = X(it.ex);
    assert.ok(['db', 'body'].includes(e.eq) && !e.skill && !e.spine, e.n);
    assert.ok(it.p.rpe <= 6 && it.p.sets === 2, e.n);
  }
  assert.equal(g('kcalTarget')(u.profile), null);
  assert.ok(g('startW')(X('goblet'), u.profile) <= 3);
});

test('material en casa: solo lo que marcas, y el peso corporal siempre', () => {
  const canUse = g('canUse');
  const home = (gear) => sampleProfile({ equip: 'home', gear });
  assert.ok(canUse(X('bench_db'), home(['db', 'bench'])));
  assert.ok(!canUse(X('bench_db'), home(['db'])), 'sin banco no hay press de banca');
  assert.ok(!canUse(X('pullup'), home(['db'])) && canUse(X('pullup'), home(['pullbar'])));
  assert.ok(canUse(X('stepup'), home(['db', 'bench'])), 'step-up sobre el banco');
  assert.ok(!canUse(X('legpress'), home(['db', 'bench', 'bar'])), 'máquinas solo en gimnasio');
  assert.ok(canUse(X('air_squat'), home([])));
  assert.ok(canUse(X('legpress'), sampleProfile({ equip: 'gym' })));
  // Perfiles antiguos: 'db' = casa con mancuernas; 'body' = sin material.
  assert.ok(canUse(X('goblet'), sampleProfile({ equip: 'db' })) && !canUse(X('goblet'), sampleProfile({ equip: 'body' })));
  const pool = (gear) => g('cardioPool')(home(gear)).map((x) => x.id);
  assert.ok(pool(['rope', 'bike']).includes('rope') && pool(['rope', 'bike']).includes('bike'));
  assert.ok(!pool([]).includes('rope') && !pool([]).includes('bike') && pool([]).includes('walk'));
});

test('la semana en que se crea el perfil, los días anteriores no quedan pendientes', () => {
  const u = mkUser({}, { created: WS + 3 * DAY + 10 * 3600e3 });
  const s = g('weekSchedule')(u, WS);
  assert.ok(!s.some((e) => e.wd < 3 && e.type === 'strength'), 'lunes y miércoles no cuentan');
  assert.equal(s.find((e) => e.type === 'strength').tpl.key, 'fbA', 'la rotación empieza el primer día real');
});
