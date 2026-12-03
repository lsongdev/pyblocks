import '../blocks/index.js';
import * as Blockly from 'blockly/core';
import { faMoon, faSun } from '@fortawesome/free-solid-svg-icons';
import { pythonGenerator } from 'blockly/python';
import { createToolbox, EditorToolbox } from './toolbox.js';
import { applyLanguage, t } from '../i18n/index.js';
import { createCodePanel } from './code-panel.js';
import { procedureFlyout } from '../blocks/shared/async-procedures.js';
import { createDevicePanel } from './device-panel.js';
import { createToast } from './toast.js';
import { confirmAction } from '../dialog.js';
import { setupPanelResize } from './resize.js';
import { setupDialogs } from './dialogs.js';
import { createLibraryPanel } from './libraries.js';
import { setupBackpack } from './backpack.js';
import { createProject, parseProject, projectFilename, ProjectError } from '../project/storage.js';
import { projects } from '../project/repository.js';

let pendingExit = Promise.resolve();

export async function mountEditor(root, { projectId, signal, initialLanguage, onLanguageChange }) {
  await pendingExit;
  signal.throwIfAborted();
  let record, loadError;
  try {
    record = await projects.load(projectId);
    if (!record) throw new ProjectError('projectNotFound');
  } catch (error) { loadError = error; }
  signal.throwIfAborted();

  let language = initialLanguage;
  applyLanguage(language);
  const themeKey = 'pyblocks.theme';
  let themePreference = 'system';
  try { themePreference = localStorage.getItem(themeKey) || 'system'; } catch {}
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const theme = () => themePreference === 'system' ? (systemDark.matches ? 'dark' : 'light') : themePreference;
  const lightTheme = Blockly.Theme.defineTheme('pyblocks-light', {
    base: Blockly.Themes.Classic,
    componentStyles: { workspaceBackgroundColour: '#ffffff', toolboxBackgroundColour: '#f7f6fb', toolboxForegroundColour: '#29213e', flyoutBackgroundColour: '#f2f1fa', flyoutForegroundColour: '#29213e', flyoutOpacity: 1, scrollbarColour: '#c9c2da', scrollbarOpacity: 0.7, insertionMarkerColour: '#55448c', insertionMarkerOpacity: 0.3, cursorColour: '#55448c' },
  });
  const darkTheme = Blockly.Theme.defineTheme('pyblocks-dark', {
    base: Blockly.Themes.Classic,
    componentStyles: { workspaceBackgroundColour: '#191822', toolboxBackgroundColour: '#211f2c', toolboxForegroundColour: '#e7e5f2', flyoutBackgroundColour: '#2b2838', flyoutForegroundColour: '#e7e5f2', flyoutOpacity: 1, scrollbarColour: '#514d60', scrollbarOpacity: 0.8, insertionMarkerColour: '#b9a9ff', insertionMarkerOpacity: 0.4, cursorColour: '#e7e5f2' },
  });
  const faSvg = definition => `<svg aria-hidden="true" viewBox="0 0 ${definition.icon[0]} ${definition.icon[1]}"><path fill="currentColor" d="${definition.icon[4]}"/></svg>`;

  const workspace = Blockly.inject(root.querySelector('#workspace'), {
    media: import.meta.env.PROD ? `${import.meta.env.BASE_URL}blockly-media/` : undefined,
    toolbox: createToolbox(),
    plugins: { toolbox: EditorToolbox },
    trashcan: true,
    scrollbars: true,
    grid: { spacing: 24, length: 2, colour: '#b8bcd2' },
    theme: theme() === 'dark' ? darkTheme : lightTheme,
  });
  workspace.registerToolboxCategoryCallback('PYBLOCKS_PROCEDURE', procedureFlyout);

  function applyTheme() {
    const resolved = theme();
    root.dataset.theme = resolved;
    if (themePreference === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = resolved;
    workspace.setTheme(resolved === 'dark' ? darkTheme : lightTheme);
    const toggle = root.querySelector('#toggle-theme');
    toggle.innerHTML = faSvg(resolved === 'dark' ? faSun : faMoon);
    toggle.title = t(resolved === 'dark' ? 'themeSwitchLight' : 'themeSwitchDark');
    toggle.setAttribute('aria-label', toggle.title);
    root.querySelector('#language-icon').textContent = language === 'zh-CN' ? 'EN' : '中';
    root.querySelector('#toggle-language').title = t('languageSwitch');
    root.querySelector('#toggle-language').setAttribute('aria-label', t('languageSwitch'));
    document.querySelector('meta[name="theme-color"]').content = resolved === 'dark' ? '#171622' : '#55448c';
  }
  root.querySelector('#toggle-theme').addEventListener('click', () => {
    themePreference = theme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(themeKey, themePreference); } catch {}
    applyTheme();
  });
  root.querySelector('#toggle-language').addEventListener('click', () => setLanguage(language === 'en' ? 'zh-CN' : 'en'));
  systemDark.addEventListener('change', () => { if (themePreference === 'system') applyTheme(); }, { signal });
  applyTheme();

  const filesPanel = root.querySelector('#files-panel');
  const librariesPanel = root.querySelector('#libraries-panel');
  const libraryPanel = createLibraryPanel({ root, onChange: queueAutosave });
  function syncToolboxPanels() {
    const toolbox = workspace.getToolbox();
    const selected = toolbox.getSelectedItem()?.getId();
    filesPanel.hidden = selected !== 'files';
    librariesPanel.hidden = selected !== 'libraries';
    if (selected === 'libraries') libraryPanel.show();
    const container = filesPanel.parentElement;
    container.style.setProperty('--toolbox-width', `${toolbox.getWidth()}px`);
    const flyoutBackground = workspace.getInjectionDiv().querySelector('.blocklyFlyoutBackground');
    if (flyoutBackground) {
      const { fill, fillOpacity } = getComputedStyle(flyoutBackground);
      container.style.setProperty('--flyout-fill', fill);
      container.style.setProperty('--flyout-opacity', fillOpacity);
    }
    filesPanel.setAttribute('aria-label', t('files'));
  }

  workspace.addChangeListener(event => {
    if (!signal.aborted && event.type === Blockly.Events.TOOLBOX_ITEM_SELECT) syncToolboxPanels();
  });
  const saveProject = root.querySelector('#save-project');
  const importProject = root.querySelector('#import-project');
  const exportProject = root.querySelector('#export-project');
  const projectFile = root.querySelector('#project-file');
  const projectToast = createToast({
    element: root.querySelector('#project-toast'),
    message: root.querySelector('#project-toast-message'),
    dismiss: root.querySelector('#project-toast-dismiss'),
    translate: t,
    errors: new Set(['projectNotFound', 'projectManagedUnavailable', 'projectConflict', 'projectAutosaveFailed', 'projectNameInvalid', 'projectInvalid', 'projectUnsupported', 'backpackStorageFailed']),
    progress: new Set(['projectSaving']),
  });
  const projectName = root.querySelector('#project-name');
  projectName.value = record?.name ?? projectId;
  const codePanel = createCodePanel({
    document: root,
    generate: () => pythonGenerator.workspaceToCode(workspace),
    onChange() { devicePanel.render(); queueAutosave(); },
    downloadFile,
  });
  const devicePanel = createDevicePanel({
    root, signal,
    getSource: () => codePanel.source,
    getLibraries: () => libraryPanel.files,
  });
  let autosaveTimer;
  let ready = false, changeVersion = 0, submittedVersion = 0, savedVersion = 0;
  let pendingSave = Promise.resolve(true);
  let writeTail = Promise.resolve();

  function setProjectStatus(key) {
    if (!signal.aborted) projectToast.show(key);
  }

  function captureProject() {
    return createProject(
      Blockly.serialization.workspaces.save(workspace),
      codePanel.manualCode,
      libraryPanel.files,
      libraryPanel.dependencies,
    );
  }

  function applyProject(project, validate = true) {
    const previous = captureProject();
    const load = (candidate) => {
      Blockly.serialization.workspaces.load(candidate.workspace, workspace);
      libraryPanel.load(candidate.libraries, candidate.dependencies);
      codePanel.load(candidate.manualCode);
      devicePanel.render();
    };

    Blockly.Events.disable();
    try {
      if (validate) {
        const serializers = Blockly.registry.getAllItems(Blockly.registry.Type.SERIALIZER);
        if (Object.keys(project.workspace).some(key => !Object.hasOwn(serializers, key))) {
          throw new ProjectError('projectInvalid');
        }
        const testWorkspace = new Blockly.Workspace();
        try {
          Blockly.serialization.workspaces.load(project.workspace, testWorkspace);
        } finally {
          testWorkspace.dispose();
        }
      }
      try {
        load(project);
      } catch (error) {
        load(previous);
        throw error;
      }
      workspace.clearUndo();
    } finally {
      Blockly.Events.enable();
    }
  }

  function saveLocally() {
    clearTimeout(autosaveTimer);
    autosaveTimer = undefined;
    if (!ready || changeVersion === submittedVersion) return pendingSave;
    const version = changeVersion;
    submittedVersion = version;
    if (!record || loadError) {
      setProjectStatus(loadError instanceof ProjectError ? loadError.code : 'projectManagedUnavailable');
      submittedVersion = savedVersion;
      pendingSave = Promise.resolve(false);
      return pendingSave;
    }
    const name = projectName.value.trim();
    const project = captureProject();
    const task = writeTail.then(async () => {
      record = await projects.save({ id: projectId, name, project, revision: record.revision });
      savedVersion = version;
      // Silent autosave. Clear a recovered storage error, without hiding import feedback.
      if (savedVersion === changeVersion && ['projectAutosaveFailed', 'projectNameInvalid'].includes(projectToast.key)) projectToast.clear();
      return true;
    });
    pendingSave = task.catch(error => {
      setProjectStatus(error instanceof ProjectError ? error.code : 'projectAutosaveFailed');
      if (submittedVersion === version) submittedVersion = savedVersion;
      return false;
    });
    writeTail = pendingSave;
    return pendingSave;
  }

  function queueAutosave() {
    if (!ready) return;
    changeVersion++;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(saveLocally, 200);
  }

  function restoreProject() {
    try {
      if (loadError) throw loadError;
      applyProject(record.project);
    } catch (error) {
      loadError = error;
      record = undefined;
      applyProject(createProject({}), false);
      setProjectStatus(error instanceof ProjectError ? error.code : 'projectManagedUnavailable');
    }
  }

  function renderLanguage() {
    document.documentElement.lang = language;
    root.querySelectorAll('[data-i18n]').forEach(element => {
      element.textContent = t(element.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-title]').forEach(element => {
      element.title = t(element.dataset.i18nTitle);
    });
    root.querySelectorAll('[data-i18n-aria]').forEach(element => {
      element.setAttribute('aria-label', t(element.dataset.i18nAria));
    });
    root.querySelector('#firmware-progress').setAttribute('aria-label', t('firmwareProgress'));
    projectToast.render();
    libraryPanel.render();
    codePanel.render();
    devicePanel.renderLanguage();
  }

  function setLanguage(next) {
    const state = Blockly.serialization.workspaces.save(workspace);
    language = next;
    applyLanguage(language);
    workspace.updateToolbox(createToolbox());
    syncToolboxPanels();
    Blockly.serialization.workspaces.load(state, workspace);
    renderLanguage();
    applyTheme();
    updateCode();
    onLanguageChange(language);
  }

  function updateCode() {
    codePanel.refresh();
    devicePanel.render();
  }

  restoreProject();
  const backpackReady = setupBackpack(workspace, { signal, onError(error) {
    console.warn('Backpack storage unavailable:', error);
    setProjectStatus('backpackStorageFailed');
  } });
  projectName.addEventListener('input', queueAutosave);
  projectName.addEventListener('change', () => { void saveLocally(); });
  projectName.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) projectName.blur(); });
  saveProject.addEventListener('click', async () => {
    saveProject.disabled = true;
    setProjectStatus('projectSaving');
    try {
      // Use the same serialized save path as autosave, including revision checks.
      queueAutosave();
      if (await saveLocally()) setProjectStatus('projectSavedLocally');
    } catch {
      submittedVersion = savedVersion;
      setProjectStatus('projectAutosaveFailed');
    } finally {
      saveProject.disabled = false;
    }
  });
  workspace.addChangeListener(event => {
    if (!ready || signal.aborted || event.isUiEvent) return;
    updateCode();
    queueAutosave();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void saveLocally();
  }, { signal });
  window.addEventListener('pagehide', () => {
    void saveLocally();
    void devicePanel.close().catch(() => {});
  }, { signal });
  window.addEventListener('beforeunload', event => {
    if (savedVersion !== changeVersion) {
      event.preventDefault();
      event.returnValue = '';
    }
  }, { signal });
  const workspaceResize = new ResizeObserver(() => {
    Blockly.svgResize(workspace);
    syncToolboxPanels();
  });
  workspaceResize.observe(root.querySelector('#workspace'));
  renderLanguage();

  function downloadFile(content, type, filename) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportProject.addEventListener('click', () => {
    downloadFile(JSON.stringify(captureProject(), null, 2), 'application/json', projectFilename(projectName.value, projectId));
  });

  importProject.addEventListener('click', () => projectFile.click());
  projectFile.addEventListener('change', async () => {
    const file = projectFile.files[0];
    projectFile.value = '';
    if (!file) return;
    importProject.disabled = true;
    try {
      const project = parseProject(await file.text());
      if (signal.aborted) return;
      if (!await confirmAction(t('projectImportConfirm'), {
        title: t('projectImport'), confirmText: t('projectImport'), cancelText: t('dialogCancel'), signal,
      })) return;
      if (signal.aborted) return;
      applyProject(project);
      setProjectStatus('projectImported');
      queueAutosave();
      void saveLocally();
    } catch (error) {
      setProjectStatus(error instanceof ProjectError ? error.code : 'projectInvalid');
    } finally {
      importProject.disabled = false;
    }
  });

  // The page link is the only UI coupling. Finish pending writes on explicit navigation.
  for (const link of root.querySelectorAll('.app-brand, #my-projects')) {
    link.addEventListener('click', async event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (savedVersion === changeVersion) return;
      event.preventDefault();
      while (!signal.aborted && savedVersion !== changeVersion) {
        if (!await saveLocally()) break;
      }
      if (signal.aborted) return;
      if (savedVersion === changeVersion) location.assign(link.href);
      else if (await confirmAction(t('projectLeaveUnsaved'), {
        title: t('dialogLeave'), confirmText: t('dialogLeave'), cancelText: t('dialogCancel'), signal,
      }) && !signal.aborted) {
        savedVersion = changeVersion;
        location.assign(link.href);
      }
    });
  }

  setupDialogs({
    root, signal,
    acquireDevice: devicePanel.acquireDevice,
    releaseDevice: devicePanel.releaseDevice,
  });

  let disposeResize;
  try { disposeResize = setupPanelResize(root); }
  catch (error) { console.warn('Panel resize unavailable:', error); }

  signal.addEventListener('abort', () => {
    try { pendingExit = saveLocally(); }
    catch (error) { console.error('Could not save on leaving the editor:', error); }
    ready = false;
    libraryPanel.dispose();
    for (const dialog of root.querySelectorAll('dialog[open]')) dialog.close();
    void devicePanel.dispose().catch(error => console.warn('Device release failed:', error));
    projectToast.clear();
    workspaceResize.disconnect();
    disposeResize?.();
    workspace.dispose();
  }, { once: true });

  await backpackReady;
  signal.throwIfAborted();
  ready = true;
  root.querySelector('#editor-panels').inert = false;
}
