# Project management (planned)

The current editor persists one project under `pyblocks.project` and supports portable JSON import/export. Do not change that behavior during the homepage release.

Future `projects.html` should list locally stored projects, create, rename, duplicate, delete and import/export them. Open a project with `editor.html?id=<id>`. Keep project content (workspace, manualCode, libraries, format/version) separate from repository metadata (id, name, createdAt, updatedAt). No required board identity.

Use IndexedDB for project records; localStorage remains suitable for preferences and the last opened project ID. Keep repository operations in `src/project/` and page UI separate. The editor loads and autosaves only its active project. Migration must copy and validate the existing single project before removing its old storage key. Handle multiple tabs, failed saves and deletion of open projects explicitly. Export remains a portable backup.

No implementation, account system, cloud synchronization or server is required at this stage.
