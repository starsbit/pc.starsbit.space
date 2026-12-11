// Windows Media Player 9 (XP Luna Skin) with live canvas visualizers & local file support.
import { playClick, playError } from '../sound.js';
import { createAudioMeter, VISUALIZER_FFT_SIZE, VISUALIZER_BAR_COUNT } from '../music-analysis.js';
import { createPipes } from '../pipes.js';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function safeAudioSrc(src) {
  if (typeof src !== 'string' || !src.trim()) return null;
  if (src.startsWith('blob:') || src.startsWith('content/')) return src;
  try {
    const u = new URL(src, window.location.href);
    if (u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'blob:') {
      return u.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function createMusicWmpApp() {
  return {
    title: 'Windows Media Player',
    taskTitle: 'Windows Media Player',
    icon: 'assets/icons/xp/846(16x16).png',
    width: 680,
    height: 460,
    minWidth: 420,
    minHeight: 330,
    mount(container, ctx) {
      const root = document.createElement('div');
      root.className = 'wmp-app';

      // Top Strip
      const topStrip = document.createElement('div');
      topStrip.className = 'wmp-top-strip';

      const brandLeft = document.createElement('span');
      brandLeft.textContent = 'Windows Media Player 9 - Now Playing';

      const topControls = document.createElement('div');
      topControls.style.display = 'flex';
      topControls.style.alignItems = 'center';
      topControls.style.gap = '6px';

      const visSelect = document.createElement('select');
      visSelect.className = 'wmp-vis-select';
      visSelect.setAttribute('aria-label', 'Visualization mode');
      for (const [val, lbl] of [
        ['bars', 'Alchemy: Bars'],
        ['wave', 'Scope: Wave'],
        ['stars', 'Ambience: Starfield'],
        ['pipes', '3D Pipes'],
      ]) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = lbl;
        visSelect.appendChild(opt);
      }

      const togglePlBtn = document.createElement('button');
      togglePlBtn.type = 'button';
      togglePlBtn.textContent = 'Playlist';
      togglePlBtn.style.minWidth = '0';
      togglePlBtn.style.minHeight = '20px';
      togglePlBtn.style.padding = '1px 8px';

      topControls.append(visSelect, togglePlBtn);
      topStrip.append(brandLeft, topControls);

      // Main Area (Visualizer Stage + Playlist Sidebar)
      const main = document.createElement('div');
      main.className = 'wmp-main';

      const stage = document.createElement('div');
      stage.className = 'wmp-stage';

      const canvas = document.createElement('canvas');
      canvas.className = 'wmp-canvas';
      canvas.width = 480;
      canvas.height = 260;

      const emptyOverlay = document.createElement('div');
      emptyOverlay.className = 'wmp-empty-overlay';

      const emptyTitle = document.createElement('strong');
      emptyTitle.textContent = 'Loading playlist…';
      const emptyDesc = document.createElement('p');
      emptyDesc.textContent = 'Your tracks will appear here shortly.';
      const openLocalMainBtn = document.createElement('button');
      openLocalMainBtn.type = 'button';
      openLocalMainBtn.className = 'wmp-local-btn';
      openLocalMainBtn.textContent = 'Open Local Audio File...';

      emptyOverlay.append(emptyTitle, emptyDesc, openLocalMainBtn);

      const nowOverlay = document.createElement('div');
      nowOverlay.className = 'wmp-now-overlay';
      const nowMeta = document.createElement('div');
      const trackTitleEl = document.createElement('div');
      trackTitleEl.className = 'wmp-track-title';
      trackTitleEl.textContent = 'No Media Loaded';
      const trackArtistEl = document.createElement('div');
      trackArtistEl.className = 'wmp-track-artist';
      trackArtistEl.textContent = 'starsbit - starsbit.moe';
      nowMeta.append(trackTitleEl, trackArtistEl);

      const timeReadout = document.createElement('div');
      timeReadout.className = 'wmp-time-readout';
      timeReadout.textContent = '0:00 / 0:00';
      nowOverlay.append(nowMeta, timeReadout);

      stage.append(canvas, emptyOverlay, nowOverlay);

      // Playlist
      const playlistPane = document.createElement('aside');
      playlistPane.className = 'wmp-playlist';
      const plHead = document.createElement('div');
      plHead.className = 'wmp-playlist-head';
      plHead.textContent = 'Now Playing List';
      const plItemsEl = document.createElement('div');
      plItemsEl.className = 'wmp-playlist-items';

      const plActions = document.createElement('div');
      plActions.className = 'wmp-playlist-actions';
      const openLocalSideBtn = document.createElement('button');
      openLocalSideBtn.type = 'button';
      openLocalSideBtn.textContent = 'Open Local Audio File...';
      plActions.appendChild(openLocalSideBtn);

      const plFoot = document.createElement('div');
      plFoot.className = 'wmp-playlist-foot';
      plFoot.textContent = 'Loading…';

      playlistPane.append(plHead, plItemsEl, plActions, plFoot);
      main.append(stage, playlistPane);

      // Hidden file picker
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'audio/*';
      fileInput.multiple = true;
      fileInput.hidden = true;

      // Controls Bar
      const controls = document.createElement('div');
      controls.className = 'wmp-controls';

      const seekRow = document.createElement('div');
      seekRow.className = 'wmp-seek-row';
      const seekRange = document.createElement('input');
      seekRange.type = 'range';
      seekRange.min = '0';
      seekRange.max = '100';
      seekRange.step = '0.1';
      seekRange.value = '0';
      seekRange.setAttribute('aria-label', 'Seek track position');
      seekRow.appendChild(seekRange);

      const transportRow = document.createElement('div');
      transportRow.className = 'wmp-transport-row';

      const transportBtns = document.createElement('div');
      transportBtns.className = 'wmp-transport-btns';

      const mkOrb = (label, title, extraClass = '') => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `wmp-orb-btn ${extraClass}`.trim();
        b.textContent = label;
        b.title = title;
        b.setAttribute('aria-label', title);
        return b;
      };

      const prevBtn = mkOrb('⏮', 'Previous Track');
      const playBtn = mkOrb('▶', 'Play / Pause', 'wmp-play-main');
      const stopBtn = mkOrb('■', 'Stop');
      const nextBtn = mkOrb('⏭', 'Next Track');
      const shuffleBtn = mkOrb('🔀', 'Shuffle');
      const repeatBtn = mkOrb('🔁', 'Repeat');

      transportBtns.append(prevBtn, playBtn, stopBtn, nextBtn, shuffleBtn, repeatBtn);

      const volWrap = document.createElement('div');
      volWrap.className = 'wmp-vol-wrap';
      const muteBtn = mkOrb('🔊', 'Mute / Unmute');
      muteBtn.style.width = '24px';
      muteBtn.style.height = '24px';
      muteBtn.style.minWidth = '24px';
      muteBtn.style.minHeight = '24px';
      const volRange = document.createElement('input');
      volRange.type = 'range';
      volRange.min = '0';
      volRange.max = '1';
      volRange.step = '0.02';
      volRange.value = '0.8';
      volRange.setAttribute('aria-label', 'Volume');
      volWrap.append(muteBtn, volRange);

      transportRow.append(transportBtns, volWrap);
      controls.append(seekRow, transportRow);

      const playbackStatus = document.createElement('div');
      playbackStatus.className = 'wmp-playback-status';
      playbackStatus.hidden = true;
      playbackStatus.setAttribute('role', 'status');
      const playbackMessage = document.createElement('span');
      const openTrackLink = document.createElement('a');
      openTrackLink.textContent = 'Open track directly';
      openTrackLink.target = '_blank';
      openTrackLink.rel = 'noopener noreferrer';
      openTrackLink.hidden = true;
      playbackStatus.append(playbackMessage, openTrackLink);
      root.append(topStrip, main, playbackStatus, controls, fileInput);
      container.appendChild(root);

      // Audio + State
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.volume = 0.8;
      audio.hidden = true;
      root.appendChild(audio);

      let tracks = [];
      let playlistState = 'loading';
      let currentIndex = -1;
      let isShuffle = false;
      let isRepeat = false;
      let isSeeking = false;
      let playlistVisible = true;
      let visMode = 'bars';
      const objectUrls = [];
      let closed = false;
      let playAttempt = 0;
      let playbackError = false;

      // Analyse a captured copy when supported. Native audio always owns playback;
      // a blocked, suspended, or unavailable visualizer must never silence it.
      let audioCtx = null;
      let analyser = null;
      let analysisStream = null;
      let analysisSource = null;
      let freqData = null;
      let timeData = null;
      let analyserFailed = false;
      let audioMeter = null;

      function resetAnalyser() {
        analysisSource?.disconnect();
        analyser?.disconnect();
        analysisStream?.getTracks().forEach((track) => track.stop());
        analysisStream = null;
        analysisSource = null;
        analyser = null;
        freqData = null;
        timeData = null;
        audioMeter = null;
      }

      function prepareAnalyser() {
        if (closed || analyserFailed) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx || !(audio.captureStream || audio.mozCaptureStream)) {
          analyserFailed = true;
          return;
        }
        try {
          if (!audioCtx) audioCtx = new Ctx();
          if (audioCtx.state !== 'running') {
            audioCtx.resume().catch(() => {
              analyserFailed = true;
              resetAnalyser();
            });
          }
        } catch {
          analyserFailed = true;
          resetAnalyser();
        }
      }

      function ensureAnalyser() {
        if (closed || !audioCtx || analyser || analysisStream || analyserFailed) return;
        try {
          const capture = audio.captureStream || audio.mozCaptureStream;
          const stream = capture.call(audio);
          analysisStream = stream;
          const connect = () => {
            if (closed || analysisStream !== stream || analyser || analyserFailed || !stream.getAudioTracks().length) return;
            try {
              analysisSource = audioCtx.createMediaStreamSource(stream);
              analyser = audioCtx.createAnalyser();
              analyser.fftSize = VISUALIZER_FFT_SIZE;
              analyser.smoothingTimeConstant = 0.15;
              analysisSource.connect(analyser);
              // AnalyserNode does not need an output connection. Connecting it
              // to the speakers would play a duplicate of the native audio.
              freqData = new Float32Array(analyser.frequencyBinCount);
              timeData = new Float32Array(analyser.fftSize);
              audioMeter = createAudioMeter(audioCtx.sampleRate, analyser.fftSize);
            } catch {
              analyserFailed = true;
              resetAnalyser();
            }
          };
          stream.addEventListener('addtrack', connect, { once: true });
          connect();
        } catch {
          analyserFailed = true;
          resetAnalyser();
        }
      }

      function setPlaybackStatus(message = '', error = false) {
        playbackError = error;
        playbackStatus.hidden = !message;
        playbackStatus.classList.toggle('error', error);
        playbackMessage.textContent = message;
        openTrackLink.hidden = !error || !audio.src;
        if (audio.src) openTrackLink.href = audio.src;
      }

      function showPlaybackFailure(error) {
        if (closed || error?.name === 'AbortError') return;
        let message = 'The audio could not be played. Try opening the track directly in your regular browser.';
        if (error?.name === 'NotAllowedError') {
          message = 'This browser blocked playback. If you are using VS Code’s embedded browser, open the site in your regular browser and press Play.';
        } else if (error?.name === 'NotSupportedError' || audio.error?.code === 4) {
          message = 'The track is unavailable or this browser cannot play its format. Try opening the track directly in your regular browser.';
        } else if (audio.error?.code === 2) {
          message = 'The audio file could not be loaded. Check your connection or try opening the track directly.';
        } else if (audio.error?.code === 3) {
          message = 'This browser could not decode the audio. Try opening the track directly in your regular browser.';
        }
        setPlaybackStatus(message, true);
        updatePlayButton();
      }

      function renderPlaylist() {
        plItemsEl.replaceChildren();
        emptyOverlay.hidden = tracks.length > 0;
        plFoot.textContent = `${tracks.length} track(s)`;

        if (!tracks.length) {
          if (playlistState === 'error') {
            emptyTitle.textContent = 'Could not load the playlist';
            emptyDesc.textContent = 'Try reopening Media Player, or open an audio file from your computer.';
          } else if (playlistState === 'ready') {
            emptyTitle.textContent = 'Your playlist is empty';
            emptyDesc.textContent = 'Open an audio file from your computer to get started.';
          }
          const hint = document.createElement('div');
          hint.style.padding = '8px';
          hint.style.color = 'var(--wmp-playlist-text, #9cb8eb)';
          hint.style.fontSize = '11px';
          hint.textContent = playlistState === 'error'
            ? 'Playlist unavailable. You can still open local audio files.'
            : 'No tracks in the playlist yet.';
          plItemsEl.appendChild(hint);
          return;
        }

        tracks.forEach((t, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'wmp-pl-item';
          if (idx === currentIndex) btn.classList.add('active');

          const nameSpan = document.createElement('span');
          nameSpan.textContent = `${idx + 1}. ${t.title || 'Untitled'}`;
          const sub = document.createElement('small');
          sub.textContent = t.artist || t.album || 'Local Audio';

          btn.append(nameSpan, sub);
          btn.addEventListener('click', () => {
            playClick();
            loadTrack(idx, true);
          });
          plItemsEl.appendChild(btn);
        });
      }

      function updateReadout() {
        const cur = audio.currentTime || 0;
        const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
        timeReadout.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
        if (!isSeeking && dur > 0) {
          seekRange.value = String((cur / dur) * 100);
        } else if (!dur) {
          seekRange.value = '0';
        }
      }

      function updatePlayButton() {
        const playing = !audio.paused && !audio.ended;
        playBtn.textContent = playing ? '⏸' : '▶';
      }

      function loadTrack(idx, autoplay = false) {
        if (closed || idx < 0 || idx >= tracks.length) return;
        const track = tracks[idx];
        const safeSrc = safeAudioSrc(track.src);
        if (!safeSrc) {
          playError();
          trackTitleEl.textContent = 'Invalid Track Path';
          return;
        }
        playAttempt++;
        resetAnalyser();
        currentIndex = idx;
        audio.src = safeSrc;
        setPlaybackStatus('Loading audio…');
        audio.load();
        trackTitleEl.textContent = track.title || 'Untitled Track';
        trackArtistEl.textContent = [track.artist, track.album].filter(Boolean).join(' - ') || 'Windows Media Player';
        ctx.setTitle(`${track.title || 'Track'} - Windows Media Player`, 'Media Player');
        renderPlaylist();
        updateReadout();

        if (autoplay) {
          startPlayback();
        } else {
          updatePlayButton();
        }
      }

      function startPlayback() {
        if (currentIndex < 0 && tracks.length > 0) {
          loadTrack(0, true);
          return;
        }
        if (!audio.src) {
          openLocalPicker();
          return;
        }
        const attempt = ++playAttempt;
        setPlaybackStatus('Starting playback…');
        prepareAnalyser();
        audio.play().then(() => {
          if (closed || attempt !== playAttempt) return;
          setPlaybackStatus();
          updatePlayButton();
        }).catch((error) => {
          if (attempt === playAttempt) showPlaybackFailure(error);
        });
      }

      function playNext(fromEnded = false) {
        if (!tracks.length) return;
        if (fromEnded && isRepeat) {
          audio.currentTime = 0;
          startPlayback();
          return;
        }
        if (isShuffle && tracks.length > 1) {
          let nextIdx = currentIndex;
          while (nextIdx === currentIndex) {
            nextIdx = Math.floor(Math.random() * tracks.length);
          }
          loadTrack(nextIdx, true);
          return;
        }
        const nextIdx = (currentIndex + 1) % tracks.length;
        loadTrack(nextIdx, true);
      }

      function playPrev() {
        if (!tracks.length) return;
        if (audio.currentTime > 3) {
          audio.currentTime = 0;
          return;
        }
        const prevIdx = (currentIndex - 1 + tracks.length) % tracks.length;
        loadTrack(prevIdx, true);
      }

      function openLocalPicker() {
        fileInput.value = '';
        fileInput.click();
      }

      fileInput.addEventListener('change', () => {
        const files = Array.from(fileInput.files || []);
        if (!files.length) return;
        const firstNewIdx = tracks.length;
        for (const f of files) {
          const url = URL.createObjectURL(f);
          objectUrls.push(url);
          const cleanName = f.name.replace(/\.[^.]+$/, '');
          tracks.push({
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: cleanName || f.name,
            artist: 'Local File',
            album: 'My Music',
            src: url,
          });
        }
        renderPlaylist();
        loadTrack(firstNewIdx, true);
      });

      openLocalMainBtn.addEventListener('click', () => {
        playClick();
        openLocalPicker();
      });
      openLocalSideBtn.addEventListener('click', () => {
        playClick();
        openLocalPicker();
      });

      togglePlBtn.addEventListener('click', () => {
        playClick();
        playlistVisible = !playlistVisible;
        main.classList.toggle('playlist-hidden', !playlistVisible);
        playlistPane.hidden = !playlistVisible;
      });

      visSelect.addEventListener('change', () => {
        playClick();
        visMode = visSelect.value;
      });

      playBtn.addEventListener('click', () => {
        playClick();
        if (audio.paused) {
          startPlayback();
        } else {
          audio.pause();
          updatePlayButton();
        }
      });

      stopBtn.addEventListener('click', () => {
        playClick();
        playAttempt++;
        audio.pause();
        setPlaybackStatus();
        audio.currentTime = 0;
        updateReadout();
        updatePlayButton();
      });

      prevBtn.addEventListener('click', () => {
        playClick();
        playPrev();
      });

      nextBtn.addEventListener('click', () => {
        playClick();
        playNext(false);
      });

      shuffleBtn.addEventListener('click', () => {
        playClick();
        isShuffle = !isShuffle;
        shuffleBtn.classList.toggle('active', isShuffle);
      });

      repeatBtn.addEventListener('click', () => {
        playClick();
        isRepeat = !isRepeat;
        repeatBtn.classList.toggle('active', isRepeat);
      });

      muteBtn.addEventListener('click', () => {
        playClick();
        audio.muted = !audio.muted;
        muteBtn.textContent = audio.muted ? '🔇' : '🔊';
        muteBtn.classList.toggle('active', audio.muted);
      });

      volRange.addEventListener('input', () => {
        audio.volume = Number(volRange.value);
        if (audio.muted && audio.volume > 0) {
          audio.muted = false;
          muteBtn.textContent = '🔊';
          muteBtn.classList.remove('active');
        }
      });

      seekRange.addEventListener('pointerdown', () => {
        isSeeking = true;
      });
      seekRange.addEventListener('input', () => {
        const dur = audio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          const target = (Number(seekRange.value) / 100) * dur;
          timeReadout.textContent = `${formatTime(target)} / ${formatTime(dur)}`;
        }
      });
      seekRange.addEventListener('change', () => {
        const dur = audio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          audio.currentTime = (Number(seekRange.value) / 100) * dur;
        }
        isSeeking = false;
      });

      audio.addEventListener('timeupdate', updateReadout);
      audio.addEventListener('seeking', () => audioMeter?.reset());
      audio.addEventListener('loadedmetadata', () => {
        updateReadout();
        if (!playbackError) setPlaybackStatus();
      });
      audio.addEventListener('playing', () => {
        if (closed) return;
        setPlaybackStatus();
        ensureAnalyser();
      });
      audio.addEventListener('error', () => showPlaybackFailure(audio.error));
      audio.addEventListener('ended', () => playNext(true));
      audio.addEventListener('play', updatePlayButton);
      audio.addEventListener('pause', updatePlayButton);

      // Visualizer loop
      const vctx = canvas.getContext('2d');
      const pipes = createPipes();
      const stars = Array.from({ length: 72 }, () => ({
        x: (Math.random() - 0.5) * 2,
        y: (Math.random() - 0.5) * 2,
        z: Math.random(),
      }));
      let rafId = 0;
      let lastFrameTime = 0;

      function drawVisualizer(now) {
        rafId = requestAnimationFrame(drawVisualizer);
        const w = canvas.clientWidth || 420;
        const h = canvas.clientHeight || 220;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        const dt = lastFrameTime ? Math.min(0.1, (now - lastFrameTime) / 1000) : 1 / 60;
        lastFrameTime = now;
        const isPlaying = !audio.paused && !audio.ended;
        const canAnalyse = analyser && !analyserFailed && audioCtx?.state === 'running';
        const active = canAnalyse && isPlaying && !audio.seeking && audio.readyState >= 3;

        vctx.fillStyle = '#060a16';
        vctx.fillRect(0, 0, w, h);

        if (active) {
          analyser.getFloatFrequencyData(freqData);
          analyser.getFloatTimeDomainData(timeData);
        }
        const meter = audioMeter?.update(freqData, timeData, dt, Boolean(active));
        if (visMode === 'pipes') {
          const speed = active && meter?.rms > 0.00005
            ? meter.energy * 2 + meter.beat * 2 : 0;
          pipes.draw(vctx, w, h, dt, speed);
        }
        if (isPlaying && !canAnalyse) {
          vctx.fillStyle = '#9cb8eb';
          vctx.font = '11px Tahoma, sans-serif';
          vctx.fillText(analyserFailed ? 'Audio-reactive visuals unavailable in this browser.' : 'Waiting for audio analysis…', 12, 20);
        }

        if (visMode === 'pipes') return;

        if (visMode === 'stars') {
          const speed = active && meter?.rms > 0.00005
            ? (meter.energy * 1.6 + meter.beat * 1.5) * dt : 0;
          const cx = w / 2;
          const cy = h / 2;
          for (const s of stars) {
            s.z -= speed;
            if (s.z <= 0.02) {
              s.x = (Math.random() - 0.5) * 2;
              s.y = (Math.random() - 0.5) * 2;
              s.z = 1;
            }
            const px = cx + (s.x / s.z) * (w * 0.45);
            const py = cy + (s.y / s.z) * (h * 0.45);
            const size = Math.max(1, (1 - s.z) * 3.5) * (1 + (meter?.beat || 0) * 0.4);
            const alpha = Math.min(1, (1 - s.z) * 1.2);
            vctx.fillStyle = `rgba(140, 220, 255, ${alpha.toFixed(2)})`;
            vctx.fillRect(px, py, size, size);
          }
          return;
        }

        if (visMode === 'wave') {
          vctx.strokeStyle = '#5cf0ff';
          vctx.lineWidth = 2;
          vctx.beginPath();
          const windowSize = active ? Math.min(1024, timeData.length / 2) : 64;
          const len = Math.min(windowSize, Math.max(64, Math.floor(w)));
          for (let i = 0; i < len; i++) {
            const x = (i / (len - 1)) * w;
            const index = (meter?.waveOffset || 0) + Math.floor(i * windowSize / len);
            const sample = active ? Math.max(-1, Math.min(1, timeData[index] * 1.6)) : 0;
            const y = h * 0.5 + sample * (h * 0.34);
            if (i === 0) vctx.moveTo(x, y);
            else vctx.lineTo(x, y);
          }
          vctx.stroke();
          return;
        }

        // Default: Alchemy Bars
        const count = VISUALIZER_BAR_COUNT;
        const gap = 3;
        const barW = Math.max(3, (w - gap * (count + 1)) / count);
        for (let i = 0; i < count; i++) {
          const level = meter?.levels[i] || 0;
          const barH = Math.max(3, level * (h - 44));
          const x = gap + i * (barW + gap);
          const y = h - 18 - barH;
          const grad = vctx.createLinearGradient(0, y, 0, h - 18);
          grad.addColorStop(0, '#9cf8ff');
          grad.addColorStop(0.55, '#3b9eff');
          grad.addColorStop(1, '#1842a8');
          vctx.fillStyle = grad;
          vctx.fillRect(x, y, barW, barH);
          const peak = meter?.peaks[i] || 0;
          if (peak > 0.02) {
            vctx.fillStyle = '#c9ffff';
            vctx.fillRect(x, h - 18 - peak * (h - 44) - 2, barW, 2);
          }
        }
      }

      rafId = requestAnimationFrame(drawVisualizer);

      // Load manifest
      fetch('content/music.json')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data) => {
          if (closed) return;
          playlistState = 'ready';
          const rawTracks = Array.isArray(data.tracks) ? data.tracks : [];
          tracks = rawTracks.filter((t) => t && safeAudioSrc(t.src));
          renderPlaylist();
          if (tracks.length > 0) {
            loadTrack(0, false);
          }
        })
        .catch(() => {
          if (closed) return;
          playlistState = 'error';
          tracks = [];
          renderPlaylist();
        });

      return {
        onClose() {
          closed = true;
          playAttempt++;
          resetAnalyser();
          cancelAnimationFrame(rafId);
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
          for (const url of objectUrls) {
            URL.revokeObjectURL(url);
          }
          if (audioCtx && typeof audioCtx.close === 'function') {
            audioCtx.close().catch(() => {});
          }
        },
      };
    },
  };
}
