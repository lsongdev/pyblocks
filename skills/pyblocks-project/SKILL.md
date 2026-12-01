---
name: pyblocks-project
description: Author, modify, and validate importable PyBlocks visual programming projects (.pyblocks.json) using current Blockly blocks and Python generators. Use for block programs, hardware examples, robot behaviors, or editable projects rather than new editor block types.
---

# Author PyBlocks projects

Work from the repository root. Read [AGENTS.md](../../AGENTS.md). Do not invent block types, fields, inputs, or firmware APIs. A project is independent of the connected device, but its selected blocks must match the intended firmware.

## Discover available blocks

- Read [the toolbox](../../src/editor/toolbox.js) for current blocks and representative defaults.
- Read actual block definitions and generators in [src/blocks](../../src/blocks/), especially hardware/, boards/, and shared/. For Blockly built-ins, inspect the installed Blockly package or existing examples/tests.
- Read [examples](../../examples/), [API inventory](../../docs/api/README.md) and [design](../../docs/design.md) for serialized shapes, supported firmware and execution semantics.
- Verify exact type IDs, case-sensitive field/input names, dropdown values, connection types, optional inputs and native units. UI labels are not serialized identifiers.

## Write the project

Use a filename ending in .pyblocks.json. The portable format remains version 1, defined by [storage.js](../../src/project/storage.js). Minimal block-based project:

```json
{
  "format": "pyblocks",
  "version": 1,
  "workspace": {
    "variables": [],
    "blocks": {
      "languageVersion": 0,
      "blocks": [
        {
          "type": "text_print",
          "inputs": {
            "TEXT": {
              "block": {
                "type": "text",
                "fields": { "TEXT": "Hello, PyBlocks!" }
              }
            }
          },
          "x": 32,
          "y": 32
        }
      ]
    }
  },
  "manualCode": null,
  "libraries": [],
  "dependencies": []
}
```

- Use Blockly workspace serialization, not XML or a custom AST. Put only top-level blocks in workspace.blocks.blocks; link sequential statements with next.block and nested statement/value inputs with inputs.<NAME>.block (or shadow where appropriate). Set coordinates for independent top-level stacks.
- Declare each variable once in workspace.variables with name and stable unique id; reference that id via fields.VAR (see real examples). Use variable getters for native objects and field_variable selectors for named components as defined by each block.
- Preserve existing IDs and extraState when editing blocks (especially procedures, lists and dynamic blocks). Copy structure from real examples or construct and serialize a workspace with Blockly instead of guessing mutation fields.
- Use manualCode: null for a visual program; do not put a Python-only solution in manualCode to bypass the requested blocks. Only add required libraries/dependencies using [project libraries](../../src/project/libraries.js) and [library documentation](../../docs/libraries.md).
- Initialize resources outside repeated loops. Use native GPIO/PWM/bus objects and explicit component variables; use ordinary loops, math and waits for movement and sound timing. Do not assume an automatic await or scheduler. Match the firmware's async/event semantics; distinguish board labels from chip GPIO numbers (Matrix:bit P6 maps to GPIO16, onboard buzzer).
- Use sensible coordinates, meaningful variable names and explicit pins/calibration. Avoid undocumented firmware capabilities.

## Validate before delivery

Install repository dependencies with npm ci if needed, then run:

```sh
npm run validate:project -- path/to/program.pyblocks.json
```

The validator parses the project envelope, loads the workspace using actual registered Blockly definitions, and generates Python twice to check deterministic generation. It prints Python for inspection of calls, units, ordering, and explicit async behavior. A valid JSON document alone is insufficient. Fix serialization or generation failures instead of bypassing them.

When Python 3 is available, optionally compile generated Python for syntax without executing hardware calls. Call the underlying tool directly so npm banners do not enter the output:

```sh
node --import ./test/blockly-loader.js tools/validate-project.js path/to/program.pyblocks.json > /tmp/pyblocks-program.py
python3 -m py_compile /tmp/pyblocks-program.py
```

Check runtime-dependent behavior separately. Code generation, syntax checks and simulated tests do not prove real hardware works. Deliver the editable .pyblocks.json file and explain target firmware, pin assumptions and how to import it. If a capability is missing, report the gap and use the sibling pyblocks-block skill only when extending the editor is in scope.
