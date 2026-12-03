import { setupFirmwareDialog } from './firmware-dialog.js';
import { connectFirmware } from '../firmware/install.js';

export function setupDialogs({ root, signal, acquireDevice, releaseDevice }) {
  setupFirmwareDialog({ root, signal, connectFirmware, acquireDevice, releaseDevice });
}
