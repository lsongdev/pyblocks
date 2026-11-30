# Project Python dependencies

Status: design agreed 2026-11-30; implementation pending. This document supersedes the earlier proposed in-browser library source editing workflow in [Reuse](reuse.md).

## Goal

Make third-party MicroPython modules easy to discover and attach to a project without choosing or connecting a board. The browser downloads or reads source files; the project owns a portable snapshot; ordinary Python imports refer to those files; the existing Upload and run flow deploys them with the entry program.

Keep PyBlocks a lightweight block programming environment, not a full Python IDE or package manager. Do not require a backend, a desktop helper, a Python runtime in the browser, or network connectivity on the board.

## Three entry points

Extend the existing Libraries category/panel rather than introducing another independent project-file panel.

| Action | Source | User experience |
| --- | --- | --- |
| Browse libraries (浏览库) | PyBlocks curated Registry | Open a localized library browser, browse/search available entries, inspect name, description, version, upstream source and compatibility notes, then select Add to project. |
| Import from URL (从 URL 导入) | User-provided public HTTPS source URL | Accept a direct Python source URL or a supported GitHub file-page URL. Explain that the source server must permit browser cross-origin access. Show/confirm the destination module filename and add the downloaded source. |
| Upload file (上传文件) | User's computer | Keep the existing local file picker; read a valid .py file and add it to the same list. |

All three converge on the same validation, collision handling, project mutation, autosave and library list. Use the existing visual style, compact controls, localized statuses and explicit confirmation before replacing differing files. Show the resulting filename(s), not a separate package installation state. An attached library can be removed from the project. No library source editor or new-file editor in this scope; users can author their Python externally and upload it.

No device is needed for browsing, importing, adding, removing, saving or exporting libraries.

## Registry

A curated, version-controlled static JSON catalogue in the PyBlocks repository, served with the static application. Prefer bundling the catalogue as a regular JSON import with Vite so that the existing static/PWA deployment remains simple. It is not a separate service, a search engine for all GitHub repositories, or a mirror of all upstream code. Keep actual source hosted by the respective upstream projects.

Proposed minimal schema (illustrative placeholder values, not verified downloadable entries):

```json
{
  "version": 1,
  "libraries": [
    {
      "id": "example-display",
      "name": "Example display",
      "description": {
        "en": "Example display driver",
        "zh-CN": "示例屏幕驱动"
      },
      "version": "1.0.0",
      "homepage": "https://github.com/example/display",
      "license": "MIT",
      "notes": {
        "en": "Requires machine.I2C and framebuf",
        "zh-CN": "依赖 machine.I2C 和 framebuf"
      },
      "files": [
        {
          "name": "display_driver.py",
          "url": "https://raw.githubusercontent.com/example/display/COMMIT/display_driver.py"
        }
      ]
    }
  ]
}
```

- IDs are stable and unique. Each entry describes an intentionally selected source release, with a list of one or more flat .py files needed for that library. Prefer immutable upstream commit URLs and actual release/version labels. A displayed version is descriptive, not a version-resolution algorithm.
- Preserve upstream licensing notices and attribution; verify redistribution terms, license, URLs, module names and expected imports before publishing an entry. Provide any required license text/notices with the imported source or portable project; do not rely on a homepage link alone when the license requires redistribution of notices.
- Start with a small set of genuinely usable, source-based MicroPython hardware drivers (SSD1306 is a candidate), not a huge index. Verify browser CORS and actual source content before adding entries. Do not claim a driver works on every board; firmware-provided modules do not need to be downloaded again.
- Where a curated library needs several flat source files, list those explicitly. Do not implement recursive dependency resolution, semantic-version solving, .mpy ABI selection, package directory handling, arbitrary manifest execution or automatic updates in V1. Libraries requiring unsupported layouts are out of scope.

The catalogue is deliberately simpler than mip. Reconsider compatibility with the upstream mip manifest format if concrete use cases justify it; do not invent a general package standard.

## Browser downloader and URL handling

Use normal browser fetch, without cookies or credentials, and respect CORS. Accept public HTTPS URLs only. A supported GitHub blob file-page URL can be converted to raw.githubusercontent.com; preserve the explicit ref and path. For ambiguous refs containing slashes or unsupported repository/tree URLs, request the exact Raw file URL rather than guessing. Raw URLs with query strings must not leak secrets into logs; avoid accepting credential-bearing URLs. Arbitrary HTTPS hosts are allowed only when their responses can actually be read by the browser. No CORS bypass, proxy service or GitHub token requirement.

Resolve the destination filename from the catalogue or URL, allow explicit correction where needed, and validate it before adding. Reject invalid filenames, path traversal, directories, unsupported extensions and reserved entry/runtime names (at least main.py and boot.py, case-insensitively). Apply the same rules to URL, curated, and local additions and validate again before deployment; account for existing portable projects containing names that become reserved, reporting an actionable error rather than silently dropping files.

Fetch failures, HTTP errors, CORS/network errors, empty or non-source responses (e.g. HTML login/error pages), invalid UTF-8 and oversized downloads should produce actionable localized messages. JavaScript fetch cannot reliably distinguish CORS from every network failure; explain both without asserting an unsupported cause. Choose a documented modest size limit before implementation, enforce it on downloaded bytes and local uploads, and avoid rendering or executing remote code in the browser. Source is untrusted device code: indicate its origin and let users choose only trusted libraries. Source is data until the explicit program upload/run step.

## Project snapshot and consistency

Existing portable project format v1 contains `libraries: [{name, source}]` with case-insensitive uniqueness. Keep it as the canonical deployment representation. The registry is only a discovery source: never save only an external URL or fetch dependency contents again automatically on opening/exporting/uploading a project.

Proposed import transaction:

1. Resolve candidate file(s) and fetch/read their UTF-8 source.
2. Validate all names, sizes and collisions within the candidate set and current project.
3. If a same-name file has identical contents, treat it as already added; if contents differ, require explicit replacement confirmation. Reject an invalid batch before any mutation.
4. Commit the complete set in one panel state change and use the existing project autosave path. If fetch fails or the user cancels, preserve the prior project. Guard asynchronous imports against project replacement/navigation and concurrent library changes.
5. Report success only for files actually added; storage failures must remain visible. Use the existing project export/import and duplicate behavior to carry the complete source snapshot.

Keep source/licensing notices in the source as required. If additional provenance metadata is necessary, make it optional and backward compatible in the existing library records, with a documented round-trip test; do not introduce a second library database or new project format by default. Project copies must not share mutable external source references. Removing a library from a project must not automatically delete any file on a connected device.

## Deployment and imports

Use the existing native Python import and from-import blocks. Adding a library does not automatically generate an import or new blocks. For example, adding ssd1306.py allows the user to write `from ssd1306 import SSD1306_I2C` if that class is provided by the actual upstream source.

The current `src/device/micropython.js` downloadProgram implementation writes project libraries first (to a library directory found in sys.path on directory-capable devices, or the flat filesystem otherwise) and then writes main.py. Preserve this sequence and the current upload/run interface. No direct installation action from the library browser. Do not introduce a second serial implementation or install mip on the device. A failed dependency write must not proceed as if the new main.py was deployed; the existing filesystem path is not a transactional rollback mechanism.

SPIKE slot deployment does not support project libraries in the current path; keep its explicit unsupported error. Do not silently omit libraries. No device discovery, firmware installation, class blocks or custom Blockly block registration changes are required.

## Implementation plan (Codex handoff)

1. Audit `src/editor/libraries.js`, the Libraries panel markup, translations, `src/project/storage.js`, and existing device upload tests. Extract a shared add/replace validation path if useful, keeping the existing local upload behavior.
2. Add the static catalogue and a small browser-only URL/source loader with injectable fetch for tests. Validate the initial curated entries against upstream source, license and browser CORS. Keep fetching independent of serial/device APIs.
3. Add the library browser and URL-import UI; route curated, remote and local source through the common project mutation path. Handle pending, failure, cancellation, empty catalogue, duplicates and replacement. Preserve the existing library panel layout.
4. Verify autosave, portable round trips, offline use of attached files, and upload ordering; update user guide and localized messages. Keep the dependency feature independent of Backpack.

### Acceptance checklist

- Browse curated entries, add a single file or explicit multi-file entry without any attached board; all files appear in the current project.
- Add a GitHub Raw URL, supported GitHub blob URL, and arbitrary CORS-enabled HTTPS URL; the selected filename is importable. A blocked/unreachable URL, invalid source or partial download leaves the project unchanged.
- Upload a local .py file; invalid, reserved and conflicting filenames receive consistent treatment for all entry points. Cancel replacement without losing existing contents.
- Refresh, reopen, duplicate, export and reimport the project: exact attached source contents survive and no remote fetch is required to use them. A different project has no implicit libraries.
- Confirm dependencies are sent before main.py through existing MicroPython deployment; verify explicit failure for unsupported SPIKE library uploads. Test at least one real MicroPython device separately.
- Add automated tests for catalogue schema, URL normalization, validation, mocked fetch/error paths, collision/batch atomicity, stale async operations, project serialization and upload ordering. Run npm test and the existing build/deployment CI. Browser interaction and real-device validation are separate from CI.

## References

[ViperIDE package manager source](https://github.com/vshymanskyy/ViperIDE/blob/main/src/package_mgr.js) (MIT): browser-side index retrieval, GitHub URL normalization and file downloading are relevant precedents; its direct installation, recursive dependencies, cross-origin proxy and device/MPY handling are not requirements for PyBlocks. If code is copied, preserve the applicable MIT copyright and license notice.

[MicroPython package management](https://docs.micropython.org/en/latest/reference/packages.html): mip and official package formats are useful reference material, not runtime dependencies for the browser implementation.

Existing internal paths: `src/editor/libraries.js`, `src/project/storage.js`, `src/project/repository.js`, `src/device/micropython.js`.
