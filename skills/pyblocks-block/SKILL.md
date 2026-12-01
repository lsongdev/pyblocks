---
name: pyblocks-block
description: Implement or revise PyBlocks editor block definitions, Blockly Python generators, native hardware APIs, toolbox entries, bilingual labels, component helpers and tests. Use for extending the editor itself, not merely composing an existing block project.
---

# Develop PyBlocks blocks

Read [AGENTS.md](../../AGENTS.md) and [design](../../docs/design.md) first. Work from the repository root.

## Design and implement

1. Confirm the actual target firmware API, signature, units, ranges, return values, side effects, blocking/async semantics and supported ports. Check [docs/api](../../docs/api/README.md) and upstream firmware docs. Avoid invented native APIs.
2. Find the closest implementation in [src/blocks](../../src/blocks/). Keep definition and generator together in hardware/, boards/ or shared/. Register a new module in src/blocks/index.js only if necessary. Keep native primitives direct; use named objects for components that own configuration/resources. Do not split simple related modules or add compatibility shims merely for uniformity.
3. Define block JSON with common.defineBlocksWithJsonArray. Give it a stable type ID, exact case-sensitive input/field names, appropriate connection checks, and translated message/tooltip keys via blockMessage(). A statement uses previousStatement/nextStatement; an expression uses output.
4. Add the corresponding pythonGenerator.forBlock handler. Use generator.valueToCode(block, input, Order.*) with correct precedence; return a newline-terminated string for a statement or [expression, Order.*] for a value. Use generator.getVariableName for field_variable references, and shared src/python/ infrastructure for names, validation and async context. Add imports/helpers to generator.definitions_ under stable keys and reserve internal names. Do not mutate workspace state during generation or implicitly await native calls. Preserve omitted optional arguments and native units.
5. Add both English and Simplified Chinese entries to [src/i18n/index.js](../../src/i18n/index.js); ensure numbered placeholders match arguments. Add an appropriate entry and reasonable default inputs in [toolbox.js](../../src/editor/toolbox.js). Avoid duplicate board-specific wrappers when a shared block plus a board pin mapping works.

A minimal existing pattern is time.ticks_ms() in [timing.js](../../src/blocks/hardware/timing.js): it uses a native import and returns an expression with Order.FUNCTION_CALL. [pwm.js](../../src/blocks/hardware/pwm.js) demonstrates native object expressions and named component statements side by side. Copy an existing pattern instead of introducing a new abstraction.

## Test and document

- Add tests in test/ using real workspace serialization and pythonGenerator.workspaceToCode (see [buzzer tests](../../test/buzzer.test.js)). Verify emitted code, both languages, meaningful runtime behavior with fake hardware where applicable, resource ownership and independent instances. Include error cases and omitted optional arguments. Verify no hidden sleeps, implicit await or global registries unless explicitly part of the design.
- Update [API inventory](../../docs/api/README.md), relevant docs and examples. New examples use .pyblocks.json; see the sibling project skill. Update current call sites directly when changing block IDs; do not add legacy compatibility unless requested.
- Run npm test and npm run build. For focused tests use node --import ./test/blockly-loader.js --test test/<name>.test.js. Validate new project examples via npm run validate:project -- examples/<name>.pyblocks.json. Distinguish automated tests from real hardware verification.

Do not add dependencies, broaden the requested capability, or create a universal board API without a concrete need. Preserve the program-first workflow and expose genuine board-specific capabilities rather than a lowest-common-denominator abstraction.
