import { t } from '../i18n/index.js';
import { createToast } from './toast.js';
import { portProtocol } from '../device/detect.js';
import { SerialOpenError } from '../device/transport/serial.js';
import { connectSpike } from '../device/spike/index.js';
import { createSpikeDialog, rememberSlot } from './spike-dialog.js';
import { setupSerialInput } from './serial-input.js';
import { DeviceController } from './device-controller.js';
import { createDeviceFilesPanel } from './device-files.js';
import { downloadProgram, MicroPythonError, monitorPort } from '../device/micropython.js';

export function createDevicePanel({ root, signal, getSource, getLibraries }) {
  const upload = root.querySelector('#upload');
  const serialConnect = root.querySelector('#serial-connect');
  const serialClear = root.querySelector('#serial-clear');
  const serialOutput = root.querySelector('#serial-output');
  const serialOutputLimit = 32_768;
  const device = new DeviceController({
    onDisconnect(_kind, error) {
      setStatus(error ? 'serialFailed' : undefined, error);
      render();
    },
  });
  const serialInput = setupSerialInput({
    root,
    getSession: () => device.serial,
    isBusy: () => device.busy,
    onError: error => setStatus('serialSendFailed', error),
  });
  const chooseSpike = createSpikeDialog(document, root);
  const changeDevice = root.querySelector('#change-device');
  const changeSlot = root.querySelector('#change-slot');
  const deviceName = root.querySelector('#deployment-device');
  const toast = createToast({
    errors: new Set(['serialFailed', 'serialSendFailed', 'serialOpenFailed', 'serialConnectionFailed', 'flashFailed', 'spikeFirmwareUnsupported', 'spikeLibrariesUnsupported', 'spikeDisconnected']),
    progress: new Set(['selectPort', 'serialConnecting', 'spikeDetecting', 'spikeWriting', 'writingCode']),
    element: root.querySelector('#device-toast'),
    message: root.querySelector('#device-toast-message'),
    dismiss: root.querySelector('#device-toast-dismiss'),
    translate: (key, detail) => t(key, detail instanceof MicroPythonError ? t(detail.code) : typeof detail === 'string' ? detail : detail?.message),
  });

  const serialInterrupt = root.querySelector('#serial-interrupt');
  const serialReset = root.querySelector('#serial-reset');
  const serialForm = root.querySelector('#serial-input-form');
  const spikeStop = root.querySelector('#spike-stop');

  function setStatus(key, detail) {
    if (!signal.aborted) toast.show(key, detail);
  }

  function setSerialStatus(key, detail) {
    setStatus(key === 'serialConnected' || key === 'serialDisconnected' ? undefined : key, detail);
  }

  function appendSerialOutput(text) {
    const atBottom = serialOutput.scrollHeight - serialOutput.clientHeight - serialOutput.scrollTop <= 2;
    serialOutput.textContent = (serialOutput.textContent + text).slice(-serialOutputLimit);
    if (atBottom) serialOutput.scrollTop = serialOutput.scrollHeight;
    serialClear.disabled = false;
  }

  function attachSerial(session, protocol = 'micropython', uploadedLibraries) {
    device.attachSerial(session, protocol, uploadedLibraries);
    setSerialStatus('serialConnected');
  }

  const deviceFiles = createDeviceFilesPanel({
    root, signal, device, onChange: render, attachSerial, setSerialStatus, appendSerialOutput,
  });

  function render() {
    if (signal.aborted) return;
    serialInput.update();
    const hasSource = Boolean(getSource().trim());
    upload.disabled = !hasSource || device.busy || !navigator.serial;
    upload.title = !navigator.serial ? t('uploadSerialUnavailable')
      : device.busy ? t('uploadSerialBusy')
      : !hasSource ? t('uploadCodeRequired')
      : t('flashButton');
    root.querySelector('#open-firmware').disabled = device.busy;
    serialConnect.disabled = device.busy || !navigator.serial;
    const connectLabel = t(device.serial || device.spike ? 'serialDisconnect' : 'serialConnect');
    serialConnect.title = connectLabel;
    serialConnect.setAttribute('aria-label', connectLabel);
    serialConnect.dataset.connected = String(Boolean(device.serial || device.spike));
    changeDevice.disabled = device.busy || !navigator.serial;
    changeSlot.hidden = !device.spike;
    changeSlot.disabled = device.busy;
    const connected = Boolean(device.serial || (device.spike && !device.spike.closed));
    deviceName.dataset.connected = String(connected);
    deviceName.textContent = device.spike ? t('deploymentSpike', String(device.slot))
      : device.serial ? t(device.protocol === 'micropython' ? 'deploymentMicroPython' : 'deploymentSerial')
      : t('deploymentNone');
    deviceName.title = deviceName.textContent;
    changeDevice.hidden = !device.serial && !device.spike;
    serialInterrupt.hidden = !device.serial;
    serialReset.hidden = !device.serial;
    serialForm.hidden = !device.serial;
    spikeStop.hidden = !device.spike;
    spikeStop.disabled = device.busy || device.runningSlot === undefined || Boolean(device.spike?.closed);
    deviceFiles.render();
  }

  serialClear.addEventListener('click', () => {
    serialOutput.textContent = '';
    serialClear.disabled = true;
  });

  // The browser-selected port, never the source code, determines the protocol.
  async function selectPort() {
    setStatus('selectPort');
    return navigator.serial.requestPort();
  }

  async function connectSelected(port, { uploading = false } = {}) {
    signal.throwIfAborted();
    const protocol = portProtocol(port);
    if (protocol === 'unsupported-lego') {
      setStatus('spikeFirmwareUnsupported');
      return false;
    }
    if (port === device.port) {
      if (device.serial || (device.spike && !device.spike.closed)) {
        if (!uploading) setStatus();
        return true;
      }
      await device.detach();
    }
    if (protocol === 'spike') {
      setStatus('spikeDetecting');
      // Inspect and confirm the candidate before releasing the previous target.
      const hub = await connectSpike(port, { onConsole: appendSerialOutput });
      let attached = false;
      try {
        signal.throwIfAborted();
        const slot = await chooseSpike(hub, { uploading });
        if (slot === null || hub.closed) {
          setStatus(hub.closed ? 'spikeDisconnected' : 'portCanceled');
          return false;
        }
        await device.detach();
        signal.throwIfAborted();
        if (hub.closed) throw new Error(t('spikeDisconnected'));
        device.attachSpike(hub, port, slot);
        attached = true;
        rememberSlot(slot);
        deviceFiles.clear();
        setSerialStatus('serialConnected');
        return true;
      } finally {
        if (!attached) await hub.close();
      }
    }
    // Generic serial monitoring does not claim a verified MicroPython runtime.
    // The upload path verifies Raw REPL before writing anything.
    if (uploading) {
      await device.detach();
      deviceFiles.clear();
      return true;
    }
    setSerialStatus('serialConnecting');
    const session = await monitorPort(port, appendSerialOutput);
    try {
      await device.detach();
      signal.throwIfAborted();
      attachSerial(session, 'serial');
    } catch (error) {
      await session.close();
      throw error;
    }
    deviceFiles.clear();
    return true;
  }

  function reportDeviceError(error, action = 'upload') {
    setStatus(error.name === 'NotFoundError' ? 'portCanceled'
      : error.code === 'unsupported' ? 'spikeFirmwareUnsupported'
      : error instanceof SerialOpenError ? 'serialOpenFailed'
      : action === 'connection' ? 'serialConnectionFailed' : 'flashFailed', error);
  }

  async function changeConnection(disconnect = false) {
    if (!device.begin('connection')) return;
    render();
    try {
      if (disconnect && (device.serial || device.spike)) {
        await device.detach();
        deviceFiles.clear();
        setSerialStatus('serialDisconnected');
      } else {
        await connectSelected(await selectPort());
      }
    } catch (error) {
      reportDeviceError(error, 'connection');
    } finally {
      device.end();
      render();
    }
  }

  serialConnect.addEventListener('click', () => void changeConnection(true));
  changeDevice.addEventListener('click', () => void changeConnection());
  changeSlot.addEventListener('click', async () => {
    if (!device.spike || !device.begin('slot')) return;
    render();
    try {
      const hub = device.spike;
      const slot = await chooseSpike(hub, { initial: device.slot });
      if (slot !== null && device.spike === hub && !hub.closed) {
        device.setSlot(slot);
        rememberSlot(slot);
        setStatus();
      }
    } catch (error) {
      reportDeviceError(error, 'connection');
    } finally {
      device.end();
      render();
    }
  });

  upload.addEventListener('click', async () => {
    const source = getSource();
    const projectLibraries = getLibraries();
    if (!source.trim() || !navigator.serial || !device.begin('upload')) return;
    render();
    try {
      const port = device.port ?? await selectPort();
      if (!await connectSelected(port, { uploading: true })) return;
      signal.throwIfAborted();
      if (device.spike) {
        const hub = device.spike;
        const slot = device.slot;
        if (projectLibraries.length) {
          setStatus('spikeLibrariesUnsupported');
          return;
        }
        const onProgress = value => setStatus('spikeWriting', `${Math.round(value * 100)}%`);
        setStatus('spikeWriting', '0%');
        await hub.upload(source, slot, onProgress);
        await hub.start(slot);
        if (device.spike === hub && !hub.closed) device.markStarted(slot);
        setStatus('spikeRunning', String(slot));
        return;
      }
      const uploadedLibraries = device.uploadedLibraries ?? new Map();
      await device.detach();
      setSerialStatus('serialConnecting');
      setStatus('writingCode');
      signal.throwIfAborted();
      const session = await downloadProgram(port, source, appendSerialOutput, projectLibraries, uploadedLibraries);
      attachSerial(session, 'micropython', uploadedLibraries);
      setStatus('flashComplete');
    } catch (error) {
      reportDeviceError(error);
    } finally {
      device.end();
      render();
    }
  });

  spikeStop.addEventListener('click', async () => {
    const hub = device.spike;
    const slot = device.runningSlot;
    if (!hub || hub.closed || slot === undefined || !device.begin('stop')) return;
    render();
    try {
      await hub.stop(slot);
      if (device.spike === hub) device.markStopped();
      setStatus('spikeStopped', String(slot));
    } catch (error) {
      reportDeviceError(error);
    } finally {
      device.end();
      render();
    }
  });

  function renderLanguage() {
    root.querySelector('#serial-input').placeholder = t('serialInputPlaceholder');
    toast.render();
    render();
  }

  return {
    render, renderLanguage,
    close() { return device.detach().finally(render); },
    dispose() { toast.dispose(); return device.dispose(); },
    async acquireDevice() {
      if (!device.begin('firmware')) throw new Error(t('filesBusy'));
      render();
      try {
        await device.detach();
        deviceFiles.clear();
        setSerialStatus('serialDisconnected');
        render();
      } catch (error) {
        device.end();
        render();
        throw error;
      }
    },
    releaseDevice() { device.end(); render(); },
  };
}
