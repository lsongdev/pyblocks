import { requireSpikeSlot } from '../device/spike/slots.js';

// Own the active device and exclusive editor operation independently of the DOM.
export class DeviceController {
  #connection = null;
  #operation = null;
  #detaching = null;
  #idle = Promise.resolve();
  #finishOperation;
  #closing;

  constructor({ onDisconnect = () => {} } = {}) {
    this.onDisconnect = onDisconnect;
  }

  get operation() { return this.#operation; }
  get busy() { return this.#operation !== null; }
  get serial() { return this.#connection?.kind === 'serial' ? this.#connection.value : undefined; }
  get uploadedLibraries() { return this.serial ? this.#connection.uploadedLibraries : undefined; }
  get spike() { return this.#connection?.kind === 'spike' ? this.#connection.value : undefined; }
  get port() { return this.#connection?.port; }
  get slot() { return this.#connection?.slot; }
  get protocol() { return this.#connection?.protocol; }
  get runningSlot() { return this.#connection?.runningSlot; }

  // The last successfully started slot is independent of the next upload slot.
  markStarted(slot) {
    if (!this.spike) throw new Error('No SPIKE hub connected');
    requireSpikeSlot(slot);
    this.#connection.runningSlot = slot;
  }

  markStopped() {
    if (this.spike) this.#connection.runningSlot = undefined;
  }

  setSlot(slot) {
    if (!this.spike) throw new Error('No SPIKE hub connected');
    requireSpikeSlot(slot);
    this.#connection.slot = slot;
  }

  begin(operation) {
    if (this.busy || this.#closing) return false;
    this.#operation = operation;
    this.#idle = new Promise(resolve => { this.#finishOperation = resolve; });
    return true;
  }

  end() {
    this.#operation = null;
    this.#finishOperation?.();
    this.#finishOperation = undefined;
  }

  dispose() {
    // Let a transfer already in progress finish before releasing its port.
    return this.#closing ??= this.#idle.then(() => this.detach());
  }

  #attach(kind, value) {
    if (this.#connection) throw new Error('Detach the active device first');
    const connection = { kind, value };
    this.#connection = connection;
    return connection;
  }

  #ended(connection, error) {
    if (this.#connection !== connection || this.#detaching) return;
    this.#connection = null;
    this.onDisconnect(connection.kind, error);
  }

  attachSerial(session, protocol = 'serial', uploadedLibraries = new Map()) {
    const connection = this.#attach('serial', session);
    connection.port = session.port;
    connection.uploadedLibraries = uploadedLibraries;
    connection.protocol = protocol;
    session.done.then(() => this.#ended(connection), error => this.#ended(connection, error));
  }

  attachSpike(hub, port, slot = 0) {
    requireSpikeSlot(slot);
    const connection = this.#attach('spike', hub);
    connection.port = port;
    connection.protocol = 'spike';
    this.setSlot(slot);
    hub.onClose(error => {
      if (this.#connection !== connection || this.#detaching) return;
      // A SPIKE disconnect must finish releasing the transport before notifying UI.
      void Promise.resolve().then(() => hub.close()).then(
        () => this.#ended(connection, error),
        closeError => this.#ended(connection, error ?? closeError),
      );
    });
  }

  async detach() {
    if (this.#detaching) return this.#detaching;
    const connection = this.#connection;
    if (!connection) return;
    this.#detaching = Promise.resolve().then(() => connection.value.close()).then(() => {
      if (this.#connection === connection) this.#connection = null;
    }).finally(() => { this.#detaching = null; });
    return this.#detaching;
  }
}
