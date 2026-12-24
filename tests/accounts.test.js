const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { load, LOGIC } = require('./helpers');

// js/sync.js necesita un entorno de navegador mínimo; los perfiles (S) son de index.html.
const ls = {}, c = load([...LOGIC, 'js/merge.js', 'js/sync.js'], {
  window: { confirm() {}, alert() {} }, document: { addEventListener() {} }, setInterval() {},
  localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; }, removeItem: (k) => { delete ls[k]; } },
});
const run = (code) => vm.runInContext(code, c);
const user = (id, acct) => ({ id, ...(acct ? { acct } : {}), v: 2, planV: 99, profile: { name: id, age: 30 }, plan: { days: [] }, history: [], updatedAt: 1 });

test('varias cuentas: cada una guarda solo sus perfiles y un perfil con la sesión cerrada no pasa a otra', () => {
  run(`accts=[{id:'A',email:'a@x',key:'forja.auth'},{id:'B',email:'b@x',key:'forja.auth.b'}]`);
  c.S = { version: 2, activeUser: 'u2', users: { u1: user('u1'), u2: user('u2', 'B'), u3: user('u3', 'C') }, deleted: {} };
  const ids = (st) => Object.keys(st.users).sort().join(',');
  assert.equal(ids(c.get('stateFor')('A')), 'u1', 'la principal: los perfiles sin cuenta propia');
  assert.equal(ids(c.get('stateFor')('B')), 'u2');
  assert.equal(c.get('acctOf')(c.S.users.u3), null, 'cuenta C sin sesión: solo en el teléfono');
  assert.equal(c.get('stateFor')('A').activeUser, 'u1', 'el activo de cada cuenta es uno de sus perfiles');
});

test('al traer los datos de otra cuenta, sus perfiles quedan ligados a ella', () => {
  run(`accts=[{id:'A',email:'a@x',key:'forja.auth'},{id:'B',email:'b@x',key:'forja.auth.b'}]`);
  c.S = { version: 2, activeUser: 'u1', users: { u1: user('u1') }, deleted: {} };
  c.get('mergeState')({ users: { k1: user('k1') }, activeUser: 'k1' }, 'B');
  assert.equal(c.S.users.k1.acct, 'B');
  assert.equal(c.get('acctOf')(c.S.users.k1), 'B');
  assert.equal(c.get('acctOf')(c.S.users.u1), 'A');
});
