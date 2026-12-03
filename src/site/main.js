import 'urlpattern-polyfill';
import { render, html } from '@lsongdev/scripts/react/index.js';
import { createRouter } from '@lsongdev/scripts/navigation/router.js';
import { Site } from './app.js';
import { HomePage } from './home.js';
import { ProjectsPage } from '../projects/app.js';
import '../styles/site.css';
import '../styles/home.css';
import '../styles/projects.css';

const router = createRouter([
  ['/projects', ProjectsPage],
  // The homepage also handles ordinary section fragments such as #features.
  ['/*', HomePage],
], { hash: true });
router.start();
render(html`<${Site} router=${router} />`, document.getElementById('site'));
