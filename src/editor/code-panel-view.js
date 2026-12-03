import { html } from '@lsongdev/scripts/react/index.js';

export function CodePanel() {
  return html`
    <section id="code-panel" class="panel" aria-labelledby="code-label">
      <div class="panel-heading">
        <h2 id="code-label" data-i18n="codeHeading">Code</h2>
        <div class="code-actions">
          <button id="use-block-code" type="button" data-i18n="useGeneratedCode" hidden>Use generated code</button>
          <button id="download" type="button" data-i18n-title="downloadHint" data-i18n="downloadButton">Download</button>
          <button id="toggle-code" type="button" aria-expanded="true" aria-controls="code-body">Collapse</button>
        </div>
      </div>
      <div id="code-body">
        <p id="code-error" role="status"></p>
        <textarea id="python" aria-labelledby="code-label" spellcheck="false"
          autocapitalize="off" autocomplete="off" wrap="off"></textarea>
      </div>
    </section>
  `;
}
