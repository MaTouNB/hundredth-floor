/**
 * 《死后第一百层》— pure run rules (no DOM). Browser + Node.
 * Depends on DeathTowerContent when selecting endings text; tests may pass content in.
 */
(function (root) {
  "use strict";

  const STATE_VERSION = 3;
  const SAVE_KEY = "death-tower-game-v3";
  const SAVE_KEYS_LEGACY = ["death-tower-prototype-v2", "death-tower-prototype-v1"];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createBlankState() {
    return {
      version: STATE_VERSION,
      started: false,
      archetype: null,
      floor: 0,
      hp: 0,
      maxHp: 0,
      resolve: 0,
      maxResolve: 6,
      identity: 0,
      fragments: 0,
      axes: { accept: 0, attach: 0, truth: 0 },
      memoryIds: [],
      forgottenIds: [],
      echoDebts: [],
      activeDebtId: null,
      scarGuardCharges: 0,
      enemy: null,
      mode: "start",
      currentEventId: null,
      guard: 0,
      attackBuffCharges: 0,
      nextMemoryDiscount: 0,
      turn: 0,
      log: [],
      visitedEvents: [],
      floorCleared: false,
      chapter: "",
      sceneTag: "",
      sceneTitle: "",
      sceneText: "",
      sceneVisual: "",
      rewardPicks: []
    };
  }

  /**
   * Pure resume planner: given a saved state.mode, what UI rebuild is required?
   * Used by game rehydrateScene and tests — prevents soft-lock after transition/reward.
   */
  function resolveResumeAction(state) {
    if (!state || !state.started) return { action: "none" };
    const mode = state.mode;
    if (mode === "echo_approach" && state.activeDebtId) {
      const debt = (state.echoDebts || []).find((d) => d.id === state.activeDebtId && !d.resolved);
      if (debt) return { action: "echo_approach", debtId: debt.id };
      return { action: "transition" };
    }
    if (mode === "combat" && state.enemy) return { action: "combat" };
    if (mode === "ritual") return { action: "ritual" };
    if (mode === "event" && state.currentEventId) return { action: "event", eventId: state.currentEventId };
    if (mode === "reward") return { action: "reward", picks: state.rewardPicks || [] };
    if (mode === "transition") return { action: "transition" };
    if (mode === "victory") return { action: "victory" };
    if (mode === "gameover") return { action: "gameover" };
    return { action: "render_only" };
  }

  /**
   * After an enemy is killed, decide outcome from *current* state.
   * Dead player cannot victory/reward. Call BEFORE applying kill rewards.
   */
  function outcomeAfterEnemyDefeated(state, enemy) {
    const death = checkDeath(state);
    if (death.dead) {
      return { kind: "gameover", cause: death.cause };
    }
    if (enemy && enemy.boss) {
      return { kind: "victory" };
    }
    return { kind: "reward" };
  }

  /**
   * Full combat-victory resolution (shipped path used by game.js winCombat).
   * Death is evaluated on pre-reward state so identity-drain skills that
   * zero identity then kill an echo cannot be revived by the +3 echo bonus.
   */
  function resolveCombatVictory(state, defeated, floor) {
    const preDeath = checkDeath(state);
    if (preDeath.dead) {
      return {
        kind: "gameover",
        cause: preDeath.cause,
        appliedRewards: false,
        rewardFragments: 0,
        state: {
          ...state,
          enemy: null,
          activeDebtId: null,
          rewardPicks: []
        }
      };
    }

    let next = {
      ...state,
      axes: { ...(state.axes || { accept: 0, attach: 0, truth: 0 }) },
      echoDebts: (state.echoDebts || []).map((d) => ({ ...d }))
    };
    const rewardFragments = defeated.boss
      ? 0
      : defeated.echoMemoryId
        ? 3
        : defeated.midboss
          ? 3
          : 2;
    next.fragments = (next.fragments || 0) + rewardFragments;

    if (defeated.echoMemoryId && defeated.debtId) {
      const r = resolveDebtOnState(next, defeated.debtId, "combat", floor);
      if (r.ok) next = { ...r.state, axes: { ...r.state.axes } };
      // Kill bonuses only apply when the player survived the killing blow
      next.identity = clamp((next.identity || 0) + 3, 0, 100);
      next.axes.accept = clamp(next.axes.accept - 6, -50, 50);
    }
    if (defeated.boss) {
      unresolvedDebts(next).forEach((d) => {
        const r = resolveDebtOnState(next, d.id, "boss_absorbed", floor);
        if (r.ok) next = r.state;
      });
    }
    next.enemy = null;
    next.activeDebtId = null;

    if (defeated.boss) {
      return {
        kind: "victory",
        cause: null,
        appliedRewards: true,
        rewardFragments,
        state: next
      };
    }
    return {
      kind: "reward",
      cause: null,
      appliedRewards: true,
      rewardFragments,
      state: next
    };
  }

  function intensityMarks(n) {
    const v = clamp(n, 1, 3);
    return "●".repeat(v) + "○".repeat(3 - v);
  }

  function identityCostForMemory(memory) {
    if (!memory) return 8;
    if (memory.type === "日常") return 10;
    if (memory.type === "虚假") return 6;
    if (memory.type === "创伤") return 9;
    return 8;
  }

  function createEchoDebt(memoryId, floor, maxFloor, id) {
    const foldsIntoBoss = floor >= maxFloor - 3;
    return {
      id: id || `debt_${floor}_${memoryId}`,
      memoryId,
      createdAtFloor: floor,
      earliestFloor: foldsIntoBoss ? maxFloor : Math.min(maxFloor - 1, floor + 1),
      intensity: 1,
      timesAvoided: 0,
      resolved: false,
      foldsIntoBoss,
      resolveMethod: null,
      resolvedAtFloor: null
    };
  }

  function unresolvedDebts(state) {
    return (state.echoDebts || []).filter((d) => !d.resolved);
  }

  function activeEncounterDebts(state, floor) {
    return unresolvedDebts(state)
      .filter((d) => !d.foldsIntoBoss && floor >= d.earliestFloor)
      .sort((a, b) => a.earliestFloor - b.earliestFloor || b.intensity - a.intensity);
  }

  /**
   * Pure forget: remove memory, create debt, grant fragments, adjust axes/identity.
   * Returns a new shallow-copied state patch fields (mutates a clone).
   */
  function applyForget(state, memoryId, memories, maxFloor, debtId) {
    const memory = memories[memoryId];
    if (!memory) {
      return { ok: false, reason: "unknown_memory", state };
    }
    if (!state.memoryIds.includes(memoryId)) {
      return { ok: false, reason: "not_owned", state };
    }
    const next = {
      ...state,
      memoryIds: state.memoryIds.filter((id) => id !== memoryId),
      forgottenIds: state.forgottenIds.includes(memoryId)
        ? [...state.forgottenIds]
        : [...state.forgottenIds, memoryId],
      echoDebts: [...(state.echoDebts || [])],
      axes: { ...state.axes }
    };
    const debt = createEchoDebt(memoryId, state.floor, maxFloor, debtId);
    next.echoDebts.push(debt);
    next.fragments = (state.fragments || 0) + memory.cost + 1;
    next.identity = clamp(state.identity - (memory.type === "日常" ? 7 : 4), 0, 100);
    next.axes.attach = clamp(next.axes.attach + 10, -50, 50);
    if (memory.type === "虚假") {
      next.axes.truth = clamp(next.axes.truth - 8, -50, 50);
    }
    return { ok: true, state: next, debt, memory, fragmentsGained: memory.cost + 1 };
  }

  function resolveDebtOnState(state, debtId, method, floor) {
    const debts = (state.echoDebts || []).map((d) => ({ ...d }));
    const debt = debts.find((d) => d.id === debtId);
    if (!debt || debt.resolved) return { ok: false, state, debt: null };
    debt.resolved = true;
    debt.resolveMethod = method;
    debt.resolvedAtFloor = floor;
    return { ok: true, state: { ...state, echoDebts: debts }, debt };
  }

  /** Combat victory vs echo: mark debt resolved, no memory return */
  function resolveEchoByCombat(state, debtId, floor) {
    return resolveDebtOnState(state, debtId, "combat", floor);
  }

  /** Accept harm: identity cost, axes toward accept, optional scar, debt resolved */
  function resolveEchoByAccept(state, debtId, memory, floor, rng) {
    const base = resolveDebtOnState(state, debtId, "accept", floor);
    if (!base.ok) return base;
    const cost = identityCostForMemory(memory);
    const axes = { ...base.state.axes };
    axes.accept = clamp(axes.accept - 12, -50, 50);
    axes.attach = clamp(axes.attach - 4, -50, 50);
    let scarGuardCharges = base.state.scarGuardCharges || 0;
    const roll = typeof rng === "function" ? rng() : Math.random();
    const debt = base.debt;
    if (roll < 0.55 || (debt && debt.intensity >= 2)) {
      scarGuardCharges += 1;
    }
    return {
      ok: true,
      method: "accept",
      identityCost: cost,
      state: {
        ...base.state,
        identity: clamp(base.state.identity - cost, 0, 100),
        axes,
        scarGuardCharges,
        activeDebtId: null
      },
      debt: base.debt
    };
  }

  /** Deny again: fragments, strengthen debt, delay or fold into boss */
  function resolveEchoByDeny(state, debtId, maxFloor, floor) {
    const debts = (state.echoDebts || []).map((d) => ({ ...d }));
    const debt = debts.find((d) => d.id === debtId);
    if (!debt || debt.resolved) return { ok: false, state, debt: null };
    const gain = debt.intensity + 1;
    debt.intensity += 1;
    debt.timesAvoided += 1;
    debt.earliestFloor = Math.min(maxFloor - 1, floor + 1);
    if (debt.intensity >= 3 || floor >= maxFloor - 4) {
      debt.foldsIntoBoss = true;
      debt.earliestFloor = maxFloor;
    }
    const axes = { ...state.axes };
    axes.accept = clamp(axes.accept + 10, -50, 50);
    axes.truth = clamp(axes.truth + 12, -50, 50);
    return {
      ok: true,
      method: "deny",
      fragmentsGained: gain,
      state: {
        ...state,
        echoDebts: debts,
        fragments: (state.fragments || 0) + gain,
        identity: clamp(state.identity - 4, 0, 100),
        axes,
        activeDebtId: null
      },
      debt
    };
  }

  function canSpeakName(state, debt, memories) {
    const memory = memories[debt.memoryId];
    if (!memory) return { ok: false, reason: "记忆数据缺失" };
    if ((state.fragments || 0) < 2) return { ok: false, reason: "需要 2 枚记忆碎片" };
    const hasDaily = (state.memoryIds || []).some((id) => memories[id] && memories[id].type === "日常");
    if (state.identity >= 55 || hasDaily) return { ok: true, reason: "" };
    return { ok: false, reason: "需要身份 ≥55，或仍持有日常记忆" };
  }

  /** Speak name: spend fragments, resolve debt, restore memory if possible */
  function resolveEchoByName(state, debtId, memories, floor) {
    const debt = (state.echoDebts || []).find((d) => d.id === debtId);
    if (!debt || debt.resolved) return { ok: false, reason: "no_debt", state };
    const gate = canSpeakName(state, debt, memories);
    if (!gate.ok) return { ok: false, reason: gate.reason, state };
    const base = resolveDebtOnState(state, debtId, "speak_name", floor);
    let memoryIds = [...base.state.memoryIds];
    let forgottenIds = [...base.state.forgottenIds];
    let fragments = base.state.fragments - 2;
    let restored = false;
    if (!memoryIds.includes(debt.memoryId)) {
      memoryIds.push(debt.memoryId);
      forgottenIds = forgottenIds.filter((id) => id !== debt.memoryId);
      restored = true;
    } else {
      fragments += 1;
    }
    const axes = { ...base.state.axes };
    axes.truth = clamp(axes.truth - 10, -50, 50);
    axes.accept = clamp(axes.accept - 6, -50, 50);
    return {
      ok: true,
      method: "speak_name",
      restored,
      state: {
        ...base.state,
        memoryIds,
        forgottenIds,
        fragments,
        identity: clamp(base.state.identity + 5, 0, 100),
        axes,
        activeDebtId: null
      },
      debt: base.debt
    };
  }

  function applyPlayerDamageToEnemy(enemy, amount) {
    if (!enemy) return { enemy: null, defeated: false, damage: 0 };
    const damage = Math.max(0, amount);
    const hp = Math.max(0, enemy.hp - damage);
    return {
      enemy: { ...enemy, hp },
      defeated: hp <= 0,
      damage
    };
  }

  function applyEnemyDamageToPlayer(state, rawDamage) {
    let damage = Math.max(0, rawDamage);
    let guard = state.guard || 0;
    if (guard > 0) {
      if (guard < 1) damage = Math.ceil(damage * (1 - guard));
      else damage = Math.max(0, damage - Math.round(guard * 10));
      guard = 0;
    }
    const hp = Math.max(0, (state.hp || 0) - damage);
    return { hp, damage, guard };
  }

  function clampHp(hp, maxHp) {
    return clamp(hp, 0, maxHp);
  }

  function checkDeath(state) {
    if (state.hp <= 0) return { dead: true, cause: "hp", mode: "gameover" };
    if (state.identity <= 0) return { dead: true, cause: "identity", mode: "gameover" };
    return { dead: false, cause: null, mode: state.mode };
  }

  /**
   * Select victory ending from representative state.
   * Priority: accept → forget → fiction → tower (default).
   */
  function selectEnding(state, endingsCatalog) {
    const forgotten = (state.forgottenIds || []).length;
    const identity = state.identity || 0;
    const axes = state.axes || { accept: 0, attach: 0, truth: 0 };
    let key = "tower";
    if (identity >= 62 && axes.accept <= 5) key = "accept";
    else if (identity < 35 || forgotten >= 4) key = "forget";
    else if (axes.truth > 24) key = "fiction";
    else key = "tower";

    const catalog = endingsCatalog || (root.DeathTowerContent && root.DeathTowerContent.endings) || {};
    const entry = catalog[key] || {
      id: key,
      tag: key,
      title: key,
      text: ""
    };
    return { key, endingId: entry.id || key, ...entry };
  }

  function scaleNormalEnemy(base, floor) {
    const scale = Math.floor(floor * 1.5);
    return {
      ...base,
      hp: base.hp + scale,
      maxHp: base.hp + scale,
      min: base.min + Math.floor(floor / 5),
      max: base.max + Math.floor(floor / 4),
      echoMemoryId: null,
      debtId: null,
      boss: false,
      midboss: false,
      weakened: 0
    };
  }

  function createEchoEnemy(debt, memory, floor) {
    const boost = Math.max(0, (debt.intensity || 1) - 1);
    const hp = 25 + floor * 2 + boost * 8;
    return {
      name: memory.echo,
      hp,
      maxHp: hp,
      min: 6 + Math.floor(floor / 5) + boost,
      max: 9 + Math.floor(floor / 4) + boost,
      trait: boost > 0 ? `${memory.echoTrait} 它比上次更完整。` : memory.echoTrait,
      tag: "回声怪物",
      echoMemoryId: debt.memoryId,
      debtId: debt.id,
      intensity: debt.intensity,
      boss: false,
      midboss: false,
      weakened: 0
    };
  }

  function createBossEnemy(state, maxFloor, isMid) {
    const open = unresolvedDebts(state);
    const intensitySum = open.reduce((s, d) => s + d.intensity, 0);
    const forgotten = (state.forgottenIds || []).length;
    if (isMid) {
      const hp = 40 + forgotten * 6 + intensitySum * 4;
      return {
        name: "半塔的拼贴者",
        hp,
        maxHp: hp,
        min: 7,
        max: 11,
        trait: open.length
          ? `它借走了 ${open.length} 段未解决回声的轮廓，却拼不出完整的脸。`
          : "中层守卫。它还没有足够的遗忘来成为你。",
        tag: "第十层守门人",
        echoMemoryId: null,
        debtId: null,
        boss: false,
        midboss: true,
        weakened: 0,
        phase2: false
      };
    }
    const hp = 55 + forgotten * 8 + intensitySum * 6;
    return {
      name: "由被遗忘之物组成的你",
      hp,
      maxHp: hp,
      min: 8 + Math.min(3, Math.floor(intensitySum / 2)),
      max: 13 + Math.min(4, intensitySum),
      trait: open.length
        ? `未解决回声 ${open.length} 段（强度合计 ${intensitySum}）。它们被拼进同一张脸。`
        : "它没有被遗忘的素材，只能使用你的恐惧塑形。",
      tag: "第二十层 · 完整人格",
      echoMemoryId: null,
      debtId: null,
      boss: true,
      midboss: false,
      weakened: 0,
      phase2: false
    };
  }

  function getFloorPlanEntry(floor, content) {
    const plan = (content && content.FLOOR_PLAN) || [];
    return plan.find((f) => f.floor === floor) || { floor, type: "event", chapter: "" };
  }

  function basicAttackDamage(rng, attackBuffCharges) {
    const roll = typeof rng === "function" ? rng : Math.random;
    const base = 5 + Math.floor(roll() * 5); // 5-9
    let damage = base;
    let charges = attackBuffCharges || 0;
    if (charges > 0) {
      damage += 3;
      charges -= 1;
    }
    return { damage, attackBuffCharges: charges, resolveGain: 1 };
  }

  function migrateSave(parsed, maxFloor) {
    if (!parsed || typeof parsed !== "object") return null;
    const mf = maxFloor || 20;
    if (parsed.version === STATE_VERSION && Array.isArray(parsed.echoDebts)) {
      return {
        ...createBlankState(),
        ...parsed,
        version: STATE_VERSION,
        echoDebts: parsed.echoDebts,
        activeDebtId: parsed.activeDebtId || null,
        scarGuardCharges: parsed.scarGuardCharges || 0
      };
    }
    if (parsed.version === 2 && Array.isArray(parsed.echoDebts)) {
      return {
        ...createBlankState(),
        ...parsed,
        version: STATE_VERSION,
        maxResolve: parsed.maxResolve || 6
      };
    }
    if (parsed.version === 1 || Array.isArray(parsed.echoQueue)) {
      const floor = parsed.floor || 1;
      const echoDebts = (parsed.echoQueue || []).map((memoryId, i) => {
        const debt = createEchoDebt(memoryId, Math.max(1, floor - 2), mf, `migrated_${i}_${memoryId}`);
        debt.earliestFloor = Math.min(mf - 1, floor);
        debt.foldsIntoBoss = false;
        return debt;
      });
      const next = {
        ...createBlankState(),
        ...parsed,
        version: STATE_VERSION,
        echoDebts,
        activeDebtId: null,
        scarGuardCharges: 0
      };
      delete next.echoQueue;
      return next;
    }
    if (Array.isArray(parsed.echoDebts)) {
      return { ...createBlankState(), ...parsed, version: STATE_VERSION };
    }
    return null;
  }

  const Rules = {
    STATE_VERSION,
    SAVE_KEY,
    SAVE_KEYS_LEGACY,
    clamp,
    createBlankState,
    resolveResumeAction,
    outcomeAfterEnemyDefeated,
    resolveCombatVictory,
    intensityMarks,
    identityCostForMemory,
    createEchoDebt,
    unresolvedDebts,
    activeEncounterDebts,
    applyForget,
    resolveDebtOnState,
    resolveEchoByCombat,
    resolveEchoByAccept,
    resolveEchoByDeny,
    resolveEchoByName,
    canSpeakName,
    applyPlayerDamageToEnemy,
    applyEnemyDamageToPlayer,
    clampHp,
    checkDeath,
    selectEnding,
    scaleNormalEnemy,
    createEchoEnemy,
    createBossEnemy,
    getFloorPlanEntry,
    basicAttackDamage,
    migrateSave
  };

  root.DeathTowerRules = Rules;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = Rules;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
