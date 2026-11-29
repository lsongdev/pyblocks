# Website architecture

## Current scope

PyBlocks uses flat, static HTML entry points built by Vite. No router, backend or login is required. Keep the homepage independent of Blockly, device transports and firmware loaders.

| Path | Responsibility | Status |
| --- | --- | --- |
| `/` (`index.html`) | Product introduction, features, hardware support, guide and editor links | Implemented |
| `/editor.html` | Blocks, Python, device and project editing | Implemented |
| `/projects.html` | Local project management | Planned |
| `/editor.html?id=<id>` | Open a specific project | Planned; not interpreted yet |
| `/examples.html` | Example discovery | Optional future page |
| `/firmware/` | Build-generated, checksum-verified firmware files | Existing |

The homepage links straight to the editor. The editor brand links back home. It restores the current project with the same `pyblocks.project` localStorage key. There is no empty projects page or forced board selection.

## Homepage

Use semantic HTML, scoped CSS and a small native language switcher. The homepage has no external runtime dependencies, product screenshots with unverified hardware state, or third-party asset requests. The block/Python/console preview is explicitly an illustrative example, not a running editor. Use accurate feature and board claims; STM32 USB DFU is experimental and firmware variants remain board-specific.

Both pages share the existing `pyblocks.language` and `pyblocks.theme` preference keys. The homepage defaults to English and follows the stored theme or system preference. The editor owns editing, device permission requests and connections.

## Build and deployment

Vite builds both root-level HTML entries using `build.rolldownOptions.input`. Keep all resource paths relative to the deployment directory for custom domains and GitHub Pages subpaths. The firmware preparation and postbuild checks remain in npm scripts. Moving the editor to a same-directory file does not change the firmware path or storage origin.

PWA identity and scope remain `./`, while the installed app's start URL is `./editor.html`. Both HTML pages are precached; no SPA navigation fallback may replace an editor request with the product homepage. Firmware remains on-demand, outside the precache. Existing installed apps may retain old manifest metadata until the browser refreshes it.

## Next steps

See [project management design](projects.md). Keep user guides and API inventories as Markdown in `docs/`; link to them from the homepage until a dedicated documentation site is useful. Do not create placeholder routes or restructure working subsystems before they are needed.
