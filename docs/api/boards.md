# Matrix:bit, XiaoMiao and Raspberry Pi Pico

These board-specific groups add real board mappings or peripherals. They reuse the shared MicroPython blocks rather than duplicate them.

| Board | Wrapped today | Candidate / boundary |
| --- | --- | --- |
| Matrix:bit | [Pin mapping, buttons, and OLED initialization](../../src/blocks/boards/matrixbit.js). Onboard NeoPixel creation uses three RGB LEDs on P7 (GPIO17). | Verify actual board wiring, button polarity and revisions before adding peripherals |
| XiaoMiao | [Buttons, ST7735 display initialization](../../src/blocks/boards/xiaomiao.js) | Verify board revisions and other onboard peripherals |
| Original Raspberry Pi Pico (RP2040) | [Onboard LED, GPIO mapping and internal temperature](../../src/blocks/boards/pico.js) | PIO (rp2.StateMachine/asm_pio), timers and other RP2040-specific features; Pico W/Pico 2 are not assumed equivalent |

References: [RP2 API](https://docs.micropython.org/en/latest/library/rp2.html), [Pico documentation](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html), [firmware guide](../firmware.md). For Matrix:bit and XiaoMiao, repository board mappings are the current implementation record; complete vendor schematics and API references have not been established in this inventory. Verify with physical boards.

Board display initializers only create the preset screen object. Add the matching SSD1306 or ST7735 driver block in the shared Display category to include its implementation in the program.

## Matrix:bit onboard buzzer

The onboard buzzer uses ESP32 **GPIO16**, exposed as board pin **P6** (not P16, which maps to GPIO5). Select P6 in the Matrix:bit pin mapping block or pass GPIO16 directly to shared PWM/buzzer blocks. Other functions using this GPIO share the physical pin. The mapping is based on the user's board information; verify other board revisions separately.
