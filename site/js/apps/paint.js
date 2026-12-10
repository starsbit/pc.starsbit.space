// Windows XP Paint with a resizable canvas and guestbook attachments.
import { emit } from '../store.js';
import { playBalloon, playClick } from '../sound.js';

const CANVAS_W = 440;
const CANVAS_H = 280;
const MAX_UNDO = 25;

const XP_PALETTE = [
  '#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080',
  '#800080', '#808040', '#004040', '#0080ff', '#004080', '#8000ff', '#804000',
  '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff',
  '#ff00ff', '#ffff80', '#00ff80', '#80ffff', '#8080ff', '#ff0080', '#ff8040',
];

const TOOLS = [
  { id: 'pencil', label: '✎', title: 'Pencil' },
  { id: 'brush', label: '🖌', title: 'Brush' },
  { id: 'eraser', label: '⌫', title: 'Eraser' },
  { id: 'fill', label: '🪣', title: 'Fill With Color' },
  { id: 'picker', label: '💉', title: 'Pick Color' },
  { id: 'line', label: '╱', title: 'Line' },
  { id: 'rect', label: '▭', title: 'Rectangle' },
  { id: 'ellipse', label: '◯', title: 'Ellipse' },
];

const SIZES = [1, 3, 6, 10, 20, 32];

function hexToRgba(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function createPaintApp() {
  return {
    title: 'untitled - Paint',
    taskTitle: 'untitled - Paint',
    icon: 'assets/icons/xp/680(16x16).png',
    width: 680,
    height: 495,
    minWidth: 440,
    minHeight: 360,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'paint-app';
      root.tabIndex = -1;

      // Top Toolbar
      const toolbar = document.createElement('div');
      toolbar.className = 'xp-toolbar';

      const mkTbBtn = (text, iconSrc, title) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'xp-tb-btn';
        if (title) b.title = title;
        if (iconSrc) {
          const im = document.createElement('img');
          im.src = iconSrc;
          im.alt = '';
          b.appendChild(im);
        }
        b.appendChild(document.createTextNode(text));
        return b;
      };

      const undoBtn = mkTbBtn('Undo', 'assets/icons/xp/back.png', 'Undo (Ctrl+Z)');
      undoBtn.disabled = true;
      const clearBtn = mkTbBtn('Clear', null, 'Clear canvas to background color');
      const saveBtn = mkTbBtn('Save PNG', null, 'Download PNG image');
      const sep = document.createElement('span');
      sep.className = 'xp-tb-sep';
      const postGbBtn = mkTbBtn('Post to Guestbook...', 'assets/icons/xp/ie-e.png', 'Attach this drawing to StarBook Guestbook');
      postGbBtn.style.fontWeight = '700';

      toolbar.append(undoBtn, clearBtn, saveBtn, sep, postGbBtn);

      const resizeBar = document.createElement('form');
      resizeBar.className = 'paint-resize-bar';
      const dimensionInput = (name, value, max) => {
        const label = document.createElement('label');
        label.textContent = `${name} `;
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '32';
        input.max = String(max);
        input.step = '1';
        input.value = String(value);
        input.required = true;
        input.setAttribute('aria-label', `Canvas ${name.toLowerCase()}`);
        label.appendChild(input);
        resizeBar.appendChild(label);
        return input;
      };
      const widthInput = dimensionInput('Width', CANVAS_W, 1600);
      const heightInput = dimensionInput('Height', CANVAS_H, 1200);
      const resizeBtn = mkTbBtn('Resize canvas', null, 'Preserve artwork at the top left; Undo restores cropped pixels');
      resizeBtn.type = 'submit';
      const resizeHint = document.createElement('small');
      resizeHint.textContent = 'px · up to 1600 × 1200 · scroll to explore';
      resizeBar.append(resizeBtn, resizeHint);

      // Workspace
      const workspace = document.createElement('div');
      workspace.className = 'paint-workspace';

      const toolbox = document.createElement('aside');
      toolbox.className = 'paint-toolbox';

      const toolsGrid = document.createElement('div');
      toolsGrid.className = 'paint-tools-grid';

      const sizesBox = document.createElement('div');
      sizesBox.className = 'paint-sizes';

      toolbox.append(toolsGrid, sizesBox);

      const canvasArea = document.createElement('div');
      canvasArea.className = 'paint-canvas-area';

      const canvas = document.createElement('canvas');
      canvas.className = 'paint-canvas tool-pencil';
      canvas.width = CANVAS_W;
      canvas.height = CANVAS_H;
      canvasArea.appendChild(canvas);

      workspace.append(toolbox, canvasArea);

      // Bottom Palette Bar
      const paletteBar = document.createElement('div');
      paletteBar.className = 'paint-palette-bar';

      const activeColors = document.createElement('div');
      activeColors.className = 'paint-active-colors';
      activeColors.title = 'Left-click palette: Foreground | Right-click palette: Background';
      const bgPreview = document.createElement('div');
      bgPreview.className = 'paint-bg-swatch';
      const fgPreview = document.createElement('div');
      fgPreview.className = 'paint-fg-swatch';
      activeColors.append(bgPreview, fgPreview);

      const swatchesWrap = document.createElement('div');
      swatchesWrap.className = 'paint-swatches';
      const customColor = document.createElement('input');
      customColor.type = 'color';
      customColor.value = '#000000';
      customColor.title = 'Choose a custom foreground color';
      customColor.setAttribute('aria-label', 'Custom paint color');
      customColor.addEventListener('input', () => {
        fgColor = customColor.value;
        updateColorPreviews();
      });
      paletteBar.append(activeColors, swatchesWrap, customColor);

      // Status bar
      const statusbar = document.createElement('div');
      statusbar.className = 'xp-statusbar';
      const statusMsg = document.createElement('span');
      statusMsg.textContent = 'Tip: double-click the active color for a rainbow brush.';
      const statusDims = document.createElement('span');
      statusDims.className = 'xp-statusbar-pane';
      statusDims.textContent = `${CANVAS_W} × ${CANVAS_H}px`;
      const statusCoords = document.createElement('span');
      statusCoords.className = 'xp-statusbar-pane';
      statusCoords.textContent = '0, 0';
      statusbar.append(statusMsg, statusCoords, statusDims);

      root.append(toolbar, resizeBar, workspace, paletteBar, statusbar);
      container.appendChild(root);

      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, CANVAS_W, CANVAS_H);

      let activeTool = 'pencil';
      let brushSize = 3;
      let fgColor = '#000000';
      let bgColor = '#ffffff';
      const undoStack = [];

      function updateColorPreviews() {
        fgPreview.style.background = fgColor;
        bgPreview.style.background = bgColor;
      }
      updateColorPreviews();

      function pushUndo() {
        undoStack.push(g.getImageData(0, 0, canvas.width, canvas.height));
        while (undoStack.length > MAX_UNDO ||
          (undoStack.length > 1 && undoStack.reduce((bytes, snap) => bytes + snap.data.byteLength, 0) > 32 * 1024 * 1024)) {
          undoStack.shift();
        }
        undoBtn.disabled = undoStack.length === 0;
      }

      function performUndo() {
        if (!undoStack.length) return;
        const snap = undoStack.pop();
        canvas.width = snap.width;
        canvas.height = snap.height;
        g.putImageData(snap, 0, 0);
        syncDimensions();
        undoBtn.disabled = undoStack.length === 0;
        statusMsg.textContent = 'Undid last action.';
      }

      function syncDimensions() {
        widthInput.value = String(canvas.width);
        heightInput.value = String(canvas.height);
        statusDims.textContent = `${canvas.width} × ${canvas.height}px`;
      }

      resizeBar.addEventListener('submit', (e) => {
        e.preventDefault();
        if (drawing || !resizeBar.reportValidity()) return;
        const width = Number(widthInput.value);
        const height = Number(heightInput.value);
        if (width === canvas.width && height === canvas.height) return;
        pushUndo();
        const previous = undoStack[undoStack.length - 1];
        canvas.width = width;
        canvas.height = height;
        g.fillStyle = bgColor;
        g.fillRect(0, 0, width, height);
        g.putImageData(previous, 0, 0);
        syncDimensions();
        statusMsg.textContent = 'Canvas resized. Undo restores the previous size and artwork.';
      });

      let rainbow = false;
      let hue = 0;
      fgPreview.title = 'Double-click to toggle the secret rainbow brush';
      fgPreview.addEventListener('dblclick', () => {
        rainbow = !rainbow;
        toolBtns.get('brush').click();
        statusMsg.textContent = rainbow ? 'Rainbow brush unlocked! Double-click the active color to switch it off.' : 'Rainbow brush off.';
      });
      const strokeColor = () => rainbow && activeTool === 'brush'
        ? `hsl(${hue++ * 7 % 360} 100% 50%)` : activeColor;

      // Build Tool Buttons
      const toolBtns = new Map();
      for (const tool of TOOLS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'paint-tool-btn';
        if (tool.id === activeTool) b.classList.add('active');
        b.textContent = tool.label;
        b.title = tool.title;
        b.setAttribute('aria-label', tool.title);
        b.addEventListener('click', () => {
          playClick();
          activeTool = tool.id;
          for (const [tid, btn] of toolBtns.entries()) {
            btn.classList.toggle('active', tid === activeTool);
          }
          canvas.classList.toggle('tool-pencil', activeTool === 'pencil' || activeTool === 'brush');
          statusMsg.textContent = `${tool.title} selected.`;
        });
        toolBtns.set(tool.id, b);
        toolsGrid.appendChild(b);
      }

      // Build Size Buttons
      const sizeBtns = new Map();
      for (const sz of SIZES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'paint-size-btn';
        if (sz === brushSize) b.classList.add('active');
        b.title = `${sz}px`;
        const bar = document.createElement('span');
        bar.style.height = `${Math.max(1, Math.min(8, sz))}px`;
        b.appendChild(bar);
        b.addEventListener('click', () => {
          playClick();
          brushSize = sz;
          for (const [s, btn] of sizeBtns.entries()) {
            btn.classList.toggle('active', s === brushSize);
          }
        });
        sizeBtns.set(sz, b);
        sizesBox.appendChild(b);
      }

      // Build 28-color XP Palette
      for (const color of XP_PALETTE) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'paint-swatch';
        sw.style.background = color;
        sw.title = `${color} (Left-click: Foreground, Right-click: Background)`;
        sw.setAttribute('aria-label', `Color ${color}`);
        sw.addEventListener('click', () => {
          fgColor = color;
          updateColorPreviews();
        });
        sw.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          bgColor = color;
          updateColorPreviews();
        });
        swatchesWrap.appendChild(sw);
      }

      // Iterative Scanline Flood Fill
      function floodFill(startX, startY, fillHex) {
        const sx = Math.floor(startX);
        const sy = Math.floor(startY);
        if (sx < 0 || sx >= canvas.width || sy < 0 || sy >= canvas.height) return;

        const img = g.getImageData(0, 0, canvas.width, canvas.height);
        const d = img.data;
        const startIdx = (sy * canvas.width + sx) * 4;
        const tr = d[startIdx];
        const tg = d[startIdx + 1];
        const tb = d[startIdx + 2];
        const ta = d[startIdx + 3];
        const [fr, fg, fb, fa] = hexToRgba(fillHex);

        if (tr === fr && tg === fg && tb === fb && ta === fa) return;

        const visited = new Uint8Array(canvas.width * canvas.height);
        const queue = [sx, sy];

        const matchesTarget = (idx) => {
          const p = idx * 4;
          return (
            Math.abs(d[p] - tr) <= 10 &&
            Math.abs(d[p + 1] - tg) <= 10 &&
            Math.abs(d[p + 2] - tb) <= 10 &&
            Math.abs(d[p + 3] - ta) <= 10
          );
        };

        while (queue.length > 0) {
          const cy = queue.pop();
          const cx = queue.pop();
          let lx = cx;
          while (lx >= 0 && !visited[cy * canvas.width + lx] && matchesTarget(cy * canvas.width + lx)) {
            lx--;
          }
          lx++;
          let rx = cx;
          while (rx < canvas.width && !visited[cy * canvas.width + rx] && matchesTarget(cy * canvas.width + rx)) {
            rx++;
          }
          rx--;

          let spanAbove = false;
          let spanBelow = false;
          for (let x = lx; x <= rx; x++) {
            const idx = cy * canvas.width + x;
            visited[idx] = 1;
            const p = idx * 4;
            d[p] = fr;
            d[p + 1] = fg;
            d[p + 2] = fb;
            d[p + 3] = fa;

            if (cy > 0) {
              const upIdx = (cy - 1) * canvas.width + x;
              const upMatch = !visited[upIdx] && matchesTarget(upIdx);
              if (!spanAbove && upMatch) {
                queue.push(x, cy - 1);
                spanAbove = true;
              } else if (spanAbove && !upMatch) {
                spanAbove = false;
              }
            }
            if (cy < canvas.height - 1) {
              const dnIdx = (cy + 1) * canvas.width + x;
              const dnMatch = !visited[dnIdx] && matchesTarget(dnIdx);
              if (!spanBelow && dnMatch) {
                queue.push(x, cy + 1);
                spanBelow = true;
              } else if (spanBelow && !dnMatch) {
                spanBelow = false;
              }
            }
          }
        }
        g.putImageData(img, 0, 0);
      }

      function canvasCoords(e) {
        const rect = canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
        const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
        return {
          x: Math.max(0, Math.min(canvas.width - 1, x)),
          y: Math.max(0, Math.min(canvas.height - 1, y)),
        };
      }

      let drawing = false;
      let startPt = null;
      let lastPt = null;
      let activeColor = '#000000';
      let shapeSnap = null;

      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      canvas.addEventListener('pointermove', (e) => {
        const pt = canvasCoords(e);
        statusCoords.textContent = `${Math.round(pt.x)}, ${Math.round(pt.y)}`;
        if (!drawing) return;

        if (activeTool === 'pencil' || activeTool === 'brush' || activeTool === 'eraser') {
          g.strokeStyle = activeTool === 'eraser' ? bgColor : strokeColor();
          g.lineWidth = activeTool === 'pencil' ? Math.min(2, brushSize) : brushSize * 1.5;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.beginPath();
          g.moveTo(lastPt.x, lastPt.y);
          g.lineTo(pt.x, pt.y);
          g.stroke();
          lastPt = pt;
        } else if (shapeSnap && (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse')) {
          g.putImageData(shapeSnap, 0, 0);
          g.strokeStyle = activeColor;
          g.lineWidth = brushSize;
          g.lineCap = 'round';
          g.lineJoin = 'round';

          if (activeTool === 'line') {
            g.beginPath();
            g.moveTo(startPt.x, startPt.y);
            g.lineTo(pt.x, pt.y);
            g.stroke();
          } else if (activeTool === 'rect') {
            const rx = Math.min(startPt.x, pt.x);
            const ry = Math.min(startPt.y, pt.y);
            const rw = Math.abs(pt.x - startPt.x);
            const rh = Math.abs(pt.y - startPt.y);
            g.strokeRect(rx, ry, rw, rh);
          } else if (activeTool === 'ellipse') {
            const cx = (startPt.x + pt.x) / 2;
            const cy = (startPt.y + pt.y) / 2;
            const rx = Math.abs(pt.x - startPt.x) / 2;
            const ry = Math.abs(pt.y - startPt.y) / 2;
            g.beginPath();
            g.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
            g.stroke();
          }
        }
      });

      canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();
        const pt = canvasCoords(e);
        const isRight = e.button === 2;
        activeColor = isRight ? bgColor : fgColor;

        if (activeTool === 'picker') {
          const px = g.getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data;
          const picked = rgbToHex(px[0], px[1], px[2]);
          if (isRight) bgColor = picked;
          else fgColor = picked;
          updateColorPreviews();
          statusMsg.textContent = `Picked color ${picked}`;
          return;
        }

        pushUndo();

        if (activeTool === 'fill') {
          floodFill(pt.x, pt.y, activeColor);
          return;
        }

        drawing = true;
        startPt = pt;
        lastPt = pt;
        canvas.setPointerCapture(e.pointerId);

        if (activeTool === 'pencil' || activeTool === 'brush' || activeTool === 'eraser') {
          g.fillStyle = activeTool === 'eraser' ? bgColor : strokeColor();
          const rad = (activeTool === 'pencil' ? Math.min(2, brushSize) : brushSize * 1.5) / 2;
          g.beginPath();
          g.arc(pt.x, pt.y, Math.max(0.6, rad), 0, Math.PI * 2);
          g.fill();
        } else if (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse') {
          shapeSnap = g.getImageData(0, 0, canvas.width, canvas.height);
        }
      });

      const finishStroke = () => {
        drawing = false;
        shapeSnap = null;
        startPt = null;
        lastPt = null;
      };
      canvas.addEventListener('pointerup', finishStroke);
      canvas.addEventListener('pointercancel', finishStroke);

      undoBtn.addEventListener('click', () => {
        playClick();
        performUndo();
      });

      clearBtn.addEventListener('click', () => {
        playClick();
        pushUndo();
        g.fillStyle = bgColor;
        g.fillRect(0, 0, canvas.width, canvas.height);
        statusMsg.textContent = 'Canvas cleared.';
      });

      saveBtn.addEventListener('click', () => {
        playClick();
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = 'paint-doodle.png';
        a.click();
        statusMsg.textContent = 'Saved paint-doodle.png';
      });

      postGbBtn.addEventListener('click', () => {
        playBalloon();
        // Keep the full resolution PNG for Save; guestbook has a 480 × 320 limit.
        const attachment = document.createElement('canvas');
        const scale = Math.min(1, 480 / canvas.width, 320 / canvas.height);
        attachment.width = Math.max(1, Math.round(canvas.width * scale));
        attachment.height = Math.max(1, Math.round(canvas.height * scale));
        attachment.getContext('2d').drawImage(canvas, 0, 0, attachment.width, attachment.height);
        let drawingDataUrl = attachment.toDataURL('image/png');
        while ((drawingDataUrl.length - 22) * 3 / 4 > 131072) {
          const smaller = document.createElement('canvas');
          smaller.width = Math.max(1, Math.floor(attachment.width * 0.8));
          smaller.height = Math.max(1, Math.floor(attachment.height * 0.8));
          smaller.getContext('2d').drawImage(attachment, 0, 0, smaller.width, smaller.height);
          attachment.width = smaller.width;
          attachment.height = smaller.height;
          attachment.getContext('2d').drawImage(smaller, 0, 0);
          drawingDataUrl = attachment.toDataURL('image/png');
        }
        emit('attach-guestbook-drawing', drawingDataUrl);
        ctx.wm.openApp('guestbook', { drawingDataUrl });
        statusMsg.textContent = 'Drawing attached! Add a message in Guestbook, then post both together.';
      });

      const onKeyDown = (e) => {
        if (!root.isConnected || e.target.closest('input, textarea, select')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          const win = root.closest('.xp-window');
          if (win && !win.classList.contains('inactive')) {
            e.preventDefault();
            performUndo();
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);

      return {
        onClose() {
          window.removeEventListener('keydown', onKeyDown);
        },
      };
    },
  };
}
