import 'urlpattern-polyfill';
import { render, html, lazy } from '@lsongdev/scripts/react/index.js';
import { createRouter } from '@lsongdev/scripts/navigation/router.js';
import { App } from './app.js';
import { HomePage } from './home.js';
import { ProjectsPage } from './projects/page.js';
import './styles/site.css';
import './styles/home.css';
import './styles/projects.css';

const EditorPage = lazy(() => import('./editor/page.js'));
const router = createRouter([
  ['/editor', EditorPage],
  ['/projects', ProjectsPage],
  // The homepage also handles ordinary section fragments such as #features.
  ['/*', HomePage],
], { hash: true });
router.start();
render(html`<${App} router=${router} />`, document.getElementById('site'));
