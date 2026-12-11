// Outlook Express 6 styled Blog Reader (inspired by evo's Mail-as-Blog, 100% Windows XP).
import { renderMarkdownToFragment } from '../markdown.js';
import { getPrefs, markBlogPostRead } from '../store.js';
import { playClick } from '../sound.js';
import { createFavoriteControl } from '../favorites.js';
import { createPostSortControl } from '../post-sort.js';

export function createBlogOutlookApp() {
  return {
    title: 'Inbox - Outlook Express (My Blog)',
    taskTitle: 'My Blog - Outlook Express',
    icon: 'assets/icons/xp/mail.png',
    width: 780,
    height: 520,
    minWidth: 420,
    minHeight: 320,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'oe-app';

      // Menu bar
      const menubar = document.createElement('div');
      menubar.className = 'xp-menubar';
      for (const label of ['File', 'Edit', 'View', 'Tools', 'Message', 'Help']) {
        const s = document.createElement('span');
        s.className = 'xp-menu-trigger';
        s.textContent = label;
        menubar.appendChild(s);
      }

      // Toolbar
      const toolbar = document.createElement('div');
      toolbar.className = 'xp-toolbar';

      const newMsgBtn = document.createElement('button');
      newMsgBtn.type = 'button';
      newMsgBtn.className = 'xp-tb-btn';
      const newIcon = document.createElement('img');
      newIcon.src = 'assets/icons/xp/300(16x16).png';
      newIcon.alt = '';
      newMsgBtn.append(newIcon, document.createTextNode('Sign Guestbook'));
      newMsgBtn.addEventListener('click', () => {
        playClick();
        ctx.wm.openApp('guestbook');
      });

      const refreshBtn = document.createElement('button');
      refreshBtn.type = 'button';
      refreshBtn.className = 'xp-tb-btn';
      const refIcon = document.createElement('img');
      refIcon.src = 'assets/icons/xp/309(16x16).png';
      refIcon.alt = '';
      refreshBtn.append(refIcon, document.createTextNode('Send/Recv'));

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'xp-tb-btn';
      const prevIcon = document.createElement('img');
      prevIcon.src = 'assets/icons/xp/back.png';
      prevIcon.alt = '';
      prevBtn.append(prevIcon, document.createTextNode('Prev'));

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'xp-tb-btn';
      const nextIcon = document.createElement('img');
      nextIcon.src = 'assets/icons/xp/forward.png';
      nextIcon.alt = '';
      nextBtn.append(nextIcon, document.createTextNode('Next'));

      const searchWrap = document.createElement('div');
      searchWrap.className = 'oe-search-wrap';
      const searchLabel = document.createElement('label');
      searchLabel.htmlFor = 'oe-blog-search';
      searchLabel.textContent = 'Find:';
      const searchInput = document.createElement('input');
      searchInput.id = 'oe-blog-search';
      searchInput.type = 'search';
      searchInput.placeholder = 'Filter posts...';
      searchWrap.append(searchLabel, searchInput);
      const sortControl = createPostSortControl('oe-blog-sort');

      const sep = document.createElement('span');
      sep.className = 'xp-tb-sep';
      toolbar.append(newMsgBtn, refreshBtn, sep, prevBtn, nextBtn, searchWrap, sortControl.label);

      // Main Split Layout
      const main = document.createElement('div');
      main.className = 'oe-main';

      // Left Folders Pane
      const foldersPane = document.createElement('aside');
      foldersPane.className = 'oe-folders';
      const foldersTitle = document.createElement('div');
      foldersTitle.className = 'oe-folders-title';
      foldersTitle.textContent = 'Local Folders';
      const folderListEl = document.createElement('div');
      foldersPane.append(foldersTitle, folderListEl);

      // Right: Post List + Splitter + Reading Pane
      const rightCol = document.createElement('div');
      rightCol.className = 'oe-right';

      const listPane = document.createElement('section');
      listPane.className = 'oe-list-pane';
      const listHeader = document.createElement('div');
      listHeader.className = 'oe-list-header';
      for (const h of ['✉', 'From', 'Subject', 'Category', 'Date']) {
        const span = document.createElement('span');
        span.textContent = h;
        listHeader.appendChild(span);
      }
      const listRowsEl = document.createElement('div');
      listRowsEl.className = 'oe-list-rows';
      listPane.append(listHeader, listRowsEl);

      const splitter = document.createElement('div');
      splitter.className = 'oe-splitter';
      splitter.title = 'Drag to resize message list';

      const previewPane = document.createElement('section');
      previewPane.className = 'oe-preview-pane';
      const previewMeta = document.createElement('div');
      previewMeta.className = 'oe-preview-meta';
      const previewArticle = document.createElement('article');
      previewArticle.className = 'oe-preview-article';
      previewPane.append(previewMeta, previewArticle);

      rightCol.append(listPane, splitter, previewPane);
      main.append(foldersPane, rightCol);

      // Status bar
      const statusbar = document.createElement('div');
      statusbar.className = 'xp-statusbar';
      const sbLeft = document.createElement('span');
      sbLeft.textContent = 'Loading posts...';
      const sbRight = document.createElement('span');
      sbRight.className = 'xp-statusbar-pane';
      sbRight.textContent = 'Blog - Local Folders';
      statusbar.append(sbLeft, sbRight);

      root.append(menubar, toolbar, main, statusbar);
      container.appendChild(root);

      // Draggable splitter
      splitter.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const startY = e.clientY;
        const startH = listPane.offsetHeight;
        const onMove = (ev) => {
          const maxH = Math.max(100, rightCol.clientHeight - 130);
          const nextH = Math.max(84, Math.min(maxH, startH + (ev.clientY - startY)));
          rightCol.style.setProperty('--oe-list-h', `${Math.round(nextH)}px`);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      let allPosts = [];
      let filteredPosts = [];
      let activeCategory = 'All';
      let selectedId = null;
      let favorites = {};
      const bodyCache = new Map();

      function renderFolders() {
        folderListEl.replaceChildren();
        const categories = ['All', ...new Set(allPosts.map((p) => p.category || 'Notes'))];
        const readMap = getPrefs().blogRead;

        for (const cat of categories) {
          const count = allPosts.filter((p) => cat === 'All' || (p.category || 'Notes') === cat).length;
          const unread = allPosts.filter(
            (p) => (cat === 'All' || (p.category || 'Notes') === cat) && !readMap[p.id],
          ).length;

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'oe-folder-btn';
          if (cat === activeCategory) btn.classList.add('selected');

          const left = document.createElement('span');
          left.className = 'oe-folder-left';
          const fImg = document.createElement('img');
          fImg.src = cat === 'All' ? 'assets/icons/xp/308(16x16).png' : 'assets/icons/xp/folder.png';
          fImg.width = 16;
          fImg.height = 16;
          fImg.alt = '';
          left.append(fImg, document.createTextNode(cat === 'All' ? 'Inbox (All)' : cat));

          const badge = document.createElement('span');
          badge.className = 'oe-folder-count';
          badge.textContent = unread > 0 ? `(${unread})` : `${count}`;

          btn.append(left, badge);
          btn.addEventListener('click', () => {
            playClick();
            activeCategory = cat;
            applyFilter();
          });
          folderListEl.appendChild(btn);
        }
      }

      async function selectPost(post, markRead = true) {
        if (!post) {
          selectedId = null;
          previewMeta.replaceChildren();
          previewArticle.replaceChildren();
          const p = document.createElement('p');
          p.textContent = 'Select a post from the list above to read it.';
          previewArticle.appendChild(p);
          return;
        }

        selectedId = post.id;
        if (markRead) {
          markBlogPostRead(post.id);
        }

        ctx.setTitle(`${post.title} - Outlook Express`, 'My Blog - Outlook Express');
        renderFolders();
        renderRows();

        // Render metadata header
        previewMeta.replaceChildren();
        const rows = [
          ['From:', post.author || 'starsbit'],
          ['Date:', post.date || ''],
          ['Subject:', post.title || ''],
        ];
        for (const [k, v] of rows) {
          const line = document.createElement('div');
          line.className = 'oe-preview-meta-row';
          const strong = document.createElement('strong');
          strong.textContent = k;
          line.append(strong, document.createTextNode(v));
          previewMeta.appendChild(line);
        }
        if (Array.isArray(post.tags) && post.tags.length) {
          const tagLine = document.createElement('div');
          tagLine.className = 'oe-preview-meta-row';
          const strong = document.createElement('strong');
          strong.textContent = 'Tags:';
          const tagWrap = document.createElement('span');
          tagWrap.className = 'oe-tags';
          for (const t of post.tags) {
            const chip = document.createElement('span');
            chip.className = 'oe-tag';
            chip.textContent = `#${t}`;
            tagWrap.appendChild(chip);
          }
          tagLine.append(strong, tagWrap);
          previewMeta.appendChild(tagLine);
        }

        previewMeta.appendChild(createFavoriteControl('blog', post.id, favorites[post.id] || null, (state) => {
          favorites[post.id] = state;
          applyFilter();
        }));

        previewArticle.replaceChildren();
        const loading = document.createElement('p');
        loading.textContent = 'Loading post...';
        previewArticle.appendChild(loading);

        try {
          let md = bodyCache.get(post.file);
          if (md === undefined) {
            const resp = await fetch(post.file);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            md = await resp.text();
            bodyCache.set(post.file, md);
          }
          if (selectedId !== post.id) return;
          previewArticle.replaceChildren(renderMarkdownToFragment(md));
          previewArticle.scrollTop = 0;
        } catch (err) {
          previewArticle.replaceChildren();
          const errP = document.createElement('p');
          errP.textContent = `Could not load ${post.file} (${err.message}).`;
          previewArticle.appendChild(errP);
        }

        updateNavButtons();
      }

      function updateNavButtons() {
        const idx = filteredPosts.findIndex((p) => p.id === selectedId);
        prevBtn.disabled = idx <= 0;
        nextBtn.disabled = idx < 0 || idx >= filteredPosts.length - 1;
      }

      function renderRows() {
        listRowsEl.replaceChildren();
        const readMap = getPrefs().blogRead;
        const unreadCount = filteredPosts.filter((p) => !readMap[p.id]).length;
        sbLeft.textContent = `${filteredPosts.length} post(s), ${unreadCount} unread`;

        if (!filteredPosts.length) {
          const empty = document.createElement('div');
          empty.style.padding = '12px';
          empty.style.color = '#666';
          empty.textContent = 'No blog posts match your filter.';
          listRowsEl.appendChild(empty);
          return;
        }

        for (const post of filteredPosts) {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'oe-row';
          const isUnread = !readMap[post.id];
          if (isUnread) row.classList.add('unread');
          if (post.id === selectedId) row.classList.add('selected');

          const cEnv = document.createElement('span');
          cEnv.textContent = isUnread ? '✉' : '📖';
          const cFrom = document.createElement('span');
          cFrom.textContent = post.author || 'starsbit';
          const cSubj = document.createElement('span');
          cSubj.textContent = post.title;
          const cCat = document.createElement('span');
          cCat.textContent = post.category || 'Notes';
          const cDate = document.createElement('span');
          cDate.textContent = post.date || '';

          row.append(cEnv, cFrom, cSubj, cCat, cDate);
          row.addEventListener('click', () => {
            playClick();
            selectPost(post, true);
          });
          listRowsEl.appendChild(row);
        }
      }

      function applyFilter() {
        const q = searchInput.value.trim().toLowerCase();
        filteredPosts = allPosts.filter((p) => {
          const matchCat = activeCategory === 'All' || (p.category || 'Notes') === activeCategory;
          if (!matchCat) return false;
          if (!q) return true;
          const hay = `${p.title} ${p.category} ${(p.tags || []).join(' ')} ${p.date}`.toLowerCase();
          return hay.includes(q);
        });
        filteredPosts.sort((a, b) => {
          const byFavorites = sortControl.select.value === 'favorites'
            ? (favorites[b.id]?.favorite_count || 0) - (favorites[a.id]?.favorite_count || 0)
            : 0;
          return byFavorites || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0);
        });
        renderFolders();
        renderRows();
        if (!filteredPosts.some((p) => p.id === selectedId)) {
          selectPost(filteredPosts[0] || null, false);
        } else {
          updateNavButtons();
        }
      }

      async function loadBlogIndex() {
        sbLeft.textContent = 'Checking for new posts...';
        try {
          const resp = await fetch('content/blog/index.json');
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = await resp.json();
          allPosts = Array.isArray(data.posts) ? data.posts : [];
          try {
            const response = await fetch('/api/favorites?kind=blog');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            favorites = (await response.json()).favorites || {};
            for (const post of allPosts) {
              favorites[post.id] ??= { favorite_count: 0, favorited: false };
            }
            sortControl.select.disabled = false;
            sortControl.select.title = '';
          } catch {
            sortControl.select.value = 'recent';
            sortControl.select.disabled = true;
            sortControl.select.title = 'Favorites are unavailable. Use Send/Recv to retry.';
          }
          applyFilter();
        } catch (err) {
          sbLeft.textContent = `Error loading blog index: ${err.message}`;
        }
      }

      searchInput.addEventListener('input', applyFilter);
      sortControl.select.addEventListener('change', applyFilter);
      refreshBtn.addEventListener('click', () => {
        playClick();
        bodyCache.clear();
        loadBlogIndex();
      });
      prevBtn.addEventListener('click', () => {
        const idx = filteredPosts.findIndex((p) => p.id === selectedId);
        if (idx > 0) {
          playClick();
          selectPost(filteredPosts[idx - 1], true);
        }
      });
      nextBtn.addEventListener('click', () => {
        const idx = filteredPosts.findIndex((p) => p.id === selectedId);
        if (idx >= 0 && idx < filteredPosts.length - 1) {
          playClick();
          selectPost(filteredPosts[idx + 1], true);
        }
      });

      loadBlogIndex();
      return {};
    },
  };
}
