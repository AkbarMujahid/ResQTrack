/**
 * @fileoverview Utility to generate an emergency siren sound using the Web Audio API.
 * This avoids the need for external MP3 assets and ensures immediate playback.
 */

export class EmergencySiren {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private isActive: boolean = false;

  start() {
    if (this.isActive) return;
    
    try {
      const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.gain = this.ctx!.createGain();
      
      this.osc1 = this.ctx!.createOscillator();
      this.osc2 = this.ctx!.createOscillator();

      // Dual-tone high-low siren effect
      this.osc1.type = 'square';
      this.osc2.type = 'square';

      // Low frequency modulator for the "wavering" effect
      const lfo = this.ctx!.createOscillator();
      const lfoGain = this.ctx!.createGain();
      lfo.frequency.value = 2; // cycles per second
      lfoGain.gain.value = 100; // frequency deviation

      lfo.connect(lfoGain);
      lfoGain.connect(this.osc1.frequency);
      lfoGain.connect(this.osc2.frequency);

      this.osc1.frequency.value = 880; // High A
      this.osc2.frequency.value = 440; // Low A

      this.gain.gain.value = 0.4;
      
      this.osc1.connect(this.gain);
      this.osc2.connect(this.gain);
      this.gain.connect(this.ctx!.destination);

      lfo.start();
      this.osc1.start();
      this.osc2.start();
      
      this.isActive = true;
    } catch (e) {
      console.warn('AudioContext failed to initialize:', e);
    }
  }

  stop() {
    if (!this.isActive) return;
    
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.ctx?.close();
    } catch (e) {
      // Silently handle context closure
    } finally {
      this.isActive = false;
      this.ctx = null;
      this.osc1 = null;
      this.osc2 = null;
    }
  }
}

export const siren = new EmergencySiren();
