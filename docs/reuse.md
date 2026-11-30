# Reuse: block snippets and Python files

Status: design agreed 2026-11-30; official Backpack integration implemented, browser acceptance pending. Python file workflow remains planned.

## Two independent near-term tracks

Reuse should not require users to define new Blockly block types. Start with two independent mechanisms: editor-side block snippets and native Python source files. They may complement each other later, but neither requires the other. Preserve the program-first workflow and existing Python generation semantics.

### Shared backpack (背包)

Use the official [Blockly workspace-backpack plugin](https://docs.blockly.com/reference/plugins/workspace-backpack/) instead of a custom Snippets category. The pinned plugin release 13.4.0 matches Blockly 13.4.0. Native drag-to-backpack, right-click copy/remove, flyout drag-out and empty operations remain unchanged. A saved item is an ordinary block stack with its nested inputs and following connected blocks, not a new callable block or a runtime dependency. No naming dialog, categories, search, custom slot definitions or management page in this version.

Keep the plugin's native contents format and save one snapshot in a separate IndexedDB database (`pyblocks-backpack`, store `backpack`, key `global`). Use `skipSerializerRegistration: true` to keep it out of project serialization, import/export, duplication and deletion. Load it when opening an editor and persist on `backpack_change`. Storage failure must not overwrite unreadable saved contents. The first version shares persisted contents across projects in the same browser origin; concurrently open editors do not live-sync and the last saved snapshot wins.

The official plugin supplies serialization and flyout behavior. Browser acceptance must verify drag/copy, nested stacks, variables and procedure definitions/calls across distinct projects, same-name collisions, reload and project import, language/theme changes, and clearing. Missing definitions or external dependencies are not automatically collected. Do not promise automatic dependency resolution or class support.

### Python files / dependencies

A Python module is a file plus a normal Python import. Whether its source comes from a user-written file, an imported third-party or upstream MicroPython driver, or Python generated from blocks, the deployment mechanism should be the same.

Existing project format already stores additional Python source as `libraries: [{name, source}]`; the editor can import and remove flat, validly named `.py` files and ordinary MicroPython deployment already handles project libraries. Use this as the starting point, not a second independent dependency system.

Proposed next steps to design:

- Allow creating and editing a named Python source file in the project, in addition to importing an existing file.
- Allow saving generated Python as a named project file and exporting a file for reuse. Decide whether generation is a deliberate snapshot or whether a file owns its own block workspace; do not introduce multiple workspaces or implicit regeneration before that decision.
- Treat local source, uploaded source, and upstream libraries identically at deployment. Keep source provenance/licensing information when importing external libraries; firmware-provided modules need no duplicate upload.
- Use the existing native import/from-import blocks; importing a module must not secretly inject driver code or require a custom Blockly definition.
- Reuse existing project export/import, autosave and deployment. Keep the entry program distinct from supporting modules; reserve the main program filename and validate collisions, explicit replacements and importable filenames before writing.
- Retain platform limitations: ordinary MicroPython supports project libraries through the existing path; SPIKE slot deployment currently rejects libraries rather than silently dropping them. Package directories, automatic dependency fetching and resolution, installation into a global device library, and cross-project file synchronization are not part of the minimum scope.

This track may eventually allow a user to save a reusable class or a generated driver as `ssd1306.py`, import it into another program, and use normal Python object and method blocks. It does not require visual class definitions today.

## Deferred exploration

**Custom blocks** are explicitly deferred. Their shape, typed inputs and outputs, statement connections, exposed sockets, parameter binding, scoping, code generation and reusable implementation (blocks or Python source) are not settled. Do not expose a user-defined block registration/code-generation facility now. Do not treat snippets as the first version of such a facility.

**Class definition blocks** are also deferred until reuse and source organization are clearer. Native Python object construction, attribute access and method calls remain available. Continue reference display-driver examples using ordinary functions and FrameBuffer composition; a working function-based driver does not establish class-inheritance parity. There is no requirement to introduce classes merely to complete the next screen example.

## Near-term order

1. Adopt the official Blockly Backpack and persist its contents independently from Python files; validate browser interactions.
2. Clarify the project source-file lifecycle and extend the existing library path, retaining native imports.
3. Revisit classes and custom blocks separately only once concrete reusable workflows justify them.

No implementation date or promise for the deferred features is implied.
