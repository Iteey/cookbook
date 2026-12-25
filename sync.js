'use strict';
/* Синхронизация с GitHub: recipes.json, diary.json и папка images в закрытом репозитории */

const OFFLINE = 'Нет связи с GitHub. Всё сохранено на устройстве и отправится позже.';
let cfg = load('cb.github', null);
let lastSync = load('cb.lastSync', 0);
let syncErr = '', syncing = null, again = false, pending = false, timer;

// Программа для Windows не закрывается, пока правка не уйдёт в GitHub
const host = m => window.chrome?.webview?.postMessage(m);
const syncSoon = () => { if (cfg) { pending = true; host('busy'); clearTimeout(timer); timer = setTimeout(sync, 1200); } };

async function gh(path, opt = {}) {
  let res;
  try {
    res = await fetch('https://api.github.com/repos/' + cfg.repo + path, {
      ...opt, cache: 'no-store', signal: AbortSignal.timeout(30000),
      headers: { Accept: opt.accept || 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch { throw new Error(OFFLINE); }
  if (res.status === 401) throw new Error('GitHub не принял токен. Проверь его или создай новый.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub отказал в доступе. Проверь, что у токена есть Contents: Read and write.');
  return res;
}
const failed = s => new Error(s === 404 ? 'Токен не может записывать. Нужен доступ Contents: Read and write.' : `GitHub ответил ошибкой ${s}. Попробуй позже.`);

async function syncFile(store) {
  for (let i = 0; i < 4; i++) {
    let sha, remote = [];
    const res = await gh('/contents/' + store.file);
    if (res.status === 404) {
      if (!(await gh('')).ok) throw new Error('Репозиторий не найден, или токен не даёт к нему доступа.');
    } else if (!res.ok) throw failed(res.status);
    else {
      const f = await res.json(); sha = f.sha;
      let text;
      if (f.encoding === 'base64') text = new TextDecoder().decode(fromB64(f.content));
      else { // файлы больше 1 МБ GitHub отдаёт только целиком
        const raw = await gh('/git/blobs/' + sha, { accept: 'application/vnd.github.raw+json' });
        if (!raw.ok) throw failed(raw.status);
        text = await raw.text();
      }
      try { remote = store.unpack(text); } catch { throw new Error(`Файл ${store.file} в репозитории повреждён. На устройстве всё цело.`); }
    }
    const before = store.pack(store.all), next = merge(store.all, remote), body = store.pack(next);
    if (body !== before) {
      if (!store.set(next)) throw new Error('На устройстве не хватает места.');
      dataChanged();
    }
    if (sha ? body === store.pack(remote) : !next.length) return;
    const w = await gh('/contents/' + store.file, { method: 'PUT', body: JSON.stringify({ message: 'Обновить ' + store.file, content: toB64(new TextEncoder().encode(body)), sha }) });
    if (w.ok) return;
    if (w.status !== 409 && w.status !== 422) throw failed(w.status);
    // файл успело изменить другое устройство: читаем заново и объединяем
  }
  throw new Error('Не получилось сохранить: файл меняют с другого устройства. Попробуй ещё раз.');
}

// Картинка с одним id никогда не меняется, поэтому достаточно знать, где её нет
async function syncPictures() {
  const need = [...new Set(recipes().map(r => r.img).filter(Boolean))];
  const here = new Set(await pics.ids());
  let there = new Set(load('cb.remotePics', []));
  if (need.every(id => here.has(id) && there.has(id))) return;
  const list = await gh('/contents/images');
  if (!list.ok && list.status !== 404) throw failed(list.status);
  there = new Set(list.ok ? (await list.json()).map(f => f.name.replace(/\.jpg$/, '')) : []);
  for (const id of need) {
    const path = `/contents/images/${id}.jpg`;
    if (here.has(id) && !there.has(id)) {
      const body = JSON.stringify({ message: 'Добавить картинку', content: toB64(new Uint8Array(await (await pics.get(id)).arrayBuffer())) });
      let w = await gh(path, { method: 'PUT', body });
      if (w.status === 409) w = await gh(path, { method: 'PUT', body });
      if (!w.ok && w.status !== 422) throw failed(w.status); // 422: уже загружена
      there.add(id);
    } else if (!here.has(id) && there.has(id)) {
      const g = await gh(path, { accept: 'application/vnd.github.raw+json' });
      if (!g.ok) throw failed(g.status);
      await pics.put(id, new Blob([await g.arrayBuffer()], { type: 'image/jpeg' }));
      dataChanged();
    }
  }
  put('cb.remotePics', [...there]);
}

function sync() {
  if (!cfg) return Promise.resolve();
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    drawSync('Синхронизация…');
    try {
      do { again = pending = false; await syncFile(book); await syncFile(diary); await syncPictures(); } while (again && cfg);
      syncErr = ''; lastSync = Date.now(); put('cb.lastSync', lastSync);
    } catch (e) {
      const net = e.message === OFFLINE || ['TimeoutError', 'AbortError', 'TypeError'].includes(e.name);
      syncErr = !cfg ? '' : net ? OFFLINE : e.message;
      if (net && cfg) { clearTimeout(timer); timer = setTimeout(sync, 30000); } // связь пропала: пробуем снова сами
    }
    syncing = null; drawSync(); if (!pending) host('idle');
  })();
  return syncing;
}
