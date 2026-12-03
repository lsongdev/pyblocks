import { html } from '@lsongdev/scripts/react/index.js';

export function LibraryImportView() {
  return html`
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
  `;
}
