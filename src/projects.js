import { html, useCallback, useEffect, useRef, useRouter, useState } from '@lsongdev/scripts/react/index.js';
import { useApp } from './app.js';
import { confirmAction, promptAction } from './dialog.js';
import { projects } from './project/repository.js';
import { newProject, projectRoute } from './project/identity.js';
import { parseProject, projectFilename, projectNameFromFilename, ProjectError } from './project/storage.js';

const messages = {
  title:['My Projects','我的项目'],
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

function ProjectCard({ record, t, language, busy, run }) {
  const href = '#' + projectRoute(record.id);
  const updated = new Date(record.updatedAt);

  async function loadProject() {
    const current = await projects.load(record.id);
    if (!current) throw new ProjectError('projectNotFound');
    return current;
  }

  const actions = [
    ['rename', async signal => {
      const name = await promptAction(t('name'), { title: t('rename'), value: record.name, signal });
      if (name !== null) await projects.save({ id: record.id, name, revision: record.revision });
    }],
    ['duplicate', async signal => {
      const name = await promptAction(t('name'), {
        title: t('duplicate'), value: (record.name + ' ' + t('copied')).slice(0, 120), signal,
      });
      if (name !== null) {
        const current = await loadProject();
        if (!signal.aborted) await newProject(projects, { name, project: current.project });
      }
    }],
    ['export', async () => {
      const current = await loadProject();
      const url = URL.createObjectURL(new Blob([JSON.stringify(current.project, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = projectFilename(current.name, current.id);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }],
    ['remove', async signal => {
      if (await confirmAction(t('deleteConfirm') + '\n' + record.name, {
        title: t('remove'), signal, danger: true,
      })) await projects.remove(record.id);
    }],
  ];

  function chooseAction(event, action) {
    const menu = event.currentTarget.closest('details');
    menu.open = false;
    menu.querySelector('summary').focus();
    void run(action);
  }

  return html`
    <article class="card project">
      <a class="project-preview flex flex-center flex-jc-center" href=${href} aria-label=${t('open') + ' ' + record.name}>
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect x="5" y="6" width="38" height="36" rx="5" />
          <path d="m16 17-7 7 7 7m16-14 7 7-7 7m-5-17-6 20" />
        </svg>
      </a>
      <div class="project-content">
        <div class="flex flex-center flex-between gap-8">
          <h2><a href=${href}>${record.name}</a></h2>
          <details class="project-menu flex-none" name="project-actions">
            <summary class="button button-ghost" title=${t('more')} aria-label=${t('more') + ': ' + record.name}>…</summary>
            <div class="card project-actions">
              ${actions.map(([key, action]) => html`
                <button key=${key} type="button" class="button button-ghost" disabled=${busy}
                  onClick=${event => chooseAction(event, action)}>${t(key)}</button>
              `)}
            </div>
          </details>
        </div>
        <time dateTime=${updated.toISOString()}>${updated.toLocaleString(language)}</time>
      </div>
    </article>
  `;
}

export function ProjectsPage() {
  const router = useRouter();
  const { language } = useApp();
  const chinese = language === 'zh-CN';
  const t = key => messages[key]?.[chinese ? 1 : 0] ?? key;
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const lifetime = useRef(null);
  const fileInput = useRef(null);
  const grid = useRef(null);

  const run = useCallback(async action => {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      await action?.(signal);
      if (signal.aborted) return;
      setRecords(await projects.list());
      setLoaded(true);
    } catch (error) {
      if (signal.aborted) return;
      setMessage(error instanceof ProjectError ? error.code : 'unavailable');
      // Refresh records after a conflict or a deletion in another tab.
      try {
        setRecords(await projects.list());
        setLoaded(true);
      } catch {
        setLoaded(false);
      }
    } finally {
      pending.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const refresh = () => { void run(); };
    const restore = event => { if (event.persisted) refresh(); };
    const dismiss = event => {
      const menu = grid.current?.querySelector('.project-menu[open]');
      if (menu && !menu.contains(event.target)) menu.open = false;
    };
    const escape = event => {
      if (event.key !== 'Escape') return;
      const menu = grid.current?.querySelector('.project-menu[open]');
      if (!menu) return;
      menu.open = false;
      menu.querySelector('summary').focus();
      event.preventDefault();
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', restore);
    document.addEventListener('click', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', restore);
      document.removeEventListener('click', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [run]);

  async function create() {
    const record = await newProject(projects);
    router.navigate(projectRoute(record.id));
  }

  function importFile(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    void run(async signal => {
      const project = parseProject(await file.text());
      const name = await promptAction(t('name'), {
        title: t('import'), value: projectNameFromFilename(file.name).slice(0, 120) || t('untitled'), signal,
      });
      if (name !== null) await newProject(projects, { name, project });
    });
  }

  const search = query.trim().toLocaleLowerCase();
  const filtered = records.filter(record => record.name.toLocaleLowerCase().includes(search));
  const count = filtered.length;
  const countLabel = chinese ? `${count} 个项目` : `${count} ${count === 1 ? 'project' : 'projects'}`;
  const loading = !loaded && !message;
  const status = message ? t(message) : loading ? t('loading') : '';

  return html`
    <main class="container projects-page">
      <div class="projects-heading flex flex-center flex-between flex-wrap">
        <div>
          <h1>${t('title')}</h1>
          <p>${t('subtitle')}</p>
        </div>
        <div class="site-actions flex flex-center flex-wrap">
          <button type="button" class="button" id="import" disabled=${busy || !loaded}
            onClick=${() => fileInput.current.click()}>${t('import')}</button>
          <input ref=${fileInput} id="file" type="file" accept=".pyblocks.json,.json,application/json" hidden onChange=${importFile} />
          <button type="button" class="button button-primary" id="new" disabled=${busy || !loaded}
            onClick=${() => run(create)}>${t('new')}</button>
        </div>
      </div>
      <div class="projects-toolbar flex flex-center flex-between gap-10">
        <input class="input" type="search" id="search" placeholder=${t('search')} aria-label=${t('search')}
          value=${query} onInput=${event => setQuery(event.currentTarget.value)} />
        <span id="count">${loaded ? countLabel : ''}</span>
      </div>
      <p id="status" class="alert" role="status" aria-live="polite" hidden=${!status}>${status}</p>
      <div ref=${grid} id="projects" class="project-grid grid grid-3 md-grid-cols-2 sm-grid-cols-1" aria-busy=${busy || loading}>
        ${filtered.map(record => html`<${ProjectCard} key=${record.id} ...${{ record, t, language, busy, run }} />`)}
      </div>
      ${loaded && count === 0 && html`
        <section id="empty" class="projects-empty">
          <h2>${t(search ? 'noMatches' : 'emptyTitle')}</h2>
          ${!search && html`<p>${t('emptyDescription')}</p>`}
        </section>
      `}
      <aside class="projects-note">
        <strong>${t('localTitle')}</strong>
        <p>${t('localDescription')}</p>
      </aside>
    </main>
  `;
}
