// ParserSS на телефоне: то же, что страница ParserSS в VS Code, — находки с выгодой, разделы с расписанием,
// история парсинга, магазины для сравнения. Данные и настройки — в закрытом репозитории ParserSS на GitHub,
// парсинг по кнопке — на серверах GitHub (workflow parse.yml). Весь текст из данных выводится только как текст.
import * as api from './api.js';
import * as M from './model.js';

const APP_VERSION = '1.6.0';
const SNAP = 'parserss.data';
const PAT_URL = 'https://github.com/settings/personal-access-tokens/new?name=' + encodeURIComponent('ParserSS телефон')
  + '&description=' + encodeURIComponent('Приложение ParserSS на телефоне: читать находки, менять разделы, запускать парсинг.')
  + '&target_name=777rigaoffice777-hash&expires_in=364&contents=write&actions=write'; // больше 365 дней GitHub молча меняет на 30

// --- Мелочи ----------------------------------------------------------------------------------------------------
const $ = (s, r = document) => r.querySelector(s);
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (['value', 'checked', 'disabled', 'hidden', 'selected'].includes(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const ICONS = {
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  tag: '<path d="M3 12.2V4a1 1 0 0 1 1-1h8.2a1 1 0 0 1 .7.3l8 8a1 1 0 0 1 0 1.4l-8.2 8.2a1 1 0 0 1-1.4 0l-8-8a1 1 0 0 1-.3-.7z"/><circle cx="7.5" cy="7.5" r="1.6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  chart: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  out: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  sort: '<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>',
  filter: '<path d="M4 5h16l-6 7v6l-4 2v-8z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'ico');
  s.innerHTML = ICONS[name]; // только свои постоянные рисунки, без данных
  return s;
}
// Ряд фишек, который листается вбок, — со стрелками ‹ › по краям (владелец, 16.12.2026: «не могу пролистать модели дальше,
// вижу только кусочек, нужны кнопки»: мышью вбок не прокрутить). Всё помещается — стрелок нет; дошли до края — стрелка гаснет.
function scroller(box, cls) {
  const go = (dir) => box.scrollBy({ left: dir * Math.max(120, box.clientWidth * .8),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const prev = el('button', { type: 'button', class: 'scr-btn', 'aria-label': 'Листать назад', title: 'Назад', onclick: () => go(-1) }, icon('left'));
  const next = el('button', { type: 'button', class: 'scr-btn', 'aria-label': 'Листать дальше', title: 'Дальше', onclick: () => go(1) }, icon('right'));
  const wrap = el('div', { class: 'scroller' + (cls ? ' ' + cls : '') }, prev, box, next);
  const update = () => {
    const max = box.scrollWidth - box.clientWidth;
    prev.hidden = next.hidden = !box.overflows(); // меряем по всей ширине: сами стрелки занимают место
    prev.disabled = box.scrollLeft <= 4;
    next.disabled = box.scrollLeft >= max - 4;
  };
  box.addEventListener('scroll', update, { passive: true });
  box.overflows = () => box.scrollWidth > wrap.clientWidth + 4;
  box.updateArrows = update;
  // Выбранная фишка — в видимой части ряда.
  box.showChosen = () => {
    const on = box.querySelector('.chip.on'), at = on ? on.offsetLeft - box.offsetLeft : 0;
    if (on && (at < box.scrollLeft || at + on.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = Math.max(0, at - 60);
  };
  let first = true;
  new ResizeObserver(() => { update(); if (first && box.clientWidth) { first = false; box.showChosen(); } }).observe(wrap);
  return wrap;
}
const safeHttps = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
const ssUrl = (u) => { const h = safeHttps(u); return h && /^https:\/\/(www\.)?ss\.com\//.test(h) ? h : null; };
const thumbUrl = (u) => { const h = safeHttps(u); return h && /^https:\/\/([a-z0-9-]+\.)*ss\.com\//.test(h) ? h : null; };
const shopName = (a) => a.newShop || (safeHttps(a.newUrl) ? new URL(a.newUrl).hostname.replace(/^www\./, '') : 'магазин');
// Значок площадки — логотип сайта по адресу (владелец, 11.12.2026: «около сервисов я хотел бы лого этой компании… так легче
// мне будет ориентироваться»). Берётся из сервиса значков Google, поэтому у новой площадки он появится сам; не загрузился — без значка.
const logoHost = (s) => String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
const shopLogo = (s) => { const h = logoHost(s); return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)
  ? el('img', { class: 'shop-logo', src: 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(h), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }) : null; };

let toastTimer = null;
function toast(text, kind) {
  const t = $('#toast');
  t.textContent = text;
  t.className = 'toast show' + (kind ? ' ' + kind : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, kind === 'bad' ? 6000 : 3500);
}

// --- Состояние --------------------------------------------------------------------------------------------------
const S = {
  data: null,      // { sha, listings, appraisals, runs, settings, schema, version, checkedAt }
  tab: 'finds',
  f: { sec: '', fresh: false, q: '', sortKey: 'save', sortDir: -1, city: '', cols: {}, model: '' },
  shown: 40,
  open: new Set(), // раскрытые карточки
  openWhy: new Set(), // раскрытые «Почему сравнили с …»
  draft: null,     // правки разделов и магазинов до «Сохранить»: { sections, compare }
  cloud: { runs: [], requestedAt: 0, wasActive: false, job: null, want: null, finishedAt: 0, shown: 0, shownFor: null },
  error: '',
  tree: null,      // дерево разделов ss.com (data/sscat.json), грузится при «Добавить раздел»
};
const TABS = ['finds', 'sections', 'stats', 'history', 'more'];

function loadSnapshot() {
  try { const d = JSON.parse(localStorage.getItem(SNAP) || 'null'); if (d && d.sha) S.data = d; } catch { /* нет снимка */ }
}
function saveSnapshot() {
  try { localStorage.setItem(SNAP, JSON.stringify(S.data)); } catch { /* память телефона полна — без снимка */ }
}

const WHERE = () => (api.isLocal() ? 'на этом компьютере' : 'на GitHub');

// --- Загрузка данных ----------------------------------------------------------------------------------------------
let refreshing = null;
function refresh(force) {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    $('#sync').classList.add('spin');
    try {
      const sha = await api.headSha();
      if (!force && S.data && S.data.sha === sha) { S.data.checkedAt = Date.now(); S.error = ''; paintHeader(); catchUp(); return; }
      const files = ['data/listings.json', 'data/appraisals.json', 'data/runs.json', 'config/settings.json', 'config/settings.schema.json', 'parser/version.json', 'data/appraise-status.json', 'data/ss-ads.json'];
      const [listings, appraisals, runs, settings, schema, version, appraiseStatus, ssads] = await Promise.all(files.map((p) => api.json(p, sha)));
      S.data = { sha, listings: listings || {}, appraisals: appraisals || {}, runs: Array.isArray(runs) ? runs : [],
        settings: settings || {}, schema: schema || { properties: {} }, version, appraiseStatus, ssads, checkedAt: Date.now() };
      S.error = '';
      saveSnapshot();
      if (!api.isLocal() && newerOnPc()) return;
      render();
      catchUp(); // данные и запуски на GitHub свежие — пропущенное расписание запускаем сразу, не через минуту
    } catch (e) {
      fail(e);
    } finally {
      $('#sync').classList.remove('spin');
      refreshing = null;
    }
  })();
  return refreshing;
}
// Версия одна на парсер, компьютер и телефон (tools/version.cjs в ParserSS). У парсера новее — значит, вышло и новое
// приложение: перезагружаемся за ним один раз за сеанс (если GitHub Pages ещё не успел его выложить — в «Ещё» будет видно).
function newerOnPc() {
  const v = S.data && S.data.version && S.data.version.version;
  if (!v || M.cmpVer(v, APP_VERSION) <= 0 || sessionStorage.getItem('parserss.reloadFor') === v) return false;
  sessionStorage.setItem('parserss.reloadFor', v);
  const reg = navigator.serviceWorker ? navigator.serviceWorker.getRegistration() : Promise.resolve(null);
  reg.then((r) => r && r.update()).catch(() => {}).finally(() => location.reload());
  return true;
}
function fail(e) {
  if (e && e.kind === 'auth') { api.clearAuth(); renderLogin(e.message); return; }
  S.error = (e && e.message) || 'Что-то пошло не так.';
  paintHeader();
  toast(S.error, 'bad');
}

// Запуски парсера на GitHub: часто, пока идёт, иначе раз в минуту.
const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending'];
function cloudActive() {
  if (api.isLocal()) {
    const p = S.local && S.local.parse;
    if (p && p.running) return { status: 'in_progress', local: true, startedAt: p.startedAt };
    return Date.now() - S.cloud.requestedAt < 4000 ? { status: 'starting', local: true } : null;
  }
  const r = S.cloud.runs[0];
  if (r && ACTIVE.includes(r.status)) return r;
  if (Date.now() - S.cloud.requestedAt < 90e3 && !(r && Date.parse(r.createdAt) >= S.cloud.requestedAt - 5e3)) return { status: 'starting' };
  return null;
}
let pollTimer = null;
async function pollRuns() {
  clearTimeout(pollTimer);
  if (!api.auth()) return;
  if (api.isLocal()) return pollLocal();
  try { if (document.visibilityState === 'visible') {
    try { S.cloud.runs = await api.runs(); S.cloud.loadedAt = Date.now(); } catch { /* в следующий раз */ }
    const act = cloudActive(), active = !!act;
    S.cloud.job = act && act.id ? await api.runJob(act.id).catch(() => null) : null; // шаги — для полоски
    if (S.cloud.wasActive && !active) { S.cloud.finishedAt = Date.now(); setTimeout(() => refresh(true), 2500); setTimeout(() => { if (S.tab === 'sections') paintCloud(); }, 4200); } // парсинг закончился — забрать данные
    S.cloud.wasActive = active;
    paintHeader();
    if (S.tab === 'sections') paintCloud();
    catchUp();
  } } catch (e) { console.error('ParserSS: опрос GitHub', e); } // следующий опрос — в любом случае
  pollTimer = setTimeout(pollRuns, cloudActive() ? 4000 : 60000);
}

// На компьютере: раз в 2 с (пока парсит — раз в 0,7 с) состояние сервера в VS Code — ход парсинга, синхронизация с
// GitHub, отпечатки данных и кода. Данные сменились — перечитать; код приложения сменился — перезагрузить страницу
// (если нет несохранённых правок), как прежняя страница.
async function pollLocal() {
  try {
    const st = await api.localState();
    const prev = S.local;
    S.local = { ...st, at: Date.now() };
    const active = !!cloudActive();
    if (prev && prev.appV && st.appV !== prev.appV) { if (!dirty()) { location.reload(); return; } toast('Приложение обновилось — сохраните правки, и страница обновится.'); }
    if (S.cloud.wasActive && !active) { S.cloud.finishedAt = Date.now(); setTimeout(() => { if (S.tab === 'sections') paintCloud(); }, 4200); }
    if (prev && st.dataV !== prev.dataV) refresh(true);
    S.cloud.wasActive = active;
    paintHeader();
    if (S.tab === 'sections') paintCloud();
  } catch (e) { /* сервер перезапускается — проверим на следующем шаге */ }
  pollTimer = setTimeout(pollRuns, cloudActive() ? 700 : 2000);
}

// Пропущенный парсинг по расписанию. Таймер GitHub ненадёжен (10.12.2026 за 20 часов сработал один раз, и парсинг
// в 12:00 пропал), поэтому приложение, увидев раздел, которому пора уже больше 15 минут, само запускает на GitHub
// парсинг «по расписанию» — GitHub спарсит те разделы, которым пора. Не чаще раза в 30 минут, только по свежим данным.
const CATCHUP = 'parserss.catchup';
function catchUp() {
  if (api.isLocal()) return; // на компьютере по расписанию парсит сам компьютер
  if (!S.data || !S.data.runs || Date.now() - (S.data.checkedAt || 0) > 120e3 || Date.now() - (S.cloud.loadedAt || 0) > 120e3 || cloudActive()) return;
  const ago = new Date(Date.now() - 15 * 60e3);
  const late = savedSections().filter((s) => M.due(s, M.lastRunAtFor(S.data.runs, s.url), ago));
  if (!late.length || Date.now() - Number(localStorage.getItem(CATCHUP) || 0) < 30 * 60e3) return;
  localStorage.setItem(CATCHUP, String(Date.now()));
  S.cloud.want = { at: Date.now(), urls: late.map((s) => s.url) };
  api.dispatch([], 'schedule').then(() => {
    S.cloud.requestedAt = Date.now();
    S.cloud.wasActive = true;
    toast('По расписанию пора было парсить: ' + late.map((s) => String(s.title || '').split(' › ').pop()).join(', ') + '. Запускаю на GitHub.');
    paintHeader();
    if (S.tab === 'sections') paintCloud();
    clearTimeout(pollTimer);
    pollTimer = setTimeout(pollRuns, 5000);
  }).catch(() => { /* попробуем при следующей проверке */ });
}

async function parseOnGithub(urls) {
  if (S.draft && dirty()) { toast('Сначала нажмите «Сохранить»: парсер берёт сохранённые разделы.', 'bad'); return; }
  try {
    S.cloud.want = { at: Date.now(), urls: urls || [] };
    await api.dispatch(urls);
    S.cloud.requestedAt = Date.now();
    S.cloud.wasActive = true;
    toast(api.isLocal() ? 'Парсинг запущен на этом компьютере.' : 'Парсинг запущен на GitHub. Обычно это занимает 1–2 минуты.');
    paintHeader();
    if (S.tab === 'sections') paintCloud();
    clearTimeout(pollTimer);
    pollTimer = setTimeout(pollRuns, api.isLocal() ? 300 : 5000);
  } catch (e) { fail(e); }
}

// --- Шапка и навигация ------------------------------------------------------------------------------------------
function lastRun() { const r = (S.data && S.data.runs) || []; return r.length ? r[r.length - 1] : null; }
function paintHeader() {
  const st = $('#status');
  if (!st) return;
  const act = cloudActive();
  st.className = 'status' + (act ? ' busy' : S.error ? ' bad' : '');
  const pr = act ? cloudProg(act) : null;
  st.textContent = pr ? 'Парсит ' + WHERE() + ' · ' + Math.floor(pr.shown * 100) + '%'
    : S.error ? (api.isLocal() ? S.error : 'Нет связи с GitHub')
    : api.isLocal() ? syncText()
    : S.data && S.data.checkedAt ? 'Обновлено в ' + M.hm(S.data.checkedAt) : '';
  if (!pr && !S.error && api.isLocal() && S.local && S.local.sync && S.local.sync.kind === 'warn') st.className = 'status bad';
}
// На компьютере вместо «Обновлено в …» — синхронизация с GitHub, как на прежней странице (parser/gitsync.js раз в минуту).
function syncText() {
  const st = S.local && S.local.sync;
  if (!st || !st.checkedAt) return '';
  const recent = (iso) => iso && Date.now() - new Date(iso) < 30 * 60e3;
  if (st.kind === 'warn') return '⚠ ' + st.text;
  if (recent(st.lastPull)) return '⬇ обновлено с GitHub в ' + M.hm(st.lastPull);
  return '✓ последнее с GitHub · проверено ' + M.hm(st.checkedAt);
}
function go(tab) {
  if (!TABS.includes(tab)) tab = 'finds';
  if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
  S.tab = tab;
  render();
  window.scrollTo(0, 0);
}

function render() {
  if (!$('#screen')) return;
  for (const b of document.querySelectorAll('.nav button')) b.setAttribute('aria-current', b.dataset.tab === S.tab ? 'page' : 'false');
  paintHeader();
  paintInstall();
  const scr = $('#screen');
  if (!S.data) {
    scr.replaceChildren(el('div', { class: 'empty-state' }, el('div', { class: 'loader' }), el('p', { text: 'Загружаю данные с GitHub…' })));
    return;
  }
  const y = window.scrollY;
  const same = scr.dataset.tab === S.tab;
  scr.dataset.tab = S.tab;
  scr.replaceChildren(({ finds: screenFinds, sections: screenSections, stats: screenStats, history: screenHistory, more: screenMore })[S.tab]());
  if (same) window.scrollTo(0, y);
  paintSavebar();
}

// --- Находки ------------------------------------------------------------------------------------------------------
function savedSections() { return (((S.data && S.data.settings && S.data.settings.search) || {}).sections || []).filter((s) => s && s.url); }
function screenFinds() {
  const d = S.data;
  const rows = M.buildRows(d.listings, d.appraisals, d.runs);
  const secs = [...new Map([...savedSections().map((s) => [s.url, s.title]), ...rows.map((x) => [x.section, x.sectionTitle || x.section])]).entries()]
    .filter(([u]) => rows.some((x) => x.section === u));
  if (S.f.sec && !secs.some(([u]) => u === S.f.sec)) S.f.sec = '';
  const wrap = el('section', { class: 'screen finds' });
  const head = el('header', { class: 'screen-head' }, el('h1', {}, 'Находки', el('span', { class: 'h-count', id: 'f-count' })), el('p', { class: 'lede', id: 'f-lede' }), el('p', { class: 'parsed', id: 'f-parsed' }), el('div', { class: 'appraise', id: 'appraise', hidden: true }));
  wrap.append(head);
  if (secs.length > 1) {
    wrap.append(scroller(el('div', { class: 'chips', role: 'tablist' },
      [['', 'Все разделы'], ...secs.map(([u, t]) => [u, M.short(t)])].map(([u, t]) => el('button', { class: 'chip' + (S.f.sec === u ? ' on' : ''), type: 'button',
        onclick: () => { S.f.sec = u; S.f.cols = {}; S.f.model = ''; S.shown = 40; render(); } }, t)))));
  }
  const q = el('input', { type: 'search', placeholder: 'Модель, память, город…', 'aria-label': 'Поиск', value: S.f.q,
    oninput: (e) => { S.f.q = e.target.value; S.shown = 40; paintFinds(); } });
  wrap.append(el('label', { class: 'search' }, icon('search'), q));
  wrap.append(el('div', { class: 'models-box', hidden: true },
    el('div', { class: 'models-head' }, el('span', { class: 'models-label' }),
      el('button', { type: 'button', class: 'models-all', 'aria-controls': 'f-models', onclick: () => { S.modelsOpen = !S.modelsOpen; paintFinds(); } })),
    scroller(el('div', { class: 'chips models', id: 'f-models', 'aria-label': 'Модели в объявлениях' }), 'for-models')));
  wrap.append(el('div', { class: 'toolbar' },
    el('button', { type: 'button', class: 'pill', id: 'f-sort', onclick: sortSheet }, icon('sort'), el('span')),
    el('button', { type: 'button', class: 'pill', id: 'f-filt', onclick: filterSheet }, icon('filter'), el('span')),
    el('button', { type: 'button', class: 'pill toggle', id: 'f-fresh', 'aria-pressed': String(S.f.fresh),
      onclick: () => { S.f.fresh = !S.f.fresh; S.shown = 40; paintFinds(); } }, 'Свежие')));
  wrap.append(el('div', { id: 'f-list', class: 'cards' }));
  wrap.append(el('button', { type: 'button', class: 'more-btn', id: 'f-more', hidden: true, onclick: () => { S.shown += 40; paintFinds(); } }, 'Показать ещё'));
  queueMicrotask(paintFinds);
  return wrap;
}
const SORT_NAMES = { save: 'Выгода, €', used: 'Цена б/у, €', new: 'Цена нового, €', city: 'Город' };
function sortName(key) { return SORT_NAMES[key] || (key.startsWith('p:') ? key.slice(2) : key); }
function paintFinds() {
  const d = S.data;
  const rows = M.buildRows(d.listings, d.appraisals, d.runs);
  const { list, cols, key, dir } = M.selectRows(rows, S.f);
  const inSec = rows.filter((x) => !S.f.sec || x.section === S.f.sec);
  const live = inSec.filter((x) => !x.gone), goneN = inSec.length - live.length;
  const rated = live.filter((x) => x.a).length, cheaper = live.filter((x) => x.save != null && x.save > 0).length;
  $('#f-count').textContent = String(live.length);
  $('#f-lede').textContent = live.length
    ? cheaper + '/' + live.length + ' дешевле нового.' + // владелец, 11.12.2026: «38/42 дешевле нового. В таком порядке»
       (rated < live.length ? ' Ждут оценки: ' + (live.length - rated) + '.' : '')
      + (goneN ? ' Снято с ss.com: ' + goneN + ' (серые, видны ' + M.GONE_DAYS + ' дней).' : '')
    : 'Пока пусто.';
  const last = M.lastRuns(d.runs);
  const urls = S.f.sec ? [S.f.sec] : [...new Set(inSec.map((x) => x.section))];
  $('#f-parsed').textContent = urls.map((u) => {
    const r = last[u], name = M.short((savedSections().find((s) => s.url === u) || {}).title || (inSec.find((x) => x.section === u) || {}).sectionTitle || u);
    return (urls.length > 1 ? name + ': ' : '') + (r ? 'спарсено ' + M.when(r.at) + ', ' + (M.periodName(r.period) || 'период не записан') : 'ещё не парсился');
  }).join('. ');
  paintAppraise();
  paintModels(inSec);
  $('#f-sort span').textContent = sortName(key) + (dir < 0 ? ' ↓' : ' ↑');
  const nf = (S.f.city ? 1 : 0) + Object.values(S.f.cols).filter(Boolean).length;
  $('#f-filt span').textContent = nf ? 'Фильтры: ' + nf : 'Фильтры';
  $('#f-filt').classList.toggle('on', nf > 0);
  $('#f-fresh').setAttribute('aria-pressed', String(S.f.fresh));
  const box = $('#f-list');
  if (!list.length) {
    box.replaceChildren(el('div', { class: 'empty-state small' }, el('p', { text: rows.length
      ? 'Под выбранные фильтры ничего не подходит.' : 'Находок пока нет. Добавьте раздел на вкладке «Разделы» и нажмите «Спарсить».' })));
  } else box.replaceChildren(...list.slice(0, S.shown).map((x, i) => findCard(x, i + 1, cols)));
  $('#f-more').hidden = list.length <= S.shown;
  $('#f-more').textContent = 'Показать ещё (' + (list.length - Math.min(S.shown, list.length)) + ')';
}

// Полоска оценки цен нового — над находками, и на компьютере, и на телефоне. Блок перестраивается, только когда
// сменилось состояние; доля и «закончится в …» обновляются раз в секунду.
function paintAppraise() {
  const box = $('#appraise');
  if (!box || !S.data) return;
  const live = M.buildRows(S.data.listings, S.data.appraisals, S.data.runs).filter((x) => !x.gone);
  const pending = live.filter((x) => !x.a).length;
  const st = S.data.appraiseStatus, p = M.appraiseProgress(st);
  const recentEnd = st && !st.running && st.finishedAt && Date.now() - Date.parse(st.finishedAt) < 6 * 3600e3;
  const mode = p ? 'run' : pending ? 'wait' : recentEnd ? 'done' : '';
  const key = [mode, pending, p && p.done, p && p.total, p && p.current && p.current.id, st && st.finishedAt, JSON.stringify(compareLists())].join('|');
  if (box.dataset.key === key) { paintAppraiseBar(); return; }
  box.dataset.key = key;
  box.hidden = !mode;
  if (mode === 'run') {
    const c = p.current;
    box.replaceChildren(
      el('p', { class: 'appraise-title' }, el('b', { text: 'Оценка цен нового: ' + p.done + ' из ' + p.total }),
        c ? el('span', { text: ' · сейчас: ' + (c.section ? c.section + ' — ' : '') + String(c.title || c.id).slice(0, 60) }) : null),
      el('div', { class: 'prog-bar' }, el('i')), el('span', { class: 'prog-txt' }));
    paintAppraiseBar();
  } else if (mode === 'wait') {
    box.replaceChildren(el('p', { class: 'appraise-title' }, el('b', { text: 'Ждут оценки: ' + pending + '.' }),
      el('span', { text: st && st.running ? ' Оценщик давно не отвечает — похоже, прервался; облачный оценщик продолжит при следующей проверке (раз в 3 часа, в :20) или сразу после следующего парсинга.' : ' Облачный оценщик начнёт сам — сразу после парсинга или при проверке раз в 3 часа (в :20). Компьютер для этого не нужен.' })));
  } else if (mode === 'done') {
    const runApps = Object.values(S.data.appraisals || {}).filter((a) => a && a.checkedAt && st.startedAt && Date.parse(a.checkedAt) >= Date.parse(st.startedAt));
    const avg = M.coverageAvg(runApps, compareLists());
    box.replaceChildren(el('p', { class: 'appraise-title' }, el('b', { text: 'Все объявления оценены' }), el('span', { text: ' — ' + M.when(st.finishedAt) + '.' })),
      avg ? el('p', { class: 'cover-sum', text: 'Проверено площадок: ' + M.coverText(avg) }) : null);
  }
}
function paintAppraiseBar() {
  const box = $('#appraise');
  const p = S.data && M.appraiseProgress(S.data.appraiseStatus);
  if (!box || !p || !box.querySelector('.prog-txt')) return;
  const left = p.eta - Date.now();
  box.querySelector('i').style.width = (p.frac * 100).toFixed(1) + '%';
  box.querySelector('.prog-txt').textContent = Math.floor(p.frac * 100) + '% · закончится примерно в ' + M.hm(new Date(p.eta).toISOString()) + ' (через ' + M.leftText(left) + ')';
}
setInterval(() => { if (S.tab === 'finds') paintAppraise(); }, 1000);

// Подсказки моделей под поиском: модели, найденные в объявлениях раздела, со счётчиком; нажал — только эта модель,
// ещё раз — снова все. Меньше двух моделей — ряд не показываем. «Показать все» раскрывает ряд в несколько строк (видеокарт —
// больше 30 моделей, стрелками долго); выбрали модель — ряд сворачивается, чтобы сразу были видны объявления.
function paintModels(rows) {
  const box = $('#f-models');
  if (!box) return;
  const chips = M.modelChips(rows.filter((x) => !x.gone));
  if (S.f.model && !chips.some(([m]) => m === S.f.model)) S.f.model = '';
  const outer = box.closest('.models-box'), all = outer.querySelector('.models-all');
  outer.hidden = chips.length < 2;
  if (outer.hidden) return;
  outer.querySelector('.models-label').textContent = 'Модели: ' + chips.length;
  box.classList.toggle('open', !!S.modelsOpen);
  all.textContent = S.modelsOpen ? 'Свернуть' : 'Показать все';
  all.setAttribute('aria-expanded', String(!!S.modelsOpen));
  const x = box.scrollLeft; // перерисовка не должна отматывать ряд к началу
  box.replaceChildren(...chips.map(([m, n]) => el('button', { type: 'button', class: 'chip' + (S.f.model === m ? ' on' : ''),
    'aria-pressed': String(S.f.model === m), onclick: () => { S.f.model = S.f.model === m ? '' : m; S.modelsOpen = false; S.shown = 40; paintFinds(); } }, m, el('span', { class: 'chip-n', text: String(n) }))));
  box.updateArrows();
  box.scrollLeft = x;
  box.showChosen();
  box.updateArrows();
  all.hidden = !S.modelsOpen && !box.overflows(); // всё и так помещается
}

function findCard(x, n, cols) {
  const a = x.a;
  const v = a && M.VERDICT[a.verdict];
  const tier = x.save == null ? 'none' : x.save > 0 ? 'good' : x.save < 0 ? 'bad' : 'even';
  const open = S.open.has(x.id);
  const isNew = M.isNewCond(x);
  const badges = [
    x.fresh ? el('span', { class: 'badge fresh', text: 'свежее' }) : null,
    x.gone ? el('span', { class: 'badge gone', text: 'снято ' + M.dayMonth(x.goneAt) }) : null,
    isNew ? el('span', { class: 'badge cond', text: 'новое со слов продавца' }) : null,
    isNew && a && M.CHECK[a.conditionCheck] ? el('span', { class: 'badge check ' + a.conditionCheck, text: M.CHECK[a.conditionCheck] }) : null,
    isNew && (!a || a.conditionCheck !== 'used') && x.save > 0
      ? (a && a.conditionCheck === 'unclear'
        ? el('span', { class: 'badge deal maybe', text: '🆕? если новое — дешевле магазина на ' + M.money(x.save) })
        : el('span', { class: 'badge deal', text: '🆕 новое дешевле магазина на ' + M.money(x.save) }))
      : null,
  ].filter(Boolean);
  const params = Object.entries(x.params || {}).filter(([, val]) => val && val !== '-');
  const thumb = thumbUrl(x.thumb);
  const sticker = x.save == null
    ? el('div', { class: 'sticker ' + (a ? 'none' : 'wait') }, el('b', { text: a ? 'новый' : 'ждёт' }), el('small', { text: a ? 'не найден' : 'оценки' }))
    : x.save >= 0
      ? el('div', { class: 'sticker good' }, el('b', { text: '−' + M.num(x.save) + ' €' }), el('small', { text: x.pct + ' % дешевле нового' }))
      : el('div', { class: 'sticker bad' }, el('b', { text: '+' + M.num(-x.save) + ' €' }), el('small', { text: Math.abs(x.pct) + ' % дороже нового' }));
  const card = el('article', { class: 'find tier-' + tier + (x.gone ? ' gone' : '') + (open ? ' open' : ''), 'data-id': x.id },
    el('div', { class: 'find-top' },
      el('div', { class: 'ph' }, el('span', { class: 'rn', text: String(n) }),
        thumb ? el('img', { src: thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }) : null),
      el('div', { class: 'find-main' },
        el('h3', { class: 'find-title', text: x.title || 'объявление' }),
        el('div', { class: 'find-sub' }, cityOrDash(x), ...params.slice(0, 6).map(([k, val]) => el('span', { class: 'param' }, el('i', { text: k }), ' ' + val))))),
    badges.length ? el('div', { class: 'badges' }, badges) : null,
    el('div', { class: 'prices' },
      el('div', { class: 'price used' }, el('span', { text: 'б/у' }), el('b', { text: x.price != null ? M.money(x.price) : (x.priceText || '—') })),
      el('div', { class: 'price new' }, el('span', { text: 'новый' }),
        a && x.newPrice != null ? el('b', { text: M.money(x.newPrice) }) : el('b', { class: 'muted', text: '—' }),
        a && x.newPrice != null ? el('em', {}, shopLogo(a.newShop || a.newUrl), shopName(a) + (a.analog ? ', аналог' : '')) : null),
      sticker),
    v || (a && a.note) ? el('div', { class: 'verdict' },
      v ? el('span', { class: 'v ' + v[1], text: v[0] + (a.verdict === 'haggle' && a.haggleTo ? ' до ' + M.money(a.haggleTo) : '') }) : null,
      a && a.note ? el('p', { class: 'note', text: a.note }) : null) : null,
    whyBlock(x),
    (() => { const cov = M.coverage(a, compareLists()); return cov ? el('p', { class: 'cover', text: 'Проверено площадок: ' + M.coverText(cov) }) : null; })(),
    open ? details(x) : null);
  card.addEventListener('click', (e) => {
    if (e.target.closest('a, button, summary, details')) return;
    if (S.open.has(x.id)) S.open.delete(x.id); else S.open.add(x.id);
    card.replaceWith(findCard(x, n, cols));
  });
  return card;
}
// «Почему такой аналог» (владелец, 11.12.2026: «если такой карты больше нет, я хочу, чтобы было наглядное объяснение,
// почему ты выбрал этот аналог»). Данные пишет оценщик в appraisals[id].analogWhy: { reason, cols, rows: [{ role: used |
// chosen | other, name, vals, ok: ['✓'|'✗'|'≈'], price, why }], rule, source: { name, url } }. Таблица: само объявление,
// выбранный аналог и ближайшие отвергнутые — с отметками по каждому параметру. Цена аналога — текущая (x.newPrice).
const MARK = { '✓': 'ok', '✗': 'no', '≈': 'eq' };
function whyBlock(x) {
  const w = x.a && x.a.analogWhy;
  if (!w || typeof w !== 'object') return null;
  const rows = Array.isArray(w.rows) ? w.rows : [];
  if (!rows.length && !w.reason) return null;
  const chosen = rows.find((r) => r.role === 'chosen');
  const cols = Array.isArray(w.cols) ? w.cols : [];
  const sub = { used: 'это объявление, б/у', chosen: 'аналог — с ним считаем выгоду' };
  const price = (r) => r.role === 'used' ? (x.price != null ? M.money(x.price) : '—')
    : r.role === 'chosen' && x.newPrice != null ? M.money(x.newPrice) : r.price != null ? M.money(r.price) : '—';
  const table = el('table', { class: 'why-t' },
    el('thead', {}, el('tr', {}, el('th', { text: '№' }), el('th', { text: 'Что сравниваем' }), cols.map((c) => el('th', { text: c })), el('th', { class: 'pr', text: 'Цена' }))),
    el('tbody', {}, rows.map((r, i) => el('tr', { class: 'r-' + (sub[r.role] ? r.role : 'other') },
      el('td', { class: 'n', text: String(i + 1) }),
      el('td', { class: 'nm' }, el('b', { text: r.name || '' }), el('small', { text: sub[r.role] || r.why || 'не подошёл' })),
      cols.map((c, j) => { const m = (r.ok || [])[j]; return el('td', { class: MARK[m] || '' }, (r.vals || [])[j] || '—', m ? el('i', { text: ' ' + m }) : null); }),
      el('td', { class: 'pr', text: price(r) })))));
  const src = w.source && safeHttps(w.source.url);
  return el('details', { class: 'why', open: S.openWhy.has(x.id), ontoggle: (e) => { if (e.target.open) S.openWhy.add(x.id); else S.openWhy.delete(x.id); } },
    el('summary', { text: chosen && chosen.name ? '🔍 Почему сравнили с ' + chosen.name : '🔍 Почему нет аналога' }),
    w.reason ? el('p', { class: 'why-reason', text: w.reason }) : null,
    rows.length ? el('div', { class: 'why-wrap' }, table) : null,
    !rows.length ? null : el('p', { class: 'why-rule', text: (w.rule || 'Аналог — самая дешёвая новая вещь, которая не хуже по главным параметрам.')
      + ' ✓ — не хуже, ✗ — хуже, ≈ — разница до 5 %, в деле не заметна.' }),
    src ? el('p', { class: 'why-src' }, 'Источник: ', el('a', { href: src, target: '_blank', rel: 'noopener noreferrer', text: w.source.name || src })) : null);
}
// Колонки площадок из сохранённых настроек (не из черновика) — по ним считается «проверено N из M».
function compareLists() {
  const st = (S.data && S.data.settings) || {}, sc = (((S.data && S.data.schema) || {}).properties || {}).compare;
  const out = {};
  for (const [k] of M.COVER) out[k] = ((st.compare || {})[k]) || (sc && sc.properties && sc.properties[k] && sc.properties[k].default) || [];
  return out;
}
const cityOrDash = (x) => el('span', { class: 'city', text: M.cityOf(x) || 'город не указан' });

function details(x) {
  const a = x.a;
  const box = el('div', { class: 'details' });
  if (a && a.model) box.append(el('p', {}, el('span', { class: 'dk', text: 'Модель: ' }), a.model + (a.analog ? ' (сравнили с аналогом)' : '')));
  if (a && a.newCurrency && a.newCurrency !== 'EUR' && a.newPriceLocal != null) {
    box.append(el('p', { class: 'muted', text: 'Цена нового ' + M.num(a.newPriceLocal) + ' ' + a.newCurrency + ', курс ЕЦБ '
      + Number(a.fxRate).toLocaleString('ru-RU', { maximumFractionDigits: 6 }) + (a.fxDate ? ' на ' + String(a.fxDate).split('-').reverse().join('.') : '') }));
  }
  if (a && a.usedMedian) box.append(el('p', {}, el('span', { class: 'dk', text: 'Обычно б/у: ' }), M.money(a.usedMedian)));
  if (a && a.conditionNote && M.isNewCond(x)) box.append(el('p', {}, el('span', { class: 'dk', text: 'Проверка «нового»: ' }), a.conditionNote));
  if (a && Array.isArray(a.askSeller) && a.askSeller.length) {
    const text = a.askSeller.join('\n');
    box.append(el('div', { class: 'ask' }, el('p', { class: 'dk', text: 'Спросить у продавца' }),
      el('ol', {}, a.askSeller.map((q) => el('li', { text: q }))),
      el('button', { type: 'button', class: 'btn ghost small', onclick: async (e) => {
        const b = e.currentTarget;
        try { await navigator.clipboard.writeText(text); b.lastChild.textContent = ' Скопировано'; }
        catch { b.lastChild.textContent = ' Не скопировалось'; }
        setTimeout(() => { b.lastChild.textContent = ' Скопировать вопросы'; }, 2500);
      } }, icon('copy'), el('span', { text: ' Скопировать вопросы' }))));
  }
  box.append(el('p', { class: 'muted', text: 'Найдено ' + M.when(x.firstSeenAt) + (a && a.checkedAt ? '. Оценено ' + M.when(a.checkedAt) + '.' : '. Ещё не оценено.') }));
  if (x.gone) box.append(el('p', { class: 'muted', text: 'Объявления на ss.com больше нет: продано или закончился срок. Карточка исчезнет '
    + M.dayMonth(Date.parse(x.goneAt) + M.GONE_DAYS * 864e5) + '.' }));
  const links = el('div', { class: 'links' });
  const ss = !x.gone && ssUrl(x.url);
  if (ss) links.append(el('a', { class: 'btn primary', href: ss, target: '_blank', rel: 'noopener noreferrer' }, 'Открыть на ss.com', icon('out')));
  const shop = a && safeHttps(a.newUrl);
  if (shop) links.append(el('a', { class: 'btn ghost', href: shop, target: '_blank', rel: 'noopener noreferrer' }, shopLogo(a.newShop || a.newUrl), 'Новый в ' + shopName(a), icon('out')));
  if (links.children.length) box.append(links);
  return box;
}

// Сортировка и фильтры — снизу выезжающие панели.
function sortSheet() {
  const rows = M.buildRows(S.data.listings, S.data.appraisals, S.data.runs);
  const { cols, key, dir } = M.selectRows(rows, S.f);
  const keys = ['save', 'used', 'new', 'city', ...cols.map((k) => 'p:' + k)];
  sheet('Сортировка', el('div', { class: 'opts' }, keys.map((k) => el('button', { type: 'button', class: 'opt' + (k === key ? ' on' : ''),
    onclick: () => {
      if (k === key) { S.f.sortKey = k; S.f.sortDir = -dir; }
      else { S.f.sortKey = k; S.f.sortDir = M.FIRST_DIR[k] || 1; }
      closeSheet(); paintFinds();
    } }, el('span', { text: sortName(k) }), el('b', { text: k === key ? (dir < 0 ? '↓ по убыванию' : '↑ по возрастанию') : '' })))),
  'Нажмите ещё раз на выбранное, чтобы отсортировать в обратную сторону.');
}
// Окно фильтров (владелец, 11.12.2026: «там кнопка „Сбросить фильтр“, но нужно кнопку ещё „Применить“»): выбор сразу
// виден в списке, «Применить» закрывает окно и показывает, сколько объявлений осталось. Объём — «от N ГБ» (M.isMinCol).
function filterSheet() {
  const all = M.buildRows(S.data.listings, S.data.appraisals, S.data.runs);
  const rows = all.filter((x) => !S.f.sec || x.section === S.f.sec);
  const { cols } = M.selectRows(rows, S.f);
  const left = () => M.selectRows(all, S.f).list.filter((x) => !x.gone).length;
  const apply = el('button', { type: 'button', class: 'btn primary', onclick: () => { closeSheet(); paintFinds(); } });
  const paintApply = () => { apply.textContent = 'Применить (' + left() + ')'; };
  const gb = (v) => (/гб/i.test(v) ? v : v + ' ГБ');
  const pick = (label, vals, cur, onchange, min) => el('label', { class: 'field' }, el('span', { text: min ? label + ' — от' : label }),
    el('select', { onchange: (e) => { onchange(e.target.value); S.shown = 40; paintFinds(); paintApply(); } },
      el('option', { value: '', text: 'все' }), vals.map((v) => el('option', { value: v, text: min ? 'от ' + gb(v) : v, selected: v === cur }))));
  paintApply();
  const cities = [...new Set(rows.map(M.cityOf).filter(Boolean))].sort(M.coll.compare);
  if (S.f.city && !cities.includes(S.f.city)) cities.push(S.f.city);
  sheet('Показать только', el('div', { class: 'form' },
    pick('Город', cities, S.f.city, (v) => { S.f.city = v; }),
    cols.map((k) => pick(k, [...new Set(rows.map((x) => M.pv(x, k)).filter(Boolean))].sort(M.coll.compare), S.f.cols[k], (v) => { S.f.cols[k] = v; }, M.isMinCol(k))),
    el('div', { class: 'sheet-actions' },
      el('button', { type: 'button', class: 'btn ghost', onclick: () => { S.f.city = ''; S.f.cols = {}; S.f.model = ''; S.f.fresh = false; closeSheet(); paintFinds(); } }, 'Сбросить фильтры'),
      apply)),
  cols.length ? '' : 'Колонки раздела (память, частота…) появляются, когда выбран один раздел.');
}

// --- Разделы ------------------------------------------------------------------------------------------------------
function cloneSettings() {
  const st = S.data.settings, sc = S.data.schema.properties || {};
  const cmp = {};
  for (const k of Object.keys((sc.compare || {}).properties || {})) cmp[k] = [...(((st.compare || {})[k]) || sc.compare.properties[k].default || [])];
  return { sections: savedSections().map((s) => ({ ...s })), compare: cmp };
}
function draft() { if (!S.draft) S.draft = cloneSettings(); return S.draft; }
function dirty() { return !!S.draft && JSON.stringify(S.draft) !== JSON.stringify(cloneSettings()); }

function screenSections() {
  const d = S.data;
  const list = (S.draft || cloneSettings()).sections;
  const counts = M.countsBySection(d.listings, d.appraisals);
  const saved = new Set(savedSections().map((s) => s.url));
  const wrap = el('section', { class: 'screen sections' },
    el('header', { class: 'screen-head' }, el('h1', { text: 'Разделы' }), el('p', { class: 'lede', text: 'Что парсим на ss.com. Период и расписание — у каждого раздела свои.' })),
    el('div', { class: 'cloud', id: 'cloud' }));
  wrap.append(el('ol', { class: 'secs' }, list.map((s, i) => {
    const last = M.lastFor(d.runs, s.url), c = counts[s.url];
    const next = saved.has(s.url) ? M.nextAt(s, M.lastRunAtFor(d.runs, s.url)) : null;
    const freq = s.frequency || '24h';
    const upd = (k, v) => { const t = draft().sections.find((x) => x.url === s.url); t[k] = v; paintSavebar(); if (k === 'frequency') render(); };
    const parts = s.title.split(' › ');
    return el('li', { class: 'sec' + (saved.has(s.url) ? '' : ' unsaved') },
      el('div', { class: 'sec-head' },
        el('span', { class: 'sec-n', text: String(i + 1) }),
        el('div', { class: 'sec-name' }, el('h3', { text: parts.pop() }), parts.length ? el('p', { class: 'path', text: parts.join(' › ') }) : null),
        el('button', { type: 'button', class: 'round blue', title: 'Спарсить этот раздел', 'aria-label': 'Спарсить этот раздел', disabled: !saved.has(s.url),
          onclick: () => parseOnGithub([s.url]) }, icon('refresh')),
        el('button', { type: 'button', class: 'round red', title: 'Убрать раздел', 'aria-label': 'Убрать раздел',
          onclick: () => { draft().sections = draft().sections.filter((x) => x.url !== s.url); render(); toast('Раздел убран. Нажмите «Сохранить», чтобы перестать его парсить.'); } }, icon('close'))),
      el('div', { class: 'sec-ctl' },
        el('label', { class: 'field period' }, el('span', { text: 'Период' }),
          el('select', { onchange: (e) => upd('period', e.target.value) }, M.PERIODS.map(([k, t]) => el('option', { value: k, text: t, selected: k === M.periodKey(s.period || '5d') })))),
        el('label', { class: 'field freq' + (M.AT_FREQS.includes(freq) ? '' : ' solo') }, el('span', { text: 'Парсить' }),
          el('select', { onchange: (e) => upd('frequency', e.target.value) }, M.FREQS.map(([k, t]) => el('option', { value: k, text: t, selected: k === freq })))),
        M.AT_FREQS.includes(freq) ? el('label', { class: 'field at' }, el('span', { text: 'в' }),
          el('select', { onchange: (e) => upd('dailyAt', e.target.value) }, M.hourOptions(s.dailyAt || '12:00').map((h) => el('option', { value: h, text: h, selected: h === (s.dailyAt || '12:00') })))) : null),
      el('p', { class: 'sec-info' },
        el('span', { text: !saved.has(s.url) ? 'новый — спарсится сразу после «Сохранить»'
          : last ? 'парсился ' + M.ago(last.at) + (last.period ? ' ' + M.periodName(last.period) : '') + ', ' + (last.found ?? 0) + ' объявл.' : 'ещё не парсился' }),
        next ? el('span', { class: 'next', text: 'следующий: ' + (Date.parse(next) - Date.now() < 90e3 ? 'в ближайший час' : M.when(next)) }) : null),
      saved.has(s.url) ? el('button', { type: 'button', class: 'btn ghost small res', onclick: () => { S.f.sec = s.url; S.f.cols = {}; go('finds'); } },
        'Результат' + (c ? (c.cheaper ? ': ' + c.cheaper + '/' + c.n + ' дешевле нового' : ' (' + c.n + ')') : '')) : null);
  })));
  if (!list.length) wrap.append(el('div', { class: 'empty-state small' }, el('p', { text: 'Разделы не выбраны — парсеру нечего смотреть.' })));
  wrap.append(el('button', { type: 'button', class: 'btn ghost wide', onclick: addSheet }, '+ Добавить раздел'));
  wrap.append(el('p', { class: 'fine', text: api.isLocal()
    ? '☁ По расписанию парсит этот компьютер, пока открыт VS Code, а когда он выключен — GitHub (каждый час в :01 проверяет, кому пора). «Спарсить» здесь парсит на этом компьютере.'
    : 'По расписанию парсит GitHub круглосуточно, даже когда компьютер выключен: каждый час в :01 проверяет, кому пора, поэтому запуск бывает на минуту-две позже указанного времени.' }));
  queueMicrotask(paintCloud);
  return wrap;
}
// Полоска хода парсинга на GitHub. Этапы и их время — model.js (cloudProgress), время разделов — из прошлого парсинга.
// Какие разделы парсятся: те, что запросил этот телефон; иначе — по расписанию те, кому пора, или все сохранённые.
function cloudWorkMs(run) {
  const runs = (S.data && S.data.runs) || [];
  const created = Date.parse(run && run.createdAt) || Date.now();
  let urls = S.cloud.want && Math.abs(created - S.cloud.want.at) < 10 * 60e3 ? S.cloud.want.urls : null;
  if (!urls || !urls.length) {
    const all = savedSections();
    const due = run && (run.event === 'schedule' || /schedule|расписани/i.test(run.title || '')) ? all.filter((s) => M.due(s, M.lastRunAtFor(runs, s.url), new Date(created))) : [];
    urls = (due.length ? due : all).map((s) => s.url);
  }
  return urls.reduce((a, u) => a + M.sectionMs(runs, u), 0);
}
function cloudProg(act) {
  if (act.local) {
    const p = (S.local && S.local.parse) || {}, now = Date.now(), at = (S.local && S.local.at) || now;
    const eta = p.eta ? Date.parse(p.eta) : NaN;
    let f = p.done || 0;
    if (!isNaN(eta) && eta > at) f = f + (1 - f) * Math.min(1, (now - at) / (eta - at));
    const key = 'local:' + (act.startedAt || '');
    if (S.cloud.shownFor !== key) S.cloud.shown = 0;
    S.cloud.shownFor = key;
    S.cloud.shown = Math.max(S.cloud.shown, Math.min(0.99, f));
    return { phase: 'local', text: p.progress || 'начинаю…', eta: isNaN(eta) ? now + 10e3 : eta, done: f, shown: S.cloud.shown };
  }
  const run = act.createdAt ? act : { createdAt: new Date(S.cloud.requestedAt || Date.now()).toISOString() };
  const p = M.cloudProgress(run, act.id ? S.cloud.job : null, cloudWorkMs(act));
  const key = act.id || 'starting';
  if (S.cloud.shownFor !== key && !(S.cloud.shownFor === 'starting' && act.id)) S.cloud.shown = 0;
  S.cloud.shownFor = key;
  S.cloud.shown = Math.max(S.cloud.shown, p.done); // назад не идёт
  return { ...p, shown: S.cloud.shown };
}
function paintProg() {
  const act = cloudActive();
  if (act) {
    const st = $('#status');
    const pr = cloudProg(act);
    if (st) st.textContent = 'Парсит ' + WHERE() + ' · ' + Math.floor(pr.shown * 100) + '%';
    const box = $('#cloudprog');
    if (!box) return;
    const left = pr.eta - Date.now();
    box.querySelector('i').style.width = (pr.shown * 100).toFixed(1) + '%';
    box.querySelector('.prog-txt').textContent = Math.floor(pr.shown * 100) + '% · ' + (pr.text || M.PHASE[pr.phase]) + ' · '
      + (left > 1500 ? 'закончится примерно в ' + M.hm(new Date(pr.eta).toISOString()) + ' (через ' + M.leftText(left) + ')' : 'вот-вот закончится');
  } else {
    const box = $('#cloudprog');
    if (!box) return;
    box.querySelector('i').style.width = '100%';
    box.querySelector('.prog-txt').textContent = '100% · готово';
  }
}
setInterval(paintProg, 250);
function paintCloud() {
  const box = $('#cloud');
  if (!box) return;
  const act = cloudActive(), r = S.cloud.runs[0], last = lastRun();
  const fresh = !act && Date.now() - S.cloud.finishedAt < 4000; // только что закончил — 100 % «готово»
  // Перерисовываем блок, только когда что-то поменялось: иначе полоска при каждом опросе сбрасывалась бы в ноль.
  const key = [!!act, fresh, last && last.at, savedSections().length, r && r.id, r && r.status, r && r.conclusion].join('|');
  if (box.dataset.key === key) { paintProg(); return; }
  box.dataset.key = key;
  const state = act ? 'Парсинг ' + WHERE() + '…'
    : fresh ? 'Парсинг ' + WHERE() + ' закончен, забираю данные…'
    : last ? 'Последний парсинг ' + M.when(last.at) + ': найдено ' + (last.found ?? 0) + ', новых ' + (last.new ?? 0)
      + (last.gone ? ', снято ' + last.gone : '') + (last.ok === false ? '. С ошибкой.' : '.')
    : 'Парсинг ещё не запускался.';
  box.replaceChildren(...[
    el('button', { type: 'button', class: 'btn go big', disabled: !!act || !savedSections().length, onclick: () => parseOnGithub([]) }, icon('play'), act ? 'Парсит…' : 'Спарсить все'),
    el('p', { class: 'cloud-state' + (act || fresh ? ' busy' : '') }, state),
    act || fresh ? el('div', { class: 'prog', id: 'cloudprog' }, el('div', { class: 'prog-bar' }, el('i')), el('span', { class: 'prog-txt' })) : null,
    r && r.status === 'completed' && r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'cancelled'
      ? el('p', { class: 'cloud-err' }, 'Последний запуск на GitHub не удался. ', el('a', { href: safeHttps(r.url) || '#', target: '_blank', rel: 'noopener noreferrer', text: 'Подробности' }))
      : null].filter(Boolean));
  paintProg();
}

// «Добавить раздел»: выпадающие списки, как на ss.com (дерево собирает GitHub), или ссылка на раздел.
async function addSheet() {
  const body = el('div', { class: 'form' });
  const pickBox = el('div', { class: 'cascade' });
  const period = el('select', {}, M.PERIODS.map(([k, t]) => el('option', { value: k, text: t, selected: k === '5d' })));
  const link = el('input', { type: 'url', placeholder: 'https://www.ss.com/ru/…', inputmode: 'url' });
  const note = el('p', { class: 'fine' });
  const addBtn = el('button', { type: 'button', class: 'btn primary wide', disabled: true }, 'Добавить раздел');
  body.append(pickBox,
    el('label', { class: 'field' }, el('span', { text: 'или ссылка на раздел ss.com' }), link),
    el('label', { class: 'field' }, el('span', { text: 'Период' }), period), note, addBtn);
  sheet('Новый раздел', body);
  const tree = await loadTree();
  const name = (p) => {
    const segs = p.split('/').filter(Boolean).slice(1);
    const names = [];
    let cur = '/ru/';
    for (const sg of segs) {
      const node = tree && tree.nodes[cur];
      const hit = node && node.c.find(([slug]) => slug === sg);
      names.push(hit ? hit[1] : sg);
      cur += sg + '/';
    }
    return names.join(' › ');
  };
  const chosen = () => {
    const l = normalizeSsLink(link.value);
    if (link.value.trim()) return l ? { path: l, title: name(l) } : null;
    const sels = [...pickBox.querySelectorAll('select')].filter((s) => s.value);
    if (!sels.length) return null;
    return { path: sels[sels.length - 1].value, title: sels.map((s) => s.selectedOptions[0].textContent).join(' › ') };
  };
  const upd = () => {
    const c = chosen();
    addBtn.disabled = !c;
    note.textContent = link.value.trim() && !c ? 'Нужна ссылка на раздел ss.com, например https://www.ss.com/ru/electronics/computers/noutbooks/' : c ? 'Будет: ' + c.title : '';
  };
  const level = (p, i) => {
    [...pickBox.querySelectorAll('select')].slice(i).forEach((x) => x.closest('label').remove());
    const node = tree && tree.nodes[p];
    if (!node || !node.c.length) { upd(); return; }
    const sel = el('select', { onchange: (e) => { level(e.target.value || p, i + 1); upd(); } },
      el('option', { value: '', text: i === 0 ? '— раздел ss.com —' : '— весь раздел —' }),
      node.c.map(([slug, nm]) => el('option', { value: p + slug + '/', text: nm })));
    pickBox.append(el('label', { class: 'field' }, el('span', { text: i === 0 ? 'Раздел' : 'Подраздел' }), sel));
    if (i > 0) sel.value = '';
    upd();
  };
  if (tree) level('/ru/', 0);
  else pickBox.append(el('p', { class: 'fine', text: 'Список разделов ss.com ещё собирается на GitHub. Пока можно вставить ссылку на раздел: откройте его на ss.com и скопируйте адрес.' }));
  link.addEventListener('input', upd);
  addBtn.addEventListener('click', () => {
    const c = chosen();
    if (!c) return;
    const url = 'https://www.ss.com' + c.path;
    if (draft().sections.some((s) => s.url === url)) { toast('Этот раздел уже выбран.'); return; }
    draft().sections.push({ url, title: c.title, period: period.value, frequency: '24h', dailyAt: '12:00' });
    closeSheet();
    render();
    toast('Раздел добавлен. Нажмите «Сохранить» — он сразу спарсится.');
  });
}
// Ссылку с телефона приводим к виду раздела: /lv/ → /ru/, без периода, «Продают» и страницы.
function normalizeSsLink(v) {
  let u;
  try { u = new URL(v.trim()); } catch { return null; }
  if (!/^(www\.)?ss\.(com|lv)$/.test(u.hostname)) return null;
  let p = u.pathname.replace(/^\/(lv|ru|en)\//, '/ru/').replace(/page\d+\.html$/, '');
  if (!p.endsWith('/')) p += '/';
  p = p.replace(/\/(today(-\d+)?|sell|buy|hand_over|rent|exchange|filter)\//g, '/').replace(/\/(today(-\d+)?|sell|buy|hand_over|rent|exchange|filter)\/$/g, '/');
  return /^\/ru\/(?:[a-z0-9-]+\/)+$/.test(p) && !p.startsWith('/ru/msg/') ? p : null;
}
async function loadTree() {
  if (S.tree) return S.tree;
  try { S.tree = M.decodeTree(await api.json('data/sscat.json', S.data.sha)); } catch { S.tree = null; }
  return S.tree;
}

// --- Сохранить / Сбросить -----------------------------------------------------------------------------------
function paintSavebar() {
  const bar = $('#savebar');
  const on = dirty() && (S.tab === 'sections' || S.tab === 'more');
  bar.hidden = !on;
  document.body.classList.toggle('has-savebar', on);
}
async function saveDraft() {
  const btn = $('#save');
  btn.disabled = true;
  btn.textContent = 'Сохраняю…';
  const base = cloneSettings(), d = S.draft;
  const changed = {};
  if (JSON.stringify(d.sections) !== JSON.stringify(base.sections)) changed.search = { sections: d.sections };
  for (const k of Object.keys(d.compare)) if (JSON.stringify(d.compare[k]) !== JSON.stringify(base.compare[k])) (changed.compare = changed.compare || {})[k] = d.compare[k];
  let saved = null;
  try {
    if (changed.search && !M.sectionsValid(changed.search.sections)) throw new Error('В списке разделов что-то не так — обновите страницу и попробуйте снова.');
    for (let i = 0; ; i++) {
      const cur = await api.fileWithSha('config/settings.json');
      const merged = M.mergeSettings(S.data.schema, JSON.parse(cur.text), changed);
      try { saved = await api.writeFile('config/settings.json', JSON.stringify(merged, null, 2) + '\n', cur.sha, 'Настройки изменены в приложении на телефоне'); break; }
      catch (e) { if (e.kind !== 'conflict' || i >= 2) throw e; }
    }
    const was = new Set(base.sections.map((s) => s.url));
    const added = d.sections.filter((s) => !was.has(s.url)).map((s) => s.url);
    S.draft = null;
    await refresh(true);
    if (api.isLocal()) { toast(saved && saved.text ? saved.text : 'Сохранено.', saved && saved.ok === false ? 'bad' : undefined); if (saved && saved.parsing) { S.cloud.requestedAt = Date.now(); pollRuns(); } }
    else if (added.length) { await parseOnGithub(added); toast('Сохранено. Новые разделы уже парсятся на GitHub.'); }
    else toast('Сохранено на GitHub.');
  } catch (e) {
    if (e.kind === 'auth') { fail(e); return; }
    toast('Не сохранилось: ' + e.message, 'bad');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Сохранить';
    paintSavebar();
  }
}

// --- Мои объявления: просмотры на ss.com ------------------------------------------------------------------------
// Владелец, 22.12.2026: «статистику наших объявлений, которая будет обновляться раз в день 12 часов 00».
const myUrls = () => ((S.data && S.data.settings && S.data.settings.myads) || {}).urls || [];
let adsWait = 0; // до какого времени ждём новый замер
function screenStats() {
  const db = S.data.ssads || {}, rows = M.adRows(myUrls(), db);
  const live = rows.filter((r) => !r.goneAt && r.views != null);
  const total = live.reduce((n, r) => n + r.views, 0), plus = live.filter((r) => r.plus != null);
  return el('section', { class: 'screen stats' },
    el('header', { class: 'screen-head' }, el('h1', { text: 'Мои объявления' }),
      el('p', { class: 'lede', text: live.length ? 'Уникальных просмотров на ss.com: ' + M.num(total)
        + (plus.length ? ', за последний день +' + M.num(plus.reduce((n, r) => n + r.plus, 0)) : '') + '. Замер ' + M.when(db.updatedAt) + ', дальше — каждый день в 12:00.'
        : 'Просмотры считаются каждый день в 12:00.' })),
    el('div', { class: 'ads-ctl' },
      el('button', { type: 'button', class: 'btn blue', disabled: Date.now() < adsWait, onclick: measureNow }, icon('refresh'), Date.now() < adsWait ? 'Считаю…' : 'Обновить сейчас'),
      el('button', { type: 'button', class: 'btn ghost', onclick: addAdSheet }, '+ Добавить объявление')),
    el('ol', { class: 'ads' }, rows.map(adCard)),
    rows.length ? null : el('div', { class: 'empty-state small' }, el('p', { text: 'Добавьте ссылку на своё объявление на ss.com.' })),
    el('p', { class: 'fine', text: 'Когда объявление продлевают, ss.com начинает счёт заново. Здесь просмотры складываются. Сам замер может добавить объявлению один просмотр.' }));
}
function adCard(r, i) {
  const thumb = thumbUrl(r.thumb), max = Math.max(1, ...r.bars.map((b) => b.n));
  const day = (d) => d.slice(8) + '.' + d.slice(5, 7);
  return el('li', { class: 'ad' + (r.goneAt ? ' gone' : '') },
    el('div', { class: 'find-top' },
      el('div', { class: 'ph' }, el('span', { class: 'rn', text: String(i + 1) }), thumb ? el('img', { src: thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null),
      el('div', { class: 'find-main' },
        el('a', { class: 'ad-title', href: ssUrl(r.url), target: '_blank', rel: 'noopener', text: r.title || 'Новое объявление, ждёт первого замера' }),
        el('div', { class: 'find-sub' }, r.section ? el('span', { text: r.section }) : null, el('span', { text: r.price ? M.money(r.price) : r.title ? 'без цены' : '' }),
          r.postedAt ? el('span', { text: 'подано ' + day(r.postedAt.slice(0, 10)) }) : null)),
      el('button', { type: 'button', class: 'round', title: 'Убрать из статистики', 'aria-label': 'Убрать из статистики объявление ' + (i + 1), onclick: () => removeAdSheet(r, i + 1) }, icon('close'))),
    el('div', { class: 'ad-nums' },
      el('div', { class: 'ad-views' }, el('b', { text: r.views == null ? '—' : M.num(r.views) }), el('span', { text: r.views == null ? 'просмотров' : M.plural(r.views, 'просмотр', 'просмотра', 'просмотров').replace(/^[\d\s\u00a0]+/, '') })),
      r.plus != null ? el('div', { class: 'ad-plus' }, el('b', { text: '+' + M.num(r.plus) }), el('span', { text: 'с ' + day(r.since) })) : null,
      r.bars.length ? el('div', { class: 'ad-bars', role: 'img', 'aria-label': 'Просмотры по дням: ' + r.bars.map((b) => day(b.day) + ' — ' + b.n).join(', ') },
        r.bars.map((b) => { const i = el('i', { title: day(b.day) + ': +' + b.n }); i.style.height = Math.max(6, Math.round(b.n / max * 100)) + '%'; return i; })) // не атрибутом style: его не пускает CSP
        : r.views != null ? el('span', { class: 'ad-first', text: 'Прибавка по дням появится после следующего замера.' }) : null),
    r.goneAt ? el('p', { class: 'ad-note', text: 'Снято с ss.com, замечено ' + M.dayMonth(r.goneAt) + '.' })
      : r.error ? el('p', { class: 'ad-note', text: 'Последний замер не удался: ' + r.error + (r.lastSeenAt ? '. Число от ' + M.when(r.lastSeenAt) : '') + '.' }) : null);
}
async function measureNow() {
  const was = (S.data.ssads || {}).updatedAt;
  adsWait = Date.now() + 180e3;
  render();
  try { toast(await api.measureAds()); } catch (e) { adsWait = 0; render(); if (e.kind === 'auth') fail(e); else toast('Не запустилось: ' + e.message, 'bad'); return; }
  while (Date.now() < adsWait) {
    await new Promise((r) => setTimeout(r, 8000));
    if (!api.auth()) return;
    await refresh();
    if ((S.data.ssads || {}).updatedAt !== was) { adsWait = 0; render(); toast('Статистика обновлена.'); return; }
  }
  adsWait = 0;
  render();
  toast('Нового замера пока нет. ss.com мог не отдать счётчик — следующая попытка сама.', 'bad');
}
// Список объявлений сохраняется сразу, без кнопки «Сохранить».
async function saveAds(change) {
  for (let i = 0; ; i++) {
    const cur = await api.fileWithSha('config/settings.json'), old = JSON.parse(cur.text);
    const merged = M.mergeSettings(S.data.schema, old, { myads: { urls: change((old.myads || {}).urls || []) } });
    try { await api.writeFile('config/settings.json', JSON.stringify(merged, null, 2) + '\n', cur.sha, 'Список моих объявлений изменён в приложении'); break; }
    catch (e) { if (e.kind !== 'conflict' || i >= 2) throw e; }
  }
  await refresh(true);
}
function adsSheet(title, body, name, cls, run) {
  const err = el('p', { class: 'ad-note', hidden: true });
  const btn = el('button', { type: 'button', class: 'btn wide ' + cls, onclick: async () => {
    btn.disabled = true;
    try { const after = await run(); closeSheet(); if (after) after(); } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; }
  } }, name);
  sheet(title, el('div', { class: 'ads-form' }, body, err, btn));
}
function addAdSheet() {
  const inp = el('input', { type: 'url', class: 'ads-input', placeholder: 'https://www.ss.com/msg/ru/….html', 'aria-label': 'Ссылка на объявление', autocomplete: 'off' });
  adsSheet('Добавить объявление', el('div', {}, el('p', { text: 'Откройте своё объявление на ss.com, скопируйте ссылку и вставьте сюда.' }), inp), 'Добавить', 'primary', async () => {
    const link = M.adLink(inp.value);
    if (!link) throw new Error('Это не ссылка на объявление ss.com. Она должна содержать /msg/ и заканчиваться на .html');
    if (myUrls().includes(link)) throw new Error('Это объявление уже в списке.');
    await saveAds((l) => [...l.filter((u) => u !== link), link]);
    return measureNow;
  });
}
function removeAdSheet(r, n) {
  adsSheet('Убрать из статистики?', el('p', { text: n + '. ' + (r.title || r.url) + ' На ss.com объявление останется. Накопленные просмотры сохранятся: добавите ссылку снова — вернутся.' }), 'Убрать', 'danger', async () => {
    await saveAds((l) => l.filter((u) => u !== r.url));
    return () => toast('Объявление убрано из статистики.');
  });
}

// --- История ------------------------------------------------------------------------------------------------------
function screenHistory() {
  const runs = S.data.runs;
  const last = lastRun();
  return el('section', { class: 'screen history' },
    el('header', { class: 'screen-head' }, el('h1', { text: 'История' }),
      el('p', { class: 'lede', text: last ? 'Последний парсинг ' + M.when(last.at) + ' (' + M.ago(last.at) + '): найдено ' + (last.found ?? 0) + ', новых ' + (last.new ?? 0)
        + (last.gone ? ', снято с ss.com ' + last.gone : '') + (last.ok === false ? '. Закончился с ошибкой.' : '.') : 'Парсинг ещё не запускался.' })),
    el('ol', { class: 'runs' }, runs.slice(-30).reverse().map((r) => el('li', { class: 'run' + (r.ok === false ? ' bad' : '') },
      el('div', { class: 'run-top' }, el('b', { text: M.when(r.at) }), el('span', { class: 'who', text: M.trigName(r) })),
      el('p', { class: 'run-secs', text: (r.sections || []).map((s) => M.short(s.title || s.url) + (s.period ? ' (' + M.periodName(s.period) + ')' : '')).join(', ') || '—' }),
      el('div', { class: 'nums' },
        el('span', {}, el('b', { text: String(r.found ?? 0) }), ' найдено'),
        el('span', {}, el('b', { text: String(r.new ?? 0) }), ' новых'),
        el('span', {}, el('b', { text: String(r.gone ?? 0) }), ' снято')),
      r.ok === false ? el('p', { class: 'run-err', text: 'Ошибка: ' + (r.error || 'без описания') }) : null))),
    runs.length > 30 ? el('p', { class: 'fine', text: 'Показаны последние 30 запусков из ' + runs.length + '.' }) : null,
    el('p', { class: 'fine', text: '☁ — парсинг шёл на серверах GitHub.' }));
}

// --- Ещё: магазины, версия, ключ ------------------------------------------------------------------------------
function screenMore() {
  const sc = (S.data.schema.properties || {}).compare;
  const cmp = (S.draft || cloneSettings()).compare;
  const wrap = el('section', { class: 'screen more' }, el('header', { class: 'screen-head' }, el('h1', { text: 'Ещё' })));
  if (sc) {
    let n = 0;
    const groups = Object.entries(sc.properties || {}).map(([k, s]) => {
      const items = cmp[k] || [];
      const add = el('input', { type: 'text', placeholder: 'сайт.lv', 'aria-label': 'Новая площадка', autocapitalize: 'off', spellcheck: 'false' });
      const commit = () => { const v = add.value.trim(); if (!v) return; draft().compare[k].push(v); render(); };
      add.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); });
      const first = n + 1;
      const box = el('details', { class: 'shops', 'data-k': k, open: openShops.has(k), ontoggle: (e) => { if (e.target.open) openShops.add(k); else openShops.delete(k); } },
        el('summary', {}, el('span', { text: s.title || k }), el('em', { text: items.length ? '№ ' + first + '–' + (first + items.length - 1) : 'пусто' })),
        s.description ? el('p', { class: 'fine', text: s.description }) : null,
        el('ol', {}, items.map((v, i) => el('li', {}, el('span', { class: 'n', text: String(++n) }), el('span', { class: 'shop' }, shopLogo(v), v),
          el('button', { type: 'button', class: 'mini', 'aria-label': 'Выше', disabled: i === 0, onclick: () => { const L = draft().compare[k]; [L[i - 1], L[i]] = [L[i], L[i - 1]]; render(); } }, '▲'),
          el('button', { type: 'button', class: 'mini', 'aria-label': 'Ниже', disabled: i === items.length - 1, onclick: () => { const L = draft().compare[k]; [L[i + 1], L[i]] = [L[i], L[i + 1]]; render(); } }, '▼'),
          el('button', { type: 'button', class: 'mini red', 'aria-label': 'Убрать', onclick: () => { draft().compare[k].splice(i, 1); render(); } }, '×')))),
        el('div', { class: 'add-row' }, add, el('button', { type: 'button', class: 'btn ghost small', onclick: commit }, 'Добавить')));
      return box;
    });
    wrap.append(el('div', { class: 'block' }, el('h2', { text: sc.title || 'Где сравниваем цены нового' }), sc.description ? el('p', { class: 'fine', text: sc.description }) : null, groups));
  }
  const v = S.data.version;
  const same = v && v.version === APP_VERSION;
  wrap.append(el('div', { class: 'block' }, el('h2', { text: 'v' + APP_VERSION }),
    v ? el('p', {}, same ? 'Та же, что у парсера на компьютере. ' : el('b', { text: 'На компьютере v' + v.version + ', здесь v' + APP_VERSION + '. ' }),
      'От ' + M.when(v.date) + '. ' + (v.changes || '')) : null,
    v && !same ? el('button', { type: 'button', class: 'btn blue', onclick: () => { sessionStorage.removeItem('parserss.reloadFor'); location.reload(); } }, 'Обновить приложение') : null,
    el('p', { class: 'fine', text: 'Данные проверены ' + (S.data.checkedAt ? M.when(S.data.checkedAt) : '—') + '.' })));
  if (api.isLocal()) {
    wrap.append(el('div', { class: 'block' }, el('h2', { text: 'На этом компьютере' }),
      el('p', { class: 'fine', text: 'Это то же приложение, что на телефоне. Здесь данные — из папки проекта, парсинг идёт на этом компьютере, «Сохранить» отправляет настройки на GitHub. С GitHub всё забирается само раз в минуту.' }),
      el('a', { class: 'btn ghost', href: '/classic' }, 'Прежняя страница настроек')));
    return wrap;
  }
  const a = api.auth();
  wrap.append(el('div', { class: 'block' }, el('h2', { text: 'Ключ доступа' }),
    el('p', { class: 'fine', text: 'Ключ хранится только на этом телефоне и открывает репозиторий ' + (a ? a.repo : '') + '. Потеряли телефон — удалите ключ на github.com в Settings → Developer settings → Personal access tokens.' }),
    el('button', { type: 'button', class: 'btn danger', onclick: () => { if (confirm('Удалить ключ с этого телефона? Чтобы войти снова, понадобится ключ.')) { api.clearAuth(); localStorage.removeItem(SNAP); location.reload(); } } }, 'Выйти и удалить ключ')));
  wrap.append(el('div', { class: 'block' }, el('h2', { text: 'Значок на главном экране' }),
    installBtn ? el('button', { type: 'button', class: 'btn primary', onclick: () => installBtn.prompt() }, 'Установить приложение') : null,
    el('p', { class: 'fine', text: 'iPhone: в Safari кнопка «Поделиться» → «На экран „Домой“». Android: в Chrome меню ⋮ → «Установить приложение» или «Добавить на главный экран».' })));
  return wrap;
}
const openShops = new Set(); // какие группы магазинов раскрыты — не сворачиваются при правке
let installBtn = null;
// Не глушим (без preventDefault): Chrome сам предлагает «Установить приложение», как у MyFamily и MyLove (владелец, 11.12.2026:
// «дай мне нормально скачать аппликацию»). Событие запоминаем — для кнопки «📲 Установить» в плашке и в «Ещё».
window.addEventListener('beforeinstallprompt', (e) => { installBtn = e; paintInstall(); if (S.tab === 'more') render(); });
window.addEventListener('appinstalled', () => { installBtn = null; installDone = true; paintInstall(); });

// Открыто во вкладке браузера, а не как приложение (владелец, 11.12.2026: «открывается как веб-браузер с поисковой
// строкой наверху. А мне хотелось бы, чтобы это открывалось как My Family и My Love»). Так бывает, когда телефон сделал
// простой ярлык вместо установки. На телефоне сверху плашка: есть предложение Chrome — кнопка «Установить»; приложение
// уже стоит (getInstalledRelatedApps, related_applications в manifest) — «откройте значком»; иначе — подсказка.
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isPhone = () => matchMedia('(pointer: coarse)').matches;
const IN_APP_BROWSER = /; wv\)|Telegram|FBAN|FBAV|Instagram/i.test(navigator.userAgent);
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
let installHidden = false, installDone = false, alreadyInstalled = false;
if (navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then((a) => { alreadyInstalled = a.length > 0; paintInstall(); }).catch(() => {});
function paintInstall() {
  const bar = $('#installbar');
  if (!bar) return;
  const show = !api.isLocal() && isPhone() && !isStandalone() && !installHidden;
  bar.hidden = !show;
  if (!show) return;
  const text = installDone ? 'Готово: ParserSS установлен. Дальше открывайте его значком на экране — без адресной строки.'
    : installBtn ? 'Это вкладка браузера. Установите ParserSS — будет открываться как приложение, без адресной строки, как MyFamily.'
    : alreadyInstalled ? 'ParserSS уже установлен на телефоне, а это вкладка браузера. Откройте его из списка всех приложений (значок можно перетащить на экран) или здесь: меню ⋮ → «Открыть в приложении».'
    : IN_APP_BROWSER ? 'Это встроенный браузер (Telegram и т. п.) — отсюда приложение не установить. В Telegram нажмите на ссылку долго → «Копировать», вставьте в адресную строку Chrome и откройте там.'
    : IS_IOS ? 'Чтобы открывалось как приложение: в Safari «Поделиться» → «На экран „Домой“».'
    : 'Сейчас ParserSS открыт во вкладке браузера. Чтобы был приложением: Chrome → меню ⋮ → «Установить приложение» (не «Создать ярлык»). Нет такого пункта — удалите старый ParserSS в Настройки → Приложения и откройте эту страницу снова.';
  bar.replaceChildren(el('p', { text }),
    installBtn ? el('button', { type: 'button', class: 'btn primary small', onclick: async () => {
      installBtn.prompt();
      const r = await installBtn.userChoice.catch(() => null);
      if (r && r.outcome === 'accepted') { installBtn = null; installDone = true; paintInstall(); }
    } }, '📲 Установить') : null,
    el('button', { type: 'button', class: 'x', title: 'Скрыть', 'aria-label': 'Скрыть', onclick: () => { installHidden = true; paintInstall(); } }, '×'));
}

// --- Панель снизу (sheet) ------------------------------------------------------------------------------------
function sheet(title, content, hint) {
  closeSheet(true);
  const panel = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    el('div', { class: 'sheet-head' }, el('h2', { text: title }),
      el('button', { type: 'button', class: 'round', 'aria-label': 'Закрыть', onclick: () => closeSheet() }, icon('close'))),
    content, hint ? el('p', { class: 'fine', text: hint }) : null);
  const back = el('div', { class: 'backdrop', onclick: (e) => { if (e.target === back) closeSheet(); } }, panel);
  document.body.append(back);
  document.body.classList.add('sheet-open');
  history.pushState({ sheet: 1 }, '');
  requestAnimationFrame(() => back.classList.add('show'));
}
function closeSheet(silent) {
  const b = $('.backdrop');
  if (!b) return;
  b.remove();
  document.body.classList.remove('sheet-open');
  if (!silent && history.state && history.state.sheet) history.back();
}
window.addEventListener('popstate', () => { if ($('.backdrop')) closeSheet(true); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// --- Вход ---------------------------------------------------------------------------------------------------------
function renderLogin(message) {
  clearTimeout(pollTimer);
  const token = el('input', { type: 'password', autocomplete: 'off', placeholder: 'ключ github_pat_… или ссылка-ключ', 'aria-label': 'Ключ доступа GitHub', spellcheck: 'false' });
  const repo = el('input', { type: 'text', value: api.DEFAULT_REPO, 'aria-label': 'Репозиторий', spellcheck: 'false', autocapitalize: 'off' });
  const msg = el('p', { class: 'login-msg' + (message ? ' bad' : ''), text: message || '' });
  const btn = el('button', { type: 'submit', class: 'btn primary wide' }, 'Войти');
  const form = el('form', { class: 'login-form', onsubmit: async (e) => {
    e.preventDefault();
    const a = { token: (token.value.match(PAT_RE) || [token.value.trim()])[0], repo: repo.value.trim() || api.DEFAULT_REPO }; // ключ или ссылка-ключ
    if (!a.token) { msg.textContent = 'Вставьте ключ.'; msg.className = 'login-msg bad'; return; }
    btn.disabled = true; btn.textContent = 'Проверяю ключ…';
    try {
      await api.check(a);
      api.setAuth(a);
      boot();
    } catch (err) {
      msg.textContent = err.message; msg.className = 'login-msg bad';
      btn.disabled = false; btn.textContent = 'Войти';
    }
  } },
  el('label', { class: 'field' }, el('span', { text: 'Ключ доступа GitHub' }), token),
  el('details', { class: 'repo' }, el('summary', { text: 'Репозиторий' }), repo),
  btn, msg);
  document.body.className = 'login';
  document.body.replaceChildren(el('main', { class: 'login-wrap' },
    el('div', { class: 'brand' }, el('img', { class: 'logo', src: 'icons/icon-192-v2.png', alt: '', 'aria-hidden': 'true' }), el('h1', { text: 'ParserSS' })),
    el('p', { class: 'lede', text: 'Выгодные б/у вещи с ss.com и цены нового — на телефоне.' }),
    form,
    el('details', { class: 'howto' }, el('summary', { text: 'Как получить ключ' }),
      el('ol', {},
        el('li', {}, el('a', { href: PAT_URL, target: '_blank', rel: 'noopener noreferrer', text: 'Откройте эту ссылку' }), ' и войдите в GitHub — права уже отмечены.'),
        el('li', { text: 'В «Repository access» выберите «Only select repositories» и отметьте ParserSS.' }),
        el('li', { text: 'Внизу нажмите «Generate token» и скопируйте ключ — он начинается с github_pat_.' }),
        el('li', { text: 'Вставьте ключ сюда и нажмите «Войти». Ключ хранится только на этом телефоне.' }))),
    el('p', { class: 'fine center', text: 'Данные остаются в закрытом репозитории ParserSS. Это приложение их только показывает.' })));
}

// --- Запуск ------------------------------------------------------------------------------------------------------
function shell() {
  document.body.className = '';
  const nav = el('nav', { class: 'nav', 'aria-label': 'Разделы приложения' },
    [['finds', 'Находки', 'tag'], ['sections', 'Разделы', 'list'], ['stats', 'Мои', 'chart'], ['history', 'История', 'clock'], ['more', 'Ещё', 'more']].map(([t, name, ic]) =>
      el('button', { type: 'button', 'data-tab': t, onclick: () => go(t) }, icon(ic), el('span', { text: name }))));
  document.body.replaceChildren(
    el('header', { class: 'appbar' },
      el('div', { class: 'wordmark', onclick: () => go('finds') }, el('img', { class: 'logo sm', src: 'icons/icon-192-v2.png', alt: '', 'aria-hidden': 'true' }), 'ParserSS', el('span', { class: 'ver', text: 'v' + APP_VERSION })), // номер всегда виден (владелец, 10.12.2026)
      el('span', { class: 'status', id: 'status' }),
      el('button', { type: 'button', class: 'round blue', id: 'sync', title: 'Обновить', 'aria-label': 'Обновить данные', onclick: () => { refresh(true); pollRuns(); } }, icon('refresh'))),
    el('div', { class: 'installbar', id: 'installbar', hidden: true }),
    el('main', { id: 'screen' }),
    el('div', { class: 'savebar', id: 'savebar', hidden: true },
      el('p', { text: 'Есть несохранённые изменения' }),
      el('button', { type: 'button', class: 'btn reset', onclick: () => { S.draft = null; render(); toast('Изменения отменены.'); } }, '↺ Сбросить'),
      el('button', { type: 'button', class: 'btn primary', id: 'save', onclick: saveDraft }, 'Сохранить')),
    nav,
    el('div', { class: 'toast', id: 'toast', role: 'status', 'aria-live': 'polite' }));
}
// Вход по ссылке-ключу (владелец, 10.12.2026: «почему ссылка не может являться уже ключом, чтобы я смог скачать это
// приложение себе?»): …/parserss-app/#k=github_pat_… Часть адреса после # не уходит на сервер GitHub Pages — остаётся
// в телефоне. Ключ запоминаем и сразу убираем из адреса; не подошёл — экран входа скажет об этом при первой загрузке.
const PAT_RE = /github_pat_[A-Za-z0-9_]{20,}/;
function keyFromLink() {
  const m = /^#k=(github_pat_[A-Za-z0-9_]{20,})$/.exec(location.hash);
  if (!m) return;
  api.setAuth({ token: m[1], repo: api.DEFAULT_REPO });
  history.replaceState(null, '', location.pathname + location.search + '#finds');
}
function boot() {
  if (!api.auth()) { renderLogin(); return; }
  shell();
  loadSnapshot();
  S.tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'finds';
  render();
  refresh();
  pollRuns();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && api.auth() && $('#screen')) { refresh(); pollRuns(); }
});
setInterval(() => { if (document.visibilityState === 'visible' && api.auth() && $('#screen') && !$('.backdrop')) refresh(); }, 60000);
window.addEventListener('beforeunload', (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

// На компьютере ссылки на сайты открываются в обычном браузере (как на прежней странице), без офлайн-кэша.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[target="_blank"]');
  if (!a || !api.isLocal() || !/^https:\/\//.test(a.href)) return;
  e.preventDefault();
  api.openExternal(a.href).catch(() => window.open(a.href, '_blank', 'noopener'));
});
api.init().then(() => {
  if (!api.isLocal()) {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* без офлайна */ });
    keyFromLink();
  }
  document.documentElement.classList.toggle('pc', api.isLocal());
  boot();
});
