import { t } from '../i18n/index.js';
import { confirmAction } from '../dialog.js';
import {
  LibraryError, decodeLibrarySource, dependenciesAfterImport, libraryPathError,
  maxLibraryFileBytes, planLibraryImport, removeLibraryDependency, ungroupedLibraryPaths,
} from '../project/libraries.js';
import { archiveRoots, defaultArchiveRoot, pythonEntries, relativeToRoot, selectedByDefault } from '../libraries/archive.js';
import { listZip } from '../libraries/zip.js';
import { curatedPackages, loadCuratedPackageFiles, loadPackageFiles, loadPackageIndex } from '../libraries/micropython-index.js';

const maxArchiveBytes = 8 * 1024 * 1024;

function errorMessage(error) {
  if (!(error instanceof LibraryError)) return t('libraryReadFailed');
  const paths = error.paths.join(', ');
  if (error.code === 'libraryHttpFailed') return t(error.code, error.detail);
  return paths ? `${t(error.code)} ${paths}` : t(error.code);
}

function element(tag, properties = {}, children = []) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

// Lets the user confirm destination paths before local files are added.
function createImportDialog(root) {
  const dialog = root.querySelector('#library-import-dialog');
  const source = root.querySelector('#library-import-source');
  const rootField = root.querySelector('#library-import-root-field');
  const rootSelect = root.querySelector('#library-import-root');
  const list = root.querySelector('#library-import-files');
  const error = root.querySelector('#library-import-error');
  const confirm = root.querySelector('#library-import-confirm');
  let rows = [];

  function validate() {
    const selected = rows.filter(row => row.checkbox.checked);
    for (const row of rows) {
      const code = row.checkbox.checked ? libraryPathError(row.input.value) : undefined;
      row.message.textContent = code ? t(code) : '';
      row.input.setAttribute('aria-invalid', String(Boolean(code)));
    }
    confirm.disabled = !selected.length || selected.some(row => libraryPathError(row.input.value));
  }

  function renderRows(candidates, root) {
    rows = [];
    list.replaceChildren();
    for (const candidate of candidates) {
      const path = relativeToRoot(candidate.path, root);
      if (path === undefined) continue;
      const checkbox = element('input', { type: 'checkbox', checked: selectedByDefault(path) });
      const input = element('input', { type: 'text', value: path, spellcheck: false, autocomplete: 'off' });
      input.setAttribute('aria-label', t('libraryImportPath', candidate.path));
      checkbox.setAttribute('aria-label', t('libraryImportInclude', candidate.path));
      const message = element('small', { className: 'library-error' });
      checkbox.addEventListener('change', validate);
      input.addEventListener('input', validate);
      rows.push({ candidate, checkbox, input, message });
      list.append(element('li', {}, [checkbox, element('div', {}, [input, message])]));
    }
    validate();
  }

  // Resolves to [{candidate, name}] or null when canceled.
  return function choose({ title, candidates, archive }) {
    source.textContent = title;
    error.textContent = '';
    rootField.hidden = !archive;
    const paths = candidates.map(candidate => candidate.path);
    const root = archive ? defaultArchiveRoot(paths) : '';
    rootSelect.replaceChildren(...archiveRoots(archive ? paths : []).map(value =>
      element('option', { value, textContent: value ? `${value}/` : t('libraryImportArchiveRoot'), selected: value === root })));
    rootSelect.onchange = () => renderRows(candidates, rootSelect.value);
    renderRows(candidates, root);
    return new Promise(resolve => {
      dialog.addEventListener('close', () => {
        resolve(dialog.returnValue === 'confirm'
          ? rows.filter(row => row.checkbox.checked).map(row => ({ candidate: row.candidate, name: row.input.value }))
          : null);
      }, { once: true });
      dialog.returnValue = '';
      dialog.showModal();
    });
  };
}

export function createLibraryPanel({ root, onChange }) {
  const input = root.querySelector('#library-file');
  const addButton = root.querySelector('#add-library');
  const list = root.querySelector('#library-list');
  const status = root.querySelector('#libraries-status');
  const search = root.querySelector('#library-search');
  const indexStatus = root.querySelector('#library-index-status');
  const indexRetry = root.querySelector('#library-index-retry');
  const indexList = root.querySelector('#library-index');
  const chooseFiles = createImportDialog(root);
  let files = [];
  let dependencies = [];
  const expanded = new WeakSet();
  const ungroupedDisclosure = {};
  let message;
  let generation = 0;
  let busy = false;
  let controller = new AbortController();
  let index = { state: 'idle', packages: [], error: undefined };

  function setMessage(next) {
    message = next;
    render();
  }

  // Applies a staged batch atomically, after explicit confirmation for differing existing files.
  async function commit(incoming, metadata, signal, started) {
    const plan = planLibraryImport(files, incoming);
    if (plan.replaced.length && !await confirmAction(t('libraryReplace', plan.replaced.join('\n')), {
      title: t('dialogReplace'), confirmText: t('dialogReplace'), cancelText: t('dialogCancel'), signal, danger: true,
    })) {
      if (!signal.aborted && started === generation) setMessage(undefined);
      return;
    }
    if (signal.aborted || started !== generation) return;
    const next = dependenciesAfterImport(dependencies, {
      ...metadata, files: [...new Set(incoming.map(file => file.name))],
    }, plan.replaced);
    if (next === dependencies) {
      setMessage(() => t('libraryUnchanged'));
      return;
    }
    files = plan.files;
    dependencies = next;
    generation++;
    onChange();
    setMessage(undefined);
  }

  // Runs one asynchronous import; a replaced project or another change discards its result.
  async function run(metadata, work) {
    if (busy) return;
    busy = true;
    const started = generation;
    const { signal } = controller;
    setMessage(() => t('libraryWorking'));
    try {
      const incoming = await work(signal);
      if (started !== generation || signal.aborted) return;
      if (!incoming) {
        setMessage(undefined);
        return;
      }
      await commit(incoming, metadata, signal, started);
    } catch (error) {
      if (started !== generation || signal.aborted) return;
      setMessage(() => errorMessage(error));
    } finally {
      busy = false;
      render();
    }
  }

  async function importLocal(file) {
    if (file.size > maxArchiveBytes) throw new LibraryError('libraryTooLarge', [file.name]);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const archive = /\.zip$/i.test(file.name);
    const candidates = archive
      ? pythonEntries(listZip(bytes))
      : [{ path: file.name, size: bytes.length, read: async () => bytes }];
    if (!candidates.length) throw new LibraryError('libraryArchiveEmpty');
    const selected = await chooseFiles({ title: file.name, candidates, archive });
    if (!selected) return null;
    const incoming = [];
    for (const { candidate, name } of selected) {
      if (candidate.size > maxLibraryFileBytes) throw new LibraryError('libraryTooLarge', [candidate.path]);
      incoming.push({ name, source: decodeLibrarySource(await candidate.read(), candidate.path) });
    }
    return incoming;
  }

  async function loadIndex() {
    if (index.state === 'loading' || index.state === 'ready') return;
    index = { state: 'loading', packages: [] };
    render();
    try {
      index = { state: 'ready', packages: await loadPackageIndex() };
    } catch (error) {
      index = { state: 'failed', packages: [], error };
    }
    render();
  }

  function removeDependency(dependency) {
    if (busy) return;
    ({ libraries: files, dependencies } = removeLibraryDependency(files, dependencies, dependency));
    generation++;
    setMessage(undefined);
    onChange();
  }

  function dependencyButton(name, dependency, add) {
    const action = dependency ? 'libraryRemove' : 'libraryAdd';
    const button = element('button', { type: 'button', textContent: t(action), disabled: busy });
    button.setAttribute('aria-label', t(dependency ? 'libraryRemoveDependency' : 'libraryAddPackage', name));
    button.addEventListener('click', dependency ? () => removeDependency(dependency) : add);
    return button;
  }

  function renderIndex() {
    const query = search.value.trim().toLowerCase();
    search.placeholder = t('librarySearch');
    indexRetry.hidden = index.state !== 'failed';
    const matches = [...curatedPackages, ...index.packages]
      .map(item => ({ ...item, source: item.source ?? 'micropython' }))
      .filter(item => !query || item.name.toLowerCase().includes(query) || item.description.toLowerCase().includes(query));
    indexStatus.textContent = index.state === 'loading' ? t('libraryIndexLoading')
      : index.state === 'failed' ? errorMessage(index.error)
      : index.state === 'ready' && !matches.length ? t('libraryIndexEmpty') : '';
    indexList.replaceChildren(...matches.map(item => {
      const dependency = dependencies.find(entry => entry.source === item.source && entry.name === item.name);
      const name = element('strong', { textContent: item.name });
      const heading = item.homepage ? element('a', {
        href: item.homepage, target: '_blank', rel: 'noopener noreferrer',
      }, [name]) : name;
      const info = element('div', { className: 'library-package-info' }, [
        heading, ' ',
        element('small', { textContent: [dependency?.version ?? item.version, item.license].filter(Boolean).join(' · ') }),
      ]);
      if (item.description) info.append(element('p', { textContent: item.description }));
      const action = dependencyButton(item.name, dependency, () => void run(
        { source: item.source, name: item.name, version: item.version },
        signal => item.source === 'curated'
          ? loadCuratedPackageFiles(item, { signal })
          : loadPackageFiles(item.name, item.version, { signal }),
      ));
      return element('li', {}, [info, action]);
    }));
  }

  function render() {
    const text = typeof message === 'function' ? message() : message ? t(message) : '';
    status.textContent = text || (files.length === 0 ? t('librariesEmpty') : '');
    addButton.disabled = busy;
    const ungrouped = ungroupedLibraryPaths(files, dependencies);
    const groups = ungrouped.length ? [...dependencies, {
      name: t('libraryUngrouped'), files: ungrouped, source: 'local',
    }] : dependencies;
    list.replaceChildren(...groups.map(dependency => {
      const count = dependency.files.length;
      const meta = dependency.version ?? t('libraryLocal');
      const summary = element('summary', {}, [
        element('strong', { textContent: dependency.name }), ' ',
        element('small', { textContent: `${meta} · ${t(count === 1 ? 'libraryOneFile' : 'libraryFileCount', count)}` }),
      ]);
      const paths = element('ul', { className: 'library-dependency-files' }, dependency.files.map(path =>
        element('li', {}, [element('code', { textContent: path })])));
      const disclosure = dependencies.includes(dependency) ? dependency : ungroupedDisclosure;
      const details = element('details', { open: expanded.has(disclosure) }, [summary, paths]);
      details.addEventListener('toggle', () => {
        if (details.open) expanded.add(disclosure);
        else expanded.delete(disclosure);
      });
      return element('li', {}, [details, dependencyButton(dependency.name, dependency)]);
    }));
    renderIndex();
  }

  addButton.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (file) void run({ source: 'local', name: file.name }, () => importLocal(file));
  });
  search.addEventListener('input', renderIndex);
  indexRetry.addEventListener('click', () => void loadIndex());

  return {
    get files() { return files; },
    get dependencies() { return dependencies; },
    load(nextFiles, nextDependencies) {
      controller.abort();
      controller = new AbortController();
      files = nextFiles;
      dependencies = nextDependencies ?? [];
      expanded.delete(ungroupedDisclosure);
      generation++;
      message = undefined;
      render();
    },
    show() { void loadIndex(); },
    dispose() { controller.abort(); },
    render,
  };
}
