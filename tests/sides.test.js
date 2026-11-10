const test = require('node:test');
const assert = require('node:assert/strict');
const { load, LOGIC, sampleProfile } = require('./helpers');

const c = load([...LOGIC, 'js/injuries.js', 'js/activities.js', 'js/i18n-en-catalog.js']);
const X = c.get('X'), MOB = c.get('MOB'), STRETCH = c.get('STRETCH'), presTxt = c.get('presTxt'), presc = c.get('presc'), workOf = c.get('workOf');

test('ejercicios con una extremidad: marcados y con las repeticiones por lado', () => {
  for (const id of ['bulgarian', 'stepup', 'sl_rdl', 'row_db', 'latpull_single', 'calf_body', 'copenhagen']) assert.ok(X(id).uni, id);
  assert.ok(X('lunge_body').alt, 'zancadas alternas');
  assert.ok(!X('squat_bb').uni && !X('curl_db').uni);
  const ex = X('bulgarian');
  assert.match(presTxt(presc(ex, sampleProfile({ level: 'int' })), ex), /reps por pierna$/);
  assert.match(presTxt({ sets: 2, min: 20, max: 30 }, X('copenhagen')), /^2 × 20–30 s por lado$/);
  // Cada serie son dos lados: el doble de tiempo de trabajo.
  assert.equal(workOf(ex), 2 * workOf(X('squat_bb')));
});

test('movilidad y estiramientos por lado: cada lado o sentido tiene su tramo', () => {
  for (const x of MOB) if (/por lado|por pierna|en cada sentido/.test(x.dose) && !/alternando/.test(x.dose)) assert.ok(x.sides && x.sides.length >= 2, x.id);
  for (const x of STRETCH) if (x.sec > 30 || /por lado/.test(x.d)) assert.ok(x.sides && x.sides.length === 2, x.id);
  // Los tramos nombran el lado: izquierda/derecha o el sentido.
  for (const x of [...MOB, ...STRETCH]) (x.sides || []).forEach((sd) => assert.match(sd, /izquierd|derech|delante|atrás|fuera|dentro/i, `${x.id}: ${sd}`));
});

test('lados traducidos al inglés', () => {
  const en = load([...LOGIC, 'js/injuries.js', 'js/activities.js', 'js/i18n-en-catalog.js'], { navigator: { language: 'en-AU' } }).get('tr');
  assert.equal(en('3 × 8–12 reps por pierna'), '3 × 8–12 reps per leg');
  assert.equal(en('Cambiar a la pierna derecha'), 'Switch to your right leg');
  assert.equal(en('¡Ahora el brazo derecho!'), 'Now your right arm!');
  assert.equal(en('Pierna izquierda, hacia fuera'), 'Left leg, outward');
  assert.equal(en('Una pierna cada vez: empieza con la pierna izquierda, completa las repeticiones y cambia a la pierna derecha sin descanso. Anota las repeticiones de una pierna.'),
    'One leg at a time: start with your left leg, finish the reps and switch to your right leg without resting. Log the reps for one leg.');
});
