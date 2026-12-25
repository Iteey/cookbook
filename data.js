'use strict';
/* Данные: рецепты, дневник, картинки и расчёт калорий */

const MEALS = ['Завтрак', 'Обед', 'Перекус', 'Ужин'];
const SHARE = { 'Завтрак': 30, 'Обед': 35, 'Перекус': 10, 'Ужин': 25 }; // как делится дневная цель
const BASE_CATS = [...MEALS, 'Праздничные', 'Полезные'];

// Примерный состав на 100 г сырого продукта: ккал, белки, жиры, углеводы; затем вес одной штуки и 1 для овощей и фруктов.
// Картофель к овощам не относится: в норму 400 г в день его не считают.
const PRODUCTS = {
  'Куриное филе': [113, 23.6, 1.9, 0.4], 'Куриное бедро': [185, 18, 12.5, 0], 'Индейка филе': [115, 24, 1.7, 0], 'Говядина': [187, 18.9, 12.4, 0],
  'Свинина': [260, 16, 21.6, 0], 'Фарш говяжий': [254, 17.2, 20, 0], 'Фарш куриный': [143, 17.4, 8.1, 0], 'Лосось': [208, 20.4, 13.4, 0],
  'Красная рыба слабосолёная': [202, 22, 12.5, 0], 'Треска': [78, 17.7, 0.7, 0], 'Тунец консервированный': [116, 25.5, 0.8, 0], 'Креветки': [95, 18.9, 2.2, 0],
  'Яйцо': [157, 12.7, 11.5, 0.7, 55], 'Протеин': [400, 78, 7, 7], 'Тофу': [76, 8.1, 4.8, 1.9],
  'Молоко 2,5%': [52, 2.9, 2.5, 4.8], 'Растительное молоко': [45, 0.6, 1.5, 7.2], 'Кефир 1%': [40, 3, 1, 4], 'Сметана 20%': [206, 2.5, 20, 3.4], 'Сливки 20%': [206, 2.5, 20, 4],
  'Творог 5%': [121, 17.2, 5, 1.8], 'Творожный сыр': [230, 6, 21, 4], 'Йогурт натуральный': [60, 4.3, 2, 6.2], 'Сыр твёрдый': [350, 25, 27, 1], 'Моцарелла': [280, 22, 21, 2.2],
  'Масло сливочное': [748, 0.5, 82.5, 0.8], 'Масло растительное': [899, 0, 99.9, 0], 'Масло оливковое': [898, 0, 99.8, 0], 'Масло кокосовое': [892, 0, 99.1, 0], 'Майонез': [627, 2.8, 67, 3.7],
  'Гречка': [343, 12.6, 3.3, 62.1], 'Рис': [344, 6.7, 0.7, 78.9], 'Овсяные хлопья': [366, 11.9, 7.2, 62], 'Макароны': [344, 10.4, 1.1, 71.5], 'Булгур': [342, 12.3, 1.3, 63],
  'Чечевица': [295, 24, 1.5, 46.3], 'Фасоль сухая': [298, 21, 2, 47], 'Мука пшеничная': [334, 10.3, 1.1, 68.9], 'Мука рисовая': [356, 6, 1.4, 79], 'Семена чиа': [486, 16.5, 30.7, 7.7],
  'Сахар': [399, 0, 0, 99.8], 'Мёд': [329, 0.8, 0, 81.5], 'Хлеб пшеничный': [242, 8.1, 1, 48.8, 30], 'Хлеб ржаной': [200, 6.6, 1.2, 39.6, 30], 'Хлеб тостовый': [265, 8, 3.5, 49, 30],
  'Картофель': [77, 2, 0.4, 16.3, 100], 'Морковь': [35, 1.3, 0.1, 6.9, 80, 1], 'Лук репчатый': [41, 1.4, 0.2, 8.2, 90, 1], 'Чеснок': [149, 6.4, 0.5, 30, 5, 1],
  'Капуста белокочанная': [28, 1.8, 0.1, 4.7, 0, 1], 'Брокколи': [34, 2.8, 0.4, 4, 0, 1], 'Свёкла': [43, 1.5, 0.1, 8.8, 200, 1], 'Помидоры': [20, 1.1, 0.2, 3.8, 120, 1],
  'Огурцы': [15, 0.8, 0.1, 2.5, 100, 1], 'Перец болгарский': [27, 1.3, 0.1, 4.9, 150, 1], 'Кабачок': [24, 0.6, 0.3, 4.6, 300, 1], 'Баклажан': [24, 1.2, 0.1, 4.5, 250, 1],
  'Тыква': [26, 1, 0.1, 5, 0, 1], 'Редис': [20, 1.2, 0.1, 3.4, 15, 1], 'Шпинат': [23, 2.9, 0.4, 1.4, 0, 1], 'Грибы шампиньоны': [27, 4.3, 1, 0.1, 20, 1],
  'Авокадо': [160, 2, 14.7, 1.8, 150, 1], 'Яблоко': [47, 0.4, 0.4, 9.8, 170, 1], 'Банан': [96, 1.5, 0.5, 21, 120, 1], 'Киви': [47, 0.8, 0.4, 8.1, 75, 1], 'Клубника': [41, 0.8, 0.4, 7.5, 15, 1],
  'Ягоды': [45, 0.9, 0.4, 8, 0, 1], 'Лимон': [34, 0.9, 0.1, 3, 100, 1], 'Лимонный сок': [22, 0.4, 0.2, 6.6], 'Грецкий орех': [654, 15.2, 65.2, 7], 'Миндаль': [609, 18.6, 53.7, 13],
  'Какао-порошок': [289, 24.3, 15, 10.2], 'Шоколад тёмный': [539, 6.2, 35.4, 48.2], 'Томатная паста': [82, 4.3, 0.5, 19], 'Соевый соус': [53, 8, 0.6, 4.9],
  'Соль': [0, 0, 0, 0], 'Вода': [0, 0, 0, 0], 'Специи': [0, 0, 0, 0], 'Зелень': [0, 0, 0, 0], 'Подсластитель': [0, 0, 0, 0], 'Разрыхлитель': [0, 0, 0, 0],
};
const KNOWN = new Map(Object.entries(PRODUCTS).map(([n, [k, b, f, c, w, v]]) => [n.toLowerCase(), { n, k, b, f, c, w: w || null, v: v ? 1 : 0 }]));

const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const arr = v => (Array.isArray(v) ? v : []);
const goodId = v => (/^[\w-]{1,64}$/.test(v ?? '') ? String(v) : '');

function cleanRecipe(r) {
  if (!r || typeof r !== 'object' || !r.id) return null;
  const id = String(r.id), updatedAt = Number(r.updatedAt) || 0;
  if (r.deleted) return { id, deleted: true, updatedAt };
  return {
    id, updatedAt,
    title: String(r.title ?? '').trim() || 'Без названия',
    img: goodId(r.img),
    cats: [...new Set(arr(r.cats).map(String))],
    portions: Math.max(1, Math.round(num(r.portions) || 1)),
    time: num(r.time), kcal: num(r.kcal),
    // g: всего граммов; p: сколько штук; w: граммов в одной штуке
    ings: arr(r.ings).filter(i => i && i.n).map(i => {
      const p = num(i.p), w = num(i.w), x = { n: String(i.n), g: p != null ? (w ? Math.round(p * w * 10) / 10 : null) : num(i.g), k: num(i.k) };
      // Белки, жиры, углеводы на 100 г и признак овоща: из рецепта, а для старых записей из таблицы
      const o = KNOWN.get(x.n.toLowerCase());
      for (const m of ['b', 'f', 'c', 'v']) { const y = num(i[m]) ?? o?.[m]; if (y != null) x[m] = y; }
      return p != null ? { ...x, p, w } : x;
    }),
    steps: String(r.steps ?? ''), note: String(r.note ?? ''),
    ...(/^https:\/\//.test(r.src) ? { src: String(r.src) } : {}),
  };
}
const nums = (o, keys) => Object.fromEntries(keys.map(k => [k, num(o[k])]).filter(x => x[1] != null));
// Записи дневника; цель на день лежит там же записью с id «goal»
function cleanEntry(e) {
  if (!e || typeof e !== 'object' || !e.id) return null;
  const id = String(e.id), updatedAt = Number(e.updatedAt) || 0;
  if (e.deleted) return { id, deleted: true, updatedAt };
  if (id === 'goal') return { id, updatedAt, ...nums(e, ['kcal', 'b', 'f', 'c', 'v']) };
  if (!/^\d{4}-\d\d-\d\d$/.test(e.day)) return null;
  return { id, updatedAt, day: e.day, meal: MEALS.includes(e.meal) ? e.meal : 'Перекус', title: String(e.title ?? '') || 'Без названия', rid: String(e.rid ?? ''), portions: num(e.portions), kcal: 0, ...nums(e, ['kcal', 'b', 'f', 'c', 'v']) };
}
// Побеждает более поздняя правка каждой записи
function merge(a, b) {
  const m = new Map();
  for (const r of [...a, ...b]) { const o = m.get(r.id); if (!o || r.updatedAt > o.updatedAt) m.set(r.id, r); }
  return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
}

function makeStore(key, field, clean) {
  const cleanAll = a => arr(a).map(clean).filter(Boolean);
  const s = {
    file: field + '.json',
    all: cleanAll(load(key, [])),
    reload() { s.all = cleanAll(load(key, [])); },
    set(next) {
      const old = s.all; s.all = next;
      try { put(key, next); return true; } catch { s.all = old; return false; }
    },
    get: id => s.all.find(r => r.id === id && !r.deleted),
    save(rec) {
      const prev = s.all.find(r => r.id === rec.id);
      // Время правки всегда растёт, даже если часы на устройстве отстают
      const next = clean({ ...rec, updatedAt: Math.max(Date.now(), (prev?.updatedAt || 0) + 1) });
      const ok = s.set(s.all.filter(r => r.id !== rec.id).concat(next));
      if (ok) navigator.storage?.persist?.();
      return ok;
    },
    pack: list => JSON.stringify({ version: 2, [field]: merge(list, []) }, null, 2),
    unpack(text) { const d = JSON.parse(text); if (!d || !Array.isArray(d[field])) throw new Error('bad file'); return cleanAll(d[field]); },
  };
  return s;
}
const book = makeStore('cb.recipes', 'recipes', cleanRecipe);
const diary = makeStore('cb.diary', 'diary', cleanEntry);
const recipes = () => book.all.filter(r => !r.deleted).sort((a, b) => a.title.localeCompare(b.title, 'ru'));

function nutrition(r) {
  const weight = r.ings.reduce((s, i) => s + (i.g || 0), 0);
  const counted = r.ings.filter(i => i.g && i.k != null);
  const sum = counted.reduce((s, i) => s + i.g * i.k / 100, 0);
  const total = r.kcal != null ? r.kcal * r.portions : counted.length ? sum : null;
  const blank = f => r.ings.filter(i => !(i.k === 0 || (i.g && i[f] != null))).map(i => i.n);
  const missing = r.kcal != null || total == null ? [] : blank('k');
  const per = f => r.ings.reduce((s, i) => s + (i.g || 0) * (i[f] || 0) / 100, 0) / r.portions;
  const known = r.ings.some(i => i.g && i.b != null);
  const macro = { b: known ? per('b') : null, f: known ? per('f') : null, c: known ? per('c') : null, v: r.ings.reduce((s, i) => s + (i.v ? i.g || 0 : 0), 0) / r.portions };
  return { ...macro, noMacro: known ? blank('b').filter(n => !missing.includes(n)) : [], weight, total, missing, portion: total == null ? null : total / r.portions, per100: total != null && weight ? total / weight * 100 : null };
}

/* ---------- день ---------- */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const eatenOn = day => diary.all.filter(e => !e.deleted && e.day === day);
// Обычное соотношение: 25% калорий из белков, 30% из жиров, 45% из углеводов. Овощи и фрукты: 400 г, норма ВОЗ.
const balance = kcal => ({ b: Math.round(kcal * 0.25 / 4), f: Math.round(kcal * 0.3 / 9), c: Math.round(kcal * 0.45 / 4), v: 400 });
const goal = () => { const g = diary.get('goal'); return g?.kcal ? { ...balance(g.kcal), ...g } : null; };
const NUTR = ['kcal', 'b', 'f', 'c', 'v'];
const totals = list => Object.fromEntries(NUTR.map(k => [k, list.reduce((s, e) => s + (e[k] || 0), 0)]));

// Что сейчас по времени; если этот приём пищи уже записан, то следующий
function mealNow(hour, done) {
  const m = hour < 4 ? 'Перекус' : hour < 11 ? 'Завтрак' : hour < 15 ? 'Обед' : hour < 17.5 ? 'Перекус' : 'Ужин';
  if (!done.has(m) || m === 'Перекус') return m;
  return MEALS.slice(MEALS.indexOf(m) + 1).find(x => !done.has(x)) || 'Перекус';
}
// Остаток делится между выбранным и ещё не записанными следующими приёмами пищи
function mealTarget(meal, g, eaten, done) {
  const rest = MEALS.slice(MEALS.indexOf(meal) + 1).filter(m => !done.has(m));
  let part = SHARE[meal] / [meal, ...rest].reduce((s, m) => s + SHARE[m], 0);
  // Один приём пищи не забирает всё: не больше 1,6 своей обычной доли от дневной цели
  const left = Math.max(0, g.kcal - eaten.kcal) * part, cap = g.kcal * SHARE[meal] / 100 * 1.6;
  if (left > cap) part *= cap / left;
  return Object.fromEntries(NUTR.map(k => [k, Math.max(0, g[k] - eaten[k]) * part]));
}
// Чего за день набрано заметно меньше, чем калорий
function lacking(g, eaten) {
  const pace = eaten.kcal / g.kcal;
  return pace ? ['b', 'f', 'c', 'v'].filter(k => g[k] && eaten[k] / g[k] < pace - 0.08) : [];
}
// Чем меньше число, тем лучше блюдо закрывает остаток дня. Сильнее всего весят калории и белок.
function misfit(n, t, g) {
  const off = (k, less, more) => { const d = (n[k] || 0) - t[k]; return Math.abs(d) / Math.max(t[k], g[k] * 0.08) * (d < 0 ? less : more); };
  return off('kcal', 1, 2) + off('b', 1, 0.2) + off('f', 0.3, 0.7) + off('c', 0.4, 0.5) + off('v', 0.5, 0);
}
function suggest(meal, t, g, eatenIds) {
  const list = recipes().map(r => { const n = nutrition(r); return { r, n: { ...n, kcal: n.portion } }; }).filter(x => x.n.kcal != null);
  for (const x of list) x.score = misfit(x.n, t, g) + (eatenIds.has(x.r.id) ? 1.5 : 0);
  const best = l => l.sort((a, b) => a.score - b.score).slice(0, 6), own = list.filter(x => x.r.cats.includes(meal));
  return own.length ? { own: true, items: best(own) } : { own: false, items: best(list.filter(x => x.n.kcal <= t.kcal * 1.15)) };
}

/* ---------- картинки: IndexedDB, потому что в localStorage им тесно ---------- */
const idb = new Promise((ok, no) => {
  const q = indexedDB.open('cookbook', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('img');
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
idb.catch(() => {});
const idbDo = async (mode, fn) => {
  const t = (await idb).transaction('img', mode), q = fn(t.objectStore('img'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
};
const pics = {
  get: id => idbDo('readonly', s => s.get(id)),
  put: (id, blob) => idbDo('readwrite', s => s.put(blob, id)),
  ids: () => idbDo('readonly', s => s.getAllKeys()),
};
const picUrls = new Map();
async function picUrl(id) {
  if (!picUrls.has(id)) { const b = await pics.get(id).catch(() => null); if (!b) return ''; if (!picUrls.has(id)) picUrls.set(id, URL.createObjectURL(b)); }
  return picUrls.get(id);
}
async function addPicture(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82)), id = newId();
  await pics.put(id, blob);
  return id;
}

const toB64 = bytes => { let o = ''; for (let i = 0; i < bytes.length; i += 8192) o += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(o); };
const fromB64 = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));
