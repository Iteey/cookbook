'use strict';
/* Экраны */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fmt = (n, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d });
const val = v => (v == null ? '' : esc(String(v).replace('.', ',')));
const link = id => encodeURIComponent(id);
const main = $('#main');

const icon = d => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  today: icon('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>'),
  book: icon('<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v18H7.5A2.5 2.5 0 0 1 5 18.5zM5 18.5A2.5 2.5 0 0 1 7.5 16H19"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  gear: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  'Завтрак': icon('<path d="M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>'),
  'Обед': icon('<path d="M3 11h18a9 9 0 0 1-5.5 8.3h-7A9 9 0 0 1 3 11zM9 4c-1.5 1.500 1.5 2.5 0 4M14 4c-1.5 1.500 1.5 2.5 0 4"/>'),
  'Перекус': icon('<path d="M12 8c-2-2-7-1.500-7 4 0 4.500 3 8.500 5 8.500 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.500 0-5.500-5-6-7-4zM12 8c0-2 .8-3.500 2.500-4.500"/>'),
  'Ужин': icon('<circle cx="12" cy="12" r="5"/><path d="M3 4v5a1.500 1.500 0 0 0 3 0V4M4.500 10.500V20M20 20V4c-1.500 1-2 3.500-2 7h2"/>'),
};

/* ---------- общее ---------- */
let cat = '', query = '', day = '', picked = '', from = '#/recipes';
const allCats = () => [...new Set([...BASE_CATS, ...recipes().flatMap(r => r.cats)])];
const page = () => location.hash.split('/')[1] || '';

let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) $('button', t).onclick = () => { t.hidden = true; fn(); };
  t.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 8000 : 3500);
}
function save(store, rec) {
  if (!store.save(rec)) { toast('Память заполнена, запись не сохранена. Скачай копию в настройках.'); return false; }
  drawNav(); syncSoon();
  return true;
}
function dataChanged() { // пришло с другого устройства; открытую форму не трогаем
  drawNav();
  if (['new', 'edit', 'settings'].includes(page()) || $('#eat').open || document.activeElement?.closest('#main form')) return;
  const s = $('#search'), at = s && document.activeElement === s ? s.selectionStart : null, top = main.scrollTop;
  route(true); main.scrollTop = top;
  if (at != null && $('#search')) { $('#search').focus(); $('#search').setSelectionRange(at, at); }
}
const mealOf = r => MEALS.find(m => r.cats.includes(m)) || '';
const pic = r => `<div class="pic" data-meal="${mealOf(r)}">${ICONS[mealOf(r)] || ICONS['Обед']}${r.img ? `<img data-pic="${esc(r.img)}" alt="" hidden>` : ''}</div>`;
function hydrate(root = main) {
  $$('img[data-pic]', root).forEach(async im => { const u = await picUrl(im.dataset.pic); if (u) { im.src = u; im.hidden = false; } });
}
const macroLine = n => (n.b == null ? '' : `Б\u00a0${fmt(n.b)} · Ж\u00a0${fmt(n.f)} · У\u00a0${fmt(n.c)}${n.v >= 1 ? ` · овощи и\u00a0фрукты ${fmt(n.v)}\u00a0г` : ''}`);
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

function drawNav() {
  const p = page();
  if (cat && !allCats().includes(cat)) cat = '';
  const item = (href, ic, text, on) => `<a href="${href}"${on ? ' aria-current="page"' : ''}>${ICONS[ic]}<span>${text}</span></a>`;
  $('#nav').innerHTML = item('#/', 'today', 'Сегодня', p === '') + item('#/recipes', 'book', 'Рецепты', ['recipes', 'r', 'edit'].includes(p)) +
    item('#/new', 'plus', 'Новый рецепт', p === 'new') + item('#/settings', 'gear', 'Настройки', p === 'settings');
  drawSync();
}
function drawSync(text) {
  const el = $('#sync');
  el.classList.toggle('err', !text && !!syncErr);
  el.textContent = text || syncErr || (!cfg ? 'Только на этом устройстве. Подключить GitHub' :
    lastSync ? 'В GitHub, ' + new Date(lastSync).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'GitHub подключён');
}

/* ---------- сегодня ---------- */
const NAMES = { b: 'Белки', f: 'Жиры', c: 'Углеводы', v: 'Овощи и фрукты' };
const LACK = { b: 'белка', f: 'жиров', c: 'углеводов', v: 'овощей и фруктов' };

function viewToday() {
  const today = dayKey(), d = day || today, isToday = d === today;
  const list = eatenOn(d), done = new Set(list.map(e => e.meal)), eaten = totals(list), g = goal(), left = g ? g.kcal - eaten.kcal : 0;
  const auto = mealNow(hourNow(), done), meal = picked || (isToday ? auto : 'Перекус');
  const date = new Date(d + 'T12:00'), name = date.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const part = g ? Math.min(1, eaten.kcal / g.kcal) : 0, len = 2 * Math.PI * 54;

  const ring = g ? `<div class="ring"><svg viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r="54"/>${part ? `<circle class="fill" cx="64" cy="64" r="54" stroke-dasharray="${part * len} ${len}"/>` : ''}</svg>
      <div><strong>${fmt(Math.abs(Math.round(left)))}</strong><span>${left >= 0 ? 'ккал осталось' : 'ккал сверх цели'}</span></div></div>
      <p class="sum">Съедено <b>${fmt(eaten.kcal)}</b> из ${fmt(g.kcal)} ккал</p>
      <ul class="bars">${Object.keys(NAMES).map(k => `<li><span>${NAMES[k]}</span><span>${fmt(eaten[k])} из ${fmt(g[k])} г</span><i><b data-k="${k}" style="width:${Math.min(100, g[k] ? eaten[k] / g[k] * 100 : 0)}%"></b></i></li>`).join('')}</ul>
      <button class="text" id="goaledit">Изменить цель</button>` : '';
  const gf = (k, t) => `<label class="field"><span>${t}</span><input name="${k}" inputmode="numeric" value="${g ? val(g[k]) : ''}"></label>`;
  const goalForm = `<form id="goalform" class="goal"${g ? ' hidden' : ''}><label class="field"><span>Цель на день, ккал</span><input name="kcal" inputmode="numeric" value="${g ? val(g.kcal) : ''}" placeholder="Например, 1800"></label>
      <div class="duo">${gf('b', 'Белки, г')}${gf('f', 'Жиры, г')}${gf('c', 'Углеводы, г')}${gf('v', 'Овощи, г')}</div>
      <p class="hint">Баланс посчитается от калорий: 25% белки, 30% жиры, 45% углеводы, и 400 г овощей и фруктов. Это общий ориентир, поставь свои числа, если знаешь их.</p><button class="btn primary">Сохранить цель</button></form>`;
  const log = MEALS.map(m => {
    const e = list.filter(x => x.meal === m);
    return `<li><div class="mealrow">${ICONS[m]}<b>${m}</b><span>${e.length ? fmt(totals(e).kcal) + ' ккал' : ''}</span></div>${e.map(x =>
      `<div class="entry"><span>${esc(x.title)}${x.portions && x.portions !== 1 ? ` <small>× ${fmt(x.portions, 2)}</small>` : ''}</span><span>${fmt(x.kcal)}</span><button class="x" data-del="${esc(x.id)}" aria-label="Убрать ${esc(x.title)}">×</button></div>`).join('')}</li>`;
  }).join('');

  let right;
  if (g) {
    const t = mealTarget(meal, g, eaten, done), s = suggest(meal, t, g, new Set(list.map(e => e.rid))), need = lacking(g, eaten), low = meal.toLowerCase();
    right = `<section class="now"><h2>${!isToday ? 'Что было в этот день' : meal === auto && !picked ? 'Сейчас ' + low : meal}</h2>
      <div class="seg" role="group" aria-label="Приём пищи">${MEALS.map(m => `<button data-meal="${m}" aria-pressed="${m === meal}">${ICONS[m]}${m}</button>`).join('')}</div>
      <div class="lead"><p>${left <= 0 ? 'Цель на день уже набрана. Если хочется ещё, вот варианты полегче.' : `На ${low} примерно <b>${fmt(Math.round(t.kcal / 10) * 10)} ккал</b>: белки ${fmt(t.b)} г, жиры ${fmt(t.f)} г, углеводы ${fmt(t.c)} г, овощи и фрукты ${fmt(t.v)} г.`}</p>
      ${need.length && left > 0 ? `<p>Сегодня пока мало ${need.map(k => LACK[k]).join(', ').replace(/, ([^,]*)$/, ' и $1')}. Блюда, где их больше, стоят выше.</p>` : ''}</div>
      ${s.items.length ? `${s.own ? '' : `<p class="hint">Рецептов с категорией «${meal}» пока нет, поэтому здесь подходящие из других.</p>`}<div class="cards">${s.items.map(x => card(x.r, true)).join('')}</div>`
        : `<div class="none"><p>Подходящих рецептов не нашлось. Добавь рецепт с категорией «${meal}», и он появится здесь.</p><a class="btn" href="#/new">Новый рецепт</a></div>`}</section>`;
  } else right = '<section class="now"><h2>Сколько ккал в день?</h2><p>Укажи свою цель. Книга вычтет съеденное и подберёт рецепты под остаток калорий, белков, жиров, углеводов и овощей.</p></section>';

  main.innerHTML = `<header class="bar"><h1>${isToday ? 'Сегодня' : 'Дневник'}</h1><div class="days"><button class="btn round" data-day="-1" aria-label="День назад">‹</button><span>${name}</span><button class="btn round" data-day="1" aria-label="День вперёд"${isToday ? ' disabled' : ''}>›</button></div></header>
    <div class="today"><section class="panel">${ring}${goalForm}<ul class="log">${log}</ul>
      <form id="quick" class="quick"><h3>Еда не из книги</h3><input name="title" placeholder="Что съедено" aria-label="Что съедено" autocomplete="off"><input name="kcal" inputmode="numeric" placeholder="ккал" aria-label="Ккал">
        <input name="b" inputmode="decimal" placeholder="белки" aria-label="Белки, г"><input name="f" inputmode="decimal" placeholder="жиры" aria-label="Жиры, г"><input name="c" inputmode="decimal" placeholder="углев." aria-label="Углеводы, г"><button class="btn">Добавить</button></form></section>${right}</div>`;
  hydrate();

  $$('[data-day]').forEach(b => b.onclick = () => { date.setDate(date.getDate() + Number(b.dataset.day)); day = dayKey(date) === today ? '' : dayKey(date); picked = ''; viewToday(); });
  $$('.seg [data-meal]').forEach(b => b.onclick = () => { picked = b.dataset.meal; const top = main.scrollTop; viewToday(); main.scrollTop = top; $(`.seg [data-meal="${picked}"]`).focus({ preventScroll: true }); });
  $$('[data-eat]').forEach(b => b.onclick = () => openEat(book.get(b.dataset.eat), meal, d));
  $$('[data-del]').forEach(b => b.onclick = () => {
    const e = diary.get(b.dataset.del);
    if (save(diary, { id: e.id, deleted: true })) { viewToday(); toast(`«${e.title}» убрано`, 'Вернуть', () => { save(diary, e); route(true); }); }
  });
  const goalEl = $('#goalform'), gfe = goalEl.elements;
  if ($('#goaledit')) $('#goaledit').onclick = () => { goalEl.hidden = !goalEl.hidden; if (!goalEl.hidden) gfe.kcal.select(); };
  gfe.kcal.oninput = () => { const k = num(gfe.kcal.value); if (k) { const x = balance(k); for (const m of ['b', 'f', 'c', 'v']) gfe[m].value = x[m]; } };
  goalEl.onsubmit = e => {
    e.preventDefault(); const k = num(gfe.kcal.value);
    if (!k) return gfe.kcal.focus();
    if (save(diary, { id: 'goal', kcal: Math.round(k), ...nums({ b: gfe.b.value, f: gfe.f.value, c: gfe.c.value, v: gfe.v.value }, ['b', 'f', 'c', 'v']) })) viewToday();
  };
  $('#quick').onsubmit = e => {
    e.preventDefault(); const f = e.target.elements, k = num(f.kcal.value);
    if (!k) return f.kcal.focus();
    if (save(diary, { id: newId(), day: d, meal, title: f.title.value.trim() || 'Другая еда', kcal: Math.round(k), b: f.b.value, f: f.f.value, c: f.c.value })) { picked = ''; viewToday(); toast(`Записано: ${meal.toLowerCase()}, ${fmt(k)} ккал`); }
  };
}

function openEat(r, meal, d = dayKey()) {
  const dlg = $('#eat'), n = nutrition(r), one = n.portion;
  dlg.innerHTML = `<form method="dialog"><h2 id="eat-title">${esc(r.title)}</h2>
    <div class="seg" role="group" aria-label="Приём пищи">${MEALS.map(m => `<button type="button" data-m="${m}" aria-pressed="${m === meal}">${m}</button>`).join('')}</div>
    <div class="duo"><label class="field"><span>Порций</span><input name="p" inputmode="decimal" value="1"></label><label class="field"><span>Ккал</span><input name="k" inputmode="numeric" value="${one == null ? '' : Math.round(one)}"></label></div>
    <p class="hint" id="eatm"></p>
    <div class="row"><button class="btn primary">Записать в дневник</button><button type="button" class="btn" id="eatno">Отмена</button></div></form>`;
  const f = $('form', dlg), p = f.elements.p, k = f.elements.k, count = () => num(p.value) || 1;
  const times = () => ({ b: n.b == null ? null : n.b * count(), f: n.f == null ? null : n.f * count(), c: n.c == null ? null : n.c * count(), v: n.v * count() });
  const show = () => { $('#eatm').textContent = macroLine(times()); };
  p.oninput = () => { if (one != null) k.value = Math.round(one * count()); show(); };
  show();
  $$('[data-m]', dlg).forEach(b => b.onclick = () => { meal = b.dataset.m; $$('[data-m]', dlg).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#eatno').onclick = () => dlg.close();
  f.onsubmit = e => {
    e.preventDefault(); const kcal = num(k.value);
    if (kcal == null) return k.focus();
    const m = Object.fromEntries(Object.entries(times()).map(([x, y]) => [x, y == null ? null : Math.round(y * 10) / 10]));
    if (!save(diary, { id: newId(), day: d, meal, rid: r.id, title: r.title, portions: count(), kcal: Math.round(kcal), ...m })) return;
    dlg.close(); picked = ''; toast(`Записано: ${meal.toLowerCase()}, ${fmt(kcal)} ккал`);
    if (page() === '') viewToday();
  };
  dlg.showModal(); p.select();
}

/* ---------- рецепты ---------- */
function card(r, eat) {
  const n = nutrition(r), meta = [n.portion != null && `<strong>${fmt(n.portion)} ккал</strong>`, r.time && `${fmt(r.time)} мин`].filter(Boolean).join(' · ');
  return `<article class="card"><a href="#/r/${link(r.id)}">${pic(r)}<b>${esc(r.title)}</b><span class="meta">${meta || esc(r.cats.join(', '))}</span>${n.b != null ? `<span class="macros">${macroLine(n)}</span>` : ''}${r.ings.length ? `<span class="with">${esc(r.ings.map(i => i.n).join(', '))}</span>` : ''}</a>${eat ? `<button class="btn" data-eat="${esc(r.id)}" aria-label="Записать в дневник: ${esc(r.title)}">Записать</button>` : ''}</article>`;
}
function viewRecipes() {
  const all = recipes();
  main.innerHTML = `<header class="bar"><h1>Рецепты</h1><a class="btn primary" href="#/new">Новый рецепт</a></header>
    <input id="search" type="search" placeholder="Название или продукт" aria-label="Поиск рецептов" autocomplete="off" value="${esc(query)}">
    <div class="chips" id="cats">${['', ...allCats()].map(c => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(c || 'Все')} <small>${all.filter(r => !c || r.cats.includes(c)).length}</small></button>`).join('')}</div>
    <div id="list"></div>`;
  const draw = () => {
    const q = query.trim().toLowerCase();
    const rows = all.filter(r => (!cat || r.cats.includes(cat)) && (!q || r.title.toLowerCase().includes(q) || r.ings.some(i => i.n.toLowerCase().includes(q))));
    $('#list').innerHTML = rows.length ? `<div class="cards">${rows.map(r => card(r)).join('')}</div>` : all.length ? '<div class="none"><p>Здесь пока ничего нет. Попробуй другое слово или категорию.</p></div>'
      : '<div class="none"><h2>Запиши первый рецепт</h2><p>Продукты в граммах или штуках, шаги и фото. Калории книга посчитает сама.</p><a class="btn primary" href="#/new">Новый рецепт</a></div>';
    hydrate($('#list'));
  };
  draw();
  $('#search').oninput = e => { query = e.target.value; draw(); };
  $('#cats').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { cat = b.dataset.cat; $$('.chip').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); } };
}

const amount = (i, k) => (i.p != null ? `${fmt(i.p * k, 2)} шт${i.g ? ` <small>${fmt(i.g * k)} г</small>` : ''}` : i.g ? `${fmt(i.g * k, 1)} г` : '<small>по вкусу</small>');

function viewRecipe(r, portions = r.portions) {
  const n = nutrition(r), k = portions / r.portions;
  const facts = [
    n.portion != null && ['ккал', fmt(n.portion)], n.b != null && ['белки', fmt(n.b) + ' г'], n.b != null && ['жиры', fmt(n.f) + ' г'], n.b != null && ['углеводы', fmt(n.c) + ' г'],
    n.v >= 1 && ['овощи и фрукты', fmt(n.v) + ' г'], r.time && ['время', fmt(r.time) + ' мин'],
  ].filter(Boolean);
  const steps = r.steps.split('\n').map(s => s.trim()).filter(Boolean);
  main.innerHTML = `<a class="back" href="${from}">‹ ${from === '#/' ? 'Сегодня' : 'Рецепты'}</a><article class="recipe">
    <header class="hero">${pic(r)}<div><p class="meta">${esc(r.cats.join(', '))}</p><h1>${esc(r.title)}</h1>
      ${facts.length ? `<dl class="facts">${facts.map(f => `<div><dd>${f[1]}</dd><dt>${f[0]}</dt></div>`).join('')}</dl><p class="hint">${n.portion != null ? 'В одной порции.' : ''}${n.per100 != null ? ` На 100 г продуктов ${fmt(n.per100)} ккал.` : ''}</p>` : ''}
      <div class="row actions"><button class="btn primary" id="eatit">Записать в дневник</button><a class="btn" href="#/edit/${link(r.id)}">Изменить</a><button class="btn danger" id="del">Удалить</button></div></div></header>
    <div class="cols"><section class="panel"><div class="head"><h2>Состав</h2>
      <div class="stepper"><button class="btn round" data-p="-1" aria-label="Меньше порций"${portions <= 1 ? ' disabled' : ''}>−</button><output>Порций: ${portions}</output><button class="btn round" data-p="1" aria-label="Больше порций">+</button></div></div>
      ${r.ings.length ? `<ul class="ings">${r.ings.map(i => `<li><span>${esc(i.n)}</span><span>${amount(i, k)}</span></li>`).join('')}</ul>` : '<p class="hint">Продукты не записаны.</p>'}
      ${n.missing.length ? `<p class="hint">В калориях не учтено: ${esc(n.missing.join(', '))}. Не хватает веса или калорийности.</p>` : ''}
      ${n.noMacro.length ? `<p class="hint">В белках, жирах и углеводах не учтено: ${esc(n.noMacro.join(', '))}.</p>` : ''}</section>
    <section class="how"><h2>Как готовить</h2>${steps.length ? `<div class="steps">${steps.map(s => `<label><input type="checkbox"><span>${esc(s)}</span></label>`).join('')}</div>` : '<p class="hint">Шаги не записаны.</p>'}
      ${r.note.trim() ? `<p class="note">${esc(r.note)}</p>` : ''}${r.src ? `<p class="hint"><a href="${esc(r.src)}" target="_blank" rel="noopener">Источник рецепта</a></p>` : ''}</section></div></article>`;
  hydrate();
  $$('[data-p]').forEach(b => b.onclick = () => {
    const ticks = $$('.steps input').map(x => x.checked), top = main.scrollTop;
    viewRecipe(r, portions + Number(b.dataset.p));
    $$('.steps input').forEach((x, i) => { x.checked = ticks[i]; });
    main.scrollTop = top; $(`[data-p="${b.dataset.p}"]`).focus({ preventScroll: true });
  });
  $('#eatit').onclick = () => {
    const own = r.cats.filter(c => MEALS.includes(c)), auto = mealNow(hourNow(), new Set(eatenOn(dayKey()).map(e => e.meal)));
    openEat(r, own.length && !own.includes(auto) ? own[0] : auto);
  };
  $('#del').onclick = () => {
    if (!save(book, { id: r.id, deleted: true })) return;
    location.hash = '#/recipes';
    toast(`«${r.title}» удалён`, 'Вернуть', () => { save(book, r); location.hash = '#/r/' + link(r.id); });
  };
}

/* ---------- форма ---------- */
function productMap() { // таблица продуктов плюс всё, что исправлено в своих рецептах
  const m = new Map(KNOWN);
  for (const r of recipes().sort((a, b) => a.updatedAt - b.updatedAt))
    for (const i of r.ings) { const key = i.n.toLowerCase(), o = m.get(key) || {}; if (i.k != null || i.w) m.set(key, { ...o, ...nums(i, ['k', 'w', 'b', 'f', 'c', 'v']), n: i.n }); }
  return m;
}

function viewForm(id) {
  const orig = id ? book.get(id) : null;
  if (id && !orig) { location.hash = '#/recipes'; return; }
  const key = 'cb.draft.' + (id || 'new'), draft = load(key, null);
  const r = { title: '', img: '', cats: cat ? [cat] : [], portions: 2, time: null, kcal: null, ings: [], steps: '', note: '', ...(draft || orig) };
  const products = productMap();
  let img = goodId(r.img), busyPic = false;
  $('#products').innerHTML = [...products.values()].map(p => `<option value="${esc(p.n)}">`).join('');
  const chip = (c, on) => `<button type="button" class="chip" data-fcat="${esc(c)}" aria-pressed="${on}">${esc(c)}</button>`;
  const cell = (f, label, v) => `<label class="cell ${f}"><span>${label}</span><input data-f="${f}" inputmode="decimal" value="${val(v)}" autocomplete="off"></label>`;
  const row = (i = {}) => `<div class="ing" data-unit="${i.p != null ? 'p' : 'g'}">
    <label class="cell n"><span>Продукт</span><input data-f="n" list="products" value="${esc(i.n)}" autocomplete="off"></label>${cell('q', 'Сколько', i.p ?? i.g)}
    <label class="cell u"><span>Мера</span><select data-f="u"><option value="g">г</option><option value="p"${i.p != null ? ' selected' : ''}>шт</option></select></label>
    ${cell('w', 'Вес 1 шт, г', i.w)}${cell('k', 'Ккал/100 г', i.k)}<button type="button" class="x" data-rm aria-label="Убрать продукт">×</button>
    <button type="button" class="text more" data-more aria-expanded="false"></button>
    <div class="macro" hidden>${cell('b', 'Белки/100 г', i.b)}${cell('f', 'Жиры/100 г', i.f)}${cell('c', 'Углев./100 г', i.c)}<label class="check"><input type="checkbox" data-f="v"${i.v ? ' checked' : ''}> Овощ или фрукт</label></div></div>`;

  main.innerHTML = `<a class="back" href="${orig ? '#/r/' + link(id) : from}">‹ Назад</a><form class="form" id="form" novalidate>
    <h1>${orig ? 'Изменить рецепт' : 'Новый рецепт'}</h1>
    ${draft ? '<p class="msg">Это несохранённый черновик, можно продолжить.</p>' : ''}
    <div class="lead-in"><div class="photo"><button type="button" id="pick" class="drop"></button><button type="button" class="text" id="unpick">Убрать фото</button><input type="file" id="picfile" accept="image/*" hidden></div>
      <div class="stack"><label class="field"><span>Название</span><input name="title" value="${esc(r.title)}" autocomplete="off"></label>
      <div class="field"><span class="label">Категории</span><div class="chips" id="fcats">${[...new Set([...allCats(), ...r.cats])].map(c => chip(c, r.cats.includes(c))).join('')}</div>
        <div class="addcat"><input id="newcat" placeholder="Своя категория" aria-label="Своя категория" autocomplete="off"><button type="button" class="btn" id="addcat">Добавить</button></div></div></div></div>
    <section class="panel"><h2>Продукты</h2><div id="rows">${(r.ings.length ? r.ings : [{}, {}, {}]).map(row).join('')}</div>
      <div class="head"><button type="button" class="btn" id="addrow">Ещё продукт</button><p id="sum" aria-live="polite"></p></div>
      <p class="hint">Для частых продуктов калории, белки, жиры, углеводы и вес штуки подставятся сами. Они примерные, их можно исправить.</p></section>
    <div class="trio"><label class="field"><span>Порций</span><input name="portions" inputmode="numeric" value="${val(r.portions)}"></label>
      <label class="field"><span>Минут</span><input name="time" inputmode="numeric" value="${val(r.time)}"></label>
      <label class="field"><span>Ккал на порцию</span><input name="kcal" inputmode="decimal" value="${val(r.kcal)}" placeholder="Посчитать"></label></div>
    <p class="hint">Ккал на порцию заполняй, только если знаешь точное число. Иначе книга посчитает по продуктам.</p>
    <label class="field"><span>Как готовить</span><textarea name="steps" placeholder="Каждый шаг с новой строки">${esc(r.steps)}</textarea></label>
    <label class="field"><span>Заметка</span><input name="note" value="${esc(r.note)}" autocomplete="off"></label>
    <p class="msg err" id="err" role="alert" hidden></p>
    <div class="row actions"><button class="btn primary">Сохранить рецепт</button><button type="button" class="btn" id="cancel">Отмена</button></div></form>`;

  const form = $('#form'), rows = $('#rows'), F = (d, f) => $(`[data-f=${f}]`, d);
  const read = () => cleanRecipe({
    id: id || 'new', src: r.src, title: form.elements.title.value, img, cats: $$('[data-fcat][aria-pressed=true]', form).map(b => b.dataset.fcat),
    portions: form.elements.portions.value, time: form.elements.time.value, kcal: form.elements.kcal.value,
    ings: [...rows.children].map(d => {
      const v = f => F(d, f).value, x = { n: v('n').trim(), k: v('k'), b: v('b'), f: v('f'), c: v('c'), v: F(d, 'v').checked ? 1 : 0 };
      return v('u') === 'p' ? { ...x, p: v('q'), w: v('w') } : { ...x, g: v('q') };
    }),
    steps: form.elements.steps.value, note: form.elements.note.value,
  });
  const label = d => { const v = f => F(d, f).value; $('[data-more]', d).textContent = v('b') || v('f') || v('c') ? `Б ${v('b') || 0}  Ж ${v('f') || 0}  У ${v('c') || 0}` : v('n') ? 'Указать белки, жиры, углеводы' : ''; };
  const count = () => { const n = nutrition(read()); $('#sum').innerHTML = n.total == null ? '' : `На порцию <b>${fmt(n.portion)} ккал</b><br><small>${macroLine(n)}</small>`; };
  const changed = () => { count(); try { put(key, { ...read(), title: form.elements.title.value }); } catch { /* черновик не критичен */ } };
  const drawPic = async () => {
    const u = img && await picUrl(img);
    $('#pick').innerHTML = u ? `<img src="${u}" alt="Фото блюда. Нажми, чтобы заменить">` : `${ICONS.plus}<span>Добавить фото</span><small>Можно перетащить или вставить</small>`;
    $('#unpick').hidden = !img;
  };
  const usePic = async file => {
    if (!file || busyPic) return;
    busyPic = true;
    try { img = await addPicture(file); if (form.isConnected) { await drawPic(); changed(); } } catch { toast('Не получилось открыть картинку. Подойдёт JPG, PNG или WebP.'); }
    busyPic = false;
  };
  [...rows.children].forEach(label); count(); drawPic();
  $('#pick').onclick = () => $('#picfile').click();
  $('#picfile').onchange = e => { usePic(e.target.files[0]); e.target.value = ''; };
  $('#unpick').onclick = () => { img = ''; drawPic(); changed(); };
  form.ondragover = e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); };
  form.ondrop = e => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); usePic(f); } };
  form.onpaste = e => { const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); usePic(f); } };

  // Подставляет известный состав, пока поле не заполнили вручную
  const auto = (d, f, v) => { const el = F(d, f); if (el.value && !el.dataset.auto) return; el.value = v == null ? '' : String(v).replace('.', ','); if (v == null) delete el.dataset.auto; else el.dataset.auto = '1'; };
  const fill = d => { const p = products.get(F(d, 'n').value.trim().toLowerCase()); for (const f of ['k', 'w', 'b', 'f', 'c']) auto(d, f, p?.[f]); if (!F(d, 'v').dataset.own) F(d, 'v').checked = !!p?.v; };
  form.oninput = e => {
    if (e.target.id === 'newcat') return;
    const f = e.target.dataset.f, d = e.target.closest('.ing');
    if (f === 'n') fill(d);
    if (f === 'u') { d.dataset.unit = e.target.value; if (e.target.value === 'p') fill(d); }
    if (f === 'v') e.target.dataset.own = '1';
    if ('kwbfc'.includes(f || '-')) delete e.target.dataset.auto;
    if (d) label(d);
    changed();
  };
  const addRow = () => { rows.insertAdjacentHTML('beforeend', row()); F(rows.lastElementChild, 'n').focus(); };
  const addCat = () => {
    const c = $('#newcat').value.trim(); if (!c) return;
    const have = $$('[data-fcat]', form).find(b => b.dataset.fcat.toLowerCase() === c.toLowerCase());
    if (have) have.setAttribute('aria-pressed', 'true'); else $('#fcats').insertAdjacentHTML('beforeend', chip(c, true));
    $('#newcat').value = ''; changed();
  };
  form.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fcat != null) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); changed(); }
    else if ('more' in b.dataset) { const m = b.nextElementSibling; m.hidden = !m.hidden; b.setAttribute('aria-expanded', !m.hidden); }
    else if ('rm' in b.dataset) { b.closest('.ing').remove(); if (!rows.children.length) addRow(); changed(); }
    else if (b.id === 'addrow') addRow();
    else if (b.id === 'addcat') addCat();
    else if (b.id === 'cancel') { localStorage.removeItem(key); location.hash = orig ? '#/r/' + link(id) : from; }
  };
  form.onkeydown = e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault(); // Enter не должен случайно сохранять недописанный рецепт
    if (e.target.id === 'newcat') addCat();
    else if (e.target.dataset.f) {
      const all = $$('input', rows).filter(x => x.offsetParent && getComputedStyle(x).visibility !== 'hidden'), next = all[all.indexOf(e.target) + 1];
      if (next) next.focus(); else addRow();
    }
  };
  form.onsubmit = e => {
    e.preventDefault();
    if (busyPic) return toast('Фото ещё обрабатывается.');
    if ($('#newcat').value.trim()) addCat();
    if (!form.elements.title.value.trim()) { $('#err').textContent = 'Напиши название, чтобы рецепт можно было найти.'; $('#err').hidden = false; form.elements.title.focus(); return; }
    const rid = id || newId();
    if (!save(book, { ...read(), id: rid })) return;
    localStorage.removeItem(key);
    location.hash = '#/r/' + link(rid);
    toast('Рецепт сохранён');
  };
}

/* ---------- настройки ---------- */
function viewSettings() {
  const theme = load('cb.theme', '');
  main.innerHTML = `<header class="bar"><h1>Настройки</h1></header><div class="settings">
    <section class="panel"><h2>Хранение в GitHub</h2>
      <p>${cfg ? `Подключено: <b>${esc(cfg.repo)}</b>. Там лежат рецепты, фото и дневник, а прошлые версии остаются в истории.` : 'Сейчас всё хранится только на этом устройстве. Подключи GitHub, чтобы рецепты, фото и дневник были в облаке и на других устройствах.'}</p>
      ${cfg ? '' : `<ol class="setup">
        <li><a href="https://github.com/new" target="_blank" rel="noopener">Создай репозиторий</a>, например my-recipes, и выбери Private.</li>
        <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Создай токен</a>: в Repository access выбери Only select repositories и этот репозиторий, в Permissions добавь Contents с доступом Read and write.</li>
        <li>Впиши репозиторий и токен сюда. Токен хранится только на этом устройстве и отправляется только в GitHub.</li></ol>
      <form class="stack" id="gh"><label class="field"><span>Репозиторий</span><input name="repo" placeholder="логин/my-recipes" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
        <label class="field"><span>Токен</span><input name="token" type="password" autocomplete="off"></label>
        <div><button class="btn primary">Подключить GitHub</button></div></form>`}
      <p class="msg" id="ghmsg" role="status" hidden></p>
      ${cfg ? '<div class="row"><button class="btn primary" id="now">Синхронизировать</button><button class="btn" id="off">Отключить</button></div>' : ''}</section>
    <section class="panel"><h2>Оформление</h2><div class="seg" role="group" aria-label="Оформление">${[['', 'Как в системе'], ['light', 'Светлое'], ['dark', 'Тёмное']].map(([v, t]) => `<button data-look="${v}" aria-pressed="${v === theme}">${t}</button>`).join('')}</div></section>
    <section class="panel"><h2>Копия в файле</h2><p class="hint">В копию входят рецепты, фото и дневник. При загрузке они добавятся к тому, что уже есть.</p>
      <div class="row"><button class="btn" id="exp">Скачать копию</button><button class="btn" id="imp">Загрузить копию</button><input type="file" id="file" accept=".json,application/json" hidden></div></section></div>`;
  const say = (t, err) => { const m = $('#ghmsg'); if (m) { m.textContent = t; m.className = 'msg' + (err ? ' err' : ''); m.hidden = !t; } };
  if (syncErr) say(syncErr, true);
  $$('[data-look]').forEach(b => b.onclick = () => { put('cb.theme', b.dataset.look); applyTheme(); $$('[data-look]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  if ($('#gh')) $('#gh').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements, btn = $('button', e.target);
    const repo = f.repo.value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''), token = f.token.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return say('Репозиторий нужен в виде логин/название.', true);
    if (!token) return say('Вставь токен.', true);
    btn.disabled = true; say('Проверяю…');
    cfg = { repo, token }; localStorage.removeItem('cb.remotePics');
    await sync();
    if (syncErr) { const m = syncErr; cfg = null; syncErr = ''; clearTimeout(timer); drawSync(); btn.disabled = false; return say(m, true); }
    put('cb.github', cfg);
    if (page() === 'settings') { viewSettings(); say('Готово, всё в GitHub.'); }
    drawNav();
  };
  if ($('#now')) $('#now').onclick = async () => { say('Синхронизирую…'); await sync(); say(syncErr || 'Всё сохранено в GitHub.', !!syncErr); };
  if ($('#off')) $('#off').onclick = () => { cfg = null; syncErr = ''; localStorage.removeItem('cb.github'); viewSettings(); drawNav(); say('GitHub отключён. Записи остались и здесь, и в репозитории.'); };
  $('#exp').onclick = async () => {
    const images = {};
    for (const p of new Set(recipes().map(r => r.img).filter(Boolean))) { const b = await pics.get(p); if (b) images[p] = toB64(new Uint8Array(await b.arrayBuffer())); }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 2, recipes: book.all, diary: diary.all, images })], { type: 'application/json' }));
    a.download = 'recipes-' + dayKey() + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('#imp').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    try {
      const text = await e.target.files[0].text(), d = JSON.parse(text), list = book.unpack(text);
      for (const [p, s] of Object.entries(d.images || {})) if (goodId(p)) await pics.put(p, new Blob([fromB64(s)], { type: 'image/jpeg' }));
      if (!book.set(merge(book.all, list)) || !diary.set(merge(diary.all, d.diary ? diary.unpack(text) : []))) toast('Память заполнена, загрузилось не всё.');
      else toast(`Загружено рецептов: ${list.filter(r => !r.deleted).length}`);
      drawNav(); syncSoon();
    } catch { toast('Этот файл не похож на копию рецептов.'); }
    e.target.value = '';
  };
}

/* ---------- запуск ---------- */
function applyTheme() {
  document.documentElement.dataset.theme = load('cb.theme', '');
  const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3); // заголовок окна в цвет фона
  host('color #' + rgb.map(x => Number(x).toString(16).padStart(2, '0')).join(''));
}
function route(quiet) {
  const [, p = '', raw] = location.hash.split('/'), id = raw && decodeURIComponent(raw);
  if (p === '' || p === 'recipes') from = p ? '#/recipes' : '#/';
  if ($('#eat').open) $('#eat').close();
  if (p === 'new') viewForm();
  else if (p === 'edit') viewForm(id);
  else if (p === 'settings') viewSettings();
  else if (p === 'r' && book.get(id)) viewRecipe(book.get(id));
  else if (p === '') viewToday();
  else viewRecipes();
  drawNav();
  if (quiet !== true) { window.scrollTo(0, 0); main.scrollTop = 0; main.focus({ preventScroll: true }); }
}
window.addEventListener('hashchange', () => { if (page()) { day = ''; picked = ''; } route(); });
window.addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); if (page() === '') dataChanged(); } }); // время могло сдвинуться к следующему приёму пищи
window.addEventListener('storage', e => { // книга открыта в двух вкладках
  if (e.key === 'cb.recipes') { book.reload(); dataChanged(); }
  if (e.key === 'cb.diary') { diary.reload(); dataChanged(); }
  if (e.key === 'cb.github') { cfg = load('cb.github', null); drawSync(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && page() === 'r' && !$('#eat').open) location.hash = from;
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || $('#eat').open) return;
  if (e.code === 'KeyF') { e.preventDefault(); if (page() !== 'recipes') location.hash = '#/recipes'; setTimeout(() => $('#search')?.focus(), 60); }
  if (e.code === 'KeyN') { e.preventDefault(); location.hash = '#/new'; }
  if (e.code === 'KeyS' && $('#form')) { e.preventDefault(); $('#form').requestSubmit(); }
  if (e.code === 'KeyP' && page() === 'r') { e.preventDefault(); window.print(); }
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
if (!window.chrome?.webview && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
applyTheme(); route(true); sync();
