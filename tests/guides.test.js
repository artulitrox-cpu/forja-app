const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, LOGIC, sampleProfile, ROOT } = require('./helpers');

const c = load([...LOGIC, 'js/injuries.js', 'js/activities.js', 'js/hr.js', 'js/figures.js'], { navigator: {}, matchMedia: () => ({ matches: false }) });
const g = (n) => c.get(n);
const X = g('X');

test('descanso inteligente: en los básicos se respeta entero; en accesorios, mínimo 2/3 (y 60 s)', () => {
  const restMin = g('restMin');
  assert.equal(restMin(X('squat_bb'), 120), 120);
  assert.equal(restMin(X('row_bb'), 90), 90);
  assert.equal(restMin(X('curl_db'), 90), 60);
  assert.equal(restMin(X('lat_db'), 120), 80);
  assert.equal(restMin(X('lat_db'), 45), 45, 'nunca más que el propio descanso');
});

test('umbral del descanso inteligente: 60 % de la FC máx. medida o estimada', () => {
  const restThr = g('restThr');
  assert.equal(restThr(sampleProfile({ age: 30 })), 114);
  assert.equal(restThr(sampleProfile({ age: 30, hrPeak: 199 })), 119);
  assert.equal(restThr(null), 115);
});

test('toda la movilidad, los estiramientos y el cardio tienen foto o figura de guía', () => {
  const G = g('GUIDE_PHOTO'), A = g('GUIDE_ANIM'), P = g('PHOTO'), POSES = g('POSES');
  for (const x of [...g('MOB'), ...g('STRETCH'), ...g('CARDIO')]) assert.ok(G[x.id] || A[x.id], x.id);
  for (const a of Object.values(A)) assert.ok(POSES[a], `postura ${a}`);
  for (const n of [...Object.values(G), ...Object.values(P)]) for (const i of [0, 1])
    assert.ok(fs.existsSync(path.join(ROOT, 'img/ex', `${n}-${i}.webp`)), `${n}-${i}.webp`);
});

test('posponer la descarga: mover el inicio del bloque una semana la convierte en semana de carga', () => {
  const wk = g('wk'), WMS = g('WMS');
  const ws = new Date(2026, 11, 7).getTime();
  const u = { profile: sampleProfile(), cycle: { start: ws - 5 * WMS, len: 6, seen: -1, applied: 0 } };
  assert.equal(wk(u, ws).deload, true);
  u.cycle.start += WMS;
  const w = wk(u, ws);
  assert.equal(w.deload, false);
  assert.equal(w.week, 5);
  assert.equal(w.cyc, 0, 'sigue el mismo bloque');
  assert.equal(wk(u, ws + WMS).deload, true, 'la descarga llega la semana siguiente');
});
