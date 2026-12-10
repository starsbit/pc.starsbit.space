// My Pictures (Windows XP Explorer) + Windows Picture and Fax Viewer.
import { WALLPAPERS, setWallpaper } from '../store.js';
import { playBalloon, playClick } from '../sound.js';

export function createGalleryPicturesApp() {
  return {
    title: 'My Pictures',
    taskTitle: 'My Pictures',
    icon: 'assets/icons/xp/289(32x32).png',
    width: 780,
    height: 520,
    minWidth: 420,
    minHeight: 320,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'pic-app';

      // Menu Bar
      const menubar = document.createElement('div');
      menubar.className = 'xp-menubar';
      for (const m of ['File', 'Edit', 'View', 'Favorites', 'Tools', 'Help']) {
        const el = document.createElement('span');
        el.className = 'xp-menu-trigger';
        el.textContent = m;
        menubar.appendChild(el);
      }

      // Explorer Toolbar
      const toolbar = document.createElement('div');
      toolbar.className = 'xp-toolbar';

      const backToFolderBtn = document.createElement('button');
      backToFolderBtn.type = 'button';
      backToFolderBtn.className = 'xp-tb-btn';
      const backImg = document.createElement('img');
      backImg.src = 'assets/icons/xp/back.png';
      backImg.alt = '';
      backToFolderBtn.append(backImg, document.createTextNode('Back'));

      const thumbsBtn = document.createElement('button');
      thumbsBtn.type = 'button';
      thumbsBtn.className = 'xp-tb-btn active';
      thumbsBtn.textContent = 'Thumbnails';

      const filmstripBtn = document.createElement('button');
      filmstripBtn.type = 'button';
      filmstripBtn.className = 'xp-tb-btn';
      filmstripBtn.textContent = 'Filmstrip';

      const viewerBtn = document.createElement('button');
      viewerBtn.type = 'button';
      viewerBtn.className = 'xp-tb-btn';
      const vwImg = document.createElement('img');
      vwImg.src = 'assets/icons/xp/238(16x16).png';
      vwImg.alt = '';
      viewerBtn.append(vwImg, document.createTextNode('Picture Viewer'));

      const setWpBtn = document.createElement('button');
      setWpBtn.type = 'button';
      setWpBtn.className = 'xp-tb-btn';
      const wpImg = document.createElement('img');
      wpImg.src = 'assets/icons/xp/227(16x16).png';
      wpImg.alt = '';
      setWpBtn.append(wpImg, document.createTextNode('Set as Background'));

      const sep = document.createElement('span');
      sep.className = 'xp-tb-sep';
      toolbar.append(backToFolderBtn, sep, thumbsBtn, filmstripBtn, viewerBtn, setWpBtn);

      // Address bar
      const addrBar = document.createElement('div');
      addrBar.className = 'ie-addressbar';
      const addrLbl = document.createElement('span');
      addrLbl.className = 'ie-address-label';
      addrLbl.textContent = 'Address';
      const addrBox = document.createElement('div');
      addrBox.className = 'ie-address-box';
      const addrIcon = document.createElement('img');
      addrIcon.src = 'assets/icons/xp/folder.png';
      addrIcon.width = 14;
      addrIcon.height = 14;
      addrIcon.alt = '';
      const addrText = document.createElement('input');
      addrText.type = 'text';
      addrText.readOnly = true;
      addrText.value = 'C:\\Documents and Settings\\starsbit\\My Documents\\My Pictures';
      addrBox.append(addrIcon, addrText);
      addrBar.append(addrLbl, addrBox);

      // Main Explorer Area
      const main = document.createElement('div');
      main.className = 'pic-main';

      // Authentic XP Blue Task Pane
      const taskpane = document.createElement('aside');
      taskpane.className = 'pic-taskpane';

      // Card 1: Picture Tasks
      const tasksCard = document.createElement('div');
      tasksCard.className = 'xp-task-card';
      const tasksHead = document.createElement('div');
      tasksHead.className = 'xp-task-card-head';
      tasksHead.textContent = 'Picture Tasks';
      const tasksBody = document.createElement('div');
      tasksBody.className = 'xp-task-card-body';

      const taskSlide = document.createElement('button');
      taskSlide.type = 'button';
      taskSlide.className = 'xp-task-link';
      taskSlide.textContent = '▶ View as a slide show';

      const taskViewer = document.createElement('button');
      taskViewer.type = 'button';
      taskViewer.className = 'xp-task-link';
      taskViewer.textContent = '🔍 Open in Picture Viewer';

      const taskSetBg = document.createElement('button');
      taskSetBg.type = 'button';
      taskSetBg.className = 'xp-task-link';
      taskSetBg.textContent = '🖥 Set as desktop background';

      tasksBody.append(taskSlide, taskViewer, taskSetBg);
      tasksCard.append(tasksHead, tasksBody);

      // Card 2: Albums / Folders
      const placesCard = document.createElement('div');
      placesCard.className = 'xp-task-card';
      const placesHead = document.createElement('div');
      placesHead.className = 'xp-task-card-head';
      placesHead.textContent = 'Picture Folders';
      const placesBody = document.createElement('div');
      placesBody.className = 'xp-task-card-body';

      const albumGalleryBtn = document.createElement('button');
      albumGalleryBtn.type = 'button';
      albumGalleryBtn.className = 'xp-task-link active';
      albumGalleryBtn.textContent = '📁 My Pictures (Gallery)';

      const albumWallpapersBtn = document.createElement('button');
      albumWallpapersBtn.type = 'button';
      albumWallpapersBtn.className = 'xp-task-link';
      albumWallpapersBtn.textContent = '📁 XP Sample Wallpapers';

      placesBody.append(albumGalleryBtn, albumWallpapersBtn);
      placesCard.append(placesHead, placesBody);

      // Card 3: Details
      const detailsCard = document.createElement('div');
      detailsCard.className = 'xp-task-card';
      const detailsHead = document.createElement('div');
      detailsHead.className = 'xp-task-card-head';
      detailsHead.textContent = 'Details';
      const detailsBody = document.createElement('div');
      detailsBody.className = 'xp-task-card-body';
      detailsCard.append(detailsHead, detailsBody);

      taskpane.append(tasksCard, placesCard, detailsCard);

      // Content pane
      const contentPane = document.createElement('div');
      contentPane.className = 'pic-content';

      main.append(taskpane, contentPane);

      // Status bar
      const statusbar = document.createElement('div');
      statusbar.className = 'xp-statusbar';
      const sbLeft = document.createElement('span');
      sbLeft.textContent = 'Loading gallery...';
      const sbRight = document.createElement('span');
      sbRight.className = 'xp-statusbar-pane';
      sbRight.textContent = 'My Computer';
      statusbar.append(sbLeft, sbRight);

      root.append(menubar, toolbar, addrBar, main, statusbar);
      container.appendChild(root);

      let galleryItems = [];
      let galleryStatus = 'Loading pictures from Zukan…';
      let closed = false;
      const request = new AbortController();
      const wallpaperItems = WALLPAPERS.filter((w) => w.src).map((w) => ({
        id: `wp-${w.id}`,
        wallpaperId: w.id,
        title: w.name,
        filename: `${w.id}.jpg`,
        src: w.src,
        date: 'Windows XP',
        dimensions: '1920 x 1080',
        caption: `Classic Windows XP "${w.name}" wallpaper.`,
      }));

      let activeAlbum = 'gallery'; // 'gallery' | 'wallpapers'
      let viewMode = 'thumbnails'; // 'thumbnails' | 'filmstrip' | 'viewer'
      let selectedIndex = 0;
      let zoom = 1;
      let rotation = 0;
      let slideshowTimer = null;

      function currentList() {
        return activeAlbum === 'wallpapers' ? wallpaperItems : galleryItems;
      }

      function stopSlideshow() {
        if (slideshowTimer) {
          clearInterval(slideshowTimer);
          slideshowTimer = null;
        }
      }

      function applyCurrentAsWallpaper() {
        const list = currentList();
        const item = list[selectedIndex];
        if (!item) return;
        if (item.wallpaperId) {
          setWallpaper({ wallpaperId: item.wallpaperId });
        } else {
          setWallpaper({ wallpaperId: 'custom', customWallpaperSrc: item.src });
        }
        playBalloon();
        sbLeft.textContent = `Desktop background changed to "${item.title}"!`;
      }

      function renderDetails() {
        const list = currentList();
        const item = list[selectedIndex];
        detailsBody.replaceChildren();
        if (!item) {
          detailsBody.textContent = 'Select a picture to see details.';
          return;
        }
        const title = document.createElement('strong');
        title.textContent = item.title;
        const meta = document.createElement('div');
        meta.textContent = `${item.filename} • ${item.dimensions || ''}`;
        const date = document.createElement('div');
        date.textContent = item.date ? `Date: ${item.date}` : '';
        const cap = document.createElement('div');
        cap.style.marginTop = '4px';
        cap.textContent = item.caption || '';
        detailsBody.append(title, meta, date, cap);
      }

      function render() {
        const list = currentList();
        if (selectedIndex >= list.length) selectedIndex = Math.max(0, list.length - 1);

        backToFolderBtn.disabled = viewMode !== 'viewer';
        thumbsBtn.classList.toggle('active', viewMode === 'thumbnails');
        filmstripBtn.classList.toggle('active', viewMode === 'filmstrip');
        viewerBtn.classList.toggle('active', viewMode === 'viewer');
        albumGalleryBtn.classList.toggle('active', activeAlbum === 'gallery');
        albumWallpapersBtn.classList.toggle('active', activeAlbum === 'wallpapers');

        const folderPath =
          activeAlbum === 'wallpapers'
            ? 'C:\\WINDOWS\\Web\\Wallpaper'
            : 'C:\\Documents and Settings\\starsbit\\My Documents\\My Pictures';
        addrText.value = folderPath;

        const selectedItem = list[selectedIndex];
        if (viewMode === 'viewer' && selectedItem) {
          ctx.setTitle(`${selectedItem.title} - Windows Picture and Fax Viewer`, 'Picture Viewer');
        } else {
          ctx.setTitle(activeAlbum === 'wallpapers' ? 'XP Sample Wallpapers' : 'My Pictures', 'My Pictures');
        }

        renderDetails();
        contentPane.replaceChildren();
        sbLeft.textContent = `${list.length} object(s)`;

        if (!list.length) {
          const box = document.createElement('div');
          box.className = 'pic-empty-box';

          const folderImg = document.createElement('img');
          folderImg.src = 'assets/icons/xp/289(32x32).png';
          folderImg.alt = '';
          folderImg.width = 32;
          folderImg.height = 32;

          const heading = document.createElement('h3');
          heading.textContent = 'This folder is empty';

          const desc = document.createElement('p');
          desc.textContent = galleryStatus || 'This Zukan album has no pictures yet.';
          if (galleryStatus) heading.textContent = 'My Pictures — Zukan';
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.textContent = 'Refresh pictures';
          retryBtn.disabled = galleryStatus === 'Loading pictures from Zukan…';
          retryBtn.addEventListener('click', loadGallery);
          box.append(retryBtn);

          const browseWpBtn = document.createElement('button');
          browseWpBtn.type = 'button';
          browseWpBtn.textContent = `Browse ${wallpaperItems.length} XP Sample Wallpapers`;
          browseWpBtn.addEventListener('click', () => {
            playClick();
            stopSlideshow();
            activeAlbum = 'wallpapers';
            selectedIndex = 0;
            viewMode = 'thumbnails';
            render();
          });

          box.append(folderImg, heading, desc, browseWpBtn);
          contentPane.appendChild(box);
          return;
        }

        if (viewMode === 'viewer') {
          const viewer = document.createElement('div');
          viewer.className = 'pic-viewer';

          const stage = document.createElement('div');
          stage.className = 'pic-viewer-stage';
          const img = document.createElement('img');
          img.className = 'pic-viewer-img';
          img.src = selectedItem.src;
          img.alt = selectedItem.title;
          img.style.transform = `scale(${zoom}) rotate(${rotation}deg)`;
          stage.appendChild(img);

          const caption = document.createElement('div');
          caption.className = 'pic-viewer-caption';
          caption.textContent = `${selectedIndex + 1} / ${list.length} — ${selectedItem.title}${selectedItem.caption ? `: ${selectedItem.caption}` : ''}`;

          const bar = document.createElement('div');
          bar.className = 'pic-viewer-bar';

          const mkBtn = (text, fn) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.addEventListener('click', () => {
              playClick();
              fn();
            });
            return b;
          };

          bar.append(
            mkBtn('◀ Prev', () => {
              selectedIndex = (selectedIndex - 1 + list.length) % list.length;
              zoom = 1;
              rotation = 0;
              render();
            }),
            mkBtn('Next ▶', () => {
              selectedIndex = (selectedIndex + 1) % list.length;
              zoom = 1;
              rotation = 0;
              render();
            }),
            mkBtn(slideshowTimer ? '⏸ Stop Slideshow' : '▶ Slideshow', () => {
              if (slideshowTimer) {
                stopSlideshow();
              } else {
                slideshowTimer = setInterval(() => {
                  const cur = currentList();
                  if (!cur.length) return;
                  selectedIndex = (selectedIndex + 1) % cur.length;
                  zoom = 1;
                  rotation = 0;
                  render();
                }, 3200);
              }
              render();
            }),
            mkBtn('Zoom +', () => {
              zoom = Math.min(2.5, +(zoom + 0.25).toFixed(2));
              render();
            }),
            mkBtn('Zoom −', () => {
              zoom = Math.max(0.5, +(zoom - 0.25).toFixed(2));
              render();
            }),
            mkBtn('Actual', () => {
              zoom = 1;
              rotation = 0;
              render();
            }),
            mkBtn('↻ Rotate', () => {
              rotation = (rotation + 90) % 360;
              render();
            }),
            mkBtn('Set as Wallpaper', applyCurrentAsWallpaper),
          );

          viewer.append(stage, caption, bar);
          contentPane.appendChild(viewer);
          return;
        }

        const makeThumbCard = (item, idx) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'pic-thumb-card';
          if (idx === selectedIndex) card.classList.add('selected');

          const frame = document.createElement('div');
          frame.className = 'pic-thumb-frame';
          const img = document.createElement('img');
          img.src = item.thumbnail || item.src;
          img.alt = item.title;
          img.loading = 'lazy';
          frame.appendChild(img);

          const name = document.createElement('span');
          name.className = 'pic-thumb-name';
          name.textContent = item.title;

          card.append(frame, name);
          card.addEventListener('click', () => {
            playClick();
            selectedIndex = idx;
            render();
          });
          card.addEventListener('dblclick', () => {
            selectedIndex = idx;
            zoom = 1;
            rotation = 0;
            viewMode = 'viewer';
            render();
          });
          return card;
        };

        if (viewMode === 'filmstrip') {
          const fs = document.createElement('div');
          fs.className = 'pic-filmstrip';

          const stage = document.createElement('div');
          stage.className = 'pic-filmstrip-stage';
          const big = document.createElement('img');
          big.src = selectedItem.src;
          big.alt = selectedItem.title;
          big.style.cursor = 'zoom-in';
          big.addEventListener('dblclick', () => {
            viewMode = 'viewer';
            render();
          });
          const cap = document.createElement('div');
          cap.className = 'pic-filmstrip-caption';
          cap.textContent = `${selectedItem.title} — ${selectedItem.caption || ''}`;
          stage.append(big, cap);

          const strip = document.createElement('div');
          strip.className = 'pic-filmstrip-strip';
          list.forEach((item, idx) => strip.appendChild(makeThumbCard(item, idx)));

          fs.append(stage, strip);
          contentPane.appendChild(fs);
          return;
        }

        // Thumbnails grid
        const grid = document.createElement('div');
        grid.className = 'pic-thumb-grid';
        list.forEach((item, idx) => grid.appendChild(makeThumbCard(item, idx)));
        contentPane.appendChild(grid);
      }

      // Wire controls
      backToFolderBtn.addEventListener('click', () => {
        playClick();
        stopSlideshow();
        viewMode = 'thumbnails';
        render();
      });
      thumbsBtn.addEventListener('click', () => {
        playClick();
        stopSlideshow();
        viewMode = 'thumbnails';
        render();
      });
      filmstripBtn.addEventListener('click', () => {
        playClick();
        stopSlideshow();
        viewMode = 'filmstrip';
        render();
      });
      viewerBtn.addEventListener('click', () => {
        playClick();
        zoom = 1;
        rotation = 0;
        viewMode = 'viewer';
        render();
      });
      setWpBtn.addEventListener('click', applyCurrentAsWallpaper);
      taskSetBg.addEventListener('click', applyCurrentAsWallpaper);
      taskViewer.addEventListener('click', () => {
        playClick();
        zoom = 1;
        rotation = 0;
        viewMode = 'viewer';
        render();
      });
      taskSlide.addEventListener('click', () => {
        playClick();
        viewMode = 'viewer';
        stopSlideshow();
        slideshowTimer = setInterval(() => {
          const cur = currentList();
          if (!cur.length) return;
          selectedIndex = (selectedIndex + 1) % cur.length;
          zoom = 1;
          rotation = 0;
          render();
        }, 3200);
        render();
      });

      albumGalleryBtn.addEventListener('click', () => {
        playClick();
        stopSlideshow();
        activeAlbum = 'gallery';
        selectedIndex = 0;
        viewMode = 'thumbnails';
        render();
      });
      albumWallpapersBtn.addEventListener('click', () => {
        playClick();
        stopSlideshow();
        activeAlbum = 'wallpapers';
        selectedIndex = 0;
        viewMode = 'thumbnails';
        render();
      });

      async function loadGallery() {
        galleryStatus = 'Loading pictures from Zukan…';
        render();
        try {
          const response = await fetch('/api/gallery', { signal: request.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          if (closed) return;
          galleryItems = Array.isArray(data.items) ? data.items : [];
          galleryStatus = data.configured === false
            ? 'The Zukan picture album has not been connected yet.' : '';
        } catch (error) {
          if (closed || error.name === 'AbortError') return;
          galleryStatus = 'Zukan is unavailable right now. Please try again in a moment.';
        }
        render();
      }
      loadGallery();

      return {
        onClose() {
          closed = true;
          request.abort();
          stopSlideshow();
        },
      };
    },
  };
}
