import { AudioManager } from '../audio/AudioManager';
import { SettingsStore } from '../settings';

export interface SettingsMenuCallbacks {
  onQuitToSplash: () => void;
  onOpenTutorial: () => void;
  onFullscreenChange?: () => void;
  getGamepadName?: () => string | null;
}

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export class SettingsMenu {
  private showSplashOption = true;

  constructor(
    private el: HTMLElement,
    private settings: SettingsStore,
    private audio: AudioManager,
    private callbacks: SettingsMenuCallbacks,
  ) {
    const onFsChange = (): void => {
      if (this.isOpen()) {
        this.refreshFullscreenButton();
      }
      this.callbacks.onFullscreenChange?.();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) {
        this.close();
      }
    });
  }

  public isOpen(): boolean {
    return !this.el.classList.contains('hidden');
  }

  public close(): void {
    this.el.classList.add('hidden');
  }

  public refreshGamepadStatus(): void {
    const el = this.el.querySelector('#pad-status-pill') as HTMLElement | null;
    if (!el) return;
    const padName = this.callbacks.getGamepadName?.() ?? null;
    if (padName) {
      const shortName = padName.length > 26 ? `${padName.slice(0, 26)}…` : padName;
      el.className = 'pad-status-pill connected';
      el.textContent = `🎮 Connected: ${shortName}`;
    } else {
      el.className = 'pad-status-pill';
      el.textContent = 'No controller detected — press any button';
    }
  }

  public open(showSplashOption = true): void {
    this.showSplashOption = showSplashOption;
    const v = this.settings.values;
    const canFullscreen = this.isFullscreenSupported();

    this.el.innerHTML = `
      <div class="modal-card settings-card" role="dialog" aria-modal="true" aria-label="Settings Menu">
        <div class="modal-header">
          <div>
            <div class="modal-kicker">AUDIO, DISPLAY &amp; INPUT</div>
            <h2 class="modal-heading">Settings</h2>
          </div>
          <button id="btn-set-close" class="icon-btn" type="button">✕ Close</button>
        </div>

        <div class="settings-list">
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-title">Fullscreen Mode</span>
              <span id="set-fs-sub" class="setting-sub">${canFullscreen ? 'Expand plate to fill screen' : 'Browser restricts fullscreen'}</span>
            </div>
            <button id="btn-set-fullscreen" class="btn-secondary compact-btn" type="button"></button>
          </div>

          <div class="setting-row slider-row">
            <div class="slider-head">
              <label for="slider-master" class="setting-title">Master Volume</label>
              <span id="val-master" class="slider-val">${Math.round(v.masterVolume * 100)}%</span>
            </div>
            <input id="slider-master" type="range" min="0" max="100" step="1" value="${Math.round(v.masterVolume * 100)}" />
          </div>

          <div class="setting-row slider-row">
            <div class="slider-head">
              <label for="slider-bgm" class="setting-title">Music (BGM) Volume</label>
              <span id="val-bgm" class="slider-val">${Math.round(v.bgmVolume * 100)}%</span>
            </div>
            <input id="slider-bgm" type="range" min="0" max="100" step="1" value="${Math.round(v.bgmVolume * 100)}" />
          </div>

          <div class="setting-row slider-row">
            <div class="slider-head">
              <label for="slider-sfx" class="setting-title">Sound Effects (SFX)</label>
              <span id="val-sfx" class="slider-val">${Math.round(v.sfxVolume * 100)}%</span>
            </div>
            <input id="slider-sfx" type="range" min="0" max="100" step="1" value="${Math.round(v.sfxVolume * 100)}" />
          </div>

          <div class="setting-row slider-row">
            <span class="setting-title">Controller Support</span>
            <div id="pad-status-pill" class="pad-status-pill">No controller detected — press any button</div>
            <div class="pad-legend">A/RT: Pour &amp; Surf · Stick/D-Pad: Steer · B/RB: Burst · X/LB: UV/Quick Fill · Y: Solvent · Start: Settings</div>
          </div>
        </div>

        <div class="settings-links">
          <button id="btn-set-tutorial" class="btn-secondary" type="button">📖 Replay Tutorial</button>
          <button id="btn-set-reset" class="btn-secondary" type="button">↺ Reset Audio</button>
        </div>

        <div class="settings-footer">
          ${
            this.showSplashOption
              ? '<button id="btn-set-splash" class="btn-secondary" type="button">Main Menu</button>'
              : ''
          }
          <a id="btn-set-arcade" class="btn-danger-link" href="../index.html">◀ Quit to Arcade Hub</a>
        </div>
      </div>
    `;

    this.el.classList.remove('hidden');
    this.refreshFullscreenButton();
    this.refreshGamepadStatus();

    const q = <T extends HTMLElement>(sel: string) =>
      this.el.querySelector(sel) as T | null;

    q('#btn-set-close')?.addEventListener('click', () => {
      this.audio.play('click');
      this.close();
    });

    q('#btn-set-fullscreen')?.addEventListener('click', () => {
      this.audio.play('click');
      this.toggleFullscreen();
    });

    q<HTMLInputElement>('#slider-master')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.update({ masterVolume: val });
      const lbl = q('#val-master');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
    });

    q<HTMLInputElement>('#slider-bgm')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.update({ bgmVolume: val });
      const lbl = q('#val-bgm');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
    });

    const sfxInput = q<HTMLInputElement>('#slider-sfx');
    sfxInput?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.update({ sfxVolume: val });
      const lbl = q('#val-sfx');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
    });
    sfxInput?.addEventListener('change', () => {
      this.audio.play('hit');
    });

    q('#btn-set-reset')?.addEventListener('click', () => {
      this.audio.play('click');
      this.settings.resetAudioDefaults();
      this.open(this.showSplashOption);
    });

    q('#btn-set-tutorial')?.addEventListener('click', () => {
      this.audio.play('click');
      this.close();
      this.callbacks.onOpenTutorial();
    });

    q('#btn-set-splash')?.addEventListener('click', () => {
      this.audio.play('click');
      this.close();
      this.callbacks.onQuitToSplash();
    });
  }

  private isFullscreenSupported(): boolean {
    const doc = document as WebkitDocument;
    const root = document.documentElement as WebkitElement;
    return Boolean(
      doc.fullscreenEnabled ||
        doc.webkitFullscreenEnabled ||
        root.requestFullscreen ||
        root.webkitRequestFullscreen,
    );
  }

  private getFullscreenElement(): Element | null {
    const doc = document as WebkitDocument;
    return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  }

  private toggleFullscreen(): void {
    const doc = document as WebkitDocument;
    const root = document.documentElement as WebkitElement;
    try {
      if (this.getFullscreenElement()) {
        const res = (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } else {
        const res = (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // ignore unsupported fullscreen invocation
    }
  }

  private refreshFullscreenButton(): void {
    const btn = this.el.querySelector('#btn-set-fullscreen') as HTMLButtonElement | null;
    const sub = this.el.querySelector('#set-fs-sub') as HTMLElement | null;
    if (!btn) return;
    if (!this.isFullscreenSupported()) {
      btn.textContent = 'Unavailable';
      btn.disabled = true;
      return;
    }
    btn.disabled = false;
    const isFs = Boolean(this.getFullscreenElement());
    btn.textContent = isFs ? 'Exit Fullscreen' : 'Enter Fullscreen';
    if (sub) {
      sub.textContent = isFs ? 'Active (Full Screen)' : 'Expand plate to fill screen';
    }
  }
}
