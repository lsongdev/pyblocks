# Website architecture

## Current scope

PyBlocks uses flat, static HTML entry points built by Vite. No router, backend or login is required. Keep the homepage independent of Blockly, device transports and firmware loaders.

| Path | Responsibility | Status |
| --- | --- | --- |
| `/` (`index.html`) | Product introduction, features, hardware support, guide and editor links | Implemented |
| `/editor.html` | Blocks, Python, device and project editing | Implemented |
| `/projects.html` | Local project management | Implemented |
| `/editor.html?id=<id>` | Open a specific local project | Implemented |
| `/examples.html` | Example discovery | Optional future page |
| `/firmware/` | Build-generated, checksum-verified firmware files | Existing |

The homepage links directly to both the editor and My Projects. The editor brand links back home. Opening the editor without an ID creates a readable verb-noun project in IndexedDB and redirects to its ID URL; opening with an ID loads that project. The name can change without changing the ID. There is no draft or legacy migration. Both pages depend only on the project repository, not each other's UI.

## Homepage

Use semantic HTML, scoped CSS and a small native language switcher. The homepage has no external runtime dependencies, product screenshots with unverified hardware state, or third-party asset requests. The block/Python/console preview is explicitly an illustrative example, not a running editor. Use accurate feature and board claims; STM32 USB DFU is experimental and firmware variants remain board-specific.

Both pages share the existing `pyblocks.language` and `pyblocks.theme` preference keys. The homepage defaults to English and follows the stored theme or system preference. The editor owns editing, device permission requests and connections.

## Build and deployment

Vite builds all three root-level HTML entries using `build.rolldownOptions.input`. Keep all resource paths relative to the deployment directory for custom domains and GitHub Pages subpaths. The firmware preparation and postbuild checks remain in npm scripts. Moving the editor to a same-directory file does not change the firmware path or storage origin.

Shared web utilities are installed through npm from the `lsongdev/scripts` GitHub master branch, not the live website or the npm registry. The lockfile records the reproducible installation baseline. CI checks the current master commit and installs it if newer before testing and building; no changes are written back to the repository by CI. To update the local lockfile, run `npm update @lsongdev/scripts`. Vite bundles imported modules normally for offline use.

PWA identity and scope remain `./`, while the installed app's start URL is `./editor.html`. All three HTML pages are precached, and the editor's `id` parameter is ignored for cache matching (not for application selection); no SPA navigation fallback may replace an editor request with the product homepage. Firmware remains on-demand, outside the precache. Existing installed apps may retain old manifest metadata until the browser refreshes it.

## Next steps

See [project management](projects.md) for implemented storage and integration contracts. Keep user guides and API inventories as Markdown in `docs/`; link to them from the homepage until a dedicated documentation site is useful. Do not create placeholder routes or restructure working subsystems before they are needed.

The homepage retains editor entry points in the navigation and hero; the closing primary action opens My Projects instead of creating another project.
