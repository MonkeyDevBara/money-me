// Muat skrip klasik aplikasi ke Node dengan penyimpanan in-memory (tanpa dependensi).
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');

function load({ views = false, today = '2026-12-16' } = {}) {
  const window = {};
  const fakeEl = () => ({ innerHTML: '', classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, focus() {}, querySelectorAll: () => [] });
  const document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => fakeEl(), body: fakeEl(), documentElement: fakeEl() };
  const files = ['js/core.js', 'js/goals.js'].concat(views ? ['js/ui.js', 'js/views.js', 'js/goals-view.js'] : []);
  for (const f of files) new Function('window', 'document', fs.readFileSync(path.join(root, f), 'utf8'))(window, document);
  const MM = window.MM, S = MM.S;

  const upsert = (store, obj) => { const a = S[store], i = a.findIndex((x) => x.id === obj.id); if (i >= 0) a[i] = obj; else a.push(obj); };
  const drop = (store, id) => { S[store] = S[store].filter((x) => x.id !== id); };
  MM.put = async (store, obj) => upsert(store, obj);
  MM.remove = async (store, id) => drop(store, id);
  MM.batch = async (ops) => { await null; for (const o of ops) if (o.put) upsert(o.store, o.put); else drop(o.store, o.del); };
  MM.set = async (k, v) => { S.settings[k] = v; };
  MM.unset = async (k) => { delete S.settings[k]; };
  MM.today = () => today;
  Object.assign(MM, { openSheet() {}, closeSheet() {}, setSheet() {}, render() {}, toast() {}, confirm: async () => true });

  S.wallets = [
    { id: 'w1', name: 'Tunai', icon: '💵', initialBalance: 1000000, archived: false, createdAt: 1 },
    { id: 'w2', name: 'Bank', icon: '🏦', initialBalance: 0, archived: false, createdAt: 2 }
  ];
  S.categories = [{ id: 'food', type: 'expense', name: 'Makan', icon: '🍜', archived: false }];
  S.settings = { onboarded: true };
  return MM;
}
/* Satu reward 800.000 dari w1. */
async function setup() {
  const MM = load();
  const { id } = await MM.saveGoal({ kind: 'reward', name: 'Sepatu', icon: '👟', target: 800000, cadence: 'weekly', walletId: 'w1' });
  return { MM, id };
}
const d = (goalId, amount, extra) => Object.assign({ goalId, amount, walletId: 'w1', date: '2026-12-16', note: '' }, extra);
/* Tabungan g0.. (target 200.000) dengan progres tertentu, disetor dari w1. */
function seedGoals(MM, list, kind = 'saving') {
  MM.S.goals = list.map(([name], i) => ({ id: 'g' + i, kind, name, icon: '🐷', target: 200000, deadline: null, cadence: 'weekly', walletId: 'w1', status: list[i][1] >= 1 ? 'reached' : 'active', createdAt: 1, rules: {} }));
  MM.S.goalEntries = list.filter(([, p]) => p > 0).map(([name, p]) => ({ id: 'e' + name, goalId: 'g' + list.findIndex((x) => x[0] === name), type: 'deposit', amount: Math.round(p * 200000), walletId: 'w1', date: '2026-12-14', note: '', createdAt: 1 }));
}
module.exports = { load, setup, d, seedGoals };
