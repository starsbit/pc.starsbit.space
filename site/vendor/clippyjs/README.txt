ClippyJS 0.1.0, vendored from the published npm package.
https://www.npmjs.com/package/clippyjs
https://github.com/pithings/clippy
Package: https://registry.npmjs.org/clippyjs/-/clippyjs-0.1.0.tgz

index.mjs is the upstream runtime with small local fixes:
- Exit an idle animation before waiting for a queued animation to start.
- speakNow()/Balloon.showText() replace a tip immediately with complete text,
  without putting navigation behind animations or typewriter timers.
- Clamp speech balloons to the viewport above the taskbar, including after
  dragging on narrow screens.
The site's pointer-capture adapter replaces upstream's mouse drag handlers.
agents/clippy/agent.mjs is the complete, unmodified Clippy animation data.
The original sprite sheet is served from /assets/clippy/map.png.
Only Clippy is included. Sound loaders return no audio; TTS is not enabled.
See LICENSE.txt and /assets/clippy/NOTICE.txt.
