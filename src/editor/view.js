import { html } from '@lsongdev/scripts/react/index.js';
import { DevicePanel } from './device-panel-view.js';
import { CodePanel } from './code-panel-view.js';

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
      <dialog id="spike-device-dialog" class="dialog" aria-labelledby="spike-device-title">
        <div class="dialog-body spike-dialog-layout">
          <div class="spike-dialog-overview">
            <header class="spike-device-summary">
              <img class="spike-device-image" src="./icons/spike-hub.svg" alt="" width="108" height="108" />
              <div class="spike-device-meta">
                <h2 id="spike-device-title">LEGO SPIKE Prime</h2>
                <p id="spike-device-version"></p>
                <p id="spike-device-protocol"></p>
                <p class="spike-device-detected"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg><span data-i18n="spikeDeviceDetected">Device detected</span></p>
              </div>
            </header>
            <section class="spike-capabilities" aria-labelledby="spike-capabilities-title">
              <h3 id="spike-capabilities-title" data-i18n="spikeCapabilitiesTitle">Available capabilities</h3>
              <ul class="spike-capability-grid">
                <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/></svg><span data-i18n="spikeFeatureMatrix">LED matrix</span></li>
                <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/></svg><span data-i18n="buttons">Buttons</span></li>
                <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7"/></svg><span data-i18n="spikeFeatureMotor">Motor control</span></li>
                <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/></svg><span data-i18n="spikeFeatureMotion">Motion sensing</span></li>
                <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="8" width="20" height="8" rx="2" transform="rotate(45 12 12)"/><path d="m8 6-2 2m6 2-2 2m6 2-2 2"/></svg><span data-i18n="spikeFeatureDistance">Distance sensor</span></li>
                <li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1.5 1.5 0 0 1 .8-2.8h2A4.2 4.2 0 0 0 21 10c0-4-4-7-9-7Z"/><circle cx="7.5" cy="10" r=".9"/><circle cx="11" cy="6.8" r=".9"/><circle cx="15.5" cy="8" r=".9"/></svg><span data-i18n="spikeFeatureColor">Color sensor</span></li>
              </ul>
              <p class="spike-capability-note" data-i18n="spikeCapabilityNote">Some capabilities require compatible external motors or sensors.</p>
            </section>
          </div>
          <div class="spike-dialog-deployment">
            <fieldset id="spike-slot-fieldset">
              <legend data-i18n="spikeSlotLabel">Program slot</legend>
              <div id="spike-device-slot" class="spike-slot-grid"></div>
            </fieldset>
            <p id="spike-device-warning" class="spike-slot-note" aria-live="polite"></p>
            <div class="dialog-footer spike-dialog-actions">
              <button id="spike-device-cancel" class="button button-secondary" type="button" data-i18n="spikeCancel">Cancel</button>
              <button id="spike-device-confirm" class="button button-primary" type="button"></button>
            </div>
          </div>
        </div>
      </dialog>
      <dialog id="library-import-dialog" aria-labelledby="library-import-title">
        <form method="dialog">
          <h2 id="library-import-title" data-i18n="libraryImportTitle">Add library files</h2>
          <p id="library-import-source"></p>
          <div id="library-import-root-field">
            <label for="library-import-root" data-i18n="libraryImportRoot">Library root in archive</label>
            <select id="library-import-root"></select>
          </div>
          <p class="firmware-hint" data-i18n="libraryImportHint">Paths are relative to the board library directory, such as /lib. Keep package folders so imports work.</p>
          <ul id="library-import-files"></ul>
          <p id="library-import-error" class="library-error" role="alert"></p>
          <div class="dialog-actions">
            <button value="cancel" data-i18n="libraryImportCancel">Cancel</button>
            <button id="library-import-confirm" class="primary" value="confirm" data-i18n="libraryImportConfirm">Add to project</button>
          </div>
        </form>
      </dialog>
      <dialog id="firmware-dialog" class="dialog" aria-labelledby="firmware-title">
        <header class="dialog-header">
          <h2 id="firmware-title" data-i18n="firmwareTitle">Install MicroPython firmware</h2>
        </header>
        <div class="dialog-body">
          <p data-i18n="firmwareIntro">Choose a device family, then connect and detect its hardware.</p>
          <section id="firmware-select-step" aria-labelledby="firmware-step-select">
            <h3 id="firmware-step-select" data-i18n="firmwareStepSelect">1. Choose and connect</h3>
            <fieldset id="firmware-family" class="firmware-families">
              <legend data-i18n="firmwareFamily">Device family</legend>
              <label class="board-card"><input type="radio" name="firmware-family" value="esp32" checked /><strong>ESP32</strong></label>
              <label class="board-card"><input type="radio" name="firmware-family" value="m5stack" /><strong>M5Stack</strong></label>
              <label class="board-card"><input type="radio" name="firmware-family" value="microbit" /><strong>Micro:bit</strong></label>
              <label class="board-card"><input type="radio" name="firmware-family" value="stm32" /><strong>STM32</strong></label>
              <label class="board-card"><input type="radio" name="firmware-family" value="raspberry" /><strong>Raspberry Pi</strong></label>
            </fieldset>
            <label for="firmware-model" data-i18n="firmwareModel">Model</label>
            <select id="firmware-model"></select>
            <p id="firmware-model-hint" class="firmware-hint"></p>
          </section>
          <section id="firmware-review" aria-labelledby="firmware-step-review" hidden>
            <h3 id="firmware-step-review" data-i18n="firmwareStepReview">2. Review and install</h3>
            <dl class="firmware-details">
              <dt data-i18n="firmwareDetectedChip">Detected chip</dt><dd id="firmware-chip"></dd>
              <dt data-i18n="firmwareDetectedCapacity">Flash capacity</dt><dd id="firmware-capacity"></dd>
              <dt data-i18n="firmwareModel">Model</dt><dd id="firmware-resolved-model"></dd>
              <dt data-i18n="firmwareImage">Firmware</dt><dd id="firmware-image"></dd>
            </dl>
            <div id="firmware-manual-capacity" hidden>
              <label for="firmware-capacity-choice" data-i18n="firmwareManualCapacity">Flash capacity (manual confirmation)</label>
              <select id="firmware-capacity-choice"></select>
              <p class="firmware-hint" data-i18n="firmwareManualHint">Could not detect capacity. Select it only from your hardware specifications.</p>
            </div>
            <div id="firmware-stm32-file" hidden>
              <label for="firmware-dfu-image" data-i18n="firmwareSTM32FileLabel">Official board-specific .dfu file</label>
              <input id="firmware-dfu-image" type="file" accept=".dfu" />
              <label><input id="firmware-dfu-confirm" type="checkbox" /> <span data-i18n="firmwareSTM32Confirm">I have verified the exact board, crystal and flash variant and selected its firmware.</span></label>
              <p class="firmware-hint" data-i18n="firmwareSTM32ReviewHint">USB DFU does not identify the exact board. File CRC and flash geometry checks cannot prove board compatibility.</p>
            </div>
            <div id="firmware-upstream" hidden>
              <a id="firmware-image-url" target="_blank" rel="noopener noreferrer" data-i18n="firmwareDownloadOriginal">Download original firmware</a>
              <label for="firmware-local-image" data-i18n="firmwareLocalImage">Use local copy (optional)</label>
              <input id="firmware-local-image" type="file" accept=".bin,.hex,.uf2" />
              <p class="firmware-hint" data-i18n="firmwareLocalHint">If automatic download is blocked, download the original image and select it here. The same SHA-256 check applies.</p>
            </div>
            <p id="firmware-match" role="status"></p>
            <button id="firmware-suggestion" type="button" hidden></button>
            <p id="firmware-capabilities" class="firmware-hint"></p>
          </section>
          <a id="firmware-more" class="firmware-more" href="https://micropython.org/download/" target="_blank" rel="noopener noreferrer"><span>No matching firmware? Browse MicroPython downloads</span><span aria-hidden="true">↗</span></a>
          <p id="firmware-warning" class="dialog-warning" data-i18n="firmwareWarning" hidden>Installation replaces the program and files on your board. Back up anything you need before continuing.</p>
          <p id="firmware-status" role="status" aria-live="polite"></p>
          <progress id="firmware-progress" max="1" aria-label="Firmware installation progress" hidden></progress>
        </div>
        <footer class="dialog-footer">
          <button id="firmware-close" class="button button-secondary" type="button" data-i18n="closeButton">Close</button>
          <button id="firmware-reselect" class="button button-secondary" type="button" data-i18n="firmwareReselect" hidden>Choose another device</button>
          <button id="firmware-connect" class="button button-primary" type="button" data-i18n="firmwareConnect">Connect board</button>
          <button id="firmware-install" class="button button-primary" type="button" data-i18n="firmwareInstall" hidden>Install firmware</button>
        </footer>
      </dialog>
      <div class="toast-stack">
        <div id="project-toast" class="toast" hidden>
          <span id="project-toast-message" role="status" aria-live="polite" aria-atomic="true"></span>
          <button id="project-toast-dismiss" type="button" data-i18n-title="closeButton" data-i18n-aria="closeButton" aria-label="Close" title="Close">×</button>
        </div>
        <div id="device-toast" class="toast" hidden>
          <span id="device-toast-message" role="status" aria-live="polite" aria-atomic="true"></span>
          <button id="device-toast-dismiss" type="button" data-i18n-title="closeButton" data-i18n-aria="closeButton" aria-label="Close" title="Close">×</button>
        </div>
      </div>
    </div>
  `;
}
