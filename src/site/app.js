import { html, RouterView, useLayoutEffect, useRoute, useState } from '@lsongdev/scripts/react/index.js';
import { SiteContext } from './context.js';

const github = 'https://github.com/lsongdev/pyblocks';
const guide = github + '/blob/main/docs/user-guide.md';
const languageKey = 'pyblocks.language';

function readLanguage() {
  try { return localStorage.getItem(languageKey) === 'zh-CN' ? 'zh-CN' : 'en'; }
  catch { return 'en'; }
}

export function Site({ router }) {
  const route = useRoute(router);
  const [language, setLanguage] = useState(readLanguage);
  const chinese = language === 'zh-CN';
  const manager = route.path === '/projects';
  const projectLabel = chinese ? '我的项目' : 'My Projects';
  const guideLabel = chinese ? '使用指南' : 'Guide';

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.title = manager ? projectLabel + ' · PyBlocks' : chinese
      ? 'PyBlocks — 用积木编程，让硬件动起来'
      : 'PyBlocks — Build with blocks. Run real Python.';
  }, [language, manager]);

  const fragment = route.url.hash;
  useLayoutEffect(() => {
    if (manager || !fragment) window.scrollTo(0, 0);
    else document.getElementById(fragment.slice(1))?.scrollIntoView();
  }, [fragment, manager]);

  function toggleLanguage() {
    const next = chinese ? 'en' : 'zh-CN';
    setLanguage(next);
    try { localStorage.setItem(languageKey, next); } catch {}
  }

  return html`
    <${SiteContext.Provider} value=${{ language }}>
      <header class="container topbar flex flex-between flex-center flex-wrap">
        <a class="brand flex-inline flex-center gap-10" href="#">
          <img src="./icons/logo.png" width="36" height="36" alt="" />PyBlocks
        </a>
        <nav class="site-actions flex flex-center flex-wrap" aria-label=${chinese ? '主导航' : 'Main navigation'}>
          <a href="#features">${chinese ? '功能' : 'Features'}</a>
          <a href="#boards">${chinese ? '开发板' : 'Boards'}</a>
          <a href=${router.href('/projects')} aria-current=${manager ? 'page' : null}>${projectLabel}</a>
          <a href=${guide}>${guideLabel}</a>
          <a href=${github}>GitHub</a>
          <button type="button" class="button button-secondary button-small" id="language"
            aria-label=${chinese ? 'Switch to English' : '切换至中文'} onClick=${toggleLanguage}>${chinese ? 'EN' : '中'}</button>
          <a class="button button-primary" href="./editor.html">${chinese ? '打开编辑器' : 'Open editor'}</a>
        </nav>
      </header>
      <${RouterView} router=${router} />
      <footer class="container site-footer flex flex-between flex-wrap">
        <span>PyBlocks · MIT License</span>
        <div class="flex flex-wrap gap-10">
          <a href=${guide}>${guideLabel}</a>
          <a href=${github + '/tree/main/examples'}>${chinese ? '示例' : 'Examples'}</a>
          <a href=${github}>GitHub</a>
        </div>
      </footer>
    <//>
  `;
}
