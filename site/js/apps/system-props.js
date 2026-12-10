// Authentic Windows XP System Properties ("About This PC").
import { playClick } from '../sound.js';

export function createSystemPropsApp() {
  return {
    title: 'System Properties',
    taskTitle: 'System Properties',
    icon: 'assets/icons/xp/my-computer.png',
    width: 490,
    height: 410,
    minWidth: 380,
    minHeight: 330,
    resizable: false,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'sys-app';

      const hero = document.createElement('div');
      hero.className = 'sys-hero';

      const badge = document.createElement('div');
      badge.className = 'sys-badge';

      const logo = document.createElement('img');
      logo.className = 'sys-logo';
      logo.src = 'assets/logos/windows-xp-logo.png';
      logo.alt = 'Microsoft Windows XP';
      logo.title = 'An old friend might be hiding behind this logo…';
      logo.addEventListener('dblclick', () => ctx.wm.openApp('assistant'));

      const pcImg = document.createElement('img');
      pcImg.src = 'assets/icons/xp/my-computer.png';
      pcImg.alt = '';
      pcImg.width = 32;
      pcImg.height = 32;

      const pcTag = document.createElement('small');
      pcTag.textContent = 'pc.starsbit.space';
      pcTag.style.color = '#445';

      badge.append(logo, pcImg, pcTag);

      const details = document.createElement('div');
      details.className = 'sys-details';

      const mkHeading = (text) => {
        const h = document.createElement('h3');
        h.textContent = text;
        return h;
      };
      const mkPara = (lines) => {
        const p = document.createElement('p');
        lines.forEach((line, i) => {
          if (i > 0) p.appendChild(document.createElement('br'));
          if (typeof line === 'string') p.appendChild(document.createTextNode(line));
          else p.appendChild(line);
        });
        return p;
      };

      const linkMoe = document.createElement('a');
      linkMoe.href = 'https://starsbit.moe/';
      linkMoe.target = '_blank';
      linkMoe.rel = 'noopener noreferrer';
      linkMoe.textContent = 'starsbit.moe';

      const linkZukan = document.createElement('a');
      linkZukan.href = 'https://zukan.starsbit.moe/';
      linkZukan.target = '_blank';
      linkZukan.rel = 'noopener noreferrer';
      linkZukan.textContent = 'zukan.starsbit.moe';

      const linkHigurashi = document.createElement('a');
      linkHigurashi.href = 'https://higurashi.moe/';
      linkHigurashi.target = '_blank';
      linkHigurashi.rel = 'noopener noreferrer';
      linkHigurashi.textContent = 'higurashi.moe';

      const quickWrap = document.createElement('div');
      quickWrap.className = 'sys-quick-btns';

      for (const [appId, label] of [
        ['notepad', 'about.txt'],
        ['guestbook', 'Guestbook'],
        ['blog', 'My Blog'],
        ['gallery', 'My Pictures'],
        ['music', 'Media Player'],
      ]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.addEventListener('click', () => {
          playClick();
          ctx.wm.openApp(appId);
        });
        quickWrap.appendChild(btn);
      }

      details.append(
        mkHeading('System:'),
        mkPara([
          'Microsoft Windows XP',
          'Professional (Personal Portfolio Edition)',
          'Version 2002 • Service Pack 3',
        ]),
        mkHeading('Registered to:'),
        mkPara(['starsbit', 'pc.starsbit.space']),
        mkHeading('Projects:'),
        mkPara([linkMoe, linkZukan, linkHigurashi]),
        mkHeading('Quick Launch:'),
        quickWrap,
      );

      hero.append(badge, details);

      const actions = document.createElement('div');
      actions.className = 'dp-actions';
      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.textContent = 'OK';
      okBtn.addEventListener('click', () => {
        playClick();
        ctx.close();
      });
      actions.appendChild(okBtn);

      root.append(hero, actions);
      container.appendChild(root);

      return {};
    },
  };
}
