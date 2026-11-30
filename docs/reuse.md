# Reuse: block snippets and Python files

Status: design direction agreed 2026-11-30; no new editor features implemented by this document.

## Two independent near-term tracks

Reuse should not require users to define new Blockly block types. Start with two independent mechanisms: editor-side block snippets and native Python source files. They may complement each other later, but neither requires the other. Preserve the program-first workflow and existing Python generation semantics.

### Block snippets (收藏 / 积木片段)

A snippet is a saved copy of ordinary, editable blocks (including function definitions and connected block trees). It is not a macro language, a callable custom block, a new Python module, or a runtime dependency.

Proposed minimum workflow:

- Save a selected block tree/stack to a local cross-project collection, with a name and optional description.
- Browse, rename and delete saved snippets, and insert a copy into any project's workspace.
- After insertion, the copy is ordinary Blockly content. Editing it does not mutate the saved original or previously inserted copies.
- Preserve block fields, inputs, connections and extra state. Allocate fresh block identities and reconcile variables/procedure references through Blockly's native serialization model; do not silently merge incompatible definitions or overwrite an existing function.
- If a selection relies on definitions outside the captured fragment, make the missing dependencies apparent; do not invent a dependency resolver or silently import unrelated blocks.

Use existing Blockly serialization and the local storage layer. The exact selection UI, storage schema and variable/procedure collision behavior are implementation decisions to validate before release. No custom parameter slots, automatic synchronization, versions, publishing, marketplace or package manager in this first scope.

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

1. Specify the minimal collection and insertion experience; implement it independently from Python files.
2. Clarify the project source-file lifecycle and extend the existing library path, retaining native imports.
3. Revisit classes and custom blocks separately only once concrete reusable workflows justify them.

No implementation date or promise for the deferred features is implied.
