// ─────────────────────────────────────────────────────────────────────────────
// Per-game leaderboard rules. Each game has its own, separate boards.
// Scores are bounded per game/board; extra display fields ("meta") are
// whitelisted and validated so nothing free-text reaches the board except
// the player name (which goes through the shared safety filter).
// ─────────────────────────────────────────────────────────────────────────────

const int = (lo, hi) => (v) => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const oneOf = (...vals) => (v) => (vals.includes(v) ? v : undefined);
const pattern = (re) => (v) => (typeof v === 'string' && re.test(v) ? v : undefined);

/** Accept today's (UTC) date, or yesterday/tomorrow for players in other time zones. */
function dailyBoardOk(board) {
  const m = board.match(/^DAILY-(\d{4}-\d{2}-\d{2})$/);
  if (!m) return false;
  const d = Date.parse(`${m[1]}T00:00:00Z`);
  return Number.isFinite(d) && Math.abs(Date.now() - d) < 2 * 86_400_000;
}

export const GAMES = {
  // Orbital Blitz: Quantum Architect (/econfigs) — boards per mode, daily board per date, class codes
  econfigs: {
    boards: (b) => b === 'BLITZ' || b === 'GAUNTLET' || dailyBoardOk(b),
    maxScore: (b) => (b === 'BLITZ' ? 250_000 : 50_000),
    tag: pattern(/^[A-Z0-9]{2,8}$/),
    meta: { accuracy: int(0, 100), max_combo: int(0, 999) },
  },
  // Qualitative Analysis Detective (/QAD)
  qad: {
    boards: (b) => b === 'main',
    maxScore: () => 6_000,
    meta: {
      spec: pattern(/^(WJEC|AQA|OCR|EDEXCEL) (GCSE|A-Level)$/),
    },
  },
  // Science Saviour (/science-saviour)
  'science-saviour': {
    boards: (b) => b === 'main',
    maxScore: () => 2_000_000,
    meta: { stage: int(1, 50), badge: oneOf('🎸', '🇧🇷', '🇯🇲', '⚡') },
  },
  // Titration Rush (/titration-rush, Godot) — solo & co-op shifts per level, plus career total
  'titration-rush': {
    boards: (b) => ['SOLO-GCSE', 'SOLO-KS3', 'COOP-GCSE', 'COOP-KS3', 'CAREER'].includes(b),
    maxScore: (b) => (b === 'CAREER' ? 60_000 : 25_000),
    meta: { concordant: int(0, 999), stars: int(0, 3) },
  },
  // Bondlatro: The Octet Engine (/bondlatro, Godot) — total run yield in kJ/mol.
  // Scores post only for completed runs; ENDLESS = an endless run (past Ante 8) that has ended.
  bondlatro: {
    boards: (b) => b === 'main',
    maxScore: () => 1_000_000_000_000,
    meta: { ante: int(1, 99), mode: oneOf('STANDARD', 'CHALLENGE', 'ENDLESS') },
  },
  // Subatomic Sorter (/subatomic-sorter, Godot)
  'subatomic-sorter': {
    boards: (b) => b === 'main',
    maxScore: () => 10_000_000,
    meta: {
      nuclides: int(0, 100_000),
      mode: pattern(/^[A-Z][A-Z0-9 -]{0,15}$/),
      difficulty: pattern(/^[A-Z][A-Z0-9 -]{0,15}$/),
    },
  },
  // Redox Rogue (/redox-rogue)
  'redox-rogue': {
    boards: (b) => b === 'main',
    maxScore: () => 50_000,
    tag: pattern(/^[A-Z0-9]{2,8}$/),
    meta: {
      victory: int(0, 1),
      turns: int(1, 99),
      peak_emf_mv: int(0, 9999),
      hp_left: int(0, 100),
    },
  },
  // Covalent Cascade (/covalent-cascade) — Solo Lab marathon score
  'covalent-cascade': {
    boards: (b) => b === 'main',
    maxScore: () => 50_000_000,
    meta: { molecules: int(0, 100_000), chain: int(1, 99) },
  },
  // Chromato-Dash (/chromato-dash) — career cumulative score across 20 cases
  'chromato-dash': {
    boards: (b) => b === 'main',
    maxScore: () => 80_000,
    meta: { cases: int(0, 20), stars: int(0, 60) },
  },
  // Mitosis Mania: Cell Cycle Dash (/mitosis-mania, Godot)
  'mitosis-mania': {
    boards: (b) => b === 'ENDLESS' || b === 'CAMPAIGN' || b === 'main',
    maxScore: (b) => (b === 'CAMPAIGN' ? 250_000 : 10_000_000),
    tag: pattern(/^[A-Z0-9]{2,8}$/),
    meta: {
      generation: int(1, 999),
      level: int(1, 5),
      grade: oneOf('S', 'A', 'B', 'C'),
      stability: int(0, 100),
    },
  },
  // Bond Ninja: Enthalpy Blade (/bond-ninja, Godot) — total bond enthalpy cleaved in kJ/mol
  'bond-ninja': {
    boards: (b) => b === 'ARCADE' || b === 'BLITZ' || b === 'SELECTIVE' || b === 'main',
    maxScore: (b) => (b === 'BLITZ' ? 500_000 : b === 'SELECTIVE' ? 250_000 : 5_000_000),
    tag: pattern(/^[A-Z0-9]{2,8}$/),
    meta: {
      bonds: int(0, 50_000),
      max_bond: int(0, 1200),
      combo: int(0, 999),
      grade: oneOf('S', 'A', 'B', 'C'),
    },
  },
};

/** Returns cleaned meta (only whitelisted, valid fields) or null if a supplied field is invalid. */
export function cleanMeta(game, raw) {
  const spec = GAMES[game].meta;
  const out = {};
  if (raw == null) return out;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  for (const [k, v] of Object.entries(raw)) {
    if (!(k in spec)) continue; // ignore unknown fields
    const ok = spec[k](v);
    if (ok === undefined) return null;
    out[k] = ok;
  }
  return out;
}
