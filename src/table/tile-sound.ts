// Original, unpitched tactile effects. No music, samples, or external requests.
let context: AudioContext | null = null;
export function unlockTileSound() {
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}
export function playTileSound(kind: 'select' | 'draw' | 'discard' | 'win', enabled: boolean) {
  if (!enabled || !context || context.state !== 'running' || document.hidden) return;
  try {
    const duration = kind === 'win' ? .32 : kind === 'select' ? .035 : .08;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length / 6));
    const source = context.createBufferSource(); source.buffer = buffer;
    const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = kind === 'select' ? 1600 : kind === 'win' ? 5000 : 2400;
    const gain = context.createGain(); gain.gain.value = kind === 'win' ? .08 : .12;
    source.connect(filter); filter.connect(gain); gain.connect(context.destination); source.start();
  } catch { /* Never block a game action on sound. */ }
}
