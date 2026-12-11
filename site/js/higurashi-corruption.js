// Corrupt the picture on the monitor, not the underlying documents or controls.
const SCREAM = '嘘だ!';
const LABELS = '.desktop-icon-label, .xp-titlebar-text, .taskbar-btn-label, .start-label, .start-user-name';

export function createContentCorruption(doc = document) {
  const overlays = new Map();
  let enabled = false;
  let interference = null;

  function refresh() {
    for (const [host, layer] of overlays) {
      if (!host.isConnected || !layer.isConnected) {
        layer.remove();
        host.classList.remove('higurashi-label-host');
        overlays.delete(host);
      }
    }
    for (const host of doc.querySelectorAll(`.xp-window, ${LABELS}`)) {
      if (overlays.has(host)) continue;
      const windowContent = host.matches('.xp-window');
      const layer = doc.createElement(windowContent ? 'div' : 'span');
      layer.className = windowContent ? 'higurashi-corruption' : 'higurashi-corrupted-label';
      layer.setAttribute('aria-hidden', 'true');
      if (windowContent) {
        for (let row = 0; row < 12; row++) {
          const line = doc.createElement('span');
          line.textContent = SCREAM.repeat(35);
          layer.append(line);
        }
      } else {
        host.classList.add('higurashi-label-host');
        layer.textContent = SCREAM.repeat(14);
      }
      host.append(layer);
      overlays.set(host, layer);
    }
  }

  const observer = new MutationObserver(records => {
    // Ignore our own layers and routine clock/readout text updates.
    if (records.some(record =>
      [...record.addedNodes].some(node => node.nodeType === 1 &&
        !node.matches('.higurashi-corruption, .higurashi-corrupted-label, .higurashi-interference')) ||
      [...record.removedNodes].some(node => node.nodeType === 1 &&
        node.matches('.higurashi-corrupted-label') && record.target.isConnected),
    )) refresh();
  });

  return {
    setEnabled(next) {
      if (enabled === next) return;
      enabled = next;
      if (enabled) {
        interference = doc.createElement('div');
        interference.className = 'higurashi-interference';
        interference.setAttribute('aria-hidden', 'true');
        for (let row = 0; row < 3; row++) {
          const line = doc.createElement('span');
          line.textContent = SCREAM.repeat(24);
          interference.append(line);
        }
        doc.body.append(interference);
        refresh();
        observer.observe(doc.body, { childList: true, subtree: true });
      } else {
        observer.disconnect();
        interference?.remove();
        interference = null;
        for (const [host, layer] of overlays) {
          layer.remove();
          host.classList.remove('higurashi-label-host');
        }
        overlays.clear();
      }
    },
    destroy() {
      this.setEnabled(false);
      observer.disconnect();
    },
  };
}
