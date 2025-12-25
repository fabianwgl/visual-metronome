// DOM handles used by the metronome UI.
const ui = {
  tempoInput: document.getElementById('tempoInput'),
  signatureSelect: document.getElementById('signatureSelect'),
  startStopBtn: document.getElementById('startStopBtn'),
  muteBtn: document.getElementById('muteBtn'),
  statusText: document.getElementById('statusText')
};

// Tunable parameters collected in one place for easy tweaks.
const CONFIG = {
  tempo: {
    min: 60,
    max: 180,
    defaultValue: 120
  },
  signature: {
    defaultBeats: 4
  },
  flashDurationMs: 90,
  audio: {
    downbeatFrequency: 1500,
    beatFrequency: 1150,
    downbeatGain: 0.5,
    beatGain: 0.35,
    attackSeconds: 0.008,
    releaseSeconds: 0.06,
    durationSeconds: 0.07
  }
};

// Runtime state that can change with user interaction.
const state = {
  tempo: CONFIG.tempo.defaultValue,
  beatsPerMeasure: CONFIG.signature.defaultBeats,
  beatIndex: 0,
  isRunning: false,
  isMuted: false,
  intervalId: null,
  flashTimeout: null,
  audioContext: null
};

// Keep tempo within allowed bounds.
const clampTempo = (value) => Math.min(CONFIG.tempo.max, Math.max(CONFIG.tempo.min, value));

// Parse an integer or return null if invalid.
const parseInteger = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
};

// Convert BPM to milliseconds per beat.
const getIntervalMs = () => 60_000 / state.tempo;

// Lazily create and resume the Web Audio context.
const ensureAudioContext = () => {
  if (!state.audioContext) {
    state.audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (state.audioContext.state === 'suspended') {
    state.audioContext.resume();
  }
};

// Emit a short click; downbeats are slightly louder/higher.
const playClick = (isDownbeat) => {
  if (state.isMuted) {
    return;
  }
  ensureAudioContext();
  if (!state.audioContext) {
    return;
  }

  const now = state.audioContext.currentTime;
  const oscillator = state.audioContext.createOscillator();
  const gain = state.audioContext.createGain();
  const frequency = isDownbeat ? CONFIG.audio.downbeatFrequency : CONFIG.audio.beatFrequency;
  const peakGain = isDownbeat ? CONFIG.audio.downbeatGain : CONFIG.audio.beatGain;

  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + CONFIG.audio.attackSeconds);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + CONFIG.audio.releaseSeconds);

  oscillator.connect(gain);
  gain.connect(state.audioContext.destination);

  oscillator.start(now);
  oscillator.stop(now + CONFIG.audio.durationSeconds);
};

// Briefly invert the screen to visualize the click.
const flash = () => {
  document.body.classList.add('flash');
  if (state.flashTimeout) {
    clearTimeout(state.flashTimeout);
  }
  state.flashTimeout = setTimeout(() => {
    document.body.classList.remove('flash');
    state.flashTimeout = null;
  }, CONFIG.flashDurationMs);
};

// One metronome tick: flash + click + advance beat index.
const tick = () => {
  const isDownbeat = state.beatIndex === 0;
  flash();
  playClick(isDownbeat);
  state.beatIndex = (state.beatIndex + 1) % state.beatsPerMeasure;
};

// Update button label and status text to match running state.
const setStatus = (isRunning) => {
  ui.statusText.textContent = isRunning ? 'Running' : 'Stopped';
  ui.startStopBtn.textContent = isRunning ? 'Stop' : 'Start';
};

// Reset the interval timer whenever tempo or running state changes.
const scheduleTick = () => {
  if (state.intervalId) {
    clearInterval(state.intervalId);
    state.intervalId = null;
  }
  if (state.isRunning) {
    state.intervalId = setInterval(tick, getIntervalMs());
  }
};

// Start the metronome loop and fire the first tick immediately.
const start = () => {
  if (state.isRunning) {
    return;
  }
  state.isRunning = true;
  state.beatIndex = 0;
  setStatus(true);
  tick();
  scheduleTick();
};

// Stop the metronome loop and clear any visual flash.
const stop = () => {
  if (!state.isRunning) {
    return;
  }
  state.isRunning = false;
  setStatus(false);
  scheduleTick();
  if (state.flashTimeout) {
    clearTimeout(state.flashTimeout);
    state.flashTimeout = null;
    document.body.classList.remove('flash');
  }
};

// Toggle between running and stopped states.
const toggleStartStop = () => {
  if (state.isRunning) {
    stop();
  } else {
    start();
  }
};

// Set tempo from a validated value and reschedule ticks.
const setTempo = (value) => {
  const normalized = clampTempo(value);
  state.tempo = normalized;
  ui.tempoInput.value = String(normalized);
  scheduleTick();
};

// Set beats per measure and reset the downbeat.
const setTimeSignature = (beats) => {
  if (!Number.isFinite(beats) || beats <= 0) {
    return;
  }
  state.beatsPerMeasure = beats;
  state.beatIndex = 0;
};

// Update tempo live while typing, but only for valid values.
const handleTempoInput = () => {
  const nextValue = parseInteger(ui.tempoInput.value);
  if (nextValue === null) {
    return;
  }
  if (nextValue < CONFIG.tempo.min || nextValue > CONFIG.tempo.max) {
    return;
  }
  state.tempo = nextValue;
  scheduleTick();
};

// On blur, clamp the tempo or restore the previous value.
const handleTempoBlur = () => {
  const nextValue = parseInteger(ui.tempoInput.value);
  if (nextValue === null) {
    ui.tempoInput.value = String(state.tempo);
    return;
  }
  setTempo(nextValue);
};

// React to time signature changes from the dropdown.
const handleSignatureChange = () => {
  const nextValue = parseInteger(ui.signatureSelect.value);
  if (nextValue !== null) {
    setTimeSignature(nextValue);
  }
};

// Toggle mute and update the button label.
const handleMuteToggle = () => {
  state.isMuted = !state.isMuted;
  ui.muteBtn.textContent = state.isMuted ? 'Unmute' : 'Mute';
  if (!state.isMuted) {
    ensureAudioContext();
  }
};

// Allow spacebar start/stop without scrolling.
const handleKeydown = (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    toggleStartStop();
  }
};

// Unlock audio on first user interaction (autoplay policy).
const handleFirstPointer = () => {
  if (!state.isMuted) {
    ensureAudioContext();
  }
};

// Wire UI events to their handlers.
const bindEvents = () => {
  ui.startStopBtn.addEventListener('click', toggleStartStop);
  ui.muteBtn.addEventListener('click', handleMuteToggle);
  ui.tempoInput.addEventListener('input', handleTempoInput);
  ui.tempoInput.addEventListener('blur', handleTempoBlur);
  ui.signatureSelect.addEventListener('change', handleSignatureChange);
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('pointerdown', handleFirstPointer, { once: true });
};

// Initialize UI and start the metronome.
const init = () => {
  setTempo(state.tempo);
  const initialBeats = parseInteger(ui.signatureSelect.value) || state.beatsPerMeasure;
  setTimeSignature(initialBeats);
  setStatus(false);
  bindEvents();
  start();
};

init();
