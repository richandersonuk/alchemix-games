import { PhysicsEngine } from '../engine/PhysicsEngine';

export interface GamepadCallbacks {
  isModalBlocking: () => boolean;
  onToggleSettings: () => void;
  onConnectionChange?: (name: string | null) => void;
}

export class GamepadController {
  private prevButtons: boolean[] = [];
  private wasHoldingPrimary = false;
  private wasSteering = false;

  constructor(private callbacks: GamepadCallbacks) {
    window.addEventListener('gamepadconnected', () => {
      this.callbacks.onConnectionChange?.(this.getConnectedName());
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.prevButtons = [];
      this.wasHoldingPrimary = false;
      this.wasSteering = false;
      this.callbacks.onConnectionChange?.(this.getConnectedName());
    });
  }

  public getConnectedName(): string | null {
    if (!navigator.getGamepads) return null;
    const pads = [...navigator.getGamepads()].filter((p): p is Gamepad => Boolean(p));
    if (pads.length === 0) return null;
    return pads[0].id || 'Gamepad';
  }

  public poll(engine: PhysicsEngine): void {
    if (!navigator.getGamepads) return;
    const pads = [...navigator.getGamepads()].filter((p): p is Gamepad => Boolean(p));
    if (pads.length === 0) return;

    const pad = pads[0];
    const now = pad.buttons.map((b) => Boolean(b && (b.pressed || b.value > 0.5)));
    const pressedEdge = (idx: number): boolean => Boolean(now[idx] && !this.prevButtons[idx]);

    if (pressedEdge(9)) {
      this.callbacks.onToggleSettings();
      this.prevButtons = now;
      return;
    }

    if (this.callbacks.isModalBlocking()) {
      this.prevButtons = now;
      return;
    }

    const primaryHeld = Boolean(now[0] || now[7]); // A or RT

    if (engine.phase === 'setup') {
      if (primaryHeld) {
        engine.pourHolding = true;
        this.wasHoldingPrimary = true;
      } else if (this.wasHoldingPrimary) {
        this.wasHoldingPrimary = false;
        if (engine.pourHolding) {
          engine.pourHolding = false;
          engine.beginCapillaryRun();
        }
      }

      if (pressedEdge(2)) {
        // X -> Quick Safe Fill
        engine.startQuickSafePour();
      }
    } else if (engine.phase === 'running') {
      if (primaryHeld) {
        engine.thumbHolding = true;
        this.wasHoldingPrimary = true;
      } else if (this.wasHoldingPrimary) {
        this.wasHoldingPrimary = false;
        engine.thumbHolding = false;
      }

      const axisX = pad.axes && pad.axes.length > 0 ? pad.axes[0] : 0;
      let steer = 0;
      if (now[14] || axisX < -0.25) steer = -1;
      else if (now[15] || axisX > 0.25) steer = 1;

      if (steer !== 0) {
        engine.steerAxis = steer;
        this.wasSteering = true;
      } else if (this.wasSteering) {
        engine.steerAxis = 0;
        this.wasSteering = false;
      }

      if (pressedEdge(1) || pressedEdge(5)) {
        // B or RB -> Capillary Burst
        engine.triggerCapillaryBurst();
      }
      if (pressedEdge(2) || pressedEdge(4)) {
        // X or LB -> UV / Ninhydrin Pulse
        engine.triggerLocatingPulse();
      }
      if (pressedEdge(3)) {
        // Y -> Switch Solvent
        engine.switchSolvent();
      }
    } else {
      this.wasHoldingPrimary = false;
      this.wasSteering = false;
    }

    this.prevButtons = now;
  }
}
