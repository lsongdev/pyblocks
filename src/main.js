import { html, useEffect, useLayoutEffect, useRef, useRouter, useState } from '@lsongdev/scripts/react/index.js';
import { projects } from './project/repository.js';
import { newProject, projectRoute } from './project/identity.js';
import { EditorView } from './editor/view.js';
import { useSite } from './site/context.js';
import './styles/editor.css';

function EditorWorkspace({ id, language, changeLanguage, onError }) {
  const root = useRef(null);
  const callbacks = useRef({ language, changeLanguage, onError });
  callbacks.current = { language, changeLanguage, onError };

  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const element = root.current;
    import('./editor/app.js').then(({ mountEditor }) =>
      mountEditor(element, {
        projectId: id,
        initialLanguage: callbacks.current.language,
        signal,
        onLanguageChange: next => callbacks.current.changeLanguage(next),
      }),
    ).catch(error => {
      if (!signal.aborted) callbacks.current.onError(error);
    });
    return () => controller.abort();
  }, [id]);

  return html`<${EditorView} root=${root} />`;
}

export default function EditorPage({ query: { id } }) {
  const router = useRouter();
  const { language, changeLanguage } = useSite();
  const [failedId, setFailedId] = useState(null);
  const chinese = language === 'zh-CN';

  function fail(error) {
    console.error(error);
    setFailedId(id);
  }

  useEffect(() => {
    if (id) return;
    let active = true;
    newProject(projects).then(record => {
      if (active && router.current.path === '/editor' && !router.current.query.id) router.navigate(projectRoute(record.id), { replace: true });
    }).catch(error => { if (active) fail(error); });
    return () => { active = false; };
  }, [id, router]);

  if (failedId === id) {
    const message = id
      ? (chinese ? '无法启动编辑器，请刷新后重试。' : 'Could not start the editor. Reload to try again.')
      : (chinese ? '无法创建项目，请检查浏览器存储权限并刷新。' : 'Could not create a project. Check browser storage permissions and reload.');
    return html`<main class="container"><p role="alert" class="alert alert-danger">${message}</p><a href="#/projects">${chinese ? '我的项目' : 'My Projects'}</a></main>`;
  }

  return id
    ? html`<${EditorWorkspace} key=${id} id=${id} language=${language} changeLanguage=${changeLanguage} onError=${fail} />`
    : html`<main class="container" aria-busy="true"><p role="status">${chinese ? '正在创建项目…' : 'Creating project…'}</p></main>`;
}
