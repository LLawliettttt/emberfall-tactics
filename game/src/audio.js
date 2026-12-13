// Emberfall Tactics — procedural WebAudio blips. No audio files, no network.
// The context is created lazily on the first user interaction.

const SOUNDS = {
  select: [[660, 0.06, 'sine']],
  move: [[330, 0.07, 'triangle'], [440, 0.07, 'triangle']],
  hit: [[180, 0.12, 'sawtooth'], [90, 0.16, 'square']],
  crit: [[880, 0.09, 'square'], [1320, 0.14, 'square']],
  miss: [[520, 0.08, 'sine'], [340, 0.12, 'sine']],
  heal: [[523, 0.12, 'sine'], [659, 0.12, 'sine'], [784, 0.18, 'sine']],
  shield: [[392, 0.1, 'triangle'], [587, 0.16, 'triangle']],
  death: [[220, 0.2, 'sawtooth'], [110, 0.3, 'sawtooth']],
  turn: [[440, 0.08, 'triangle'], [554, 0.1, 'triangle']],
  enemy: [[196, 0.14, 'sawtooth'], [185, 0.18, 'sawtooth']],
  victory: [[523, 0.16, 'triangle'], [659, 0.16, 'triangle'], [784, 0.16, 'triangle'], [1047, 0.34, 'triangle']],
  defeat: [[392, 0.2, 'triangle'], [330, 0.2, 'triangle'], [262, 0.4, 'triangle']],
};

export function createAudioEngine() {
  let context = null;
  let muted = false;

  function ensureContext() {
    if (!context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      context = new AudioCtor();
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function play(name) {
    // Stay silent until unlock() runs inside a real user gesture.
    if (muted || !context || !SOUNDS[name]) return;
    const ctx = context;
    let startAt = ctx.currentTime;
    for (const [frequency, duration, wave] of SOUNDS[name]) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = wave;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.12, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + duration);
      startAt += duration * 0.85;
    }
  }

  return {
    play,
    unlock: ensureContext,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
