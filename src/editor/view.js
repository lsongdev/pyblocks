import { html } from '@lsongdev/scripts/react/index.js';
import { DevicePanel } from './device-panel-view.js';
import { CodePanel } from './code-panel-view.js';
import { SpikeDialogView } from './spike-dialog-view.js';
import { LibraryImportView } from './library-import-view.js';
import { FirmwareDialogView } from './firmware-dialog-view.js';

export function EditorView({ root }) {
  return html`
    <div class="editor" ref=${root}>
      <header class="app-toolbar">
        <a class="app-brand" href="#">
          <img src="./icons/logo.png" width="32" height="32" alt="" />
          <strong data-i18n="title">PyBlocks</strong>
        </a>

        <nav class="app-menu" aria-label="Application">
          <a id="my-projects" href="#/projects" data-i18n="projectsTitle">My Projects</a>
          <button id="open-firmware" type="button" data-i18n="firmwareMenu" data-i18n-title="firmwareTitle" title="Install MicroPython firmware">Firmware</button>
          <button id="toggle-language" type="button" aria-label="切换语言" title="切换语言"><span id="language-icon" aria-hidden="true">中</span></button>
          <button id="toggle-theme" type="button" aria-label="切换主题" title="切换主题"></button>
        </nav>
      </header>
      <main id="editor-panels" inert>
        <section id="blocks-panel" class="panel" aria-labelledby="workspace-label">
          <div class="panel-heading">
            <div class="project-meta">
              <h1 id="workspace-label"><input id="project-name" type="text" maxlength="120" data-i18n-aria="projectNamePrompt" aria-label="Project name" autocomplete="off" spellcheck="false" /></h1>
            </div>
            <div class="code-actions project-actions">
              <button id="save-project" type="button" data-i18n-title="projectSave" data-i18n-aria="projectSave" title="Save" aria-label="Save"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></svg></button>
              <button id="import-project" type="button" data-i18n-title="projectImport" data-i18n-aria="projectImport" title="Import" aria-label="Import"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg></button>
              <button id="export-project" type="button" data-i18n-title="projectExport" data-i18n-aria="projectExport" title="Export" aria-label="Export"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg></button>
            </div>

          </div>
          <input id="project-file" type="file" accept=".pyblocks.json,.json,application/json" hidden />
          <div id="workspace">
            <section id="files-panel" class="toolbox-panel" aria-label="Files" hidden>
              <div class="device-files-actions">
                <button id="refresh-files" type="button"></button>
                <button id="add-file" type="button" data-i18n="addFile" disabled>Add File</button>
              </div>
              <input id="local-device-file" type="file" hidden />
              <p class="device-files-note" data-i18n="deviceFilesNote">File operations interrupt and restart the board program.</p>
              <p id="device-files-status" role="status"></p>
              <div class="device-files-directory">
                <button id="files-parent" type="button" data-i18n="filesParent" hidden>Up</button>
                <code id="files-path"></code>
              </div>
              <ul id="device-file-list"></ul>
            </section>
            <section id="libraries-panel" class="toolbox-panel" aria-labelledby="libraries-title" hidden>
              <div class="libraries-heading">
                <h3 id="libraries-title" data-i18n="libraries">Libraries</h3>
                <button id="add-library" type="button" data-i18n="addLibrary">Upload local file</button>
              </div>
              <input id="library-file" type="file" accept=".py,.zip,application/zip" hidden />
              <div class="library-section">
                <h4 data-i18n="libraryProjectTitle">In this project</h4>
                <p id="libraries-status" class="library-status" role="status"></p>
                <ul id="library-list"></ul>
              </div>
              <div class="library-section">
                <h4 data-i18n="libraryIndexTitle">Browse packages</h4>
                <input id="library-search" type="search" data-i18n-aria="librarySearch" aria-label="Search packages" autocomplete="off" />
                <p id="library-index-status" class="library-status" role="status"></p>
                <button id="library-index-retry" type="button" data-i18n="libraryIndexRetry" hidden>Retry</button>
                <ul id="library-index"></ul>
              </div>
            </section>
          </div>
        </section>
        <div id="panel-resizer" class="resize-handle horizontal-resize" role="separator" tabindex="0" aria-orientation="vertical" aria-controls="blocks-panel right-panels" data-i18n-aria="resizePanels" aria-label="Resize workspace and right panels"></div>
        <div id="right-panels">
          <${DevicePanel} />
          <div id="output-resizer" class="resize-handle vertical-resize" role="separator" tabindex="0" aria-orientation="horizontal" aria-controls="device-panel code-panel" data-i18n-aria="resizeOutput" aria-label="Resize device and code panels"></div>
          <${CodePanel} />
        </div>
      </main>
      <${SpikeDialogView} />
      <${LibraryImportView} />
      <${FirmwareDialogView} />
      <div class="toasts">
        <div id="project-toast" class="toast" hidden>
          <span id="project-toast-message" role="status" aria-live="polite" aria-atomic="true"></span>
          <button id="project-toast-dismiss" class="toast-dismiss" type="button" data-i18n-title="closeButton" data-i18n-aria="closeButton" aria-label="Close" title="Close">×</button>
        </div>
        <div id="device-toast" class="toast" hidden>
          <span id="device-toast-message" role="status" aria-live="polite" aria-atomic="true"></span>
          <button id="device-toast-dismiss" class="toast-dismiss" type="button" data-i18n-title="closeButton" data-i18n-aria="closeButton" aria-label="Close" title="Close">×</button>
        </div>
      </div>
    </div>
  `;
}
