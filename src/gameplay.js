import {
  computeMasteryStats,
} from './abdomen_data.js';
import {
  VALID_REGIONS,
  getRegionConfig,
  getRegionOrganById,
  createRegionQuizDeck,
} from './regions_data.js';

const VALID_MODES = new Set(['explore', 'quiz', 'assembly']);
const ROUND_TIMER_SECONDS = 60;

/**
 * Safe Web Audio API sound synthesizer.
 * Gracefully degrades to a no-op in Node.js or environments without AudioContext.
 */
export function createSoundFX() {
  let muted = false;
  let ctx = null;

  function getAudioContextClass() {
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (!g) return null;
    const win = g.window || g;
    return win.AudioContext || win.webkitAudioContext || null;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = getAudioContextClass();
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      return ctx;
    } catch {
      return null;
    }
  }

  function unlock() {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  function playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.1, delay = 0 } = {}) {
    if (muted) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    try {
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), now + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore Web Audio errors when autoplay is blocked or context is unavailable.
    }
  }

  return {
    unlock,
    setMuted(bool) {
      muted = Boolean(bool);
    },
    isMuted() {
      return muted;
    },
    playSelect() {
      playTone({ freq: 540, endFreq: 680, duration: 0.09, type: 'triangle', gain: 0.08 });
    },
    playCorrect(streak = 1) {
      const clampedStreak = Math.max(1, Math.min(8, Number(streak) || 1));
      const base = 440 * Math.pow(1.059463, (clampedStreak - 1) * 1.5);
      playTone({ freq: base, duration: 0.12, type: 'sine', gain: 0.1, delay: 0 });
      playTone({ freq: base * 1.25, duration: 0.16, type: 'triangle', gain: 0.09, delay: 0.07 });
    },
    playWrong() {
      playTone({ freq: 210, endFreq: 145, duration: 0.18, type: 'sawtooth', gain: 0.07, delay: 0 });
      playTone({ freq: 165, endFreq: 115, duration: 0.2, type: 'triangle', gain: 0.07, delay: 0.06 });
    },
    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        playTone({ freq, duration: 0.22, type: 'triangle', gain: 0.1, delay: idx * 0.085 });
      });
    },
    playToggle() {
      playTone({ freq: 390, endFreq: 490, duration: 0.06, type: 'sine', gain: 0.06 });
    },
    playTick(urgent = false) {
      playTone({
        freq: urgent ? 880 : 660,
        duration: 0.045,
        type: 'sine',
        gain: 0.055,
      });
    },
  };
}

/**
 * Pure stateful game engine for AbdoTAC 3D (Explore, Quiz, Assembly / 3D Correlation).
 */
export function createGameEngine({ storage = null, region: initialRegion = 'abdomen' } = {}) {
  const discoveredSet = new Set();
  const masteredSet = new Set();

  let region = VALID_REGIONS.includes(initialRegion) ? initialRegion : 'abdomen';
  let mode = 'explore';
  let compartment = 'all';
  let maxDifficulty = 3;
  let timedMode = false;
  let timerDuration = ROUND_TIMER_SECONDS;
  let timeRemaining = 0;
  let timerExpired = false;
  let timerPaused = false;

  let score = 0;
  let bestScore = 0;
  let streak = 0;
  let bestStreak = 0;
  let attempts = 0;
  let correctAttempts = 0;

  let selectedOrganId = null;
  let deck = [];
  let deckIndex = 0;
  let targetOrganId = null;
  let correctIds = [];
  let placedIds = [];
  let skippedIds = [];

  let hintUsed = false;
  let hintsUsedCount = 0;
  let activeHintOrganId = null;
  let hintText = null;

  let roundCompleted = false;
  let lastOutcome = null;
  let lastWrongOrganId = null;

  function regionCfg() {
    return getRegionConfig(region);
  }

  function loadFromStorage() {
    if (!storage || typeof storage.getItem !== 'function') return;
    try {
      const raw = storage.getItem(regionCfg().storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.discoveredIds)) {
        parsed.discoveredIds.forEach((id) => {
          if (getRegionOrganById(region, id)) discoveredSet.add(id);
        });
      }
      if (Array.isArray(parsed.masteredIds)) {
        parsed.masteredIds.forEach((id) => {
          if (getRegionOrganById(region, id)) masteredSet.add(id);
        });
      }
      if (Number.isFinite(parsed.bestScore)) {
        bestScore = Math.max(0, parsed.bestScore);
      }
      if (Number.isFinite(parsed.bestStreak)) {
        bestStreak = Math.max(0, parsed.bestStreak);
      }
    } catch {
      // Ignore corrupt storage entries.
    }
  }

  function saveToStorage() {
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      const payload = {
        discoveredIds: Array.from(discoveredSet),
        masteredIds: Array.from(masteredSet),
        bestScore,
        bestStreak,
      };
      storage.setItem(regionCfg().storageKey, JSON.stringify(payload));
    } catch {
      // Ignore quota or restricted storage errors.
    }
  }

  function clearStorage() {
    if (!storage) return;
    const key = regionCfg().storageKey;
    try {
      if (typeof storage.removeItem === 'function') {
        storage.removeItem(key);
      } else if (typeof storage.setItem === 'function') {
        storage.setItem(
          key,
          JSON.stringify({ discoveredIds: [], masteredIds: [], bestScore: 0, bestStreak: 0 }),
        );
      }
    } catch {
      // Ignore storage errors.
    }
  }

  loadFromStorage();

  function getState() {
    const cfg = regionCfg();
    const discoveredIds = Array.from(discoveredSet);
    const masteredIds = Array.from(masteredSet);
    const accuracy = attempts > 0 ? Math.round((correctAttempts / attempts) * 100) : 0;
    const targetOrgan = targetOrganId ? getRegionOrganById(region, targetOrganId) : null;
    const selectedOrgan = selectedOrganId ? getRegionOrganById(region, selectedOrganId) : null;

    return {
      region,
      mode,
      compartment,
      maxDifficulty,
      timedMode,
      timerDuration,
      timeRemaining,
      timerExpired,
      timerPaused,
      score,
      bestScore,
      streak,
      bestStreak,
      attempts,
      correctAttempts,
      accuracy,
      selectedOrganId,
      selectedOrgan,
      targetOrganId,
      targetOrgan,
      deck: [...deck],
      deckIndex,
      totalQuestions: deck.length,
      completedCount: correctIds.length,
      correctIds: [...correctIds],
      placedIds: [...placedIds],
      skippedIds: [...skippedIds],
      skippedCount: skippedIds.length,
      discoveredIds,
      masteredIds,
      mastery: computeMasteryStats(discoveredIds, masteredIds, cfg.organs.length),
      hintUsed,
      hintsUsedCount,
      activeHintOrganId,
      hintText,
      roundCompleted,
      lastOutcome,
      lastWrongOrganId,
    };
  }

  function initChallengeRound(nextMode, { seed = null } = {}) {
    mode = nextMode;
    deck = createRegionQuizDeck({ region, compartment, maxDifficulty, seed });
    deckIndex = 0;
    targetOrganId = deck.length > 0 ? deck[0] : null;
    score = 0;
    streak = 0;
    attempts = 0;
    correctAttempts = 0;
    correctIds = [];
    placedIds = [];
    skippedIds = [];
    hintUsed = false;
    hintsUsedCount = 0;
    activeHintOrganId = null;
    hintText = null;
    roundCompleted = deck.length === 0;
    lastOutcome = null;
    lastWrongOrganId = null;
    timerPaused = false;
    timerExpired = false;
    timeRemaining = timedMode ? timerDuration : 0;
    return getState();
  }

  function startQuiz({ seed = null } = {}) {
    return initChallengeRound('quiz', { seed });
  }

  function startAssembly({ seed = null } = {}) {
    return initChallengeRound('assembly', { seed });
  }

  function setRegion(nextRegion) {
    if (!VALID_REGIONS.includes(nextRegion)) {
      throw new Error(`Invalid region "${nextRegion}". Expected one of: ${VALID_REGIONS.join(', ')}.`);
    }
    if (nextRegion === region) {
      return getState();
    }
    region = nextRegion;
    discoveredSet.clear();
    masteredSet.clear();
    bestScore = 0;
    bestStreak = 0;
    loadFromStorage();

    compartment = 'all';
    selectedOrganId = null;
    score = 0;
    streak = 0;
    attempts = 0;
    correctAttempts = 0;
    correctIds = [];
    placedIds = [];
    skippedIds = [];
    hintUsed = false;
    hintsUsedCount = 0;
    activeHintOrganId = null;
    hintText = null;
    lastWrongOrganId = null;
    lastOutcome = null;
    timerPaused = false;
    timerExpired = false;

    if (mode === 'quiz') return startQuiz();
    if (mode === 'assembly') return startAssembly();
    roundCompleted = false;
    targetOrganId = null;
    timeRemaining = timedMode ? timerDuration : 0;
    return getState();
  }

  function setMode(nextMode) {
    if (!VALID_MODES.has(nextMode)) {
      throw new Error(`Invalid mode "${nextMode}". Expected 'explore', 'quiz', or 'assembly'.`);
    }
    if (nextMode === 'explore') {
      mode = 'explore';
      targetOrganId = null;
      skippedIds = [];
      hintUsed = false;
      activeHintOrganId = null;
      hintText = null;
      roundCompleted = false;
      timerPaused = false;
      timerExpired = false;
      lastWrongOrganId = null;
      return getState();
    }
    if (nextMode === 'quiz') {
      return startQuiz();
    }
    return startAssembly();
  }

  function setCompartment(compartmentId) {
    const valid = compartmentId === 'all' || Boolean(regionCfg().compartments[compartmentId]);
    if (!valid) {
      throw new Error(`Invalid compartment "${compartmentId}".`);
    }
    compartment = compartmentId;
    if (mode === 'quiz') return startQuiz();
    if (mode === 'assembly') return startAssembly();
    return getState();
  }

  function setDifficulty(maxDiff) {
    const num = Number(maxDiff);
    const clamped = Number.isFinite(num) ? Math.max(1, Math.min(3, Math.round(num))) : 3;
    maxDifficulty = clamped;
    if (mode === 'quiz') return startQuiz();
    if (mode === 'assembly') return startAssembly();
    return getState();
  }

  function setTimedMode(enabled) {
    timedMode = Boolean(enabled);
    timerPaused = false;
    timerExpired = false;
    if (timedMode && mode !== 'explore' && roundCompleted) {
      return initChallengeRound(mode);
    }
    timeRemaining = timedMode ? timerDuration : 0;
    return getState();
  }

  function setTimerDuration(seconds, { autoEnable = false } = {}) {
    const parsed = Number(seconds);
    const clamped = Number.isFinite(parsed)
      ? Math.max(15, Math.min(600, Math.round(parsed)))
      : ROUND_TIMER_SECONDS;
    timerDuration = clamped;
    if (autoEnable) {
      timedMode = true;
    }
    timerPaused = false;
    timerExpired = false;
    if (timedMode && mode !== 'explore' && roundCompleted) {
      return initChallengeRound(mode);
    }
    timeRemaining = timedMode ? timerDuration : 0;
    return getState();
  }

  function setTimerPaused(paused) {
    if (!timedMode || mode === 'explore' || roundCompleted || timerExpired) {
      timerPaused = false;
      return getState();
    }
    timerPaused = Boolean(paused);
    return getState();
  }

  function toggleTimerPaused() {
    return setTimerPaused(!timerPaused);
  }

  function resetTimer() {
    timerPaused = false;
    timerExpired = false;
    if (timedMode && mode !== 'explore' && roundCompleted) {
      return initChallengeRound(mode);
    }
    timeRemaining = timedMode ? timerDuration : 0;
    return getState();
  }

  function handleOrganClick(organId) {
    const organ = getRegionOrganById(region, organId);

    if (mode === 'explore') {
      if (organ) {
        selectedOrganId = organ.id;
        discoveredSet.add(organ.id);
        saveToStorage();
      }
      lastOutcome = 'inspected';
      lastWrongOrganId = null;
      return {
        outcome: 'inspected',
        organ,
        targetOrgan: null,
        pointsDelta: 0,
        state: getState(),
      };
    }

    if (mode === 'assembly' && organ && placedIds.includes(organ.id)) {
      lastOutcome = 'already_placed';
      return {
        outcome: 'already_placed',
        organ,
        targetOrgan: targetOrganId ? getRegionOrganById(region, targetOrganId) : null,
        pointsDelta: 0,
        state: getState(),
      };
    }

    const currentTarget = targetOrganId ? getRegionOrganById(region, targetOrganId) : null;
    if (roundCompleted || timerExpired || !currentTarget) {
      lastOutcome = 'completed';
      return {
        outcome: 'completed',
        organ,
        targetOrgan: currentTarget,
        pointsDelta: 0,
        state: getState(),
      };
    }

    attempts += 1;

    if (organ && organ.id === currentTarget.id) {
      correctAttempts += 1;
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;

      const basePoints = mode === 'assembly' ? 120 : 100;
      const streakStep = mode === 'assembly' ? 30 : 25;
      const rawPoints = basePoints + (streak - 1) * streakStep;
      const pointsDelta = hintUsed ? Math.max(25, Math.round(rawPoints * 0.5)) : rawPoints;

      score += pointsDelta;
      if (score > bestScore) bestScore = score;

      if (!correctIds.includes(organ.id)) correctIds.push(organ.id);
      if (mode === 'assembly' && !placedIds.includes(organ.id)) placedIds.push(organ.id);

      discoveredSet.add(organ.id);
      masteredSet.add(organ.id);
      selectedOrganId = organ.id;
      lastWrongOrganId = null;

      deckIndex += 1;
      hintUsed = false;
      activeHintOrganId = null;
      hintText = null;

      if (deckIndex >= deck.length) {
        roundCompleted = true;
        targetOrganId = null;
        lastOutcome = 'completed';
        saveToStorage();
        return {
          outcome: 'completed',
          organ,
          targetOrgan: currentTarget,
          pointsDelta,
          state: getState(),
        };
      }

      targetOrganId = deck[deckIndex];
      lastOutcome = 'correct';
      saveToStorage();
      return {
        outcome: 'correct',
        organ,
        targetOrgan: currentTarget,
        pointsDelta,
        state: getState(),
      };
    }

    streak = 0;
    const prevScore = score;
    score = Math.max(0, score - 15);
    const pointsDelta = score - prevScore;
    lastWrongOrganId = organ ? organ.id : organId;
    lastOutcome = 'wrong';

    return {
      outcome: 'wrong',
      organ,
      targetOrgan: currentTarget,
      pointsDelta,
      state: getState(),
    };
  }

  function useHint() {
    if (mode === 'explore' || roundCompleted || timerExpired || !targetOrganId) {
      return { organId: null, organ: null, clue: null, state: getState() };
    }
    const targetOrgan = getRegionOrganById(region, targetOrganId);
    const comps = regionCfg().compartments;
    if (!hintUsed) {
      hintUsed = true;
      hintsUsedCount += 1;
    }
    activeHintOrganId = targetOrganId;
    hintText = targetOrgan
      ? targetOrgan.clue || `${targetOrgan.name} (${comps[targetOrgan.compartment]?.name || targetOrgan.compartment})`
      : null;

    return {
      organId: targetOrganId,
      organ: targetOrgan,
      clue: hintText,
      state: getState(),
    };
  }

  function skipTarget() {
    if (mode === 'explore' || roundCompleted || timerExpired || !targetOrganId) {
      return {
        outcome: 'ignored',
        skippedOrgan: null,
        nextOrgan: null,
        state: getState(),
      };
    }

    const skippedOrgan = getRegionOrganById(region, targetOrganId);
    skippedIds.push(targetOrganId);
    streak = 0;
    hintUsed = false;
    activeHintOrganId = null;
    hintText = null;
    lastWrongOrganId = null;
    deckIndex += 1;

    if (deckIndex >= deck.length) {
      roundCompleted = true;
      targetOrganId = null;
      lastOutcome = 'completed';
      return {
        outcome: 'completed',
        skippedOrgan,
        nextOrgan: null,
        state: getState(),
      };
    }

    targetOrganId = deck[deckIndex];
    lastOutcome = 'skipped';
    return {
      outcome: 'skipped',
      skippedOrgan,
      nextOrgan: getRegionOrganById(region, targetOrganId),
      state: getState(),
    };
  }

  function tickTimer(dt) {
    if (!timedMode || mode === 'explore' || roundCompleted || timerExpired || timerPaused) {
      return getState();
    }
    const delta = Number(dt);
    if (!Number.isFinite(delta) || delta <= 0) {
      return getState();
    }
    timeRemaining = Math.max(0, timeRemaining - delta);
    if (timeRemaining <= 0) {
      timeRemaining = 0;
      timerExpired = true;
      roundCompleted = true;
    }
    return getState();
  }

  function resetProgress() {
    discoveredSet.clear();
    masteredSet.clear();
    bestScore = 0;
    bestStreak = 0;
    score = 0;
    streak = 0;
    attempts = 0;
    correctAttempts = 0;
    selectedOrganId = null;
    correctIds = [];
    placedIds = [];
    skippedIds = [];
    hintUsed = false;
    hintsUsedCount = 0;
    activeHintOrganId = null;
    hintText = null;
    lastWrongOrganId = null;
    lastOutcome = null;
    roundCompleted = false;
    timerPaused = false;
    timerExpired = false;
    timeRemaining = timedMode ? timerDuration : 0;

    clearStorage();

    if (mode === 'quiz') return startQuiz();
    if (mode === 'assembly') return startAssembly();
    return getState();
  }

  return {
    getState,
    setRegion,
    setMode,
    setCompartment,
    setDifficulty,
    setTimedMode,
    setTimerDuration,
    setTimerPaused,
    toggleTimerPaused,
    resetTimer,
    startQuiz,
    startAssembly,
    handleOrganClick,
    useHint,
    skipTarget,
    tickTimer,
    resetProgress,
  };
}
