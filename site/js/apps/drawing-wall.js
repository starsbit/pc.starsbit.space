// A native XP window with a corkboard of guestbook drawings; opening one switches to
// the Windows Picture and Fax Viewer, the same way My Pictures does.
import { playClick } from '../sound.js';
import { createMenu } from './notepad.js';

const WALL_TITLE = 'Drawing Wall';
const WALL_ADDRESS = '\\\\STARSBIT\\Guestbook\\Drawings';

function toolbarButton(label, icon) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'xp-tb-btn';
  if (icon) {
    const img = document.createElement('img');
    img.src = icon;
    img.alt = '';
    button.append(img);
  }
  button.append(document.createTextNode(label));
  return button;
}

export function createDrawingWallApp() {
  return {
    title: WALL_TITLE,
    taskTitle: WALL_TITLE,
    icon: 'assets/icons/xp/289(32x32).png',
    width: 760,
    height: 590,
    minWidth: 340,
    minHeight: 340,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'drawing-wall-app';
      root.tabIndex = -1;

      const toolbar = document.createElement('div');
      toolbar.className = 'xp-toolbar';
      const back = toolbarButton('Back', 'assets/icons/xp/back.png');
      const newDrawing = toolbarButton('New Drawing', 'assets/icons/xp/680(16x16).png');
      const shuffle = toolbarButton('Arrange');
      const refresh = toolbarButton('Refresh');
      const separator = document.createElement('span');
      separator.className = 'xp-tb-sep';
      toolbar.append(back, separator, newDrawing, shuffle, refresh);

      const menubar = document.createElement('div');
      menubar.className = 'xp-menubar';
      menubar.append(
        createMenu('File', [
          { label: 'New Drawing…', action: () => ctx.wm.openApp('paint') },
          { label: 'Sign the Guestbook…', action: () => ctx.wm.openApp('guestbook') },
          'sep',
          { label: 'Close', action: () => ctx.close() },
        ]),
        createMenu('View', [
          { label: 'Arrange Drawings', action: arrange },
          'sep',
          { label: 'Refresh', shortcut: 'F5', action: loadDrawings },
        ]),
        createMenu('Help', [
          {
            label: 'How Do Drawings Get Here?',
            action: () => { statusText.textContent = 'Guestbook drawings with 2 or more likes are pinned here.'; },
          },
        ]),
      );

      const addressBar = document.createElement('div');
      addressBar.className = 'ie-addressbar';
      addressBar.innerHTML = `<span class="ie-address-label">Address</span>
        <div class="ie-address-box"><img src="assets/icons/xp/folder.png" width="14" height="14" alt=""><input type="text" readonly aria-label="Address"></div>`;
      const address = addressBar.querySelector('input');

      const content = document.createElement('div');
      content.className = 'dw-content';
      content.innerHTML = `<div class="wall-scroll">
          <div class="wood-frame">
            <div class="cork-board">
              <div class="paper-note"><h2>Made by visitors</h2></div>
              <div class="dw-empty paper-note" hidden>
                <p></p>
                <button type="button">Open Paint</button>
              </div>
              <div class="drawing-board" role="list" aria-label="Visitors’ drawings"></div>
            </div>
          </div>
        </div>
        <div class="pic-viewer dw-viewer" role="region" aria-label="Windows Picture and Fax Viewer" hidden>
          <div class="pic-viewer-stage"><img class="pic-viewer-img" alt=""></div>
          <div class="pic-viewer-caption">
            <div class="dw-viewer-credit"></div>
            <div class="dw-viewer-message"></div>
          </div>
          <div class="pic-viewer-bar">
            <button type="button" data-step="-1">◀ Previous</button>
            <button type="button" data-step="1">Next ▶</button>
            <button type="button" class="dw-viewer-back">Back to Wall</button>
          </div>
        </div>`;

      const statusbar = document.createElement('div');
      statusbar.className = 'xp-statusbar';
      statusbar.innerHTML = `<span class="dw-status-text" role="status"></span>
        <span class="dw-status-panes">
          <span class="xp-statusbar-pane dw-count"></span>
          <span class="xp-statusbar-pane"><img src="assets/icons/xp/ie-e.png" width="14" height="14" alt="">Internet</span>
        </span>`;

      root.append(menubar, toolbar, addressBar, content, statusbar);
      container.append(root);

      const scroller = content.querySelector('.wall-scroll');
      const board = content.querySelector('.drawing-board');
      const empty = content.querySelector('.dw-empty');
      const viewer = content.querySelector('.dw-viewer');
      const viewerImage = viewer.querySelector('.pic-viewer-img');
      const viewerCredit = viewer.querySelector('.dw-viewer-credit');
      const viewerMessage = viewer.querySelector('.dw-viewer-message');
      const statusText = statusbar.querySelector('.dw-status-text');
      const count = statusbar.querySelector('.dw-count');
      let entries = [];
      let ordered = [];
      let arrangement = Math.floor(Math.random() * 1000000);
      let request = null;
      let lastData = '';
      let refreshedAt = 0;
      let selectedId = null;
      let viewingId = null;
      let wallStatus = '';
      let closed = false;

      // Stable per drawing and arrangement: refreshes keep the same pin positions.
      function random(id, salt) {
        let value = (Number(id) * 2654435761 + arrangement + salt * 1013904223) | 0;
        value = Math.imul(value ^ (value >>> 16), 2246822507);
        value = Math.imul(value ^ (value >>> 13), 3266489909);
        return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
      }

      function layout() {
        const width = board.clientWidth;
        if (!width) return;
        const columns = Math.max(1, Math.floor(width / 224));
        const slot = width / columns;
        const bottoms = Array(columns).fill(16);
        for (const card of board.children) {
          const id = card.dataset.id;
          const ratio = Number(card.dataset.ratio) || 1;
          // Portraits grow taller; landscapes stay wide, without cropping the artwork.
          const cardWidth = Math.min(190, slot - 36, Math.max(140, 210 * ratio + 20));
          card.style.width = `${cardWidth}px`;
          card.querySelector('button').style.height = `${Math.min(210, (cardWidth - 20) / ratio)}px`;
          const height = card.offsetHeight;
          const column = bottoms.indexOf(Math.min(...bottoms));
          const angle = (random(id, 3) - .5) * 7;
          const margin = Math.sin(Math.abs(angle) * Math.PI / 180) * height + 8;
          const desiredX = column * slot + (slot - cardWidth) / 2 + (random(id, 1) - .5) * 16;
          const x = Math.max(margin, Math.min(width - cardWidth - margin, desiredX));
          const y = bottoms[column] + random(id, 2) * 28;
          card.style.setProperty('--x', `${x}px`);
          card.style.setProperty('--y', `${y}px`);
          card.style.setProperty('--angle', `${angle}deg`);
          bottoms[column] = y + height + 46;
        }
        board.style.height = `${board.children.length ? Math.max(...bottoms) + 10 : 0}px`;
      }

      // PNG dimensions are in the header, so lazy-loaded photos do not shift the board.
      function drawingRatio(dataUrl) {
        try {
          const start = dataUrl.indexOf(',') + 1;
          const bytes = Uint8Array.from(atob(dataUrl.slice(start, start + 44)), char => char.charCodeAt(0));
          const header = new DataView(bytes.buffer);
          const width = header.getUint32(16);
          const height = header.getUint32(20);
          return width && height ? width / height : 1;
        } catch { return 1; }
      }

      function formatDate(value) {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', {
          day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
        });
      }

      function createFlag(countryCode) {
        const flag = document.createElement('img');
        flag.className = 'visitor-flag';
        flag.width = 16;
        flag.height = 12;
        const generic = () => {
          flag.src = 'assets/flags/generic.svg';
          flag.alt = 'Country not shown';
          flag.title = 'Country not shown';
        };
        if (typeof countryCode === 'string' && /^[A-Z]{2}$/.test(countryCode)) {
          flag.src = `assets/flags/${countryCode.toLowerCase()}.png`;
          let name = countryCode;
          try { name = new Intl.DisplayNames(['en'], { type: 'region' }).of(countryCode); } catch { /* Use the code on older browsers. */ }
          flag.alt = name;
          flag.title = `Posted from ${name} (based on IP location)`;
          flag.addEventListener('error', generic, { once: true });
        } else generic();
        return flag;
      }

      function cardFor(id) {
        return [...board.children].find(card => Number(card.dataset.id) === id);
      }

      function select(id) {
        selectedId = id;
        for (const card of board.children) card.classList.toggle('selected', Number(card.dataset.id) === id);
        const entry = entries.find(item => item.id === id);
        if (!entry) statusText.textContent = wallStatus;
        else statusText.textContent = `Drawing by ${entry.author}${entry.created_at ? `, ${formatDate(entry.created_at)}` : ''}`;
      }

      function showWall() {
        ctx.setTitle(WALL_TITLE, WALL_TITLE);
        address.value = WALL_ADDRESS;
        back.disabled = true;
      }

      function openViewer(entry) {
        const wasOpen = viewingId !== null;
        viewingId = entry.id;
        select(entry.id);
        viewerImage.src = entry.drawing_data_url;
        viewerImage.alt = `Drawing by ${entry.author}`;
        const name = document.createElement('strong');
        name.textContent = entry.author;
        const date = formatDate(entry.created_at);
        viewerCredit.replaceChildren(createFlag(entry.country_code), name, document.createTextNode(date ? ` · ${date}` : ''));
        viewerMessage.textContent = entry.message || '';
        viewerMessage.hidden = !entry.message;
        const position = ordered.findIndex(item => item.id === entry.id);
        for (const step of viewer.querySelectorAll('[data-step]')) step.disabled = ordered.length < 2;
        ctx.setTitle(`Drawing by ${entry.author} - Windows Picture and Fax Viewer`, 'Picture Viewer');
        address.value = `${WALL_ADDRESS}\\drawing-${entry.id}.png`;
        statusText.textContent = `${position + 1} of ${ordered.length}`;
        back.disabled = false;
        scroller.hidden = true;
        viewer.hidden = false;
        if (!wasOpen) viewer.querySelector('.dw-viewer-back').focus({ preventScroll: true });
      }

      function closeViewer() {
        if (viewingId === null) return;
        const id = viewingId;
        viewingId = null;
        viewer.hidden = true;
        scroller.hidden = false;
        showWall();
        select(entries.some(entry => entry.id === id) ? id : null);
        cardFor(id)?.querySelector('button').focus({ preventScroll: true });
      }

      function step(offset) {
        if (!ordered.length) return;
        const position = ordered.findIndex(item => item.id === viewingId);
        openViewer(ordered[(position + offset + ordered.length) % ordered.length]);
      }

      function render() {
        const focusedId = document.activeElement?.closest('.polaroid')?.dataset.id;
        board.replaceChildren();
        ordered = [...entries].sort((a, b) => random(a.id, 0) - random(b.id, 0));
        for (const entry of ordered) {
          const card = document.createElement('figure');
          card.className = 'polaroid';
          card.setAttribute('role', 'listitem');
          card.dataset.id = entry.id;
          card.dataset.ratio = drawingRatio(entry.drawing_data_url);
          card.classList.toggle('selected', entry.id === selectedId);
          card.style.setProperty('--pin', Math.floor(random(entry.id, 4) * 4));
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', `Drawing by ${entry.author}. Press Enter to open.`);
          const thumbnail = document.createElement('img');
          thumbnail.src = entry.drawing_data_url;
          thumbnail.alt = '';
          thumbnail.loading = 'lazy';
          thumbnail.addEventListener('load', () => {
            if (closed) return;
            card.dataset.ratio = thumbnail.naturalWidth / thumbnail.naturalHeight;
            layout();
          }, { once: true });
          button.append(thumbnail);
          // Like the desktop: click selects, double-click opens; one tap opens on touch.
          button.addEventListener('click', event => {
            playClick();
            if (window.innerWidth <= 780 || event.pointerType === 'touch') openViewer(entry);
            else select(entry.id);
          });
          button.addEventListener('dblclick', () => openViewer(entry));
          button.addEventListener('keydown', event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            openViewer(entry);
          });
          const caption = document.createElement('figcaption');
          const artist = document.createElement('span');
          artist.className = 'artist';
          const name = document.createElement('span');
          name.className = 'artist-name';
          name.textContent = entry.author;
          artist.append(createFlag(entry.country_code), name);
          const date = document.createElement('time');
          date.className = 'drawing-date';
          date.dateTime = entry.created_at;
          date.textContent = formatDate(entry.created_at);
          caption.append(artist, date);
          card.append(button, caption);
          board.append(card);
        }
        layout();
        count.textContent = `${entries.length} drawing${entries.length === 1 ? '' : 's'}`;
        if (focusedId) cardFor(Number(focusedId))?.querySelector('button').focus({ preventScroll: true });
        if (viewingId !== null) {
          const viewing = entries.find(entry => entry.id === viewingId);
          if (viewing) openViewer(viewing);
          else closeViewer();
        }
      }

      // The viewer and a selected drawing own the status text until they let go of it.
      function setWallStatus(text) {
        wallStatus = text;
        if (viewingId === null && selectedId === null) statusText.textContent = text;
      }

      function showEmpty(text) {
        empty.hidden = !text;
        empty.querySelector('p').textContent = text || '';
      }

      async function loadDrawings() {
        if (request || closed) return;
        const controller = new AbortController();
        request = controller;
        refresh.disabled = true;
        setWallStatus(`Opening ${WALL_ADDRESS}…`);
        try {
          const next = [];
          let total;
          do {
            const response = await fetch(`/api/drawings?limit=50&offset=${next.length}`, {
              signal: controller.signal, cache: 'no-store',
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (closed) return;
            next.push(...data.entries);
            total = data.total;
            if (!data.entries.length) break;
          } while (next.length < total);
          // The API is authoritative; keep malformed/non-image entries off the board.
          entries = next.filter(entry => entry.favorite_count >= 2 && entry.drawing_data_url?.startsWith('data:image/png;base64,'));
          refreshedAt = Date.now();
          const serialized = JSON.stringify(entries);
          if (serialized !== lastData) {
            lastData = serialized;
            render();
          }
          showEmpty(entries.length ? '' : 'No drawings are pinned up yet. Draw something in Paint, sign the guestbook with it, and once it collects 2 likes it goes up here.');
          setWallStatus('Done');
        } catch (error) {
          if (closed || error.name === 'AbortError') return;
          setWallStatus(entries.length
            ? 'Refresh failed. Showing the drawings from the last refresh.'
            : 'Couldn’t reach the drawings. Press F5 to try again.');
          if (!entries.length) showEmpty('The drawings couldn’t be loaded. Press F5 or click Refresh to try again.');
        } finally {
          if (!closed && request === controller) {
            request = null;
            refresh.disabled = false;
          }
        }
      }

      function arrange() {
        arrangement++;
        render();
      }

      back.addEventListener('click', closeViewer);
      newDrawing.addEventListener('click', () => ctx.wm.openApp('paint'));
      empty.querySelector('button').addEventListener('click', () => ctx.wm.openApp('paint'));
      shuffle.addEventListener('click', arrange);
      refresh.addEventListener('click', loadDrawings);
      viewer.querySelector('.dw-viewer-back').addEventListener('click', closeViewer);
      for (const button of viewer.querySelectorAll('[data-step]')) {
        button.addEventListener('click', () => { playClick(); step(Number(button.dataset.step)); });
      }
      viewerImage.addEventListener('dblclick', closeViewer);
      // Clicking empty cork clears the selection, like clicking an empty folder.
      board.parentElement.addEventListener('click', event => {
        if (!event.target.closest('.polaroid, .paper-note')) {
          select(null);
          statusText.textContent = wallStatus;
        }
      });
      root.addEventListener('keydown', event => {
        if (event.key === 'F5') {
          event.preventDefault();
          loadDrawings();
        } else if (viewingId !== null && event.key === 'Escape') {
          event.stopPropagation();
          closeViewer();
        } else if (viewingId !== null && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
          event.preventDefault();
          step(event.key === 'ArrowLeft' ? -1 : 1);
        } else if (viewingId !== null && event.key === 'Backspace') {
          event.preventDefault();
          closeViewer();
        }
      });

      showWall();
      count.textContent = '';
      const observer = new ResizeObserver(layout);
      observer.observe(board);
      const onVisibility = () => { if (!document.hidden) loadDrawings(); };
      document.addEventListener('visibilitychange', onVisibility);
      const timer = setInterval(onVisibility, 30000);
      loadDrawings();
      return {
        onFocus() {
          // Keep F5 working after the title bar is clicked.
          if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });
          if (Date.now() - refreshedAt >= 30000) onVisibility();
        },
        onClose() {
          closed = true;
          request?.abort();
          clearInterval(timer);
          observer.disconnect();
          document.removeEventListener('visibilitychange', onVisibility);
        },
      };
    },
  };
}
