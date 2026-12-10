// Internet Explorer 6 window that hosts one of starsbit's web games (Bardle, AniRanker) in a frame.
import { playClick } from '../sound.js';

function toolbarButton(icon, label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'xp-tb-btn';
  const img = document.createElement('img');
  img.src = icon;
  img.alt = '';
  btn.append(img, document.createTextNode(label));
  return btn;
}

// options: { url, displayUrl, title, taskTitle, icon, width, height, links: [{ label, url }] }
export function createIEBrowserApp(options) {
  return {
    title: `${options.title} - Microsoft Internet Explorer`,
    taskTitle: options.taskTitle || options.title,
    icon: options.icon,
    width: options.width || 860,
    height: options.height || 620,
    minWidth: 380,
    minHeight: 320,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'ie-app ie-browser';

      const menubar = document.createElement('div');
      menubar.className = 'xp-menubar';
      for (const name of ['File', 'Edit', 'View', 'Favorites', 'Tools', 'Help']) {
        const span = document.createElement('span');
        span.className = 'xp-menu-trigger';
        span.textContent = name;
        menubar.appendChild(span);
      }

      const toolbar = document.createElement('div');
      toolbar.className = 'xp-toolbar';
      const refreshBtn = toolbarButton('assets/icons/xp/290.png', 'Refresh');
      const homeBtn = toolbarButton('assets/icons/xp/309(16x16).png', 'Home');
      const popoutBtn = toolbarButton('assets/icons/xp/ie-e.png', 'Open in New Window');
      toolbar.append(refreshBtn, homeBtn, popoutBtn);

      const addrBar = document.createElement('form');
      addrBar.className = 'ie-addressbar';
      const addrLabel = document.createElement('span');
      addrLabel.className = 'ie-address-label';
      addrLabel.textContent = 'Address';
      const addrBox = document.createElement('div');
      addrBox.className = 'ie-address-box';
      const addrFav = document.createElement('img');
      addrFav.src = options.icon;
      addrFav.width = 14;
      addrFav.height = 14;
      addrFav.alt = '';
      const addrInput = document.createElement('input');
      addrInput.type = 'text';
      addrInput.readOnly = true;
      addrInput.value = options.displayUrl || options.url;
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

      const linksBar = document.createElement('div');
      linksBar.className = 'ie-linksbar';
      const linksTitle = document.createElement('span');
      linksTitle.className = 'ie-links-title';
      linksTitle.textContent = 'Links';
      linksBar.appendChild(linksTitle);

      const viewport = document.createElement('div');
      viewport.className = 'ie-frame-viewport';
      const frame = document.createElement('iframe');
      frame.className = 'ie-frame';
      frame.title = options.title;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allow = 'clipboard-write; fullscreen';
      viewport.appendChild(frame);

      const statusbar = document.createElement('div');
      statusbar.className = 'xp-statusbar';
      const sbLeft = document.createElement('span');
      sbLeft.textContent = 'Opening page...';
      const sbRight = document.createElement('span');
      sbRight.className = 'xp-statusbar-pane';
      const zoneImg = document.createElement('img');
      zoneImg.src = 'assets/icons/xp/309(16x16).png';
      zoneImg.width = 14;
      zoneImg.height = 14;
      zoneImg.alt = '';
      sbRight.append(zoneImg, document.createTextNode('Internet'));
      statusbar.append(sbLeft, sbRight);

      function navigate(url, shownUrl) {
        sbLeft.textContent = `Opening page ${shownUrl}...`;
        addrInput.value = shownUrl;
        frame.src = url;
      }
      frame.addEventListener('load', () => {
        sbLeft.textContent = 'Done';
      });

      for (const link of options.links || []) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ie-link-chip';
        chip.textContent = link.label;
        chip.addEventListener('click', () => {
          playClick();
          navigate(link.url, link.url);
        });
        linksBar.appendChild(chip);
      }

      refreshBtn.addEventListener('click', () => {
        playClick();
        navigate(frame.src, addrInput.value);
      });
      homeBtn.addEventListener('click', () => {
        playClick();
        navigate(options.url, options.displayUrl || options.url);
      });
      const popout = () => {
        playClick();
        window.open(options.url, '_blank', 'noopener,noreferrer');
      };
      popoutBtn.addEventListener('click', popout);
      addrBar.addEventListener('submit', (e) => {
        e.preventDefault();
        popout();
      });

      // Clicks inside a cross-origin frame never reach the window, so raise it when the frame takes focus.
      const onBlur = () => {
        setTimeout(() => {
          if (document.activeElement === frame) ctx.wm.focusWindow(ctx.id);
        }, 0);
      };
      window.addEventListener('blur', onBlur);

      root.append(menubar, toolbar, addrBar, linksBar, viewport, statusbar);
      container.appendChild(root);
      navigate(options.url, options.displayUrl || options.url);

      return {
        onClose: () => window.removeEventListener('blur', onBlur),
      };
    },
  };
}
