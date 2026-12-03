import { html, useRouter } from '@lsongdev/scripts/react/index.js';
import { useSite } from './context.js';

export function HomePage() {
  const { language } = useSite();
  const router = useRouter();
  const t = (en, zh) => language === 'zh-CN' ? zh : en;
  return html`
    <main class="container home-page">
      <section class="hero" aria-labelledby="hero-title">
        <div>
          <p class="eyebrow">${t("Open source · Visual coding · Real hardware", "开源 · 硬件编程 · 从积木到代码")}</p>
          <h1 id="hero-title"><span>${t("Build with blocks.", "用积木编程，")}</span><span>${t("Make hardware come alive.", "让硬件动起来。")}</span></h1>
          <p class="lead">${t("Drag blocks, generate readable and editable Python, and run it on your own devices. Start with your idea, not a board selection or an account.", "拖拽积木，生成可读、可编辑的 Python。连接手中的开发板，把你的想法变成真正运行的程序。无需先选择板型，也无需注册账号。")}</p>
          <div class="site-actions flex flex-center flex-wrap">
            <a class="button button-primary" href=${router.href('/editor')}><span>${t("Start coding", "开始编程")}</span><span aria-hidden="true">→</span></a>
            <a class="button" href="https://github.com/lsongdev/pyblocks/blob/main/docs/user-guide.md">${t("Beginner’s guide", "新手指南")}</a>
          </div>
          <p class="small">${t("Free in your browser · No installation required · Local projects", "浏览器中免费使用 · 无需安装 · 项目本地保存")}</p>
        </div>
        <div class="preview card">
          <div class="preview-header"><span>PyBlocks</span><span>${t("From blocks to code · Example", "从积木到程序 · 示例")}</span></div>
          <div class="preview-body">
            <div class="blocks-demo">
              <p class="pane-title">${t("Blocks", "积木")}</p>
              <div class="block"><span>${t("repeat 3 times", "重复 3 次")}</span>
                <div class="block-inner"><div class="print-block"><span>${t("print", "打印")}</span><span>Hello, PyBlocks!</span></div></div>
              </div>
            </div>
            <div class="python-demo">
              <div class="console">
                <p class="pane-title">${t("Example output", "设备输出示例")}</p>
                <pre>${'Hello, PyBlocks!\n'.repeat(3).trimEnd()}</pre>
              </div>
              <div class="code">
                <p class="pane-title">Python</p>
                <pre><code>${"for i in range(3):\n    print('Hello, PyBlocks!')"}</code></pre>
              </div>
            </div>
          </div>
          <p class="preview-note">${t("Blocks, Python and device controls, together in one workspace.", "积木、Python 代码和设备控制，在同一个工作空间。")}</p>
        </div>
      </section>
      <section class="section" id="features">
        <div class="section-head">
          <h2>${t("Simple to start. Open to explore.", "简单入门，自由探索")}</h2>
          <p>${t("From your first Hello World to sensors, robots and connected devices, grow into real programming.", "从第一个 Hello World 到传感器、机器人和物联网项目，逐步探索真实的编程能力。")}</p>
        </div>
        <div class="home-grid grid grid-3 md-grid-cols-2 sm-grid-cols-1">
          <article class="card feature"><span class="feature-mark" aria-hidden="true">▦</span><h3>${t("Visual blocks", "直观的积木编程")}</h3><p>${t("Combine loops, conditions, variables and functions without memorizing syntax first.", "拖拽组合循环、条件、变量和函数，不必先记忆复杂语法。")}</p></article>
          <article class="card feature"><span class="feature-mark" aria-hidden="true">Py</span><h3>${t("Real Python", "真实 Python 代码")}</h3><p>${t("Read, edit and download Python source while learning the native APIs behind your blocks.", "实时查看、编辑和下载 Python 源码，理解积木背后的原生 API。")}</p></article>
          <article class="card feature"><span class="feature-mark" aria-hidden="true">USB</span><h3>${t("Real hardware", "直接连接真实硬件")}</h3><p>${t("Upload and run over USB, inspect console output, and manage files or firmware on supported boards.", "通过 USB 上传和运行程序，查看控制台，并在支持的设备上管理文件、安装固件。")}</p></article>
          <article class="card feature"><span class="feature-mark" aria-hidden="true">I/O</span><h3>${t("Hardware capabilities", "丰富的硬件能力")}</h3><p>${t("Explore GPIO, PWM, displays, touch, sensors and motors through native platform capabilities.", "探索 GPIO、PWM、显示屏、触摸、传感器与电机，保留不同硬件的原生能力。")}</p></article>
          <article class="card feature"><span class="feature-mark" aria-hidden="true">NET</span><h3>${t("Connected projects", "物联网编程")}</h3><p>${t("Use Wi-Fi, HTTP, MQTT and NTP on compatible firmware to build connected projects.", "在兼容固件上使用 Wi-Fi、HTTP、MQTT 和 NTP，把开发板连接到网络。")}</p></article>
          <article class="card feature"><span class="feature-mark" aria-hidden="true">⌂</span><h3>${t("Local first", "本地优先")}</h3><p>${t("Autosave locally, import and export projects, and enjoy bilingual editing, themes and offline editing.", "项目自动保存在浏览器中，也可导入、导出。支持中英文、深浅色主题和离线编辑。")}</p></article>
        </div>
      </section>
      <section class="section" id="boards">
        <div class="section-head"><h2>${t("Program the boards you already own.", "支持你手中的开发板")}</h2><p>${t("One workspace for many platforms, without locking you into a board before you start.", "一个工作空间，探索多个平台。不需要在开始编程前选定硬件。")}</p></div>
        <div class="home-grid grid grid-3 md-grid-cols-2 sm-grid-cols-1">
          <article class="card board"><small>MicroPython</small><h3>ESP32 / ESP32-S3</h3><p>${t("GPIO, displays, sensors and networking.", "通用 GPIO、显示屏、传感器和联网应用。")}</p></article>
          <article class="card board"><small>MicroPython</small><h3>Matrix:bit / XiaoMiao</h3><p>${t("Educational boards, buttons, displays and onboard peripherals.", "教育开发板、按键、显示屏及板载外设。")}</p></article>
          <article class="card board"><small>MicroPython</small><h3>micro:bit V1 / V2</h3><p>${t("LED matrix, buttons, motion and native board APIs.", "LED 点阵、按键、姿态传感器等原生 API。")}</p></article>
          <article class="card board"><small>MicroPython</small><h3>Raspberry Pi Pico</h3><p>${t("RP2040 programming, onboard LED and BOOTSEL installation.", "RP2040 通用编程与板载 LED，支持 BOOTSEL 固件安装。")}</p></article>
          <article class="card board"><small>SPIKE App 3 Python</small><h3>LEGO SPIKE Prime</h3><p>${t("Motors, sensors, program slots and USB deployment.", "电机、电机对、距离与颜色传感器、程序槽位和 USB 上传。")}</p></article>
          <article class="card board"><small>UIFlow2</small><h3>M5Stack</h3><p>${t("Display, buttons and sensors on Core / Basic and original M5Stick-C.", "Core / Basic 和原版 M5Stick-C 的显示、按键和传感器。")}</p></article>
          <article class="card board"><small>${t("Experimental firmware installation", "实验性固件安装")}</small><h3>STM32</h3><p>${t("USB DFU on compatible STM32 boards with board-specific MicroPython firmware.", "支持兼容 STM32 的 USB DFU，需使用对应板型的 MicroPython 固件。")}</p></article>
        </div>
        <p class="small board-note">${t("APIs, firmware and USB support depend on the exact model. Verify the board and back up your files before installing firmware.", "可用 API、固件和 USB 连接方式取决于具体板型。安装固件前请核对型号并备份。")}</p>
      </section>
      <section class="section" id="get-started">
        <div class="section-head"><h2>${t("Your first program in three steps.", "三步，开始你的第一个程序")}</h2></div>
        <div class="home-grid grid grid-3 sm-grid-cols-1">
          <article class="card step"><h3>${t("Build", "拖拽积木")}</h3><p>${t("Open the editor, combine blocks and inspect the Python. No board needed yet.", "打开编辑器，组合积木，查看生成的 Python。没有开发板也可以开始。")}</p></article>
          <article class="card step"><h3>${t("Connect", "连接设备")}</h3><p>${t("Use a supported board, a USB data cable and desktop Chrome or Edge.", "准备兼容开发板和 USB 数据线，使用桌面 Chrome 或 Edge 连接。")}</p></article>
          <article class="card step"><h3>${t("Run", "上传并运行")}</h3><p>${t("Upload your program, read console output, change your blocks and try again.", "上传程序、查看控制台输出，修改积木后再次尝试。")}</p></article>
        </div>
      </section>
      <section class="closing">
        <h2>${t("Start with an idea.", "从一个想法开始。")}</h2>
        <p>${t("You don't need to learn every Python feature or choose your hardware first.", "不必先学会所有语法，不必先决定使用哪块开发板。")}</p>
        <a class="button button-primary" href=${router.href('/projects')}><span>${t("My Projects", "我的项目")}</span><span aria-hidden="true">→</span></a>
      </section>
    </main>
  `;
}
