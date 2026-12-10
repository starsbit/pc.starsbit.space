// ClippyJS owns the animations and balloons; this adapter handles desktop input.
const CLICK_ANIMATIONS = ['Congratulate', 'GetArtsy', 'GetTechy', 'GetWizardy', 'Thinking', 'Searching', 'Wave'];
export function createClippyAssistant({ tips, onDismiss }) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  let agent;
  let disposed = false;
  let tip = 0;
  let tipsVisible = true;
  let fallback;
  const latestTip = () => tips[tip];
  const onActivate = () => {
    showTips(tip + 1);
    if (!agent || motion.matches || Math.random() >= 0.25) return;
    agent.stop();
    agent.stopCurrent();
    agent.play(CLICK_ANIMATIONS[Math.floor(Math.random() * CLICK_ANIMATIONS.length)]);
    // stop() hides the balloon; keep the new tip visible during the animation.
    agent.speakNow(latestTip());
  };
  let drag = null;
  let dragged = false;
  const motionGuard = new MutationObserver(() => {
    if (motion.matches || drag) agent?.pause();
  });

  function applyMotionPreference() {
    if (!agent) return;
    if (motion.matches || drag) agent.pause();
    else agent.resume();
  }
  motion.addEventListener('change', applyMotionPreference);

  function installPointerControls() {
    const el = agent._el;
    // The upstream mouse loop can outlive a missed mouseup. Capture the pointer
    // instead, and start moving only after an actual drag rather than a click.
    el.removeEventListener('mousedown', agent._mouseDownHandle);
    el.removeEventListener('dblclick', agent._dblClickHandle);
    const options = { signal: listeners.signal };
    const finish = (event) => {
      if (!drag || (event?.pointerId != null && event.pointerId !== drag.id)) return;
      const previous = drag;
      drag = null;
      if (el.hasPointerCapture(previous.id)) el.releasePointerCapture(previous.id);
      if (previous.moving) {
        agent.reposition();
        if (tipsVisible) agent._balloon.show();
        agent._balloon.reposition();
      }
      applyMotionPreference();
    };
    el.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.isPrimary || drag) return;
      const rect = el.getBoundingClientRect();
      dragged = false;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
        left: rect.left, top: rect.top, moving: false };
      agent.pause();
      el.setPointerCapture(event.pointerId);
    }, options);
    el.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (event.buttons === 0) { finish(event); return; }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moving && Math.hypot(dx, dy) < 5) return;
      if (!drag.moving) {
        drag.moving = true;
        dragged = true;
        agent.pause();
        agent._balloon.hide(true);
      }
      event.preventDefault();
      el.style.left = `${Math.max(5, Math.min(innerWidth - el.offsetWidth - 5, drag.left + dx))}px`;
      el.style.top = `${Math.max(5, Math.min(innerHeight - el.offsetHeight - 40, drag.top + dy))}px`;
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      el.addEventListener(type, finish, options);
    }
    window.addEventListener('blur', () => finish(), options);
    el.addEventListener('click', () => { if (!dragged) onActivate(); }, options);
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onActivate();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        hideTips();
      }
    }, options);
  }

  function hideTips() {
    tipsVisible = false;
    if (!agent) return;
    agent._balloon.pause();
    agent._balloon.hide(true);
    agent._balloon._hidden = true;
    agent._el.focus({ preventScroll: true });
  }

  function showTips(index = tip) {
    tip = (index + tips.length) % tips.length;
    tipsVisible = true;
    if (!agent) return;
    agent.speakNow(latestTip());
    agent._balloon.reposition();
  }

  function setupBalloon() {
    const balloon = agent._balloon._balloon;
    balloon.setAttribute('role', 'region');
    balloon.setAttribute('aria-label', 'Clippy tips');
    agent._balloon._content.classList.add('clippy-tip-text');
    agent._balloon._content.style.maxWidth = 'none';
    agent._balloon._content.style.minWidth = '0';
    agent._balloon._content.setAttribute('aria-live', 'polite');
  }

  Promise.all([
    import('../vendor/clippyjs/index.mjs'),
    import('../vendor/clippyjs/agents/clippy/agent.mjs'),
  ]).then(async ([{ initAgent }, { default: data }]) => {
    const loaded = await initAgent({
      agent: async () => ({ default: data }),
      map: async () => ({ default: new URL('../assets/clippy/map.png', import.meta.url).href }),
      sound: async () => ({ default: {} }),
    });
    if (disposed) { loaded.dispose(); return; }
    agent = loaded;
    // These DOM hooks are exposed in upstream's Agent type.
    agent._el.classList.add('egg-clippy-agent');
    motionGuard.observe(agent._el, { attributes: true, attributeFilter: ['style'] });
    agent._el.setAttribute('role', 'button');
    agent._el.tabIndex = 0;
    agent._el.setAttribute('aria-label', 'Next Clippy tip');
    agent._el.title = 'Click for the next tip · drag to move · Esc to hide tips';
    agent._balloon._balloon.classList.add('egg-clippy-balloon');
    setupBalloon();
    installPointerControls();
    agent.show(true);
    agent.moveTo(Math.max(8, innerWidth - 155), Math.max(8, innerHeight - 160), 0);
    showTips();
    if (!motion.matches) agent.play('Wave');
    applyMotionPreference();
  }).catch(() => {
    if (disposed) return;
    agent?.dispose();
    agent = null;
    fallback = document.createElement('div');
    fallback.className = 'clippy-load-error';
    fallback.setAttribute('role', 'alert');
    fallback.textContent = 'Clippy could not load. Reload the page to try again.';
    document.body.append(fallback);
  });

  function dispose() {
    disposed = true;
    listeners.abort();
    if (drag && agent?._el.hasPointerCapture(drag.id)) agent._el.releasePointerCapture(drag.id);
    drag = null;
    motion.removeEventListener('change', applyMotionPreference);
    motionGuard.disconnect();
    fallback?.remove();
    agent?.dispose();
    onDismiss?.();
  }

  return { show: showTips, dispose };
}
