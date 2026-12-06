/** Microphone capture + 16 kHz mono PCM conversion. No transcription logic lives here. */

export const TARGET_SAMPLE_RATE = 16000;
/** 256 samples @ 16 kHz = 16 ms per chunk for instant voice-to-text streaming. */
export const TARGET_CHUNK_SAMPLES = 256;
const LEVEL_EMIT_INTERVAL_MS = 50;

export interface AudioCaptureHandlers {
  onChunk: (chunk: ArrayBuffer, sampleRate: number) => void;
  onLevel?: (level: number) => void;
  onError?: (error: Error) => void;
}

/**
 * Downsamples Float32 audio from `inputRate` to `TARGET_SAMPLE_RATE` (16 kHz)
 * using linear/box averaging and encodes it as little-endian 16-bit PCM.
 */
export function downsampleTo16BitPCM(input: Float32Array, inputRate: number): ArrayBuffer {
  if (inputRate === TARGET_SAMPLE_RATE || inputRate <= 0) {
    return floatTo16BitPCM(input);
  }

  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const buffer = new ArrayBuffer(outputLength * 2);
  const view = new DataView(buffer);

  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outputLength) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += input[i]!;
      count++;
    }
    const sample = count > 0 ? accum / count : input[Math.min(offsetBuffer, input.length - 1)]!;
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offsetResult * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }

  return buffer;
}

export function floatTo16BitPCM(input: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]!));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

/**
 * Inline AudioWorklet processor source.
 * Accumulates mono audio on the Web Audio thread, downsamples to 16 kHz if the
 * hardware context runs at a higher rate (e.g. 44.1 / 48 kHz), and transfers
 * 32 ms Int16 PCM frames with zero-copy back to the main thread.
 */
const WORKLET_PROCESSOR_CODE = `
class PCMCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.targetRate = opts.targetSampleRate || 16000;
    this.chunkSamples = opts.chunkSamples || 512;
    this.inputRate = sampleRate;
    this.outBuffer = new Int16Array(this.chunkSamples);
    this.outIndex = 0;
    this.phase = 0;
    this.accum = 0;
    this.accumCount = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];

    if (this.inputRate === this.targetRate) {
      for (let i = 0; i < channel.length; i++) {
        const s = Math.max(-1, Math.min(1, channel[i]));
        this.outBuffer[this.outIndex++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.outIndex === this.chunkSamples) {
          this.flush();
        }
      }
    } else {
      const ratio = this.inputRate / this.targetRate;
      for (let i = 0; i < channel.length; i++) {
        this.accum += channel[i];
        this.accumCount++;
        this.phase += 1;
        if (this.phase >= ratio) {
          this.phase -= ratio;
          const avg = this.accum / this.accumCount;
          this.accum = 0;
          this.accumCount = 0;
          const s = Math.max(-1, Math.min(1, avg));
          this.outBuffer[this.outIndex++] = s < 0 ? s * 0x8000 : s * 0x7fff;
          if (this.outIndex === this.chunkSamples) {
            this.flush();
          }
        }
      }
    }
    return true;
  }

  flush() {
    const copy = this.outBuffer.buffer.slice(0);
    this.port.postMessage(copy, [copy]);
    this.outIndex = 0;
  }
}
registerProcessor("pcm-capture-processor", PCMCaptureProcessor);
`;

export class AudioCapture {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private raf = 0;
  private lastLevelEmit = 0;
  private lastEmittedLevel = -1;

  constructor(private handlers: AudioCaptureHandlers) {}

  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const Ctx: typeof AudioContext =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      try {
        this.context = new Ctx({ sampleRate: TARGET_SAMPLE_RATE, latencyHint: "interactive" });
      } catch {
        this.context = new Ctx({ latencyHint: "interactive" });
      }

      if (this.context.state === "suspended") {
        await this.context.resume();
      }

      this.source = this.context.createMediaStreamSource(this.stream);

      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 256;
      this.source.connect(this.analyser);

      // Keep node graph active across all browsers without playing mic back to speakers
      this.silentGain = this.context.createGain();
      this.silentGain.gain.value = 0;
      this.silentGain.connect(this.context.destination);

      const workletAttached = await this.tryAttachWorklet();
      if (!workletAttached) {
        this.attachScriptProcessorFallback();
      }

      this.trackLevel();
    } catch (error) {
      this.stop();
      this.handlers.onError?.(error as Error);
      throw error;
    }
  }

  private async tryAttachWorklet(): Promise<boolean> {
    if (!this.context || !this.source || !this.silentGain || !this.context.audioWorklet) {
      return false;
    }

    let blobUrl: string | null = null;
    try {
      const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: "application/javascript" });
      blobUrl = URL.createObjectURL(blob);
      await this.context.audioWorklet.addModule(blobUrl);

      if (!this.context || !this.source || !this.silentGain) return false;

      const node = new AudioWorkletNode(this.context, "pcm-capture-processor", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        processorOptions: {
          targetSampleRate: TARGET_SAMPLE_RATE,
          chunkSamples: TARGET_CHUNK_SAMPLES,
        },
      });

      node.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (event.data instanceof ArrayBuffer && event.data.byteLength > 0) {
          this.handlers.onChunk(event.data, TARGET_SAMPLE_RATE);
        }
      };

      this.source.connect(node);
      node.connect(this.silentGain);
      this.workletNode = node;
      return true;
    } catch {
      return false;
    } finally {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    }
  }

  private attachScriptProcessorFallback() {
    if (!this.context || !this.source || !this.silentGain) return;
    const contextRate = this.context.sampleRate || TARGET_SAMPLE_RATE;
    // Pick smallest valid ScriptProcessor buffer proportional to hardware rate (~32-64ms)
    const bufferSize = contextRate > 24000 ? 2048 : 512;
    this.processor = this.context.createScriptProcessor(bufferSize, 1, 1);
    this.processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const pcm = downsampleTo16BitPCM(input, contextRate);
      this.handlers.onChunk(pcm, TARGET_SAMPLE_RATE);
    };
    this.source.connect(this.processor);
    this.processor.connect(this.silentGain);
  }

  private trackLevel() {
    if (!this.analyser || !this.handlers.onLevel) return;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    const tick = (now: number) => {
      if (!this.analyser) return;
      if (now - this.lastLevelEmit >= LEVEL_EMIT_INTERVAL_MS) {
        this.analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i]! - 128) / 128;
          sum += v * v;
        }
        const level = Math.min(1, Math.sqrt(sum / data.length) * 3);
        const rounded = Math.round(level * 50) / 50;
        if (rounded !== this.lastEmittedLevel) {
          this.lastLevelEmit = now;
          this.lastEmittedLevel = rounded;
          this.handlers.onLevel?.(rounded);
        } else {
          this.lastLevelEmit = now;
        }
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    this.processor?.disconnect();
    this.silentGain?.disconnect();
    this.source?.disconnect();
    this.analyser?.disconnect();
    void this.context?.close().catch(() => undefined);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.processor = null;
    this.silentGain = null;
    this.source = null;
    this.analyser = null;
    this.context = null;
    this.stream = null;
    this.lastLevelEmit = 0;
    this.lastEmittedLevel = -1;
  }
}
