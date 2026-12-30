(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const TRACK_META = [
    { id: 'kick', label: 'Kick', voice: 'kick' },
    { id: 'snare', label: 'Snare', voice: 'snare' },
    { id: 'ch', label: 'C.Hat', voice: 'ch' },
    { id: 'oh', label: 'O.Hat', voice: 'oh' },
    { id: 'clap', label: 'Clap', voice: 'clap' },
    { id: 'bass', label: 'Bass', voice: 'bass' },
  ];

  const TRANSPORT_KNOBS = [
    { name: 'bpm', label: 'BPM', min: 60, max: 180, step: 1, value: 90 },
    { name: 'swing', label: 'Swing', min: 0, max: 0.75, step: 0.01, value: 0.24 },
    { name: 'master', label: 'Master', min: 0, max: 1, step: 0.01, value: 0.86 },
  ];

  const SYNTH_KNOBS = [
    { name: 'cutoff', label: 'Cutoff', min: 80, max: 8000, step: 1, value: 680, curve: 'log' },
    { name: 'resonance', label: 'Reso', min: 0.5, max: 18, step: 0.1, value: 5.5 },
    { name: 'attack', label: 'Attack', min: 0.001, max: 0.4, step: 0.001, value: 0.018 },
    { name: 'decay', label: 'Decay', min: 0.01, max: 0.8, step: 0.01, value: 0.24 },
    { name: 'sustain', label: 'Sustain', min: 0, max: 1, step: 0.01, value: 0.48 },
    { name: 'release', label: 'Release', min: 0.02, max: 1.2, step: 0.01, value: 0.2 },
  ];

  function api() {
    return global.__TR808__;
  }

  function knobHtml(cfg) {
    const curve = cfg.curve ? ' data-curve="' + cfg.curve + '"' : '';
    return (
      '<div class="knob" data-knob="' + cfg.name + '" data-min="' + cfg.min +
      '" data-max="' + cfg.max + '" data-step="' + cfg.step + '" data-value="' + cfg.value + '"' +
      curve + '>' +
      '<div class="knob-dial"><div class="knob-cap"><i></i></div></div>' +
      '<span class="knob-label">' + cfg.label + '</span>' +
      '<span class="knob-readout" data-readout="' + cfg.name + '"></span>' +
      '</div>'
    );
  }

  function renderKnobs() {
    document.getElementById('transport-knobs').innerHTML = TRANSPORT_KNOBS.map(knobHtml).join('');
    document.getElementById('synth-knobs').innerHTML = SYNTH_KNOBS.map(knobHtml).join('');
  }

  function renderSequencer() {
    const root = document.getElementById('sequencer');
    root.innerHTML = TRACK_META.map(function (track) {
      let steps = '';
      for (let i = 0; i < 16; i += 1) {
        const group = String(Math.floor(i / 4));
        steps +=
          '<button type="button" class="step" data-step-track="' + track.id +
          '" data-step="' + i + '" data-group="' + group + '" aria-label="' +
          track.label + ' step ' + (i + 1) + '"></button>';
      }
      const voiceAttr = track.voice ? ' data-voice="' + track.voice + '"' : '';
      return (
        '<div class="seq-row" data-track="' + track.id + '">' +
        '<button type="button" class="track-name"' + voiceAttr + '>' + track.label + '</button>' +
        '<div class="step-row">' + steps + '</div>' +
        '<div class="mix-cell">' +
        '<button type="button" class="mute-btn" data-mute="' + track.id + '">M</button>' +
        '<input type="range" min="0" max="1" step="0.01" value="0.9" data-volume="' + track.id + '" />' +
        '</div></div>'
      );
    }).join('');
  }

  function renderKeyboard() {
    const root = document.getElementById('keyboard');
    const layout = TR808.KEYBOARD_LAYOUT || [];
    const whites = layout.filter(function (k) { return k.type === 'white'; });
    root.innerHTML = '';
    whites.forEach(function (key) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key white';
      btn.dataset.midi = String(key.midi);
      btn.innerHTML = '<span>' + (key.key ? key.key.toUpperCase() : '') + '</span>';
      root.appendChild(btn);
    });
    layout.filter(function (k) { return k.type === 'black'; }).forEach(function (key) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key black';
      btn.dataset.midi = String(key.midi);
      const whiteIndex = whites.findIndex(function (w) { return w.midi > key.midi; });
      const left = ((whiteIndex - 0.32) / whites.length) * 100;
      btn.style.left = left + '%';
      if (key.key) btn.innerHTML = '<span>' + key.key.toUpperCase() + '</span>';
      root.appendChild(btn);
    });
  }

  function renderPresets() {
    const select = document.getElementById('preset-select');
    const names = api().listPresets();
    select.innerHTML = names.map(function (name) {
      return '<option value="' + name + '">' + name + '</option>';
    }).join('');
    select.value = api().getCurrentPreset() || names[0];
  }

  function formatReadout(name, value) {
    if (name === 'bpm') return String(Math.round(value));
    if (name === 'cutoff') return Math.round(value) + 'Hz';
    if (name === 'swing' || name === 'master' || name === 'sustain') return Number(value).toFixed(2);
    if (name === 'resonance') return Number(value).toFixed(1);
    return Number(value).toFixed(3);
  }

  function updateReadouts() {
    document.querySelectorAll('[data-knob]').forEach(function (knob) {
      const name = knob.getAttribute('data-knob');
      const readout = document.querySelector('[data-readout="' + name + '"]');
      if (readout) readout.textContent = formatReadout(name, Number(knob.getAttribute('data-value')));
    });
  }

  function refreshSteps() {
    const pattern = api().getPattern();
    TRACK_META.forEach(function (track) {
      for (let i = 0; i < 16; i += 1) {
        const el = document.querySelector('[data-step-track="' + track.id + '"][data-step="' + i + '"]');
        if (!el) continue;
        el.classList.toggle('on', Boolean(pattern[track.id][i]));
      }
    });
  }

  function refreshMutes() {
    api().getTracks().forEach(function (track) {
      const btn = document.querySelector('[data-mute="' + track.id + '"]');
      const vol = document.querySelector('[data-volume="' + track.id + '"]');
      if (btn) btn.classList.toggle('active', track.mute);
      if (vol) vol.value = String(track.volume);
    });
  }

  function refreshTransportUi() {
    const transport = api().getTransport();
    const params = api().getSynthParams();
    TR808.setKnobValue('bpm', transport.bpm);
    TR808.setKnobValue('swing', transport.swing);
    TR808.setKnobValue('cutoff', params.cutoff);
    TR808.setKnobValue('resonance', params.resonance);
    TR808.setKnobValue('attack', params.attack);
    TR808.setKnobValue('decay', params.decay);
    TR808.setKnobValue('sustain', params.sustain);
    TR808.setKnobValue('release', params.release);
    document.querySelectorAll('[data-wave]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-wave') === params.waveform);
    });
    const playBtn = document.getElementById('btn-play');
    if (playBtn) playBtn.classList.toggle('active', transport.playing);
    const led = document.getElementById('power-led');
    if (led) led.classList.toggle('run', transport.playing);
    const preset = api().getCurrentPreset();
    const select = document.getElementById('preset-select');
    if (select && preset) select.value = preset;
    updateReadouts();
  }

  function refreshPlayhead() {
    const transport = api().getTransport();
    const current = transport.playing ? transport.currentStep : -1;
    document.querySelectorAll('.step').forEach(function (el) {
      const on = Number(el.getAttribute('data-step')) === current;
      el.classList.toggle('playhead', on);
      if (on) el.setAttribute('data-playhead', 'true');
      else el.removeAttribute('data-playhead');
    });
    const held = {};
    if (api().getHeldNotes) {
      api().getHeldNotes().forEach(function (midi) { held[midi] = true; });
    }
    document.querySelectorAll('.key').forEach(function (el) {
      el.classList.toggle('held', Boolean(held[Number(el.getAttribute('data-midi'))]));
    });
  }

  function refreshAll() {
    refreshSteps();
    refreshMutes();
    refreshTransportUi();
    refreshPlayhead();
  }

  function onKnobChange(name, value) {
    if (name === 'bpm') api().setBpm(value);
    else if (name === 'swing') api().setSwing(value);
    else if (name === 'master') api().setMasterVolume(value);
    else api().setSynthParams({ [name]: value });
    updateReadouts();
  }

  function bindUi() {
    document.getElementById('btn-play').addEventListener('click', function () {
      api().play();
    });
    document.getElementById('btn-stop').addEventListener('click', function () {
      api().stop();
    });
    document.getElementById('btn-clear').addEventListener('click', function () {
      api().clearPattern();
      refreshAll();
    });
    document.getElementById('btn-random').addEventListener('click', function () {
      api().randomizePattern();
      refreshAll();
    });
    document.getElementById('preset-select').addEventListener('change', function (event) {
      api().loadPreset(event.target.value);
      refreshAll();
    });
    document.getElementById('sequencer').addEventListener('click', function (event) {
      const step = event.target.closest('[data-step-track]');
      if (step) {
        api().toggleStep(step.getAttribute('data-step-track'), Number(step.getAttribute('data-step')));
        refreshSteps();
        return;
      }
      const mute = event.target.closest('[data-mute]');
      if (mute) {
        const id = mute.getAttribute('data-mute');
        const track = api().getTracks().find(function (t) { return t.id === id; });
        api().setTrackMute(id, !(track && track.mute));
        refreshMutes();
        return;
      }
      const voice = event.target.closest('[data-voice]');
      if (voice) api().trigger(voice.getAttribute('data-voice'));
    });
    document.getElementById('sequencer').addEventListener('input', function (event) {
      const slider = event.target.closest('[data-volume]');
      if (!slider) return;
      api().setTrackVolume(slider.getAttribute('data-volume'), Number(slider.value));
    });
    document.getElementById('wave-row').addEventListener('click', function (event) {
      const btn = event.target.closest('[data-wave]');
      if (!btn) return;
      api().setSynthParams({ waveform: btn.getAttribute('data-wave') });
      refreshTransportUi();
    });
    document.querySelectorAll('.audition-pads [data-voice]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        api().trigger(btn.getAttribute('data-voice'));
      });
    });
    document.addEventListener('keydown', function (event) {
      if (event.code === 'Space' && event.target === document.body) {
        event.preventDefault();
        if (api().getTransport().playing) api().stop();
        else api().play();
      }
    });
  }

  function loop() {
    refreshPlayhead();
    const playBtn = document.getElementById('btn-play');
    if (playBtn) playBtn.classList.toggle('active', api().getTransport().playing);
    global.requestAnimationFrame(loop);
  }

  TR808.initUI = function initUI() {
    renderKnobs();
    renderSequencer();
    renderKeyboard();
    renderPresets();
    TR808.bindKnobs(document.getElementById('chassis'), onKnobChange);
    bindUi();
    refreshAll();
    const canvas = document.getElementById('oled-canvas');
    TR808.startScope(canvas, function () {
      return api().getAnalyser ? api().getAnalyser() : null;
    });
    loop();
  };

  TR808.refreshUI = refreshAll;
})(typeof window !== 'undefined' ? window : globalThis);
