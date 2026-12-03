import { html } from '@lsongdev/scripts/react/index.js';

export function DevicePanel() {
  return html`
    <section id="device-panel" class="panel" aria-labelledby="device-label">
      <div class="panel-heading">
        <div class="device-meta">
          <h2 id="device-label" data-i18n="deviceHeading">Device</h2>
          <div class="device-identity"><span id="deployment-device" role="status"></span></div>
        </div>
        <div class="device-heading-actions" role="group" aria-labelledby="device-label">
          <button id="change-device" type="button" data-i18n-title="changeDevice" data-i18n-aria="changeDevice" title="Change device" aria-label="Change device" hidden><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/></svg></button>
          <button id="change-slot" type="button" data-i18n-title="changeSlot" data-i18n-aria="changeSlot" title="Change slot" aria-label="Change slot" hidden><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18"/></svg></button>
          <button id="serial-interrupt" type="button" data-i18n-title="serialInterruptHint" data-i18n-aria="serialInterrupt" title="Stop" aria-label="Stop" hidden disabled><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="1"/></svg></button>
          <button id="spike-stop" type="button" data-i18n-title="serialInterrupt" data-i18n-aria="serialInterrupt" title="Stop" aria-label="Stop" hidden disabled><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="1"/></svg></button>
          <button id="serial-reset" type="button" data-i18n-title="serialResetHint" data-i18n-aria="serialReset" title="Soft reset" aria-label="Soft reset" hidden disabled><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11a9 9 0 1 1 3 7M3 4v7h7"/></svg></button>
          <button id="serial-connect" type="button" title="Connect" aria-label="Connect" disabled><svg class="connect-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-10 0V8Zm5 8v5"/></svg><svg class="disconnect-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-10 0V8Zm5 8v5M3 3l18 18"/></svg></button>
          <button id="upload" type="button" data-i18n-title="flashButton" data-i18n-aria="flashButton" title="Upload and run" aria-label="Upload and run"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 5 11 7-11 7V5Z"/></svg></button>
        </div>
      </div>
      <section id="serial-panel" class="serial-panel" data-i18n-aria="serialOutput" aria-label="Console output">
        <div class="console-body">
          <button id="serial-clear" type="button" data-i18n-title="serialClear" data-i18n-aria="serialClear" title="Clear" aria-label="Clear" disabled><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg></button>
          <pre id="serial-output" data-i18n-aria="serialOutput" aria-label="Console output" tabindex="0"></pre>
        </div>
        <form id="serial-input-form" class="serial-input-form" hidden>
          <input id="serial-input" type="text" data-i18n-aria="serialInput" aria-label="Serial input"
            autocomplete="off" autocapitalize="off" spellcheck="false" disabled />
          <select id="serial-line-ending" data-i18n-aria="serialLineEnding" aria-label="Line ending" disabled>
            <option value="CR">CR</option><option value="LF">LF</option><option value="CRLF">CRLF</option>
            <option value="NONE" data-i18n="serialNoEnding">None</option>
          </select>
          <button id="serial-send" type="submit" data-i18n="serialSend" disabled>Send</button>
        </form>
      </section>
    </section>
  `;
}
