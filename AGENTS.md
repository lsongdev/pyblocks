# Product design

## Program first, hardware later

The shortest learning path is: drag blocks, connect a device, upload and run. No board selection, project creation, or hardware knowledge is required before editing. A program is independent of the physical device used to run it.

- Keep the complete toolbox discoverable, including board-specific capabilities. A connected or preferred device must not hide, disable, delete, or rewrite other platforms' blocks.
- Organize complexity rather than concealing it. Hardware categories are also a way to discover unfamiliar boards, peripherals, and programming possibilities.
- Unify the editor and interaction flow, not the hardware APIs. Generate faithful native Python and preserve real platform differences.
- Detect the connected device and its protocol, not the user's intention. Program dependencies may inform optional diagnostics, but must not select the upload protocol.
- Device selection is optional deployment context, not project identity. Switching devices must preserve the workspace and source code.

See [Product and device design](docs/design.md) for the connection and deployment experience. Do not implement unapproved proposals merely because they are documented.

# Development preferences

When redesigning a shared library, prefer the clearest context-aware public API over compatibility wrappers for old call shapes. Update dependent projects together when needed, and keep vendor-specific protocol details outside reusable transport/parsing packages. The user explicitly approved breaking old APIs in this situation.

# Block architecture

## API fidelity and UI organization are separate

- Verify the target firmware's real MicroPython modules, classes, methods, units, value ranges, and execution semantics before implementing a block. Prefer direct generated calls to those APIs.
- Organize the toolbox around coherent hardware capabilities and ease of use. Do not mechanically create one category per Python module, or infer implementation boundaries from category names.
- Pins includes digital I/O, pulls, edge detection, and ADC analog input. ADC belongs naturally with pins even though its implementation uses `machine.ADC`; keep its implementation separate from `machine.Pin` code.
- PWM is also a pin capability, but its richer controls warrant a separate PWM category. The existing explicitly requested buzzer and servo controls belong with PWM.
- Do not invent a native-looking API to hide composition. In particular, `machine.Pin` has no analog-write method: PWM output belongs to the PWM API, not a fabricated GPIO analog write. ADC in Pins is valid functional grouping; relabeling PWM as a native Pin write is not.

## Generic capabilities and board-specific APIs

- Generic blocks expose portable capabilities of the supported MicroPython APIs. Board groups expose board-specific peripherals, board pin mappings, and native board firmware APIs; do not duplicate generic capabilities solely because a board can use them.
- Microbit's `microbit.pinN.write_analog()` is a real native firmware API and may be exposed in its board group. It does not imply support for `machine.Pin`, `machine.Pin.irq`, or `machine.PWM`.
- Distinguish board labels such as P0 from chip GPIO numbers. A pin-number conversion does not make incompatible firmware APIs interchangeable. State the intended firmware and board mapping clearly.

## Native primitives and composed components

- Preserve native primitives with their actual semantics. For example, a raw GPIO edge interrupt has no implicit debounce; label and document it accordingly.
- Add higher-level components for common workflows when explicitly requested or agreed with the user. Give them explicit semantic names, such as GPIO Button, rather than making them appear to be native methods of `machine.Pin`.
- Keep reusable component logic, such as debounce state handling, separate from board pin mappings and hardware adapters. Reuse it across board-specific and generic components where appropriate.
- A component must make its meaningful configuration and behavior clear: for a button, this includes the pin, active level, pull configuration, debounce interval, and whether it emits a press event or reports a stable state.
- Make the event execution model explicit: raw IRQ, polling, or scheduled callbacks have different timing and callback restrictions. Do not promise raw-interrupt semantics for a polled component, or add blocking delays to an IRQ handler as a debounce shortcut.
- Use native primitives directly; use explicit named component objects when they own resources, persistent configuration, state or a lifecycle. Initialize once and reuse, rather than hiding component instances in global pin maps. Keep one-shot operations as functions, and let users compose applications from blocks. Keep simple related implementations together; do not split a file merely because an object was introduced.
- Share one component class when hardware uses the same physical interface; document which command mappings are meaningful for each device type. For PWM servos, angle and relative rotation speed are distinct interpretations of pulse width, not different hardware drivers.
- Keep passive buzzer playback duration, rests, rhythm and melody in ordinary application blocks; the component only owns PWM and starts/stops a continuous tone. Preserve native sound APIs on boards that genuinely supply them.
- Do not embed application motion policy (duration, interpolation, easing or scheduling) in a basic positional servo driver. Compose it using existing math, loops and timing; distinguish native hardware capabilities from synthesized behavior.
- Do not add wrappers merely because a feature can be implemented. Runtime helpers should serve an agreed component or necessary behavior, with a clear responsibility and API. Do not silently expand scope while answering a design question.

## Validation

- Test generated API calls and meaningful behavior, not just toolbox presence. For debounce, cover bouncing transitions, one event per press, release and re-press, startup state, and independent button instances.
- Distinguish build/code-generation checks, simulated runtime checks, and physical-board verification when reporting results. Do not claim a hardware behavior was tested unless it was observed.

# Source organization

- Keep `src/main.js` as the single application entry point and hash router, `src/app.js` as the shared application shell and context, and `src/home.js` as the homepage. Keep routed project and editor pages in `src/projects.js` and `src/editor/page.js`; load the editor lazily. Register blocks in `src/blocks/index.js`; keep editor runtime, DOM behavior and toolbox presentation in `src/editor/`.
- Keep `src/editor/view.js` focused on composing the editor layout. Put complex dialog markup in separate view components alongside their controllers, preserving DOM IDs and keeping device workflows out of the view layer.
- Keep block definitions and their corresponding Python generators together by capability in `src/blocks/hardware/`, board APIs in `src/blocks/boards/`, and reusable block definitions in `src/blocks/shared/`.
- Put shared Python generation infrastructure (identifier allocation, validation errors, callback generation) in `src/python/`. Hardware blocks must not import other block modules just to access shared helpers.
- Keep library source readers (package index client, archive reading) in `src/libraries/`; library path rules stay in `src/project/libraries.js`.
- Keep device communication in `src/device/`, firmware installation in `src/firmware/`, project serialization/storage in `src/project/`, translations in `src/i18n/`, and styles in `src/styles/`.
- Preserve legal Unicode variable/function names across scripts and their original spelling. Repair invalid characters and invalid starts only as needed; use a readable fallback last. Protect keywords, generated/internal names, imports, and normalized-name collisions, keeping declarations and references consistent without changing saved names or IDs.

- When renaming or reorganizing APIs and blocks, update current call sites directly. Do not add compatibility wrappers or migrations for older projects unless explicitly requested.

## Explicit Python asynchronous composition

- Native awaitable-returning calls are expressions; do not insert await into API or procedure calls. Generic Python await statement/value blocks own explicit waiting and validate async scope. An expression statement evaluates and discards a result. Python async function calls return a coroutine and do not implicitly schedule it. Native eager awaitables may behave differently; verify firmware semantics.
- Preserve explicit runtime-specific scheduling (SPIKE runloop or asyncio). Ordinary return-value functions may return awaitables for callers to await; both procedure definition shapes may be async. Generated internal event scheduler code can use await as required by the event's documented semantics.

## Python fundamentals and API inventory

- Map native indexing, slices, data structures, built-ins, attributes and context managers directly to Python. Do not silently coerce Python values or emulate CPython APIs on constrained firmware. Keep optional arguments omitted where native defaults apply.
- Maintain docs/api/ as a coverage inventory. Distinguish dedicated wrappers, candidates and actual physical validation. Keep runtime-specific capabilities separate from general language features.

- Prepare pinned firmware images from original upstream URLs before development/build, validate SHA-256 and serve them as same-origin static assets. Never commit firmware binaries or precache them in the PWA. Validate the deployment output and every image before flashing, including optional local copies.

- Keep IndexedDB mechanics in `src/storage/indexeddb.js` and shared `save/load` operations in `src/project/repository.js`. Pages must not import one another. Every editor uses an ID; no-ID visits create a readable verb-noun project and redirect. No legacy draft or migration. Names can change independently of IDs; optimistic revisions prevent stale saves or resurrection after deletion.

- Shared events may explicitly opt into async bodies; conditions remain synchronous. Dispatchers are non-reentrant and release their guard in finally. Dedicated event-check start shortcuts are one-shot and mutually exclusive; never silently launch an additional checker or infer the scheduler from a connected board. Preserve explicit Python await for motor/API operations.

# Agent skills

- To compose a program using existing blocks, read [skills/pyblocks-project/SKILL.md](skills/pyblocks-project/SKILL.md) and create an importable `.pyblocks.json` project, not merely Python source.
- To modify block definitions or generators, read [skills/pyblocks-block/SKILL.md](skills/pyblocks-block/SKILL.md). Follow the architecture and validation rules above.
