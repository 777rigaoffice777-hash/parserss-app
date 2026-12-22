// Логика данных — та же, что у страницы ParserSS на компьютере (tools/vscode-parserss/results.js, panel.js,
// parser/run.js в закрытом репозитории): выгода, метки, расписание, счётчики. Меняется там — меняется и здесь.

// Периоды раздела (владелец, 12.12.2026: «сутки, 3 дня, 5 дней и за всё время»). «Сутки» и «3 дня» парсер отбирает по дате
// объявления (у ss.com их нет — parser/ss.js periodPlan). Старые значения из настроек показываются как ближайшие новые.
export const PERIODS = [['1d', 'за сутки'], ['3d', 'за 3 дня'], ['5d', 'за 5 дней'], ['all', 'за всё время']];
const OLD_PERIODS = { today: ['1d', 'за сегодня'], 'today-2': ['3d', 'за 2 дня'], 'today-5': ['5d', 'за 5 дней'] };
export const periodKey = (p) => (OLD_PERIODS[p] ? OLD_PERIODS[p][0] : p);
export const FREQS = [['manual', 'только кнопкой'], ['1h', 'каждый час'], ['3h', 'каждые 3 часа'], ['6h', 'каждые 6 часов'], ['12h', '2 раза в день'], ['24h', 'раз в день']];
export const AT_FREQS = ['24h', '12h']; // для них важно время
export const periodName = (p) => (OLD_PERIODS[p] ? OLD_PERIODS[p][1] : (PERIODS.find(([k]) => k === p) || [])[1] || ''); // старые — для истории
export const GONE_DAYS = 5; // снятые с ss.com видны ещё 5 дней, потом скрываются

export const short = (title) => String(title || '').split(' › ').pop();
export const coll = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

export function plural(n, one = 'объявление', few = 'объявления', many = 'объявлений') {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
export const num = (n) => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
export const money = (n) => (n == null ? '' : num(n) + ' €');
export const dayMonth = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }); };
export const hm = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); };

// «сегодня в 22:05», «вчера в 12:07», «07.12 в 12:00»
export function when(iso, now = new Date()) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const day = (x) => { const c = new Date(x); c.setHours(0, 0, 0, 0); return c.getTime(); };
  const diff = Math.round((day(d) - day(now)) / 864e5);
  const t = hm(d);
  return diff === 0 ? 'сегодня в ' + t : diff === -1 ? 'вчера в ' + t : diff === 1 ? 'завтра в ' + t : dayMonth(d) + ' в ' + t;
}
export function ago(iso, now = Date.now()) {
  const m = Math.round((now - new Date(iso)) / 60000);
  if (!(m >= 0)) return '';
  if (m < 1) return 'только что';
  if (m < 60) return m + ' мин назад';
  const h = Math.round(m / 60);
  return h < 24 ? h + ' ч назад' : Math.round(h / 24) + ' дн назад';
}

// Кто запустил парсинг и где он шёл: «☁» — на серверах GitHub.
export const trigName = (r) => (r.host === 'github' ? '☁ ' : '') + (({ schedule: 'по расписанию', save: 'после сохранения', phone: 'с телефона' })[r.trigger] || 'кнопкой');

// --- Результаты ---------------------------------------------------------------------------------------------
export const VERDICT = { buy: ['брать', 'buy'], haggle: ['торговаться', 'haggle'], skip: ['не брать', 'skip'] };
export const CHECK = { new: '✓ похоже, правда новое', used: '⚠ похоже, б/у', unclear: '? не ясно, новое ли' };
// На ss.com продавец сам пишет «нов.» или «б/у» в колонке «Сост.».
export const condOf = (x) => { const k = Object.keys(x.params || {}).find((p) => /^сост/i.test(p)); return k ? String(x.params[k]) : ''; };
export const isNewCond = (x) => /^нов/i.test(condOf(x));
export const cityOf = (x) => String(x.city || '').trim();
export const pv = (x, k) => { const v = (x.params || {})[k]; return v && v !== '-' ? String(v) : ''; };
const goneVisible = (x, now) => !x.goneAt || now - Date.parse(x.goneAt) < GONE_DAYS * 864e5;

// Объём видеопамяти — всегда в ГБ (владелец, 11.12.2026: «все карты в гигабайтах»). Колонка ss.com называется
// «Обьём, Mb», а продавцы пишут кто 8, кто 8000, кто 8192. До 256 — уже гигабайты; кратное 1000 — делим на 1000,
// иначе на 1024. Меняется в одном месте — тут, и фильтр, сортировка и строка под объявлением берут уже ГБ.
const MB_KEY = /^об[ьъ]?[её]м.*\bmb\b/i;
export const GB_KEY = 'Объём, ГБ';
export function toGb(v) {
  const n = Number(String(v).replace(',', '.').replace(/[^\d.]/g, ''));
  if (!String(v).trim() || !Number.isFinite(n) || n <= 0) return String(v);
  const gb = n >= 256 ? (n % 1000 === 0 ? n / 1000 : n / 1024) : n;
  return String(Math.round(gb * 10) / 10).replace('.', ',') + ' ГБ';
}
// Объём — фильтр «от N» (владелец, 11.12.2026: «нужно объем от… от 11 гигабайт и все выше ищет»): у видеокарт «Объём, ГБ»,
// у памяти — колонка ss.com «RAM» (гигабайты). Остальные колонки — точное совпадение.
export const isMinCol = (k) => k === GB_KEY || /^ram$/i.test(k);
const numOf = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
export function colMatch(x, k, want) {
  if (!want) return true;
  const v = pv(x, k);
  if (!isMinCol(k)) return v === want;
  const a = numOf(v), b = numOf(want);
  return a != null && b != null && a >= b;
}
export function normParams(p) {
  if (!p) return p;
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    if (MB_KEY.test(k)) out[GB_KEY] = v && v !== '-' ? toGb(v) : v;
    else out[k] = v;
  }
  return out;
}

// Последний успешный запуск каждого раздела: для метки «свежее» и «спарсено … за …».
export function lastRuns(runs) {
  const out = {};
  for (const r of runs || []) for (const s of r.sections || []) if (!s.error) out[s.url] = { at: r.at, period: s.period };
  return out;
}

export function buildRows(listings, appraisals, runs, now = Date.now()) {
  const last = lastRuns(runs);
  return Object.values(listings || {}).filter((x) => goneVisible(x, now)).map((x) => {
    const a = (appraisals || {})[x.id] || null;
    const newPrice = a && Number.isFinite(Number(a.newPrice)) && Number(a.newPrice) > 0 ? Number(a.newPrice) : null;
    const save = newPrice != null && x.price != null ? newPrice - x.price : null;
    const pct = save != null ? Math.round((save / newPrice) * 100) : null;
    return { ...x, params: normParams(x.params), a, newPrice, save, pct, gone: !!x.goneAt,
      fresh: !x.goneAt && !!last[x.section] && x.firstSeenAt === last[x.section].at };
  });
}

// Колонки раздела ss.com (params) — только когда в списке один раздел: у разных разделов они разные.
export function colsFor(list) {
  if (new Set(list.map((x) => x.section)).size !== 1) return [];
  const keys = [];
  for (const x of list) for (const k of Object.keys(x.params || {})) if (!keys.includes(k)) keys.push(k);
  return keys;
}

// Модель объявления — коротко, для подсказок «Модели» под поиском (владелец, 12.12.2026: «чтобы он уже предлагал мне модели,
// которые нашёл за это количество объявлений»). Видеокарты — по чипу (RTX 5070 Ti, RX 9070 XT, Arc B580), память — тип и
// объём (DDR4 · 8 ГБ), прочее — модель из оценки до запятой или тире. Сначала по модели оценщика, иначе по тексту объявления.
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
function gpuModel(t) {
  let m = /\b(rtx|gtx|gts|gt)\s*-?\s*(\d{3,4})\s*(ti\s*super|ti|super)?(?![a-z0-9])/i.exec(t);
  if (m) return m[1].toUpperCase() + ' ' + m[2] + (m[3] ? ' ' + m[3].split(/\s+/).map(cap).join(' ') : '');
  m = /\brx\s*-?\s*(vega\s*\d{2}|\d{3,4})\s*(xtx|xt|gre)?(?![a-z0-9])/i.exec(t);
  if (m) return 'RX ' + m[1].replace(/vega\s*/i, 'Vega ') + (m[2] ? ' ' + m[2].toUpperCase() : '');
  m = /\barc\s*([ab]\d{3})\b/i.exec(t);
  if (m) return 'Arc ' + m[1].toUpperCase();
  m = /\bcmp\s*(\d+hx)\b/i.exec(t);
  return m ? 'CMP ' + m[1].toUpperCase() : null;
}
function ramModel(t) {
  const ddr = /\bDDR(\d)/i.exec(t);
  const kit = /(?<![A-Za-z0-9])(\d+)\s*[×x]\s*(\d+)\s*(?:ГБ|GB|G)(?![A-Za-zА-Яа-я])/i.exec(t), one = /(?<![A-Za-z0-9])(\d+)\s*(?:ГБ|GB)(?![A-Za-zА-Яа-я])/i.exec(t); // \b не видит конец русского «ГБ»
  const gb = kit ? kit[1] + '×' + kit[2] + ' ГБ' : one ? one[1] + ' ГБ' : '';
  return ddr ? 'DDR' + ddr[1] + (gb ? ' · ' + gb : '') : null;
}
export function modelOf(x) {
  const am = (x.a && x.a.model) || '', title = x.title || '', sec = String(x.section || '');
  if (/\/video\//.test(sec)) return gpuModel(am) || gpuModel(title);
  if (/\/ram\/|memory/.test(sec)) return ramModel(am) || ramModel(title + ' ' + Object.values(x.params || {}).join(' '));
  if (!am) return null;
  const s = am.split(/,| — | - |\(/)[0].trim();
  return s ? s.slice(0, 40) : null;
}
// Подсказки: модели в этих объявлениях и сколько раз встречается — частые первыми.
export function modelChips(rows) {
  const n = new Map();
  for (const x of rows) { const m = modelOf(x); if (m) n.set(m, (n.get(m) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1] || coll.compare(a[0], b[0]));
}

export const FIRST_DIR = { save: -1, used: 1, new: 1, city: 1 };
const VAL = { save: (x) => x.save, used: (x) => x.price, new: (x) => x.newPrice };

// Отбор и сортировка как на странице результатов: снятые всегда ниже действующих, без значения — внизу.
export function selectRows(rows, f) {
  const cols = colsFor(rows.filter((x) => !f.sec || x.section === f.sec));
  const q = (f.q || '').trim().toLowerCase();
  const list = rows.filter((x) => (!f.sec || x.section === f.sec) && (!f.fresh || x.fresh)
    && (!f.city || cityOf(x) === f.city)
    && (!f.model || modelOf(x) === f.model)
    && cols.every((k) => colMatch(x, k, (f.cols || {})[k]))
    && (!q || (x.title + ' ' + Object.values(x.params || {}).join(' ') + ' ' + (x.city || '') + ' ' + ((x.a && x.a.model) || '')).toLowerCase().includes(q)));
  let key = f.sortKey || 'save';
  if (key.startsWith('p:') && !cols.includes(key.slice(2))) key = 'save';
  const dir = key === f.sortKey ? f.sortDir || -1 : -1;
  const isText = key.startsWith('p:') || key === 'city';
  const get = key === 'city' ? (x) => cityOf(x) || null : key.startsWith('p:') ? (x) => pv(x, key.slice(2)) || null : VAL[key];
  const fresh = (a, b) => String(b.firstSeenAt).localeCompare(String(a.firstSeenAt)) || Number(b.id) - Number(a.id);
  list.sort((a, b) => {
    if (a.gone !== b.gone) return a.gone ? 1 : -1;
    const va = get(a), vb = get(b);
    if (va == null && vb == null) return fresh(a, b);
    if (va == null) return 1;
    if (vb == null) return -1;
    return (isText ? coll.compare(va, vb) : va - vb) * dir || fresh(a, b);
  });
  return { list, cols, key, dir };
}

// Счётчики раздела для «Результат (N, дешевле нового K)»: снятые не считаются.
export function countsBySection(listings, appraisals) {
  const out = {};
  for (const x of Object.values(listings || {})) {
    if (x.goneAt) continue;
    const c = out[x.section] || (out[x.section] = { n: 0, rated: 0, cheaper: 0 });
    c.n++;
    const a = (appraisals || {})[x.id];
    if (a) {
      c.rated++;
      if (a.newPrice > 0 && x.price != null && a.newPrice > x.price) c.cheaper++;
    }
  }
  return out;
}

// --- Ход парсинга на GitHub (полоска) --------------------------------------------------------------------------
// Владелец, 10.12.2026: «полоска, которая показывает, сколько процентов загрузилось и когда парсинг закончится».
// Ожидаемое время раздела — как sectionMs в parser/run.js: из его прошлого парсинга, иначе по 1,5 с на страницу.
export function sectionMs(runs, url) {
  for (let i = (runs || []).length - 1; i >= 0; i--) {
    const s = (runs[i].sections || []).find((x) => x.url === url);
    if (!s) continue;
    if (s.ms) return s.ms;
    if (runs[i].sections.length === 1 && runs[i].ms) return runs[i].ms;
    return (s.pages || 1) * 1500;
  }
  return 10000;
}
// Этапы запуска на GitHub (замерено 10.12.2026): ждать свободный сервер ~8 с, подготовка ~2 с, шаг «Парсинг» —
// запуск и git ~4 с плюс разделы, после — ~3 с, пока приложение заберёт данные. Доля — по времени:
// прошло / (прошло + осталось), поэтому проценты и «закончится в …» согласованы.
const GH = { queue: 8000, setup: 2000, git: 4000, tail: 3000 };
export const PHASE = { queue: 'ждёт свободный сервер GitHub', setup: 'GitHub готовит сервер', parse: 'парсит ss.com', save: 'сохраняет результаты' };
export function cloudProgress(run, job, workMs, now = Date.now()) {
  const created = Date.parse(run && run.createdAt) || now;
  const step = job && (job.steps || []).find((s) => s.name === 'Парсинг');
  let phase, eta;
  if (step && step.completedAt) { phase = 'save'; eta = Date.parse(step.completedAt) + GH.tail; }
  else if (step && step.startedAt) { phase = 'parse'; eta = Date.parse(step.startedAt) + GH.git + workMs + GH.tail; }
  else if (job && job.status === 'in_progress' && job.startedAt) { phase = 'setup'; eta = Date.parse(job.startedAt) + GH.setup + GH.git + workMs + GH.tail; }
  else { phase = 'queue'; eta = Math.max(created + GH.queue, now) + GH.setup + GH.git + workMs + GH.tail; }
  const left = Math.max(0, eta - now), spent = Math.max(0, now - created);
  return { phase, eta, done: Math.min(0.99, spent / Math.max(1, spent + left)) };
}
export const leftText = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s >= 3600) { const m = Math.round(s / 60); return Math.floor(m / 60) + ' ч' + (m % 60 ? ' ' + (m % 60) + ' мин' : ''); }
  return s < 60 ? s + ' с' : Math.floor(s / 60) + ' мин' + (s % 60 && s < 600 ? ' ' + (s % 60) + ' с' : '');
};

// Ход оценки цен нового (владелец, 11.12.2026: «хочу видеть, как долго его ждать… когда подгрузятся все цены нового
// товара и оценки»). Оценщик (сессия 1.Appraiser) после каждого объявления пишет data/appraise-status.json:
// { running, startedAt, updatedAt, total, done, current: { id, title, section }, finishedAt }.
// Не идёт или не обновлялся 30 минут (оценщик прервался) — null. Время на объявление — среднее по уже оценённым
// в этом заходе, до первого — 4 минуты; между записями полоска движется сама, но не дальше следующего объявления.
// Сколько площадок из колонок «Где сравниваем цены нового» оценщик реально проверил (владелец, 11.12.2026:
// «я должен понимать, насколько эффективно прошла оценка»). a.checked — { площадка: 'ok' | 'blocked' }, считаем
// по текущим колонкам: владелец добавляет и убирает площадки, «из N» меняется само.
// Подписи коротко (владелец, 11.12.2026): «LV 2,1/12 · LT+EE 0/6 · Международные 0,8/11», закрытые пока не показывать.
export const COVER = [['shopsLV', 'LV'], ['shopsLTEE', 'LT+EE'], ['shopsIntl', 'Международные']];
const host = (s) => String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
export function coverage(a, compare) {
  if (!a || !a.checked) return null;
  const ch = {};
  for (const [k, v] of Object.entries(a.checked)) ch[host(k)] = v;
  return COVER.map(([key, name]) => {
    const list = (compare && compare[key]) || [];
    return { key, name, total: list.length, ok: list.filter((s) => ch[host(s)] === 'ok').length,
      via: list.filter((s) => ch[host(s)] === 'via').length, blocked: list.filter((s) => ch[host(s)] === 'blocked').length };
  });
}
export function coverageAvg(apps, compare) {
  const all = apps.map((a) => coverage(a, compare)).filter(Boolean);
  if (!all.length) return null;
  return COVER.map(([key, name], i) => ({ key, name, total: all[0][i].total, n: all.length,
    ok: all.reduce((s, c) => s + c[i].ok, 0) / all.length, via: all.reduce((s, c) => s + (c[i].via || 0), 0) / all.length,
    blocked: all.reduce((s, c) => s + c[i].blocked, 0) / all.length }));
}
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');
// via — цену площадки видели в выдаче агрегатора (salidzini.lv), а сам сайт программы не пускает.
// Только проверенные: «LV 2,1/12». Закрытые (blocked) и «через агрегатор» (via) в данных есть, но пока не показываются.
export const coverText = (cov) => cov.map((c) => c.name + ' ' + n1(c.ok) + '/' + c.total).join(' · ');

export const APPRAISE_STALE = 30 * 60e3;
export function appraiseProgress(st, now = Date.now()) {
  if (!st || !st.running || !(st.total > 0)) return null;
  const start = Date.parse(st.startedAt), upd = Date.parse(st.updatedAt || st.startedAt);
  if (!(now - upd < APPRAISE_STALE)) return null;
  const done = Math.min(st.done || 0, st.total);
  const per = done > 0 && upd > start ? (upd - start) / done : 4 * 60e3;
  const eta = Math.max(upd + (st.total - done) * per, now + 30e3);
  const frac = Math.min(0.99, (done + Math.min(0.9, Math.max(0, now - upd) / per)) / st.total);
  return { done, total: st.total, current: st.current || null, eta, frac };
}

// --- Расписание (как parser/run.js) ---------------------------------------------------------------------------
// Время парсинга — списком часов, всегда 24 часа: поле type=time на телефоне с английским языком показывает AM/PM
// (владелец, 10.12.2026: «убери эти PM, AM… 24 часа в сутки у нас»). Время не по целому часу остаётся в списке.
export function hourOptions(v) {
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0') + ':00');
  if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v || '') && !hours.includes(v)) { hours.push(v); hours.sort(); }
  return hours;
}
// Сравнение версий «1.2.0»: >0 — a новее.
export function cmpVer(a, b) {
  const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
export function due(sec, lastAt, now = new Date()) {
  const f = (sec && sec.frequency) || '24h';
  if (f === 'manual') return false;
  const last = lastAt ? new Date(lastAt) : null;
  if (f === '24h' || f === '12h') {
    const [h, m] = String((sec && sec.dailyAt) || '12:00').split(':').map(Number);
    const slot = new Date(now);
    slot.setHours(h || 0, m || 0, 0, 0);
    if (f === '12h') { while (slot > now) slot.setHours(slot.getHours() - 12); if (now - slot >= 12 * 3600e3) slot.setHours(slot.getHours() + 12); }
    else if (slot > now) slot.setDate(slot.getDate() - 1);
    return !last || last < slot;
  }
  return !last || now - last >= Number(f.replace('h', '')) * 3600e3;
}
export function nextAt(sec, lastAt, now = new Date()) {
  const f = (sec && sec.frequency) || '24h';
  if (f === 'manual') return null;
  if (due(sec, lastAt, now)) return now.toISOString();
  if (f === '24h' || f === '12h') {
    const [h, m] = String(sec.dailyAt || '12:00').split(':').map(Number);
    const step = f === '24h' ? 24 : 12;
    const slot = new Date(now);
    slot.setHours(h || 0, m || 0, 0, 0);
    slot.setHours(slot.getHours() - 24);
    while (slot <= now) slot.setHours(slot.getHours() + step);
    return slot.toISOString();
  }
  return new Date(new Date(lastAt).getTime() + Number(f.replace('h', '')) * 3600e3).toISOString();
}
export function lastRunAtFor(runs, url) {
  for (let i = (runs || []).length - 1; i >= 0; i--) if ((runs[i].sections || []).some((s) => s.url === url)) return runs[i].at;
  return null;
}
export function lastFor(runs, url) {
  for (let i = (runs || []).length - 1; i >= 0; i--) {
    const s = (runs[i].sections || []).find((x) => x.url === url);
    if (s) return { at: runs[i].at, ...s };
  }
  return null;
}

// --- Настройки (как server.js: merge и проверка разделов) -----------------------------------------------------
// Порядок ключей — как в схеме; значения, которых нет в схеме, не теряются.
// --- Мои объявления на ss.com (data/ss-ads.json, пишет parser/myads.js) ---
// Ссылка на объявление с сайта или телефона → как в настройках; не объявление — null.
export function adLink(v) {
  let u;
  try { u = new URL(String(v).trim()); } catch { return null; }
  if (!/^((www|m)\.)?ss\.(com|lv)$/.test(u.hostname)) return null;
  const p = u.pathname.replace(/^\/msg\/(lv|en)\//, '/msg/ru/');
  return /^\/msg\/ru\/(?:[a-z0-9-]+\/)+[A-Za-z0-9=_-]+\.html$/.test(p) ? 'https://www.ss.com' + p : null;
}
// Строки вкладки: просмотры всего, прибавка к прошлому дню и по дням (bars — прибавка за каждый день замера).
export function adRows(urls, db) {
  return (urls || []).map((url) => {
    const a = ((db || {}).ads || {})[url] || {}, h = a.history || [];
    const bars = h.slice(1).map((p, i) => ({ day: p.day, n: Math.max(0, p.views - h[i].views) }));
    return { ...a, url, bars: bars.slice(-14), plus: bars.length ? bars[bars.length - 1].n : null, since: h.length > 1 ? h[h.length - 2].day : null };
  });
}

export function mergeSettings(schema, oldValues, newValues) {
  const out = {};
  for (const [g, gs] of Object.entries(schema.properties || {})) {
    const src = newValues[g] || {};
    const old = oldValues[g] && typeof oldValues[g] === 'object' ? oldValues[g] : {};
    const grp = {};
    for (const k of Object.keys(gs.properties || {})) if (k in src) grp[k] = src[k];
    for (const [k, v] of Object.entries(old)) if (!(k in grp)) grp[k] = v;
    out[g] = grp;
  }
  for (const [k, v] of Object.entries(oldValues)) if (!(k in out)) out[k] = v;
  return out;
}
const PERIOD_KEYS = [...PERIODS.map(([k]) => k), ...Object.keys(OLD_PERIODS)], FREQ_KEYS = FREQS.map(([k]) => k);
export function sectionsValid(v) {
  return Array.isArray(v) && v.every((x) => x && typeof x.title === 'string' && typeof x.url === 'string'
    && /^https:\/\/www\.ss\.com\/ru\/(?:[a-z0-9-]+\/)+$/.test(x.url) && (x.period === undefined || PERIOD_KEYS.includes(x.period))
    && (x.frequency === undefined || FREQ_KEYS.includes(x.frequency)) && (x.dailyAt === undefined || /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(x.dailyAt)));
}

// Дерево разделов ss.com (data/sscat.json) — как decode в parser/sscat-tree.js ParserSS. Версия 2 компактная:
// { v: 2, p: [[имя в адресе, название], …], r: [день, подразделы] }, подраздел — номер пары или [номер, день, подразделы].
// Разворачиваем в { nodes: { "/ru/…/": { c: [[имя, название], …] } } }; у раздела без записи глубже ничего нет.
export function decodeTree(j) {
  if (!j || typeof j !== 'object') return null;
  if (j.v !== 2) return j.nodes ? j : null;
  const nodes = {};
  const pair = (k) => j.p[Array.isArray(k) ? k[0] : k];
  const dec = (p, list) => {
    nodes[p] = { c: list.map(pair) };
    for (const k of list) if (Array.isArray(k)) dec(p + pair(k)[0] + '/', k[2]);
  };
  if (j.r) dec('/ru/', j.r[1]);
  return { at: j.at, nodes };
}
