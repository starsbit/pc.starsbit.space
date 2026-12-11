// Internet Explorer 6 hosting the live StarBook Guestbook (/api/guestbook) with text + doodles.
import { AVATAR_LIST, MOOD_LIST, createAvatarElement } from '../avatars.js';
import { on } from '../store.js';
import { createFavoriteControl } from '../favorites.js';
import { createPostSortControl } from '../post-sort.js';
import { turnstileToken, TurnstileError } from '../turnstile.js';
import { createRetroFooter } from '../retro-footer.js';
import { playBalloon, playClick, playError } from '../sound.js';

const PAGE_SIZE = 10;


function formatDate(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || '';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso || '';
  }
}

function safeHttpUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function createGuestbookIEApp() {
  return {
    title: "starsbit's Guestbook - Microsoft Internet Explorer",
    taskTitle: 'Guestbook - IE',
    icon: 'assets/icons/xp/ie-e.png',
    width: 720,
    height: 540,
    minWidth: 380,
    minHeight: 320,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'ie-app';

      // --- Menu Bar ---
      const menubar = document.createElement('div');
      menubar.className = 'xp-menubar';
      for (const name of ['File', 'Edit', 'View', 'Favorites', 'Tools', 'Help']) {
        const span = document.createElement('span');
        span.className = 'xp-menu-trigger';
        span.textContent = name;
        menubar.appendChild(span);
      }

      // --- Standard IE Toolbar ---
      const toolbar = document.createElement('div');
      toolbar.className = 'xp-toolbar';

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'xp-tb-btn';
      backBtn.disabled = true;
      const backImg = document.createElement('img');
      backImg.src = 'assets/icons/xp/back.png';
      backImg.alt = '';
      backBtn.append(backImg, document.createTextNode('Back'));

      const fwdBtn = document.createElement('button');
      fwdBtn.type = 'button';
      fwdBtn.className = 'xp-tb-btn';
      fwdBtn.disabled = true;
      const fwdImg = document.createElement('img');
      fwdImg.src = 'assets/icons/xp/forward.png';
      fwdImg.alt = '';
      fwdBtn.append(fwdImg, document.createTextNode('Forward'));

      const refreshBtn = document.createElement('button');
      refreshBtn.type = 'button';
      refreshBtn.className = 'xp-tb-btn';
      const refImg = document.createElement('img');
      refImg.src = 'assets/icons/xp/309(16x16).png';
      refImg.alt = '';
      refreshBtn.append(refImg, document.createTextNode('Refresh'));

      const homeBtn = document.createElement('button');
      homeBtn.type = 'button';
      homeBtn.className = 'xp-tb-btn';
      const homeImg = document.createElement('img');
      homeImg.src = 'assets/icons/xp/300(16x16).png';
      homeImg.alt = '';
      homeBtn.append(homeImg, document.createTextNode('Home'));

      const openPaintBtn = document.createElement('button');
      openPaintBtn.type = 'button';
      openPaintBtn.className = 'xp-tb-btn';
      const paintImg = document.createElement('img');
      paintImg.src = 'assets/icons/xp/680(16x16).png';
      paintImg.alt = '';
      openPaintBtn.append(paintImg, document.createTextNode('Draw in Paint'));

      const sep = document.createElement('span');
      sep.className = 'xp-tb-sep';
      toolbar.append(backBtn, fwdBtn, sep, refreshBtn, homeBtn, openPaintBtn);

      // --- Address Bar ---
      const addrBar = document.createElement('form');
      addrBar.className = 'ie-addressbar';
      const addrLabel = document.createElement('span');
      addrLabel.className = 'ie-address-label';
      addrLabel.textContent = 'Address';

      const addrBox = document.createElement('div');
      addrBox.className = 'ie-address-box';
      const addrFav = document.createElement('img');
      addrFav.src = 'assets/icons/xp/309(16x16).png';
      addrFav.width = 14;
      addrFav.height = 14;
      addrFav.alt = '';
      const addrInput = document.createElement('input');
      addrInput.type = 'text';
      addrInput.value = 'http://guestbook.starsbit.moe/';
      addrInput.setAttribute('aria-label', 'Address');
      addrBox.append(addrFav, addrInput);

      const goBtn = document.createElement('button');
      goBtn.type = 'submit';
      goBtn.className = 'ie-go-btn';
      const goImg = document.createElement('img');
      goImg.src = 'assets/icons/xp/290.png';
      goImg.width = 16;
      goImg.height = 16;
      goImg.alt = '';
      goBtn.append(goImg, document.createTextNode('Go'));

      addrBar.append(addrLabel, addrBox, goBtn);

      // --- Favorites / Links Bar ---
      const linksBar = document.createElement('div');
      linksBar.className = 'ie-linksbar';
      const linksTitle = document.createElement('span');
      linksTitle.className = 'ie-links-title';
      linksTitle.textContent = 'Links';
      linksBar.appendChild(linksTitle);

      const gbLink = document.createElement('button');
      gbLink.type = 'button';
      gbLink.className = 'ie-link-chip';
      gbLink.textContent = '★ StarBook Guestbook';
      gbLink.addEventListener('click', () => {
        playClick();
        addrInput.value = 'http://guestbook.starsbit.moe/';
        loadEntries(0);
      });

      const moeLink = document.createElement('a');
      moeLink.className = 'ie-link-chip';
      moeLink.href = 'https://starsbit.moe/';
      moeLink.target = '_blank';
      moeLink.rel = 'noopener noreferrer';
      moeLink.textContent = '↗ starsbit.moe';

      const zukanLink = document.createElement('a');
      zukanLink.className = 'ie-link-chip';
      zukanLink.href = 'https://zukan.starsbit.moe/';
      zukanLink.target = '_blank';
      zukanLink.rel = 'noopener noreferrer';
      zukanLink.textContent = '↗ zukan.starsbit.moe';

      const higurashiLink = document.createElement('a');
      higurashiLink.className = 'ie-link-chip';
      higurashiLink.href = 'https://higurashi.moe/';
      higurashiLink.target = '_blank';
      higurashiLink.rel = 'noopener noreferrer';
      higurashiLink.textContent = '↗ higurashi.moe';
      higurashiLink.title = 'When They Cry reading and watching order guide';

      const blogLink = document.createElement('button');
      blogLink.type = 'button';
      blogLink.className = 'ie-link-chip';
      blogLink.textContent = '✉ Open Blog';
      blogLink.addEventListener('click', () => {
        playClick();
        ctx.wm.openApp('blog');
      });

      linksBar.append(gbLink, moeLink, zukanLink, higurashiLink, blogLink);

      // --- IE Page Viewport ---
      const viewport = document.createElement('div');
      viewport.className = 'ie-viewport';

      const page = document.createElement('div');
      page.className = 'gb-page';

      // Banner
      const banner = document.createElement('header');
      banner.className = 'gb-banner';
      const bannerText = document.createElement('div');
      const h1 = document.createElement('h1');
      h1.textContent = "StarBook";
      const sub = document.createElement('p');
      sub.textContent = 'Leave a note or share a drawing from Paint!';
      bannerText.append(h1, sub);

      const counterBadge = document.createElement('div');
      counterBadge.className = 'gb-counter-badge';
      counterBadge.textContent = 'SIGNATURES: ...';
      banner.append(bannerText, counterBadge);

      const content = document.createElement('div');
      content.className = 'gb-content';

      // --- Compose Form ---
      const form = document.createElement('form');
      form.className = 'gb-compose-box';

      const composeTitle = document.createElement('h2');
      composeTitle.className = 'gb-compose-title';
      const composeLeft = document.createElement('span');
      composeLeft.textContent = 'Sign the Guestbook';
      composeTitle.appendChild(composeLeft);

      const formGrid = document.createElement('div');
      formGrid.className = 'gb-form-grid';

      // Author
      const authorField = document.createElement('div');
      authorField.className = 'gb-field';
      const authorLabel = document.createElement('label');
      authorLabel.htmlFor = 'gb-author';
      authorLabel.textContent = 'Name *';
      const authorInput = document.createElement('input');
      authorInput.id = 'gb-author';
      authorInput.type = 'text';
      authorInput.required = true;
      authorInput.maxLength = 32;
      authorInput.placeholder = 'Your name or handle';
      const authorWarning = document.createElement('small');
      authorWarning.id = 'gb-author-warning';
      authorWarning.className = 'gb-field-warning';
      authorWarning.setAttribute('role', 'alert');
      authorWarning.hidden = true;
      authorInput.setAttribute('aria-describedby', authorWarning.id);
      authorInput.addEventListener('input', () => {
        authorWarning.hidden = true;
        authorWarning.textContent = '';
        authorInput.removeAttribute('aria-invalid');
        if (statusBox.classList.contains('warning')) setStatus('', '');
      });
      authorField.append(authorLabel, authorInput, authorWarning);

      // Website
      const webField = document.createElement('div');
      webField.className = 'gb-field';
      const webLabel = document.createElement('label');
      webLabel.htmlFor = 'gb-website';
      webLabel.textContent = 'Website (optional)';
      const webInput = document.createElement('input');
      webInput.id = 'gb-website';
      webInput.type = 'url';
      webInput.maxLength = 160;
      webInput.placeholder = 'https://your-site.example';
      webField.append(webLabel, webInput);

      // Mood
      const moodField = document.createElement('div');
      moodField.className = 'gb-field';
      const moodLabel = document.createElement('label');
      moodLabel.htmlFor = 'gb-mood';
      moodLabel.textContent = 'Current Mood';
      const moodSelect = document.createElement('select');
      moodSelect.id = 'gb-mood';
      for (const m of MOOD_LIST) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.label} ${m.emoji}`;
        moodSelect.appendChild(opt);
      }
      moodField.append(moodLabel, moodSelect);

      // Avatar Picker
      let selectedAvatar = 'saber';
      const avatarField = document.createElement('div');
      avatarField.className = 'gb-field';
      const avatarLabel = document.createElement('label');
      avatarLabel.textContent = 'XP User Picture';
      const avatarPicker = document.createElement('div');
      avatarPicker.className = 'gb-avatar-picker';
      for (const av of AVATAR_LIST) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gb-avatar-opt';
        if (av.id === selectedAvatar) btn.classList.add('selected');
        btn.title = av.label;
        btn.setAttribute('aria-label', av.label);
        btn.appendChild(createAvatarElement(av.id));
        btn.addEventListener('click', () => {
          playClick();
          selectedAvatar = av.id;
          avatarPicker.querySelectorAll('.gb-avatar-opt').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
        avatarPicker.appendChild(btn);
      }
      avatarField.append(avatarLabel, avatarPicker);

      formGrid.append(authorField, webField, moodField, avatarField);

      // Message
      const msgField = document.createElement('div');
      msgField.className = 'gb-field';
      const msgLabel = document.createElement('label');
      msgLabel.htmlFor = 'gb-message';
      msgLabel.textContent = 'Message';
      const msgInput = document.createElement('textarea');
      msgInput.id = 'gb-message';
      msgInput.maxLength = 500;
      msgInput.placeholder = 'Say hi, share a thought, or add a message to your Paint drawing...';
      msgField.append(msgLabel, msgInput);

      const countryPrivacy = document.createElement('div');
      countryPrivacy.className = 'gb-country-privacy';
      const hideCountryInput = document.createElement('input');
      hideCountryInput.type = 'checkbox';
      hideCountryInput.id = 'gb-hide-country';
      const countryPrivacyText = document.createElement('label');
      countryPrivacyText.htmlFor = hideCountryInput.id;
      countryPrivacyText.textContent = 'Hide country flag (show a generic flag instead)';
      countryPrivacy.append(hideCountryInput, countryPrivacyText);

      // Honeypot
      const hpInput = document.createElement('input');
      hpInput.type = 'text';
      hpInput.className = 'gb-hp';
      hpInput.tabIndex = -1;
      hpInput.autocomplete = 'off';
      hpInput.setAttribute('aria-hidden', 'true');

      // Attached Paint drawing preview (when sent from MS Paint app)
      let externalDrawingUrl = null;
      const attachedPreview = document.createElement('div');
      attachedPreview.className = 'gb-attached-preview';
      attachedPreview.hidden = true;
      const attachedImg = document.createElement('img');
      attachedImg.alt = 'Attached MS Paint drawing';
      const attachedMeta = document.createElement('div');
      const attachedTitle = document.createElement('div');
      const attachedStrong = document.createElement('strong');
      attachedStrong.textContent = 'Drawing attached - it will be posted with your message.';
      attachedTitle.appendChild(attachedStrong);
      const removeAttachedBtn = document.createElement('button');
      removeAttachedBtn.type = 'button';
      removeAttachedBtn.textContent = 'Remove Drawing';
      removeAttachedBtn.style.marginTop = '6px';
      removeAttachedBtn.addEventListener('click', () => {
        playClick();
        externalDrawingUrl = null;
        attachedPreview.hidden = true;
        setStatus('', '');
      });
      attachedMeta.append(attachedTitle, removeAttachedBtn);
      attachedPreview.append(attachedImg, attachedMeta);

      // Status message & Submit row
      const statusBox = document.createElement('div');
      statusBox.className = 'gb-status';
      statusBox.hidden = true;

      function setStatus(type, text) {
        if (!text) {
          statusBox.hidden = true;
          return;
        }
        statusBox.hidden = false;
        statusBox.className = `gb-status ${type}`;
        statusBox.textContent = text;
      }

      const actionsRow = document.createElement('div');
      actionsRow.className = 'gb-form-actions';
      const hintText = document.createElement('small');
      hintText.style.color = '#556';
      hintText.textContent = 'Tip: You can post text, a doodle, or both!';
      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.textContent = 'Post to Guestbook';
      actionsRow.append(hintText, submitBtn);

      const drawingActions = document.createElement('div');
      drawingActions.className = 'gb-drawing-actions';
      const drawingHelp = document.createElement('span');
      drawingHelp.textContent = 'Draw in Paint, then choose “Post to Guestbook…” to attach it here.';
      const paintAttachBtn = document.createElement('button');
      paintAttachBtn.type = 'button';
      paintAttachBtn.textContent = 'Draw in Paint…';
      paintAttachBtn.addEventListener('click', () => openPaintAction());
      drawingActions.append(drawingHelp, paintAttachBtn);
      form.append(composeTitle, formGrid, msgField, countryPrivacy, hpInput, drawingActions, attachedPreview, statusBox, actionsRow);

      const openPaintAction = () => {
        playClick();
        ctx.wm.openApp('paint');
      };
      openPaintBtn.addEventListener('click', openPaintAction);

      // --- Entries List & Pagination ---
      const entriesList = document.createElement('div');
      entriesList.className = 'gb-entries-list';
      const sortControl = createPostSortControl('gb-sort');

      const pagination = document.createElement('div');
      pagination.className = 'gb-pagination';
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.textContent = '← Previous';
      const pageLabel = document.createElement('span');
      pageLabel.textContent = 'Page 1';
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.textContent = 'Next →';
      pagination.append(prevBtn, pageLabel, nextBtn);

      content.append(form, sortControl.label, entriesList, pagination);
      page.append(banner, content, createRetroFooter(ctx.wm));
      viewport.appendChild(page);

      // --- IE Status Bar ---
      const statusbar = document.createElement('div');
      statusbar.className = 'xp-statusbar';
      const sbLeft = document.createElement('span');
      sbLeft.textContent = 'Done';
      const sbRight = document.createElement('span');
      sbRight.className = 'xp-statusbar-pane';
      const zoneImg = document.createElement('img');
      zoneImg.src = 'assets/icons/xp/309(16x16).png';
      zoneImg.width = 14;
      zoneImg.height = 14;
      zoneImg.alt = '';
      sbRight.append(zoneImg, document.createTextNode('Internet'));
      statusbar.append(sbLeft, sbRight);

      root.append(menubar, toolbar, addrBar, linksBar, viewport, statusbar);
      container.appendChild(root);

      let currentOffset = 0;
      let totalEntries = 0;
      let loadVersion = 0;

      function renderEntries(entries, total) {
        totalEntries = total;
        counterBadge.textContent = `SIGNATURES: ${String(total).padStart(4, '0')}`;
        entriesList.replaceChildren();

        if (!entries.length) {
          const empty = document.createElement('div');
          empty.className = 'gb-status info';
          empty.textContent = 'No guestbook entries yet - be the first to sign or draw a doodle!';
          entriesList.appendChild(empty);
        } else {
          for (const entry of entries) {
            const card = document.createElement('article');
            card.className = 'gb-entry';

            const avBox = document.createElement('div');
            avBox.className = 'gb-entry-avatar';
            avBox.appendChild(createAvatarElement(entry.avatar));

            const body = document.createElement('div');
            const head = document.createElement('div');
            head.className = 'gb-entry-head';

            const safeSite = safeHttpUrl(entry.website);
            if (safeSite) {
              const a = document.createElement('a');
              a.className = 'gb-entry-author';
              a.href = safeSite;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              a.textContent = entry.author;
              head.appendChild(a);
            } else {
              const nameEl = document.createElement('span');
              nameEl.className = 'gb-entry-author';
              nameEl.textContent = entry.author;
              head.appendChild(nameEl);
            }

            const flag = document.createElement('img');
            flag.className = 'gb-entry-flag';
            flag.width = 16;
            flag.height = 12;
            const useGenericFlag = () => {
              flag.src = 'assets/flags/generic.svg';
              flag.alt = 'Country not shown';
              flag.title = 'Country not shown';
            };
            if (typeof entry.country_code === 'string' && /^[A-Z]{2}$/.test(entry.country_code)) {
              flag.src = `assets/flags/${entry.country_code.toLowerCase()}.png`;
              let countryName = entry.country_code;
              try {
                countryName = new Intl.DisplayNames(['en'], { type: 'region' }).of(entry.country_code);
              } catch { /* Older browsers can use the country code. */ }
              flag.alt = countryName;
              flag.title = `Posted from ${countryName} (based on IP location)`;
              flag.addEventListener('error', useGenericFlag, { once: true });
            } else {
              useGenericFlag();
            }
            head.appendChild(flag);

            const moodInfo = MOOD_LIST.find((m) => m.id === entry.mood);
            const moodTag = document.createElement('span');
            moodTag.className = 'gb-entry-mood';
            moodTag.textContent = moodInfo ? `${moodInfo.label} ${moodInfo.emoji}` : entry.mood;
            head.appendChild(moodTag);

            const dateEl = document.createElement('time');
            dateEl.className = 'gb-entry-date';
            dateEl.textContent = formatDate(entry.created_at);
            head.appendChild(dateEl);

            body.appendChild(head);

            if (entry.message) {
              const p = document.createElement('p');
              p.className = 'gb-entry-message';
              p.textContent = entry.message;
              body.appendChild(p);
            }

            if (
              typeof entry.drawing_data_url === 'string' &&
              entry.drawing_data_url.startsWith('data:image/png;base64,')
            ) {
              const img = document.createElement('img');
              img.className = 'gb-entry-drawing';
              img.src = entry.drawing_data_url;
              img.alt = `Doodle by ${entry.author}`;
              img.loading = 'lazy';
              body.appendChild(img);
            }

            body.appendChild(createFavoriteControl('guestbook', entry.id, {
              favorite_count: entry.favorite_count ?? 0,
              favorited: Boolean(entry.favorited),
            }, () => {
              if (sortControl.select.value === 'favorites') loadEntries(currentOffset);
            }));
            card.append(avBox, body);
            entriesList.appendChild(card);
          }
        }

        const pageNum = Math.floor(currentOffset / PAGE_SIZE) + 1;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        pageLabel.textContent = `Page ${pageNum} of ${totalPages}`;
        prevBtn.disabled = currentOffset <= 0;
        nextBtn.disabled = currentOffset + PAGE_SIZE >= total;
      }

      async function loadEntries(offset = 0) {
        const version = ++loadVersion;
        currentOffset = Math.max(0, offset);
        sbLeft.textContent = 'Opening page http://guestbook.starsbit.moe/...';
        try {
          const resp = await fetch(`/api/guestbook?limit=${PAGE_SIZE}&offset=${currentOffset}&sort=${sortControl.select.value}`, {
            headers: { Accept: 'application/json' },
          });
          if (!resp.ok) throw new Error(`Server returned ${resp.status}`);
          const data = await resp.json();
          if (version !== loadVersion) return;
          renderEntries(data.entries || [], Number(data.total || 0));
          sbLeft.textContent =
            data.storage_mode === 'ephemeral'
              ? 'Done (temporary storage mode)'
              : 'Done';
        } catch (err) {
          if (version !== loadVersion) return;
          sbLeft.textContent = 'Could not reach /api/guestbook';
          entriesList.replaceChildren();
          const errBox = document.createElement('div');
          errBox.className = 'gb-status error';
          errBox.textContent = `Unable to load guestbook right now (${err.message}). Make sure the server is running!`;
          entriesList.appendChild(errBox);
        }
      }

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        setStatus('', '');

        const author = authorInput.value.trim();
        const website = webInput.value.trim();
        const message = msgInput.value.trim();

        const drawingUrl = externalDrawingUrl;

        if (!author) {
          playError();
          setStatus('error', 'Please enter your name first.');
          return;
        }
        if (!message && !drawingUrl) {
          playError();
          setStatus('error', 'Please write a message or attach a drawing from Paint before posting.');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Posting...';
        sbLeft.textContent = 'Sending guestbook entry...';

        try {
          const payload = {
            author,
            avatar: selectedAvatar,
            mood: moodSelect.value,
            message,
            hp: hpInput.value,
            hide_country: hideCountryInput.checked,
          };
          if (website) payload.website = website;
          if (drawingUrl) payload.drawing_data_url = drawingUrl;
          sbLeft.textContent = 'Security check...';
          const token = await turnstileToken('guestbook');
          if (token) payload.turnstile_token = token;
          sbLeft.textContent = 'Sending guestbook entry...';

          const resp = await fetch('/api/guestbook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok) {
            playError();
            const errorText = data.error || `Could not post (HTTP ${resp.status}).`;
            if (data.field === 'author') {
              authorWarning.textContent = errorText;
              authorWarning.hidden = false;
              authorInput.setAttribute('aria-invalid', 'true');
              setStatus('warning', errorText);
              authorInput.focus();
            } else {
              setStatus('error', errorText);
            }
            sbLeft.textContent = 'Post rejected';
            return;
          }

          playBalloon();
          msgInput.value = '';
          externalDrawingUrl = null;
          attachedPreview.hidden = true;
          setStatus('success', 'Thanks for signing! Your entry is now live in the guestbook.');
          await loadEntries(0);
        } catch (err) {
          playError();
          setStatus('error', err instanceof TurnstileError ? err.message : `Network error: ${err.message}`);
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Post to Guestbook';
        }
      });

      refreshBtn.addEventListener('click', () => {
        playClick();
        loadEntries(currentOffset);
      });
      sortControl.select.addEventListener('change', () => {
        playClick();
        loadEntries(0);
      });
      homeBtn.addEventListener('click', () => {
        playClick();
        addrInput.value = 'http://guestbook.starsbit.moe/';
        loadEntries(0);
      });
      prevBtn.addEventListener('click', () => {
        playClick();
        loadEntries(Math.max(0, currentOffset - PAGE_SIZE));
      });
      nextBtn.addEventListener('click', () => {
        playClick();
        if (currentOffset + PAGE_SIZE < totalEntries) loadEntries(currentOffset + PAGE_SIZE);
      });

      addrBar.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = addrInput.value.trim();
        if (/^https?:\/\/(zukan\.)?starsbit\.moe/i.test(val)) {
          window.open(val, '_blank', 'noopener,noreferrer');
          addrInput.value = 'http://guestbook.starsbit.moe/';
          return;
        }
        addrInput.value = 'http://guestbook.starsbit.moe/';
        loadEntries(0);
      });

      const unsubAttach = on('attach-guestbook-drawing', (dataUrl) => {
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png;base64,')) {
          externalDrawingUrl = dataUrl;
          attachedImg.src = dataUrl;
          attachedPreview.hidden = false;
          setStatus('info', 'Drawing attached from MS Paint! Add a message if you like, enter your name, then post both together.');
          viewport.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });

      if (ctx.params?.drawingDataUrl) {
        externalDrawingUrl = ctx.params.drawingDataUrl;
        attachedImg.src = externalDrawingUrl;
        attachedPreview.hidden = false;
        setStatus('info', 'Drawing attached! Add a message if you like, then post both together.');
      }

      loadEntries(0);

      return {
        onReopen(params) {
          if (params?.drawingDataUrl) {
            externalDrawingUrl = params.drawingDataUrl;
            attachedImg.src = externalDrawingUrl;
            attachedPreview.hidden = false;
            setStatus('info', 'Drawing attached from MS Paint! Add a message if you like, enter your name, then post both together.');
            viewport.scrollTo({ top: 0, behavior: 'smooth' });
          }
        },
        onClose() {
          unsubAttach();
        },
      };
    },
  };
}
