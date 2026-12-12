interface ArcadeScoreRow {
  name: string;
  score: number;
  meta?: { cases?: number; stars?: number };
  date?: string;
}

interface ArcadeScoresClient {
  top(game: string, opts?: { board?: string; limit?: number }): Promise<ArcadeScoreRow[]>;
  submit(
    game: string,
    data: {
      runId?: string;
      name: string;
      score: number;
      board?: string;
      meta?: Record<string, number>;
    },
  ): Promise<{ ok: boolean; rank?: number; error?: string }>;
  message(error?: string): string;
}

declare global {
  interface Window {
    ArcadeScores?: ArcadeScoresClient;
  }
}

export interface CareerStats {
  careerScore: number;
  casesCleared: number;
  totalStars: number;
}

const SCORE_GAME_ID = 'chromato-dash';
const LOCAL_SCORES_KEY = 'alchemix_chromato_dash_local_scores_v1';
const PLAYER_NAME_KEY = 'alchemix_chromato_dash_player_name';

export class LeaderboardModal {
  private lastSubmittedKey = '';

  constructor(
    private el: HTMLElement,
    private getCareerStats: () => CareerStats,
  ) {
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

  public async open(): Promise<void> {
    const stats = this.getCareerStats();
    let storedName = '';
    try {
      storedName = localStorage.getItem(PLAYER_NAME_KEY) ?? '';
    } catch {
      // ignore
    }

    const canSubmit = stats.careerScore > 0;
    const scoreKey = `${stats.careerScore}:${stats.casesCleared}:${stats.totalStars}`;
    const alreadySubmitted = this.lastSubmittedKey === scoreKey;

    this.el.innerHTML = `
      <div class="modal-card lb-card" role="dialog" aria-modal="true" aria-label="Global Career Leaderboard">
        <div class="modal-header">
          <div>
            <div class="modal-kicker">FORENSIC CAREER RANKINGS</div>
            <h2 class="modal-heading">🏆 Leaderboard</h2>
          </div>
          <button id="btn-lb-close" class="icon-btn" type="button">✕ Close</button>
        </div>

        <div class="lb-career-strip">
          <div>
            <span class="lb-stat-label">Career Score</span>
            <strong class="lb-stat-val">${stats.careerScore.toLocaleString()}</strong>
          </div>
          <div>
            <span class="lb-stat-label">Cases Cleared</span>
            <strong class="lb-stat-val">${stats.casesCleared} / 20</strong>
          </div>
          <div>
            <span class="lb-stat-label">Total Stars</span>
            <strong class="lb-stat-val">★ ${stats.totalStars} / 60</strong>
          </div>
        </div>

        ${
          canSubmit
            ? `
            <div class="lb-submit-box">
              <label for="lb-name" class="lb-submit-label">Post Career Score to Global Top 10</label>
              <div class="lb-submit-row">
                <input id="lb-name" class="lb-input" type="text" maxlength="16" placeholder="Your name (3–16)" />
                <button id="btn-lb-submit" class="btn-accent-amber compact-btn" type="button" ${alreadySubmitted ? 'disabled' : ''}>
                  ${alreadySubmitted ? 'Posted ✓' : 'Submit'}
                </button>
              </div>
              <p id="lb-submit-msg" class="lb-msg"></p>
            </div>
          `
            : ''
        }

        <p id="lb-status" class="lb-status">Loading global board…</p>
        <ol id="lb-list" class="lb-list"></ol>

        <button id="btn-lb-back" class="btn-primary" type="button">Back</button>
      </div>
    `;

    const nameInput = this.el.querySelector('#lb-name') as HTMLInputElement | null;
    if (nameInput && storedName) {
      nameInput.value = storedName;
    }

    this.el.classList.remove('hidden');

    this.el.querySelector('#btn-lb-close')?.addEventListener('click', () => this.close());
    this.el.querySelector('#btn-lb-back')?.addEventListener('click', () => this.close());
    this.el.querySelector('#btn-lb-submit')?.addEventListener('click', () => {
      void this.handleSubmit(stats, scoreKey);
    });

    await this.loadBoard();
  }

  private async loadBoard(): Promise<void> {
    const statusEl = this.el.querySelector('#lb-status') as HTMLElement | null;
    const listEl = this.el.querySelector('#lb-list') as HTMLOListElement | null;
    if (!statusEl || !listEl) return;

    statusEl.textContent = 'Loading global board…';
    listEl.innerHTML = '';

    try {
      if (!window.ArcadeScores) throw new Error('offline');
      const rows = await window.ArcadeScores.top(SCORE_GAME_ID, {
        board: 'main',
        limit: 10,
      });
      this.renderRows(listEl, rows, 'global');
      statusEl.textContent = rows.length ? '' : 'No scores yet — be the first!';
    } catch {
      const localRows = this.getLocalScores();
      this.renderRows(listEl, localRows, 'local');
      statusEl.textContent = localRows.length
        ? 'Global board offline — showing this device’s best.'
        : 'Global board offline — complete a case to record a score.';
    }
  }

  private async handleSubmit(stats: CareerStats, scoreKey: string): Promise<void> {
    const nameInput = this.el.querySelector('#lb-name') as HTMLInputElement | null;
    const btn = this.el.querySelector('#btn-lb-submit') as HTMLButtonElement | null;
    const msgEl = this.el.querySelector('#lb-submit-msg') as HTMLElement | null;
    if (!nameInput || !btn || !msgEl) return;

    const name = nameInput.value.trim();
    if (name.length < 3 || name.length > 16) {
      msgEl.className = 'lb-msg err';
      msgEl.textContent =
        window.ArcadeScores?.message('length') ?? 'Names must be 3–16 characters.';
      return;
    }

    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // ignore
    }

    this.saveLocalScore({
      name,
      score: Math.floor(stats.careerScore),
      meta: { cases: stats.casesCleared, stars: stats.totalStars },
      date: new Date().toISOString(),
    });

    btn.disabled = true;
    msgEl.className = 'lb-msg';
    msgEl.textContent = 'Submitting…';

    const runId = `chromato-${stats.careerScore}-${stats.totalStars}-${Math.random().toString(36).slice(2, 10)}`;
    const res = window.ArcadeScores
      ? await window.ArcadeScores.submit(SCORE_GAME_ID, {
          runId,
          name,
          score: Math.floor(stats.careerScore),
          board: 'main',
          meta: {
            cases: Math.max(0, Math.min(20, stats.casesCleared)),
            stars: Math.max(0, Math.min(60, stats.totalStars)),
          },
        })
      : { ok: false, error: 'offline' };

    if (res.ok) {
      this.lastSubmittedKey = scoreKey;
      msgEl.className = 'lb-msg ok';
      msgEl.textContent = `Posted! Global rank #${res.rank ?? '–'}`;
      btn.textContent = 'Posted ✓';
      await this.loadBoard();
    } else {
      msgEl.className = 'lb-msg err';
      msgEl.textContent = window.ArcadeScores
        ? window.ArcadeScores.message(res.error)
        : 'Global scoreboard offline — saved on this device.';
      if (res.error !== 'duplicate') {
        btn.disabled = false;
      }
    }
  }

  private getLocalScores(): ArcadeScoreRow[] {
    try {
      const raw = localStorage.getItem(LOCAL_SCORES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveLocalScore(entry: ArcadeScoreRow): void {
    try {
      const list = this.getLocalScores();
      list.push(entry);
      list.sort((a, b) => (b.score || 0) - (a.score || 0));
      localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(list.slice(0, 10)));
    } catch {
      // ignore
    }
  }

  private renderRows(
    listEl: HTMLOListElement,
    rows: ArcadeScoreRow[],
    source: 'global' | 'local',
  ): void {
    listEl.innerHTML = '';
    rows.slice(0, 10).forEach((row, idx) => {
      const li = document.createElement('li');
      li.className = 'lb-row';

      const left = document.createElement('div');
      left.className = 'lb-left';

      const rank = document.createElement('span');
      rank.className = `lb-rank ${idx === 0 ? 'r1' : idx === 1 ? 'r2' : idx === 2 ? 'r3' : ''}`;
      rank.textContent = `#${idx + 1}`;

      const info = document.createElement('div');
      info.className = 'lb-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'lb-name';
      nameEl.textContent = row.name || (source === 'local' ? 'You' : 'Chemist');

      const subEl = document.createElement('div');
      subEl.className = 'lb-sub';
      const cases = row.meta?.cases ?? '–';
      const stars = row.meta?.stars ?? 0;
      subEl.textContent = `${cases}/20 cases · ★${stars}`;

      info.appendChild(nameEl);
      info.appendChild(subEl);
      left.appendChild(rank);
      left.appendChild(info);

      const scoreEl = document.createElement('div');
      scoreEl.className = 'lb-score';
      scoreEl.textContent = Number(row.score || 0).toLocaleString();

      li.appendChild(left);
      li.appendChild(scoreEl);
      listEl.appendChild(li);
    });
  }
}
