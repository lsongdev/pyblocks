import { html } from '@lsongdev/scripts/react/index.js';

export function FirmwareDialogView() {
  return html`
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
  `;
}
