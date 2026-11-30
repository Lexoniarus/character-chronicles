const LEVELING = Object.freeze({
  threshold: -24,
  knee: 12,
  ratio: 2,
  attack: 0.03,
  release: 0.6,
  outputGain: 0.75,
  safetyKnee: 0.8,
  safetyCeiling: 0.89,
});

function safetyCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(65537);
  for (let index = 0; index < curve.length; index++) {
    const sample = (2 * index) / (curve.length - 1) - 1;
    const magnitude = Math.abs(sample);
    curve[index] =
      magnitude <= LEVELING.safetyKnee
        ? sample
        : Math.sign(sample) *
          (LEVELING.safetyKnee +
            (LEVELING.safetyCeiling - LEVELING.safetyKnee) *
              Math.tanh(
                (magnitude - LEVELING.safetyKnee) /
                  (LEVELING.safetyCeiling - LEVELING.safetyKnee),
              ));
  }
  return curve;
}
const SAFETY_CURVE = safetyCurve();

/** Owns audio-only leveling; raw samples remain available to presentation. */
export class SpeechAudioOutput {
  readonly input: GainNode;
  // Web Audio's compressor has a fixed 6 ms look-ahead. Drain it before completion.
  readonly latencySeconds = 0.006;
  private context: BaseAudioContext;
  private nodes: AudioNode[] = [];

  constructor(context: BaseAudioContext) {
    this.context = context;
    this.input = context.createGain();
    this.reset();
  }

  reset(): void {
    this.input.disconnect();
    for (const node of this.nodes) node.disconnect();
    const compressor = this.context.createDynamicsCompressor();
    compressor.threshold.value = LEVELING.threshold;
    compressor.knee.value = LEVELING.knee;
    compressor.ratio.value = LEVELING.ratio;
    compressor.attack.value = LEVELING.attack;
    compressor.release.value = LEVELING.release;
    const gain = this.context.createGain();
    // Fixed compensation for compressor make-up gain, never adaptive pause gain.
    gain.gain.value = LEVELING.outputGain;
    const safety = this.context.createWaveShaper();
    safety.curve = SAFETY_CURVE;
    safety.oversample = 'none';
    this.input.connect(compressor);
    compressor.connect(gain);
    gain.connect(safety);
    safety.connect(this.context.destination);
    this.nodes = [compressor, gain, safety];
  }

  dispose(): void {
    this.input.disconnect();
    for (const node of this.nodes) node.disconnect();
    this.nodes = [];
  }
}
