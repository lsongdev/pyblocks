import { projects } from '../project/repository.js';
import { newProject, projectURL } from '../project/identity.js';
import { parseProject, projectFilename, projectNameFromFilename, ProjectError } from '../project/storage.js';

const messages = {
  title:['My Projects','我的项目'],
  features:['Features','功能'], boards:['Boards','开发板'],
  guide:['Guide','使用指南'], examples:['Examples','示例'], openEditor:['Open editor','打开编辑器'],
  subtitle:['Create, organize and open projects saved in this browser.','创建、管理并打开保存在当前浏览器中的项目。'],
  new:['+ New project','＋ 新建项目'], import:['Import project','导入项目'],
  search:['Search projects','搜索项目'], emptyTitle:['No projects yet','还没有项目'],
  emptyDescription:['Create a project, or import a PyBlocks JSON file.','新建项目，或导入 PyBlocks JSON 文件。'],
  noMatches:['No matching projects','没有匹配的项目'],
  localTitle:['Stored on this device','本地存储'],
  localDescription:['Projects stay in this browser and are saved automatically. Export backups before clearing site data.','项目自动保存在当前浏览器中，请在清除网站数据前导出备份。'],
  name:['Project name','项目名称'], untitled:['Untitled project','未命名项目'],
  more:['More actions','更多操作'], open:['Open','打开'], rename:['Rename','重命名'], duplicate:['Duplicate','复制'], export:['Export','导出'], remove:['Delete','删除'],
  copied:['copy','副本'], deleteConfirm:['Delete this project? Export a backup first if needed.','删除此项目？如有需要，请先导出备份。'],
  loading:['Loading projects…','正在加载项目…'],
  unavailable:['Could not access local project storage.','无法访问本地项目存储。'],
  projectNotFound:['Project no longer exists.','项目已不存在。'],
  projectConflict:['Project changed in another tab. Try again.','项目已在其他标签页修改，请重试。'],
  projectIdExists:['Project ID already exists. Try again.','项目 ID 已存在，请重试。'],
  projectNameInvalid:['Enter a name of 1–120 characters.','请输入 1–120 个字符的项目名称。'],
  projectInvalid:['Invalid PyBlocks project file.','无效的 PyBlocks 项目文件。'],
  projectUnsupported:['Unsupported project file version.','不支持的项目文件版本。'],
};
let language = 'en';
try {
  if (localStorage.getItem('pyblocks.language') === 'zh-CN') language = 'zh-CN';
} catch {}
const t = key => messages[key]?.[language === 'zh-CN' ? 1 : 0] ?? key;
const $ = id => document.getElementById(id);
const grid = $('projects');
let records = [], busy = false, loaded = false, message = '';

function renderLanguage() {
  document.documentElement.lang = language;
  document.title = t('title') + ' · PyBlocks';
  for (const element of document.querySelectorAll('[data-label]')) element.textContent = t(element.dataset.label);
  $('search').placeholder = t('search');
  $('search').setAttribute('aria-label', t('search'));
  $('language').textContent = language === 'en' ? '中' : 'EN';
  $('language').setAttribute('aria-label', language === 'en' ? '切换至中文' : 'Switch to English');
}
const editorURL = id => projectURL(id).href;
function button(key, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = t(key);
  element.disabled = busy;
  element.addEventListener('click', () => run(action));
  return element;
}
function closeMenus(except) {
  for (const menu of grid.querySelectorAll('.project-menu[open]')) {
    if (menu !== except) menu.open = false;
  }
}
document.addEventListener('click', event => {
  closeMenus(event.target.closest('.project-menu'));
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const menu = grid.querySelector('.project-menu[open]');
  if (!menu) return;
  menu.open = false;
  menu.querySelector('summary').focus();
  event.preventDefault();
});
function render() {
  const query = $('search').value.trim().toLocaleLowerCase();
  const filtered = records.filter(record => record.name.toLocaleLowerCase().includes(query));
  grid.replaceChildren();
  grid.setAttribute('aria-busy', String(busy || !loaded && !message));
  $('new').disabled = $('import').disabled = busy || !loaded;
  $('count').textContent = loaded ? (language === 'zh-CN' ? filtered.length + ' 个项目' : filtered.length + (filtered.length === 1 ? ' project' : ' projects')) : '';
  $('empty').hidden = !loaded || filtered.length !== 0;
  $('empty').querySelector('h2').textContent = query ? t('noMatches') : t('emptyTitle');
  $('empty').querySelector('p').hidden = !!query;
  $('status').textContent = message ? t(message) : !loaded && busy ? t('loading') : '';
  for (const record of filtered) {
    const card = document.createElement('article');
    card.className = 'project';
    const preview = document.createElement('a');
    preview.className = 'project-preview';
    preview.href = editorURL(record.id);
    preview.setAttribute('aria-label', t('open') + ' ' + record.name);
    // Constant illustration; project names and all other user values use textContent.
    preview.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="6" width="38" height="36" rx="5"/><path d="m16 17-7 7 7 7m16-14 7 7-7 7m-5-17-6 20"/></svg>';
    const content = document.createElement('div');
    content.className = 'project-content';
    const title = document.createElement('h2');
    const titleLink = document.createElement('a');
    titleLink.href = preview.href;
    titleLink.textContent = record.name;
    title.append(titleLink);
    const time = document.createElement('time');
    time.dateTime = new Date(record.updatedAt).toISOString();
    time.textContent = new Date(record.updatedAt).toLocaleString(language);
    const menu = document.createElement('details');
    menu.className = 'project-menu';
    const summary = document.createElement('summary');
    summary.textContent = '…';
    summary.title = t('more');
    summary.setAttribute('aria-label', t('more') + ': ' + record.name);
    const actions = document.createElement('div');
    actions.className = 'project-actions';
    actions.append(
      button('rename', async () => {
        const name = prompt(t('name'), record.name);
        if (name !== null) await projects.save({ id: record.id, name, revision: record.revision });
      }),
      button('duplicate', async () => {
        const name = prompt(t('name'), (record.name + ' ' + t('copied')).slice(0,120));
        if (name !== null) {
          const current = await projects.load(record.id);
          if (!current) throw new ProjectError('projectNotFound');
          await newProject(projects, { name, project: current.project });
        }
      }),
      button('export', async () => {
        const current = await projects.load(record.id);
        if (!current) throw new ProjectError('projectNotFound');
        const url = URL.createObjectURL(new Blob([JSON.stringify(current.project, null, 2)], {type:'application/json'}));
        const link = document.createElement('a');
        link.href = url;
        link.download = projectFilename(current.name, current.id);
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }),
      button('remove', async () => {
        if (confirm(t('deleteConfirm'))) await projects.remove(record.id);
      }));
    menu.append(summary, actions);
    menu.addEventListener('toggle', () => {
      if (menu.open) closeMenus(menu);
    });
    const heading = document.createElement('div');
    heading.className = 'project-title-row';
    heading.append(title, menu);
    content.append(heading, time);
    card.append(preview, content);
    grid.append(card);
  }
}
async function run(action = async () => {}) {
  if (busy) return;
  busy = true; message = ''; render();
  try {
    await action();
    records = await projects.list();
    loaded = true;
  } catch (error) {
    message = error instanceof ProjectError ? error.code : 'unavailable';
    // The current list may be stale after another tab deletes a project.
    try { records = await projects.list(); loaded = true; } catch { loaded = false; }
  } finally { busy = false; render(); }
}
$('new').addEventListener('click', () => run(async () => {
  const record = await newProject(projects);
  location.assign(editorURL(record.id));
}));
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => {
  const file = $('file').files[0]; $('file').value = '';
  if (!file) return;
  void run(async () => {
    const project = parseProject(await file.text());
    const name = prompt(t('name'), projectNameFromFilename(file.name).slice(0,120) || t('untitled'));
    if (name !== null) await newProject(projects, { name, project });
  });
});
$('search').addEventListener('input', render);
$('language').addEventListener('click', () => {
  language = language === 'en' ? 'zh-CN' : 'en';
  try { localStorage.setItem('pyblocks.language', language); } catch {}
  renderLanguage(); render();
});
window.addEventListener('focus', () => { void run(); });
window.addEventListener('pageshow', event => { if (event.persisted) void run(); });
renderLanguage();
void run();
