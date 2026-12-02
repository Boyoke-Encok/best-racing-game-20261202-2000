// Synthesised sound only — no audio files. A WebAudio engine hum that follows the
// player's speed, a filtered-noise skid, countdown beeps and a finish arpeggio. The
// audio context is created on the first user gesture; everything is guarded so a
// browser without audio still plays silently.
export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
      const noiseLength = context.sampleRate;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = noiseBuffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 800;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function beep(freq, when, duration) {
    if (!context || !master) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.25, context.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(context.currentTime + when);
      osc.stop(context.currentTime + when + duration + 0.02);
    } catch {
      // A beep that cannot play is not worth stopping the race for.
    }
  }

  return {
    /** Call from any user gesture so the browser allows sound. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (master && context) master.gain.setTargetAtTime(muted ? 0 : 0.5, context.currentTime, 0.05);
    },
    isMuted() {
      return muted;
    },
    /** Engine pitch follows speed; skid loudness follows lateral slip (0..1). */
    update(speedRatio, slip) {
      if (!context) return;
      const now = context.currentTime;
      const freq = 55 + speedRatio * 165;
      engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, now, 0.05);
      engineGain.gain.setTargetAtTime(0.045 + speedRatio * 0.05, now, 0.08);
      skidGain.gain.setTargetAtTime(Math.min(0.16, slip * 0.2), now, 0.05);
    },
    countdown(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0, 0.16);
    },
    lap() {
      if (!ensure()) return;
      beep(660, 0, 0.1);
      beep(990, 0.1, 0.14);
    },
    finish() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, i * 0.13, 0.22));
    },
  };
}
