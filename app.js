'use strict';

const BASE_CATS = ['Завтрак', 'Обед', 'Ужин', 'Праздничные', 'Полезные'];
const FILE = 'recipes.json';

// Примерная калорийность на 100 г сырого продукта. Значение можно поправить в рецепте,
// и в следующий раз подставится уже исправленное.
const KCAL = {
  'Куриное филе': 113, 'Куриное бедро': 185, 'Индейка филе': 115, 'Говядина': 187, 'Свинина': 260, 'Фарш говяжий': 254,
  'Фарш куриный': 143, 'Лосось': 208, 'Треска': 78, 'Тунец консервированный': 116, 'Креветки': 95, 'Яйцо': 157,
  'Молоко 2,5%': 52, 'Кефир 1%': 40, 'Сметана 20%': 206, 'Сливки 20%': 206, 'Творог 5%': 121, 'Йогурт натуральный': 60,
  'Сыр твёрдый': 350, 'Моцарелла': 280, 'Масло сливочное': 748, 'Масло растительное': 899, 'Масло оливковое': 898, 'Майонез': 627,
  'Гречка': 343, 'Рис': 344, 'Овсяные хлопья': 366, 'Макароны': 344, 'Булгур': 342, 'Чечевица': 295, 'Фасоль сухая': 298,
  'Мука пшеничная': 334, 'Сахар': 399, 'Мёд': 329, 'Хлеб пшеничный': 242, 'Хлеб ржаной': 200,
  'Картофель': 77, 'Морковь': 35, 'Лук репчатый': 41, 'Чеснок': 149, 'Капуста белокочанная': 28, 'Брокколи': 34, 'Свёкла': 43,
  'Помидоры': 20, 'Огурцы': 15, 'Перец болгарский': 27, 'Кабачок': 24, 'Баклажан': 24, 'Тыква': 26, 'Грибы шампиньоны': 27,
  'Авокадо': 160, 'Яблоко': 47, 'Банан': 96, 'Лимон': 34, 'Грецкий орех': 654, 'Миндаль': 609, 'Какао-порошок': 289,
  'Шоколад тёмный': 539, 'Томатная паста': 82, 'Соевый соус': 53, 'Соль': 0, 'Вода': 0,
};

/* ---------- хранилище ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
const fmt = (n, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d });
const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function clean(r) {
  if (!r || typeof r !== 'object' || !r.id) return null;
  const id = String(r.id), updatedAt = Number(r.updatedAt) || 0;
  if (r.deleted) return { id, deleted: true, updatedAt };
  const arr = v => (Array.isArray(v) ? v : []);
  return {
    id, updatedAt,
    title: String(r.title ?? '').trim() || 'Без названия',
    cats: [...new Set(arr(r.cats).map(String))],
    portions: Math.max(1, Math.round(num(r.portions) || 1)),
    time: num(r.time), kcal: num(r.kcal),
    ings: arr(r.ings).filter(i => i && i.n).map(i => ({ n: String(i.n), g: num(i.g), k: num(i.k) })),
    steps: String(r.steps ?? ''), note: String(r.note ?? ''),
  };
}
const cleanAll = a => (Array.isArray(a) ? a : []).map(clean).filter(Boolean);

let db = cleanAll(load('cb.recipes', []));
let cfg = load('cb.github', null);
let lastSync = load('cb.lastSync', 0);

const live = () => db.filter(r => !r.deleted).sort((a, b) => a.title.localeCompare(b.title, 'ru'));
const get = id => db.find(r => r.id === id && !r.deleted);

function saveDb() {
  try { put('cb.recipes', db); return true; }
  catch { toast('Память браузера заполнена, рецепт не сохранён. Скачай копию в настройках.'); return false; }
}
function upsert(rec) {
  const old = db;
  const prev = db.find(r => r.id === rec.id);
  // Время правки всегда растёт, даже если часы на устройстве отстают
  rec.updatedAt = Math.max(Date.now(), (prev?.updatedAt || 0) + 1);
  db = db.filter(r => r.id !== rec.id).concat(clean(rec));
  if (!saveDb()) { db = old; return false; }
  navigator.storage?.persist?.();
  drawSide(); syncSoon();
  return true;
}
// Побеждает более поздняя правка каждого рецепта
function merge(a, b) {
  const m = new Map();
  for (const r of [...a, ...b]) { const o = m.get(r.id); if (!o || r.updatedAt > o.updatedAt) m.set(r.id, r); }
  return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
}

function nutrition(r) {
  const weight = r.ings.reduce((s, i) => s + (i.g || 0), 0);
  const counted = r.ings.filter(i => i.g && i.k != null);
  const sum = counted.reduce((s, i) => s + i.g * i.k / 100, 0);
  const total = r.kcal != null ? r.kcal * r.portions : counted.length ? sum : null;
  const missing = r.kcal != null || total == null ? [] : r.ings.filter(i => !(i.g && i.k != null)).map(i => i.n);
  return { weight, total, missing, portion: total == null ? null : total / r.portions, per100: total != null && weight ? total / weight * 100 : null };
}

/* ---------- список ---------- */
let cat = '', query = '';
const allCats = () => [...new Set([...BASE_CATS, ...live().flatMap(r => r.cats)])];

function drawSide() {
  if (cat && !allCats().includes(cat)) cat = '';
  $('#cats').innerHTML = ['', ...allCats()].map(c =>
    `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(c || 'Все')}</button>`).join('');
  const q = query.trim().toLowerCase();
  const all = live();
  const rows = all.filter(r => (!cat || r.cats.includes(cat)) &&
    (!q || r.title.toLowerCase().includes(q) || r.ings.some(i => i.n.toLowerCase().includes(q))));
  const cur = location.hash.split('/')[2];
  $('#list').innerHTML = rows.map(r => {
    const n = nutrition(r);
    const meta = [n.portion != null && `<strong>${fmt(n.portion)} ккал</strong>`, r.time && `${fmt(r.time)} мин`, esc(r.cats.join(', '))].filter(Boolean).join(' · ');
    return `<a class="item" href="#/r/${encodeURIComponent(r.id)}"${r.id === cur ? ' aria-current="page"' : ''}><b>${esc(r.title)}</b><span class="meta">${meta}</span></a>`;
  }).join('') || `<p class="meta">${all.length ? 'Ничего не нашлось. Попробуй другое слово или категорию.' : 'Рецептов пока нет.'}</p>`;
  drawSync();
}

/* ---------- рецепт ---------- */
const BACK = '<a class="btn back" href="#/">К списку</a>';

function viewRecipe(r, portions = r.portions) {
  const n = nutrition(r), k = portions / r.portions;
  const facts = [
    n.portion != null && ['Ккал на порцию', fmt(n.portion), 'hot'],
    n.total != null && ['Ккал всего', fmt(n.total * k)],
    n.per100 != null && ['Ккал на 100 г продуктов', fmt(n.per100)],
    n.weight && ['Вес продуктов', fmt(n.weight * k) + ' г'],
    r.time && ['Время', fmt(r.time) + ' мин'],
  ].filter(Boolean);
  const steps = r.steps.split('\n').map(s => s.trim()).filter(Boolean);
  $('#main').innerHTML = `${BACK}<article class="sheet">
    <header class="block"><h1>${esc(r.title)}</h1>${r.cats.length ? `<p class="meta">${esc(r.cats.join(', '))}</p>` : ''}</header>
    ${facts.length ? `<dl class="facts">${facts.map(f => `<div class="${f[2] || ''}"><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('')}</dl>` : ''}
    ${n.missing.length ? `<p class="hint">В калориях не учтено: ${esc(n.missing.join(', '))}. Не хватает граммов или калорийности.</p>` : ''}
    <section class="block"><div class="head"><h2>Продукты</h2>
      <div class="stepper"><button class="btn" data-p="-1" aria-label="Меньше порций"${portions <= 1 ? ' disabled' : ''}>−</button>
      <output>Порций: ${portions}</output><button class="btn" data-p="1" aria-label="Больше порций">+</button></div></div>
      ${r.ings.length ? `<table><thead><tr><th>Продукт</th><th>Граммы</th><th>Ккал</th></tr></thead><tbody>${r.ings.map(i =>
        `<tr><td>${esc(i.n)}</td><td>${i.g ? fmt(i.g * k, 1) : ''}</td><td>${i.g && i.k != null ? fmt(i.g * i.k / 100 * k) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="hint">Продукты не записаны.</p>'}
    </section>
    ${steps.length ? `<section class="block"><h2>Как готовить</h2><div class="steps">${steps.map(s => `<label><input type="checkbox"><span>${esc(s)}</span></label>`).join('')}</div></section>` : ''}
    ${r.note.trim() ? `<section class="block"><h2>Заметка</h2><p class="note">${esc(r.note)}</p></section>` : ''}
    <div class="row actions"><a class="btn primary" href="#/edit/${encodeURIComponent(r.id)}">Изменить</a><button class="btn danger" id="del">Удалить</button></div>
  </article>`;
  $('#main').querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    const done = [...document.querySelectorAll('.steps input')].map(x => x.checked);
    viewRecipe(r, portions + Number(b.dataset.p));
    document.querySelectorAll('.steps input').forEach((x, i) => { x.checked = done[i]; });
    $(`[data-p="${b.dataset.p}"]`).focus();
  });
  $('#del').onclick = () => {
    if (!upsert({ id: r.id, deleted: true })) return;
    location.hash = '#/';
    toast(`«${r.title}» удалён`, 'Вернуть', () => { upsert({ ...r }); location.hash = '#/r/' + r.id; });
  };
}

/* ---------- форма ---------- */
function productMap() {
  const m = new Map(Object.entries(KCAL).map(([n, k]) => [n.toLowerCase(), { n, k }]));
  for (const r of [...live()].sort((a, b) => a.updatedAt - b.updatedAt))
    for (const i of r.ings) if (i.k != null) m.set(i.n.toLowerCase(), { n: i.n, k: i.k });
  return m;
}

function viewForm(id) {
  const orig = id ? get(id) : null;
  if (id && !orig) return viewEmpty();
  const key = 'cb.draft.' + (id || 'new');
  const draft = load(key, null);
  const r = draft || orig || { title: '', cats: cat ? [cat] : [], portions: 2, time: null, kcal: null, ings: [], steps: '', note: '' };
  const products = productMap();
  $('#products').innerHTML = [...products.values()].map(p => `<option value="${esc(p.n)}">`).join('');
  const val = v => (v == null ? '' : esc(String(v).replace('.', ',')));
  const chip = (c, on) => `<button type="button" class="chip" data-fcat="${esc(c)}" aria-pressed="${on}">${esc(c)}</button>`;
  const row = (i = {}) => `<div class="ing"><input data-f="n" list="products" aria-label="Продукт" value="${esc(i.n)}" autocomplete="off">
    <input data-f="g" inputmode="decimal" aria-label="Граммы" placeholder="Граммы" value="${val(i.g)}"><input data-f="k" inputmode="decimal" aria-label="Ккал на 100 г" placeholder="Ккал/100 г" value="${val(i.k)}">
    <button type="button" class="btn" data-rm aria-label="Убрать продукт">×</button></div>`;

  $('#main').innerHTML = `${BACK}<form class="sheet" id="form" novalidate>
    <h1>${orig ? 'Изменить рецепт' : 'Новый рецепт'}</h1>
    ${draft ? '<p class="msg">Это несохранённый черновик, можно продолжить.</p>' : ''}
    <label class="field"><span>Название</span><input name="title" value="${esc(r.title)}" autocomplete="off"></label>
    <div class="field"><span class="label">Категории</span><div class="row" id="fcats">${[...new Set([...allCats(), ...r.cats])].map(c => chip(c, r.cats.includes(c))).join('')}</div>
      <div class="addcat"><input id="newcat" placeholder="Своя категория" aria-label="Своя категория" autocomplete="off"><button type="button" class="btn" id="addcat">Добавить</button></div></div>
    <div class="field"><span class="label">Продукты</span>
      <div class="ing cap"><span>Название</span><span>Граммы</span><span>Ккал/100 г</span><span></span></div>
      <div id="rows">${(r.ings.length ? r.ings : [{}, {}, {}]).map(row).join('')}</div>
      <div class="row"><button type="button" class="btn" id="addrow">Ещё продукт</button><strong id="sum" aria-live="polite"></strong></div>
      <span class="hint">Для частых продуктов калорийность подставится сама. Она примерная, на упаковке точнее.</span></div>
    <div class="trio">
      <label class="field"><span>Порций</span><input name="portions" inputmode="numeric" value="${val(r.portions)}"></label>
      <label class="field"><span>Минут</span><input name="time" inputmode="numeric" value="${val(r.time)}"></label>
      <label class="field"><span>Ккал на порцию</span><input name="kcal" inputmode="decimal" value="${val(r.kcal)}" placeholder="сама"></label>
    </div>
    <span class="hint">Ккал на порцию заполняй, только если знаешь точное число. Иначе книга посчитает по продуктам.</span>
    <label class="field"><span>Как готовить</span><textarea name="steps" placeholder="Каждый шаг с новой строки">${esc(r.steps)}</textarea></label>
    <label class="field"><span>Заметка</span><input name="note" value="${esc(r.note)}" autocomplete="off"></label>
    <p class="msg err" id="err" role="alert" hidden></p>
    <div class="row actions"><button class="btn primary">Сохранить рецепт</button><button type="button" class="btn" id="cancel">Отмена</button></div>
  </form>`;

  const form = $('#form'), rows = $('#rows');
  const read = () => ({
    title: form.elements.title.value.trim(), cats: [...form.querySelectorAll('[data-fcat][aria-pressed=true]')].map(b => b.dataset.fcat),
    portions: Math.max(1, Math.round(num(form.elements.portions.value) || 1)), time: num(form.elements.time.value), kcal: num(form.elements.kcal.value),
    ings: [...rows.children].map(d => { const f = x => d.querySelector(`[data-f=${x}]`).value.trim(); return { n: f('n'), g: num(f('g')), k: num(f('k')) }; }).filter(i => i.n),
    steps: form.elements.steps.value, note: form.elements.note.value,
  });
  const sum = () => { const x = read(), n = nutrition(x); $('#sum').textContent = n.total == null ? '' : `${fmt(n.total)} ккал всего, ${fmt(n.portion)} на порцию`; };
  const changed = () => { sum(); try { put(key, read()); } catch { /* черновик не критичен */ } };
  sum();
  form.oninput = e => {
    if (e.target.id === 'newcat') return;
    if (e.target.dataset.f === 'n') {
      const p = products.get(e.target.value.trim().toLowerCase()), k = e.target.parentNode.querySelector('[data-f=k]');
      if (p && (!k.value || k.dataset.auto)) { k.value = String(p.k).replace('.', ','); k.dataset.auto = '1'; }
      else if (!p && k.dataset.auto) { k.value = ''; delete k.dataset.auto; }
    }
    if (e.target.dataset.f === 'k') delete e.target.dataset.auto;
    changed();
  };
  const addRow = () => { rows.insertAdjacentHTML('beforeend', row()); rows.lastElementChild.querySelector('input').focus(); };
  const addCat = () => {
    const c = $('#newcat').value.trim(); if (!c) return;
    const have = [...form.querySelectorAll('[data-fcat]')].find(b => b.dataset.fcat.toLowerCase() === c.toLowerCase());
    if (have) have.setAttribute('aria-pressed', 'true'); else $('#fcats').insertAdjacentHTML('beforeend', chip(c, true));
    $('#newcat').value = ''; changed();
  };
  form.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fcat != null) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); changed(); }
    else if ('rm' in b.dataset) { b.parentNode.remove(); if (!rows.children.length) addRow(); changed(); }
    else if (b.id === 'addrow') addRow();
    else if (b.id === 'addcat') addCat();
    else if (b.id === 'cancel') { localStorage.removeItem(key); location.hash = orig ? '#/r/' + id : '#/'; }
  };
  form.onkeydown = e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault(); // Enter не должен случайно сохранять недописанный рецепт
    if (e.target.id === 'newcat') addCat();
    else if (e.target.dataset.f) {
      const all = [...rows.querySelectorAll('input')], next = all[all.indexOf(e.target) + 1];
      if (next) next.focus(); else addRow();
    }
  };
  form.onsubmit = e => {
    e.preventDefault();
    if ($('#newcat').value.trim()) addCat();
    const x = read();
    if (!x.title) { $('#err').textContent = 'Напиши название, чтобы рецепт можно было найти.'; $('#err').hidden = false; form.elements.title.focus(); return; }
    const rid = id || newId();
    if (!upsert({ ...x, id: rid })) return;
    localStorage.removeItem(key);
    location.hash = '#/r/' + rid;
    toast('Рецепт сохранён');
  };
}

function viewEmpty() {
  const any = live().length;
  $('#main').innerHTML = `${BACK}<div class="sheet empty"><h1>${any ? 'Что готовим?' : 'Запиши первый рецепт'}</h1>
    <p>${any ? 'Выбери рецепт в списке или запиши новый.' : 'Название, продукты в граммах и шаги. Калории книга посчитает сама.'}</p>
    <a class="btn primary" href="#/new">Новый рецепт</a></div>`;
}

/* ---------- настройки ---------- */
function viewSettings() {
  $('#main').innerHTML = `${BACK}<div class="sheet"><h1>Хранение рецептов</h1>
    <section class="block"><h2>GitHub</h2>
      <p>${cfg ? `Подключено: <b>${esc(cfg.repo)}</b>. Рецепты лежат в файле ${FILE}, прошлые версии остаются в истории GitHub.` : 'Сейчас рецепты только на этом устройстве. Подключи GitHub, чтобы они были в облаке и на других устройствах.'}</p>
      ${cfg ? '' : `<ol class="setup">
        <li><a href="https://github.com/new" target="_blank" rel="noopener">Создай репозиторий</a>, например my-recipes, и выбери Private.</li>
        <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Создай токен</a>: в Repository access выбери Only select repositories и этот репозиторий, в Permissions добавь Contents с доступом Read and write.</li>
        <li>Впиши репозиторий и токен сюда. Токен хранится только в этом браузере и отправляется только в GitHub.</li></ol>
      <form class="block" id="gh"><label class="field"><span>Репозиторий</span><input name="repo" placeholder="логин/my-recipes" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
        <label class="field"><span>Токен</span><input name="token" type="password" autocomplete="off"></label>
        <div><button class="btn primary">Подключить GitHub</button></div></form>`}
      <p class="msg" id="ghmsg" role="status" hidden></p>
      ${cfg ? '<div class="row"><button class="btn primary" id="now">Синхронизировать</button><button class="btn" id="off">Отключить</button></div>' : ''}
    </section>
    <section class="block"><h2>Копия в файле</h2><p class="hint">При загрузке копии рецепты добавятся к тем, что уже есть.</p>
      <div class="row"><button class="btn" id="exp">Скачать копию</button><button class="btn" id="imp">Загрузить копию</button><input type="file" id="file" accept=".json,application/json" hidden></div></section>
  </div>`;
  const say = (t, err) => { const m = $('#ghmsg'); if (m) { m.textContent = t; m.className = 'msg' + (err ? ' err' : ''); m.hidden = !t; } };
  if (syncErr) say(syncErr, true);
  if ($('#gh')) $('#gh').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements, btn = e.target.querySelector('button');
    const repo = f.repo.value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''), token = f.token.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return say('Репозиторий нужен в виде логин/название.', true);
    if (!token) return say('Вставь токен.', true);
    btn.disabled = true; say('Проверяю…');
    cfg = { repo, token };
    await sync();
    if (syncErr) { const m = syncErr; cfg = null; syncErr = ''; drawSync(); btn.disabled = false; return say(m, true); }
    put('cb.github', cfg); viewSettings(); drawSide(); say('Готово, рецепты в GitHub.');
  };
  if ($('#now')) $('#now').onclick = async () => { say('Синхронизирую…'); await sync(); say(syncErr || 'Всё сохранено в GitHub.', !!syncErr); };
  if ($('#off')) $('#off').onclick = () => { cfg = null; syncErr = ''; localStorage.removeItem('cb.github'); viewSettings(); drawSide(); say('GitHub отключён. Рецепты остались и здесь, и в репозитории.'); };
  $('#exp').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([pack(db)], { type: 'application/json' }));
    a.download = 'recipes-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('#imp').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    try {
      const list = unpack(await e.target.files[0].text()), old = db;
      db = merge(db, list);
      if (!saveDb()) { db = old; return; }
      drawSide(); syncSoon(); toast(`Загружено рецептов: ${list.filter(r => !r.deleted).length}`);
    } catch { toast('Этот файл не похож на копию рецептов.'); }
    e.target.value = '';
  };
}

/* ---------- синхронизация с GitHub ---------- */
const pack = list => JSON.stringify({ version: 1, recipes: merge(list, []) }, null, 2);
function unpack(text) {
  const d = JSON.parse(text);
  if (!d || !Array.isArray(d.recipes)) throw new Error(`Файл ${FILE} в репозитории повреждён. Рецепты на устройстве целы.`);
  return cleanAll(d.recipes);
}
const b64 = s => { let o = ''; for (const c of new TextEncoder().encode(s)) o += String.fromCharCode(c); return btoa(o); };
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

let syncErr = '', syncing = null, again = false, timer;
const syncSoon = () => { if (cfg) { clearTimeout(timer); timer = setTimeout(sync, 1200); } };

async function gh(path, opt = {}) {
  let res;
  try {
    res = await fetch('https://api.github.com/repos/' + cfg.repo + path, {
      ...opt, cache: 'no-store',
      headers: { Accept: opt.accept || 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch { throw new Error('Нет связи с GitHub. Рецепты сохранены на устройстве и отправятся позже.'); }
  if (res.status === 401) throw new Error('GitHub не принял токен. Проверь его или создай новый.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub отказал в доступе. Проверь, что у токена есть Contents: Read and write.');
  return res;
}

async function syncOnce() {
  for (let i = 0; i < 4; i++) {
    let sha, remote = [];
    const res = await gh('/contents/' + FILE);
    if (res.status === 404) {
      if (!(await gh('')).ok) throw new Error('Репозиторий не найден, или токен не даёт к нему доступа.');
    } else if (!res.ok) throw new Error(`GitHub ответил ошибкой ${res.status}. Попробуй позже.`);
    else {
      const f = await res.json(); sha = f.sha;
      let text;
      if (f.encoding === 'base64') text = unb64(f.content);
      else { // файлы больше 1 МБ GitHub отдаёт только целиком
        const raw = await gh('/git/blobs/' + sha, { accept: 'application/vnd.github.raw+json' });
        if (!raw.ok) throw new Error(`GitHub ответил ошибкой ${raw.status}. Попробуй позже.`);
        text = await raw.text();
      }
      try { remote = unpack(text); } catch { throw new Error(`Файл ${FILE} в репозитории повреждён. Рецепты на устройстве целы.`); }
    }
    const before = pack(db), old = db;
    const [, page, rid] = location.hash.split('/'), shown = () => JSON.stringify(page === 'r' ? get(decodeURIComponent(rid)) : live().length);
    const was = shown();
    db = merge(db, remote);
    const body = pack(db);
    if (body !== before) {
      if (!saveDb()) { db = old; throw new Error('На устройстве не хватает места для рецептов.'); }
      drawSide();
      if ((!page || page === 'r') && shown() !== was) route(true); // открытую форму не трогаем
    }
    if (sha && body === pack(remote)) return;
    const w = await gh('/contents/' + FILE, { method: 'PUT', body: JSON.stringify({ message: 'Обновить рецепты', content: b64(body), sha }) });
    if (w.ok) return;
    if (w.status !== 409 && w.status !== 422) throw new Error(w.status === 404 ? 'Токен не может записывать. Нужен доступ Contents: Read and write.' : `GitHub ответил ошибкой ${w.status}. Попробуй позже.`);
    // файл успело изменить другое устройство: читаем заново и объединяем
  }
  throw new Error('Не получилось сохранить: файл меняют с другого устройства. Попробуй ещё раз.');
}

function sync() {
  if (!cfg) return Promise.resolve();
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    drawSync('Синхронизация…');
    try { do { again = false; await syncOnce(); } while (again && cfg); syncErr = ''; lastSync = Date.now(); put('cb.lastSync', lastSync); }
    catch (e) { syncErr = cfg ? e.message : ''; }
    syncing = null; drawSync();
  })();
  return syncing;
}

function drawSync(text) {
  const el = $('#sync');
  el.classList.toggle('err', !text && !!syncErr);
  el.textContent = text || syncErr || (!cfg ? 'Только на этом устройстве. Подключить GitHub' :
    lastSync ? 'В GitHub, ' + new Date(lastSync).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'GitHub подключён');
}

/* ---------- общее ---------- */
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; fn(); };
  t.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 8000 : 3500);
}

function route(quiet) {
  const [, page, raw] = location.hash.split('/'), id = raw && decodeURIComponent(raw);
  document.body.classList.toggle('open', !!page);
  if (page === 'new') viewForm();
  else if (page === 'edit') viewForm(id);
  else if (page === 'settings') viewSettings();
  else if (page === 'r' && get(id)) viewRecipe(get(id));
  else viewEmpty();
  drawSide();
  if (quiet !== true) { window.scrollTo(0, 0); $('#main').scrollTop = 0; if (page) $('#main').focus({ preventScroll: true }); }
}

$('#search').oninput = e => { query = e.target.value; drawSide(); };
$('#cats').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { cat = b.dataset.cat; drawSide(); } };
window.addEventListener('hashchange', route);
window.addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
window.addEventListener('storage', e => { // книга открыта в двух вкладках
  if (e.key === 'cb.recipes') { db = cleanAll(load('cb.recipes', [])); drawSide(); }
  if (e.key === 'cb.github') { cfg = load('cb.github', null); drawSync(); }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
route(); sync();
