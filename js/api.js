// Доступ к закрытому репозиторию ParserSS через GitHub API. Ключ (fine-grained token владельца) хранится только
// на этом телефоне, в памяти браузера (localStorage). В коде приложения нет ни данных, ни ключей: всё читается
// из закрытого репозитория по ключу.
const API = 'https://api.github.com';
export const DEFAULT_REPO = '777rigaoffice777-hash/ParserSS';
export const WORKFLOW = 'parse.yml';
const KEY = 'parserss.auth';

export class ApiError extends Error {
  constructor(kind, text, status) { super(text); this.kind = kind; this.status = status; }
}

export function auth() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || 'null'); return a && a.token ? a : null; } catch { return null; }
}
export const setAuth = (a) => localStorage.setItem(KEY, JSON.stringify(a));
export const clearAuth = () => localStorage.removeItem(KEY);

async function gh(path, { method = 'GET', accept = 'application/vnd.github+json', body, cache, a = auth() } = {}) {
  if (!a) throw new ApiError('auth', 'Нужен ключ доступа.', 0);
  let res;
  try {
    res = await fetch(API + path, {
      method, cache,
      headers: { Authorization: 'Bearer ' + a.token, Accept: accept, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('net', 'Нет связи с GitHub. Проверьте интернет.', 0);
  }
  if (res.status === 401) throw new ApiError('auth', 'Ключ не подошёл или истёк. Создайте новый ключ и войдите снова.', 401);
  return res;
}
const repoPath = (a = auth()) => '/repos/' + a.repo;

// Проверка ключа при входе: есть ли доступ к репозиторию.
export async function check(a) {
  const r = await gh(repoPath(a), { a, cache: 'no-store' });
  if (r.status === 404 || r.status === 403) throw new ApiError('repo', 'Ключ не открывает репозиторий ' + a.repo + '. При создании ключа в «Repository access» выберите его.', r.status);
  if (!r.ok) throw new ApiError('http', 'GitHub ответил ' + r.status + '.', r.status);
  return r.json();
}

// Последний коммит ветки main: изменился — значит, есть новые данные.
export async function headSha() {
  const r = await gh(repoPath() + '/commits/main', { accept: 'application/vnd.github.sha', cache: 'no-store' });
  if (!r.ok) throw new ApiError(r.status === 404 ? 'repo' : 'http', r.status === 404 ? 'Нет доступа к репозиторию ' + auth().repo + '.' : 'GitHub ответил ' + r.status + '.', r.status);
  return (await r.text()).trim();
}

const stripBom = (s) => (s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s);
// Файл JSON на коммите ref (по номеру коммита ответ не меняется — браузер может его кэшировать). Нет файла — null.
export async function json(path, ref) {
  const r = await gh(repoPath() + '/contents/' + path + '?ref=' + encodeURIComponent(ref), { accept: 'application/vnd.github.raw+json' });
  if (r.status === 404) return null;
  if (!r.ok) throw new ApiError('http', 'Не прочитался ' + path + ': GitHub ответил ' + r.status + '.', r.status);
  return JSON.parse(stripBom(await r.text()));
}

// Base64 ⇄ UTF-8 (в файлах кириллица).
function b64decode(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function b64encode(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// Свежая версия файла с GitHub вместе с её sha — для записи поверх.
export async function fileWithSha(path) {
  const r = await gh(repoPath() + '/contents/' + path + '?ref=main', { cache: 'no-store' });
  if (!r.ok) throw new ApiError('http', 'Не прочитался ' + path + ': GitHub ответил ' + r.status + '.', r.status);
  const j = await r.json();
  return { sha: j.sha, text: stripBom(b64decode(j.content)) };
}

// Записать файл одним коммитом. sha — версия, поверх которой пишем: если на GitHub уже другая — 409.
export async function writeFile(path, text, sha, message) {
  const r = await gh(repoPath() + '/contents/' + path, { method: 'PUT', body: { message, content: b64encode(text), sha, branch: 'main' } });
  if (r.status === 409 || r.status === 422) throw new ApiError('conflict', 'Файл на GitHub успел измениться.', r.status);
  if (r.status === 403 || r.status === 404) throw new ApiError('perm', 'У ключа нет права записи: при создании ключа нужно «Contents: Read and write».', r.status);
  if (!r.ok) throw new ApiError('http', 'GitHub не сохранил: ответ ' + r.status + '.', r.status);
  return r.json();
}

// Парсинг на серверах GitHub: sections — ссылки разделов (пусто — все сохранённые).
export async function dispatch(sections, trigger = 'phone') {
  const r = await gh(repoPath() + '/actions/workflows/' + WORKFLOW + '/dispatches', { method: 'POST',
    body: { ref: 'main', inputs: { sections: (sections || []).join(' '), trigger } } });
  if (r.status === 403 || r.status === 404) throw new ApiError('perm', 'У ключа нет права запускать парсинг: при создании ключа нужно «Actions: Read and write».', r.status);
  if (!r.ok) throw new ApiError('http', 'GitHub не запустил парсинг: ответ ' + r.status + '.', r.status);
}

// Задание запуска на GitHub: его шаги с временем начала и конца — для полоски хода парсинга.
export async function runJob(id) {
  const r = await gh(repoPath() + '/actions/runs/' + id + '/jobs', { cache: 'no-store' });
  if (!r.ok) return null;
  const j = ((await r.json()).jobs || [])[0];
  return j ? { status: j.status, startedAt: j.started_at,
    steps: (j.steps || []).map((s) => ({ name: s.name, status: s.status, startedAt: s.started_at, completedAt: s.completed_at })) } : null;
}

// Последние запуски парсера на GitHub.
export async function runs() {
  const r = await gh(repoPath() + '/actions/workflows/' + WORKFLOW + '/runs?per_page=5', { cache: 'no-store' });
  if (!r.ok) return [];
  return ((await r.json()).workflow_runs || []).map((x) => ({ id: x.id, status: x.status, conclusion: x.conclusion,
    createdAt: x.created_at, startedAt: x.run_started_at, updatedAt: x.updated_at, url: x.html_url, event: x.event, title: x.display_title }));
}
