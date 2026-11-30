import { projects } from './project/repository.js';
import { newProject, projectURL } from './project/identity.js';

const id = new URLSearchParams(location.search).get('id');
if (!id) {
  try {
    const record = await newProject(projects);
    // Replace the no-ID history entry, so Back cannot create another project.
    location.replace(projectURL(record.id).href);
  } catch (error) {
    console.error('Could not create project:', error);
    document.querySelector('#editor-panels').inert = true;
    let chinese = false;
    try { chinese = localStorage.getItem('pyblocks.language') === 'zh-CN'; } catch {}
    const toast = document.querySelector('#project-toast');
    toast.hidden = false;
    toast.classList.add('error');
    document.querySelector('#project-toast-dismiss').addEventListener('click', () => { toast.hidden = true; });
    document.querySelector('#project-toast-message').textContent = chinese
      ? '无法创建项目，请检查浏览器存储权限并刷新。'
      : 'Could not create a project. Check browser storage permissions and reload.';
  }
} else {
  // One editor dependency graph: its static imports register all blocks first.
  await import('./editor/app.js');
}
