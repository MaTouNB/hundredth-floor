(() => {
  "use strict";

  const Content = globalThis.DeathTowerContent;
  const Rules = globalThis.DeathTowerRules;
  if (!Content || !Rules) {
    throw new Error("DeathTowerContent / DeathTowerRules missing — load content.js and rules.js first.");
  }

  const { MAX_FLOOR, FLOOR_PLAN, memories, archetypes, eventPool, normalEnemies, endings } = Content;
  const SAVE_KEY = Rules.SAVE_KEY;
  const SAVE_KEYS_LEGACY = Rules.SAVE_KEYS_LEGACY;

  let state = Rules.createBlankState();
  let pendingConfirm = null;

  const $ = (id) => document.getElementById(id);
  const ui = {
    floorValue: $("floorValue"),
    floorMax: $("floorMax"),
    floorProgress: $("floorProgress"),
    hpValue: $("hpValue"),
    hpProgress: $("hpProgress"),
    resolveValue: $("resolveValue"),
    resolveProgress: $("resolveProgress"),
    identityValue: $("identityValue"),
    identityProgress: $("identityProgress"),
    fragmentValue: $("fragmentValue"),
    echoValue: $("echoValue"),
    sceneArt: $("sceneArt"),
    floatingFloor: $("floatingFloor"),
    sceneTag: $("sceneTag"),
    sceneTitle: $("sceneTitle"),
    sceneText: $("sceneText"),
    choiceArea: $("choiceArea"),
    enemyPanel: $("enemyPanel"),
    enemyName: $("enemyName"),
    enemyHpText: $("enemyHpText"),
    enemyHpBar: $("enemyHpBar"),
    enemyTrait: $("enemyTrait"),
    enemyIntent: $("enemyIntent"),
    combatBar: $("combatBar"),
    memorySkillButtons: $("memorySkillButtons"),
    gameLog: $("gameLog"),
    archetypeLabel: $("archetypeLabel"),
    acceptAxis: $("acceptAxis"),
    attachAxis: $("attachAxis"),
    truthAxis: $("truthAxis"),
    memoryGrid: $("memoryGrid"),
    forgottenList: $("forgottenList"),
    echoDebtList: $("echoDebtList"),
    echoDebtCount: $("echoDebtCount"),
    chapterLabel: $("chapterLabel"),
    startDialog: $("startDialog"),
    resumeRow: $("resumeRow"),
    confirmDialog: $("confirmDialog"),
    confirmTitle: $("confirmTitle"),
    confirmText: $("confirmText")
  };

  function memoryOf(id) {
    return memories[id];
  }

  function getDebt(debtId) {
    return (state.echoDebts || []).find((d) => d.id === debtId) || null;
  }

  function makeDebtId() {
    return `debt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function rand(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function choose(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickEchoDebtForFloor() {
    const candidates = Rules.activeEncounterDebts(state, state.floor);
    if (!candidates.length) return null;
    const preferred = candidates.find((d) => d.intensity >= 2) || candidates[0];
    const must = preferred.intensity >= 2 || preferred.timesAvoided >= 2;
    if (must || Math.random() < 0.85) return preferred;
    preferred.timesAvoided += 1;
    preferred.earliestFloor = Math.min(MAX_FLOOR - 1, state.floor + 1);
    const mem = memoryOf(preferred.memoryId);
    addLog(`《${mem ? mem.title : preferred.memoryId}》的回声在本层擦肩而过，它会更快回来。`);
    return null;
  }

  function init() {
    if (ui.floorMax) ui.floorMax.textContent = String(MAX_FLOOR);
    renderArchetypes();
    bindEvents();
    const saved = loadSave();
    ui.resumeRow.classList.toggle(
      "hidden",
      !saved || !saved.started || ["victory", "gameover"].includes(saved.mode)
    );
    render();
  }

  function renderArchetypes() {
    const container = $("archetypeChoices");
    if (!container) return;
    container.innerHTML = "";
    Object.entries(archetypes).forEach(([id, item]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "archetype-card";
      button.innerHTML = `<span class="sigil">${item.sigil}</span><h3>${item.name}</h3><p>${item.tagline}</p><ul>${item.detail
        .map((x) => `<li>${x}</li>`)
        .join("")}</ul>`;
      button.addEventListener("click", () => startGame(id));
      container.appendChild(button);
    });
  }

  function bindEvents() {
    $("attackBtn").addEventListener("click", basicAttack);
    $("defendBtn").addEventListener("click", defend);
    $("memoryToggle").addEventListener("click", openMemories);
    $("memoryClose").addEventListener("click", () => $("memoryDialog").close());
    $("restartBtn").addEventListener("click", () =>
      askConfirm("重新开始？", "当前攀登记录会被清除。", resetGame)
    );
    $("clearLog").addEventListener("click", () => {
      state.log = [];
      renderLog();
      save();
    });
    $("resumeBtn").addEventListener("click", resumeGame);
    $("confirmCancel").addEventListener("click", () => {
      pendingConfirm = null;
      ui.confirmDialog.close();
    });
    $("confirmAccept").addEventListener("click", () => {
      const callback = pendingConfirm;
      pendingConfirm = null;
      ui.confirmDialog.close();
      if (callback) callback();
    });
  }

  function askConfirm(title, text, callback) {
    ui.confirmTitle.textContent = title;
    ui.confirmText.textContent = text;
    pendingConfirm = callback;
    ui.confirmDialog.showModal();
  }

  function startGame(archetypeId) {
    const archetype = archetypes[archetypeId];
    state = Rules.createBlankState();
    state.started = true;
    state.archetype = archetypeId;
    state.maxHp = archetype.hp;
    state.hp = archetype.hp;
    state.identity = archetype.identity;
    state.axes = { ...archetype.axes };
    state.memoryIds = [...archetype.starter];
    state.mode = "transition";
    ui.startDialog.close();
    addLog(`你以「${archetype.name}」的解释醒来。塔没有确认这是否属实。`);
    nextFloor();
  }

  function resumeGame() {
    const saved = loadSave();
    if (!saved) return;
    state = saved;
    ui.startDialog.close();
    addLog("你从一次中断的攀登中醒来。");
    rehydrateScene();
  }

  function rehydrateScene() {
    const plan = Rules.resolveResumeAction(state);
    switch (plan.action) {
      case "echo_approach": {
        const debt = getDebt(plan.debtId);
        if (debt && !debt.resolved) {
          beginEchoApproach(debt);
          return;
        }
        // fall through to transition if debt gone
        showContinueTransition(
          state.sceneTag || "继续",
          state.sceneTitle || "楼梯重新出现",
          state.sceneText || "回声已经散去。你可以继续向上。"
        );
        return;
      }
      case "combat": {
        const enemy = state.enemy;
        const isEcho = !!enemy.echoMemoryId;
        setScene(
          "combat",
          isEcho ? "回声追索" : enemy.tag || "战斗",
          isEcho
            ? `你遗忘过：${memoryOf(enemy.echoMemoryId).title}`
            : enemy.boss
              ? "完整人格正在等你"
              : enemy.midboss
                ? "半塔守门人"
                : "楼梯被某段过去封锁",
          isEcho
            ? `被你舍弃的记忆以「${enemy.name}」的形态回来了。`
            : enemy.boss
              ? "它不是过去的你，也不是假的你。它只是把你不愿携带的部分全部保留了下来。"
              : `「${enemy.name}」仍挡在楼梯上。`
        );
        render();
        return;
      }
      case "ritual":
        beginForgetRitual();
        return;
      case "event": {
        const event = eventPool.find((e) => e.id === plan.eventId);
        if (event) {
          setScene("event", "记忆场景", event.title, event.text);
          event.choices.forEach((choice) =>
            addChoice(choice.label, choice.sub, () => resolveEventChoice(choice))
          );
          render();
          return;
        }
        break;
      }
      case "reward":
        showCombatReward(plan.picks && plan.picks.length ? plan.picks : null);
        return;
      case "transition":
        showContinueTransition(
          state.sceneTag || "楼层已确认",
          state.sceneTitle || "继续向上",
          state.sceneText || "塔记录了你愿意承担的版本。楼梯重新出现。"
        );
        return;
      case "victory":
        finishGame();
        return;
      case "gameover":
        // rebuild from stored death cause via checkDeath
        if (!checkDeathAndStop()) {
          state.mode = "gameover";
          setScene(
            "gameover",
            state.sceneTag || "攀登结束",
            state.sceneTitle || "本次攀登结束",
            state.sceneText || "你可以重新开始。",
            { visual: "combat" }
          );
          addChoice("重新开始", "选择新的死亡残响。", () => {
            clearSaves();
            state = Rules.createBlankState();
            ui.startDialog.showModal();
            render();
          });
          render();
        }
        return;
      default:
        break;
    }
    render();
  }

  function showContinueTransition(tag, title, text) {
    setScene("transition", tag, title, text, { visual: "transition" });
    addChoice("继续向上", "进入下一层。", nextFloor);
    save();
    render();
  }

  function clearSaves() {
    try {
      localStorage.removeItem(SAVE_KEY);
      SAVE_KEYS_LEGACY.forEach((k) => localStorage.removeItem(k));
    } catch (_) {
      /* no-op */
    }
  }

  function resetGame() {
    clearSaves();
    state = Rules.createBlankState();
    ui.startDialog.showModal();
    ui.resumeRow.classList.add("hidden");
    render();
  }

  function nextFloor() {
    if (state.floor >= MAX_FLOOR) return finishGame();
    state.floor += 1;
    state.floorCleared = false;
    state.guard = 0;
    state.enemy = null;
    state.turn = 0;
    state.activeDebtId = null;

    const entry = Rules.getFloorPlanEntry(state.floor, Content);
    state.chapter = entry.chapter || "";

    if (entry.type === "forget") {
      beginForgetRitual();
    } else if (entry.type === "boss") {
      beginBoss(false);
    } else if (entry.type === "midboss") {
      beginBoss(true);
    } else if (entry.type === "combat") {
      beginCombat();
    } else {
      const due = pickEchoDebtForFloor();
      if (due) beginEchoApproach(due);
      else beginEvent();
    }
    save();
    render();
  }

  function setScene(mode, tag, title, text, options = {}) {
    state.mode = mode;
    state.sceneTag = tag;
    state.sceneTitle = title;
    state.sceneText = text;
    const visual = options.visual || mode;
    state.sceneVisual = visual;
    ui.sceneArt.className = `scene-art ${visual}`;
    ui.sceneTag.textContent = tag;
    ui.sceneTitle.textContent = title;
    ui.sceneText.textContent = text;
    ui.choiceArea.innerHTML = "";
    ui.enemyIntent.textContent = "";
  }

  function beginEvent() {
    let available = eventPool.filter((event) => !state.visitedEvents.includes(event.id));
    if (!available.length) available = eventPool;
    const event = choose(available);
    state.currentEventId = event.id;
    state.visitedEvents.push(event.id);
    setScene("event", state.chapter ? `记忆场景 · ${state.chapter}` : "记忆场景", event.title, event.text);
    event.choices.forEach((choice) =>
      addChoice(choice.label, choice.sub, () => resolveEventChoice(choice))
    );
    addLog(`第 ${state.floor} 层展开为：${event.title}。`);
  }

  function resolveEventChoice(choice) {
    applyEffect(choice.effect);
    addLog(`你选择「${choice.label}」。`);
    if (checkDeathAndStop()) return;
    showContinueTransition(
      "楼层已确认",
      "这段记忆暂时接受了你的解释",
      "塔没有判断你是否诚实，只记录了你愿意承担的版本。"
    );
  }

  function applyEffect(effect) {
    if (!effect) return;
    if (effect.hp) state.hp = Rules.clamp(state.hp + effect.hp, 1, state.maxHp);
    if (effect.identity) state.identity = Rules.clamp(state.identity + effect.identity, 0, 100);
    if (effect.fragments) state.fragments += effect.fragments;
    if (effect.resolve !== undefined) {
      const add = effect.resolve;
      state.resolve = Rules.clamp(state.resolve + add, 0, state.maxResolve);
    }
    if (effect.axes) {
      Object.entries(effect.axes).forEach(([key, value]) => {
        state.axes[key] = Rules.clamp(state.axes[key] + value, -50, 50);
      });
    }
    if (effect.memory) gainMemory(effect.memory, false);
  }

  function gainMemory(memoryId, announce = true) {
    if (!memories[memoryId] || state.memoryIds.includes(memoryId) || state.forgottenIds.includes(memoryId)) {
      state.fragments += 1;
      if (announce) addLog("重复的记忆碎裂成 1 枚记忆碎片。");
      return;
    }
    state.memoryIds.push(memoryId);
    if (announce) addLog(`获得记忆《${memoryOf(memoryId).title}》。`);
  }

  function beginCombat(forcedEnemy = null) {
    state.activeDebtId = null;
    if (forcedEnemy) {
      startCombatEncounter(forcedEnemy);
      return;
    }
    const debt = pickEchoDebtForFloor();
    if (debt) {
      beginEchoApproach(debt);
      return;
    }
    const base = choose(normalEnemies);
    startCombatEncounter(Rules.scaleNormalEnemy(base, state.floor));
  }

  function startCombatEncounter(enemy) {
    state.enemy = enemy;
    state.turn = 1;
    state.guard = 0;
    if (state.scarGuardCharges > 0) {
      state.guard = Math.max(state.guard, 0.35);
      state.scarGuardCharges -= 1;
      addLog("旧日伤痕在战前凝成一层薄护盾。");
    }
    const isEcho = !!enemy.echoMemoryId;
    setScene(
      "combat",
      isEcho ? "回声追索" : enemy.tag,
      isEcho
        ? `你遗忘过：${memoryOf(enemy.echoMemoryId).title}`
        : enemy.boss
          ? "完整人格正在等你"
          : enemy.midboss
            ? "半塔的拼贴者"
            : "楼梯被某段过去封锁",
      isEcho
        ? `被你舍弃的记忆以「${enemy.name}」的形态回来了。它拥有你不再承认的那部分人生。`
        : enemy.boss
          ? "它不是过去的你，也不是假的你。它只是把你不愿携带的部分全部保留了下来。"
          : enemy.midboss
            ? "塔的中段用半成品的你挡住去路。击败它，才能继续向上。"
            : `「${enemy.name}」从墙面剥落。只有让它失去解释你的能力，楼梯才会继续出现。`
    );
    addLog(`遭遇 ${enemy.name}。`);
    save();
    render();
  }

  function beginEchoApproach(debt) {
    const memory = memoryOf(debt.memoryId);
    state.activeDebtId = debt.id;
    state.enemy = null;
    setScene(
      "echo_approach",
      `第 ${state.floor} 层 · 回声逼近`,
      memory.echo,
      `你曾遗忘《${memory.title}》。${memory.echoTrait} 强度 ${Rules.intensityMarks(debt.intensity)}。你可以战斗清算，也可以用另一种代价打发它——否认只会让它更重。`,
      { visual: "ritual" }
    );
    addLog(`回声逼近：${memory.echo}（源自《${memory.title}》）。`);

    addChoice(
      "战斗击败",
      "进入战斗。击败后债务结清，但不恢复这段记忆。",
      () => startCombatEncounter(Rules.createEchoEnemy(debt, memory, state.floor)),
      { className: "echo-fight" }
    );

    const acceptCost = Rules.identityCostForMemory(memory);
    addChoice(
      "承认伤害",
      `不战斗。身份 -${acceptCost}，偏向接受；债务结清，并可能留下战前伤痕护盾。`,
      () => applyAccept(debt.id),
      { className: "echo-accept" }
    );

    addChoice(
      "再次否认",
      `碎片 +${debt.intensity + 1}，身份 -4，偏向否认与虚构。债务加强并推迟，不会消失。`,
      () => applyDeny(debt.id),
      { className: "echo-deny" }
    );

    const speak = Rules.canSpeakName(state, debt, memories);
    addChoice(
      "说出名字",
      speak.ok
        ? "消耗 2 碎片。债务结清，并把这段记忆重新收进构筑。"
        : `不可用：${speak.reason}`,
      () => applySpeakName(debt.id),
      { className: "echo-name", disabled: !speak.ok }
    );

    save();
    render();
  }

  function applyAccept(debtId) {
    const debt = getDebt(debtId);
    if (!debt) return;
    const memory = memoryOf(debt.memoryId);
    const result = Rules.resolveEchoByAccept(state, debtId, memory, state.floor);
    if (!result.ok) return;
    state = result.state;
    if (result.state.scarGuardCharges > (debt.intensity >= 2 ? 0 : 0)) {
      /* scar already applied in rules */
    }
    if ((result.state.scarGuardCharges || 0) > 0 && result.method === "accept") {
      addLog(
        result.state.scarGuardCharges
          ? `你承认了这段伤害。身份 -${result.identityCost}。伤痕可能护佑下次战斗。`
          : `你承认了这段伤害。身份 -${result.identityCost}。`
      );
    } else {
      addLog(`你承认了这段伤害。身份 -${result.identityCost}。`);
    }
    afterEchoNonCombat(
      "你没有把回声打死",
      `你叫出了《${memory.title}》造成的裂痕。${memory.echo} 安静下来。身份 -${result.identityCost}。`
    );
  }

  function applyDeny(debtId) {
    const result = Rules.resolveEchoByDeny(state, debtId, MAX_FLOOR, state.floor);
    if (!result.ok) return;
    state = result.state;
    const memory = memoryOf(result.debt.memoryId);
    if (result.debt.foldsIntoBoss) {
      addLog(`你再次否认《${memory.title}》。它将并入最终守门人。碎片 +${result.fragmentsGained}。`);
    } else {
      addLog(
        `你再次否认《${memory.title}》。强度 ${result.debt.intensity}，最早第 ${result.debt.earliestFloor} 层。碎片 +${result.fragmentsGained}。`
      );
    }
    afterEchoNonCombat(
      "否认只是推迟重量",
      result.debt.foldsIntoBoss
        ? "它沉入塔顶，等待完整人格把它吞下。"
        : `它退入阴影，最早第 ${result.debt.earliestFloor} 层回来。`
    );
  }

  function applySpeakName(debtId) {
    const result = Rules.resolveEchoByName(state, debtId, memories, state.floor);
    if (!result.ok) return;
    state = result.state;
    const memory = memoryOf(getDebt(debtId)?.memoryId || result.debt.memoryId);
    if (result.restored) {
      addLog(`说出名字：取回记忆《${memory.title}》。`);
    } else {
      addLog("说出名字：记忆本就在构筑中，获得补偿碎片。");
    }
    afterEchoNonCombat(
      "名字把回声钉回人形",
      result.restored
        ? `你重新记住了《${memory.title}》。技能回到构筑，身份 +5。`
        : "名字已被你持有。塔退还部分碎片作为证词，身份 +5。"
    );
  }

  function afterEchoNonCombat(title, text) {
    if (checkDeathAndStop()) return;
    showContinueTransition("回声已处理", title, text);
  }

  function beginBoss(isMid) {
    state.activeDebtId = null;
    const enemy = Rules.createBossEnemy(state, MAX_FLOOR, isMid);
    state.enemy = enemy;
    state.turn = 1;
    state.guard = 0;
    if (state.scarGuardCharges > 0) {
      state.guard = Math.max(state.guard, 0.35);
      state.scarGuardCharges -= 1;
      addLog("旧日伤痕在关键战前凝成一层薄护盾。");
    }
    if (isMid) {
      setScene(
        "combat",
        "第十层 · 半塔",
        "拼贴者挡住去路",
        "它用你尚未解决的回声碎片拼出一张半成品的脸。击败它才能继续向上。"
      );
      addLog("半塔守门人出现。");
    } else {
      setScene(
        "combat",
        "第二十层 · 出生室前",
        "完整人格正在等你",
        "它不是过去的你，也不是假的你。它只是把你不愿携带的部分全部保留了下来。"
      );
      addLog(`最终守门人出现。未解决回声 ${Rules.unresolvedDebts(state).length} 段并入其形体。`);
    }
    save();
    render();
  }

  function basicAttack() {
    if (state.mode !== "combat" || !state.enemy) return;
    const { damage, attackBuffCharges, resolveGain } = Rules.basicAttackDamage(
      Math.random,
      state.attackBuffCharges
    );
    state.attackBuffCharges = attackBuffCharges;
    state.resolve = Rules.clamp(state.resolve + resolveGain, 0, state.maxResolve);
    dealDamage(damage, "你用仍被承认的自我发起攻击");
  }

  function defend() {
    if (state.mode !== "combat" || !state.enemy) return;
    state.guard = 0.6;
    state.resolve = Rules.clamp(state.resolve + 2, 0, state.maxResolve);
    addLog("你稳住自我，准备承受下一次攻击。");
    enemyTurn();
  }

  function useMemory(memoryId) {
    if (state.mode !== "combat" || !state.enemy) return;
    const memory = memoryOf(memoryId);
    const cost = Math.max(0, memory.cost - state.nextMemoryDiscount);
    if (state.resolve < cost) return;
    state.resolve -= cost;
    state.nextMemoryDiscount = 0;

    switch (memoryId) {
      case "father_bicycle":
        state.guard = Math.max(state.guard, 0.4);
        dealDamage(8, `《${memory.title}》让你在失去支撑后继续前进`);
        break;
      case "sister_umbrella": {
        const bonus = state.hp < state.maxHp / 2 ? 5 : 0;
        state.hp = Rules.clamp(state.hp + 7, 0, state.maxHp);
        if (bonus) dealDamage(bonus, "你回头看见雨中的红伞");
        else {
          addLog("红伞遮住了部分伤口。恢复 7 生命。");
          enemyTurn();
        }
        break;
      }
      case "convenience_light":
        state.hp = Rules.clamp(state.hp + 4, 0, state.maxHp);
        state.identity = Rules.clamp(state.identity + 4, 0, 100);
        addLog("一分钟普通生活让你恢复 4 生命与 4 身份完整度。");
        enemyTurn();
        break;
      case "graduation_applause":
        state.identity = Rules.clamp(state.identity - 3, 0, 100);
        dealDamage(14, "礼堂的掌声压过了敌人的声音");
        break;
      case "hospital_door":
        state.enemy.weakened = Math.max(state.enemy.weakened || 0, 5);
        dealDamage(6, "你终于推开那扇门");
        break;
      case "rain_promise":
        state.hp = Rules.clamp(state.hp + 4, 0, state.maxHp);
        dealDamage(9, "你沿着承诺返回");
        break;
      case "medal_box":
        state.attackBuffCharges = 2;
        dealDamage(5, "你把旧胜利暂时佩戴在胸前");
        break;
      case "nonexistent_sister":
        state.identity = Rules.clamp(state.identity - 8, 0, 100);
        dealDamage(20, "你删除了一个事实，也删除了自己的一部分");
        break;
      case "mother_sheets":
        state.hp = Rules.clamp(state.hp + 3, 0, state.maxHp);
        state.enemy.weakened = 0;
        addLog("熟悉的气味让你恢复 3 生命，并驱散混乱。");
        enemyTurn();
        break;
      case "rescue_rope": {
        const bonus = state.enemy.hp / state.enemy.maxHp < 0.4 ? 5 : 0;
        dealDamage(11 + bonus, "你再一次抓紧救援绳");
        break;
      }
      case "recorder_voice":
        state.resolve = Rules.clamp(state.resolve + 3, 0, state.maxResolve);
        state.nextMemoryDiscount = 1;
        addLog("录音重复播放。获得 3 意志，下一次记忆技能消耗 -1。");
        enemyTurn();
        break;
      case "first_paycheck":
        state.hp = Rules.clamp(state.hp + 5, 0, state.maxHp);
        state.fragments += 1;
        addLog("工资单证明你曾活过。恢复 5 生命，碎片 +1。");
        enemyTurn();
        break;
      case "burned_letter": {
        const bonus = state.guard > 0 ? 4 : 0;
        dealDamage(7 + bonus, "未寄出的歉意烧穿了敌人的叙述");
        break;
      }
      case "rooftop_wind":
        state.guard = Math.max(state.guard, 0.6);
        state.resolve = Rules.clamp(state.resolve + 2, 0, state.maxResolve);
        addLog("你抓住栏杆。获得护盾与 2 意志。");
        enemyTurn();
        break;
      case "forged_smile":
        state.identity = Rules.clamp(state.identity - 5, 0, 100);
        dealDamage(12, "完美表情盖过了一切质疑");
        break;
      case "library_key":
        state.hp = Rules.clamp(state.hp + 6, 0, state.maxHp);
        state.guard = Math.max(state.guard, 0.3);
        addLog("闭馆时刻：恢复 6 生命，下一次承伤减轻。");
        enemyTurn();
        break;
      case "broken_watch":
        state.enemy.weakened = Math.max(state.enemy.weakened || 0, 4);
        dealDamage(5, "时间停在三点");
        break;
      case "stage_light":
        state.identity = Rules.clamp(state.identity - 2, 0, 100);
        state.resolve = Rules.clamp(state.resolve + 3, 0, state.maxResolve);
        dealDamage(10, "无声谢幕");
        break;
      case "neighbor_soup":
        state.hp = Rules.clamp(state.hp + 8, 0, state.maxHp);
        addLog("一碗汤的温度。恢复 8 生命。");
        enemyTurn();
        break;
      case "deleted_chat":
        state.identity = Rules.clamp(state.identity - 6, 0, 100);
        state.fragments += 1;
        dealDamage(15, "你删掉了整段对话");
        break;
      case "childhood_map":
        state.guard = 0.3;
        state.identity = Rules.clamp(state.identity + 3, 0, 100);
        dealDamage(6, "你重新标点回家的路");
        break;
      case "glass_shard":
        state.hp = Rules.clamp(state.hp - 4, 0, state.maxHp);
        if (checkDeathAndStop()) return;
        dealDamage(16, "以伤换伤");
        break;
      default:
        dealDamage(6, `《${memory.title}》被唤起`);
    }
  }

  function dealDamage(amount, source) {
    if (!state.enemy) return;
    const result = Rules.applyPlayerDamageToEnemy(state.enemy, amount);
    state.enemy = result.enemy;
    addLog(`${source}，造成 ${result.damage} 伤害。`);
    if (result.defeated) {
      winCombat();
      return;
    }
    if (state.enemy.boss && !state.enemy.phase2 && state.enemy.hp <= state.enemy.maxHp / 2) {
      state.enemy.phase2 = true;
      state.enemy.min += 2;
      state.enemy.max += 3;
      state.identity = Rules.clamp(state.identity - 4, 0, 100);
      addLog("守门人撕下你的脸。身份完整度 -4，它的攻击变得更强。");
    }
    enemyTurn();
  }

  function enemyTurn() {
    if (!state.enemy || state.mode !== "combat") return;
    if (checkDeathAndStop()) return;
    let raw = rand(state.enemy.min, state.enemy.max);
    if (state.enemy.weakened) {
      raw = Math.max(0, raw - state.enemy.weakened);
      state.enemy.weakened = 0;
    }
    if (state.enemy.name === "解释兽：因为我太弱" && state.enemy.hp <= state.enemy.maxHp / 2) {
      raw += 2;
    }
    const hit = Rules.applyEnemyDamageToPlayer(state, raw);
    state.hp = hit.hp;
    state.guard = hit.guard;
    addLog(`${state.enemy.name} 造成 ${hit.damage} 伤害。`);

    if (state.enemy.name === "空白人" && state.turn % 3 === 0) {
      state.identity = Rules.clamp(state.identity - 2, 0, 100);
      addLog("空白人窃取了 2 点身份完整度。");
    }
    if (state.enemy.echoMemoryId && state.turn % 3 === 0) {
      state.identity = Rules.clamp(state.identity - 1, 0, 100);
      addLog("回声提醒你：遗忘并不等于消失。身份完整度 -1。");
    }
    if (state.enemy.name === "已读不回之影") {
      state.identity = Rules.clamp(state.identity - 1, 0, 100);
    }
    state.turn += 1;
    if (checkDeathAndStop()) return;
    save();
    render();
  }

  function winCombat() {
    const defeated = state.enemy;
    // resolveCombatVictory checks death BEFORE echo identity +3 / fragment rewards
    const outcome = Rules.resolveCombatVictory(state, defeated, state.floor);
    state = outcome.state;

    if (outcome.kind === "gameover") {
      addLog(`你击败了 ${defeated.name}，但已无法维持自我。`);
      checkDeathAndStop();
      return;
    }

    if (outcome.appliedRewards && defeated.echoMemoryId) {
      addLog("回声债务已通过战斗结清。记忆不会自动回来。");
    }
    addLog(
      `你击败了 ${defeated.name}${
        outcome.rewardFragments ? `，获得 ${outcome.rewardFragments} 枚碎片` : ""
      }。`
    );

    if (outcome.kind === "victory") {
      finishGame();
      return;
    }
    showCombatReward();
  }

  function showCombatReward(forcedPicks) {
    const available = Object.keys(memories).filter(
      (id) => !state.memoryIds.includes(id) && !state.forgottenIds.includes(id)
    );
    const picks =
      forcedPicks && forcedPicks.length
        ? forcedPicks.filter((id) => available.includes(id) || memories[id])
        : shuffle(available).slice(0, 2);
    state.rewardPicks = picks;
    setScene(
      "reward",
      "战斗余波",
      "从碎片中保留一段记忆",
      "你可以将一段碎片解释成自己的过去；也可以拒绝它们，保持目前的人格结构。",
      { visual: "event" }
    );
    const grid = document.createElement("div");
    grid.className = "reward-grid";
    picks.forEach((id) => {
      const m = memoryOf(id);
      if (!m) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "reward-card";
      button.innerHTML = `<strong>${m.title}</strong><small>${m.type} · ${m.skillText}</small>`;
      button.addEventListener("click", () => {
        gainMemory(id);
        state.rewardPicks = [];
        showContinueTransition(
          "记忆已收纳",
          `《${m.title}》成为你的一部分`,
          "它究竟属于你，还是只是塔提供的合适解释，目前并不重要。"
        );
      });
      grid.appendChild(button);
    });
    const reject = document.createElement("button");
    reject.type = "button";
    reject.className = "reward-card";
    reject.innerHTML = `<strong>拒绝所有碎片</strong><small>身份完整度 +3，不增加新记忆。</small>`;
    reject.addEventListener("click", () => {
      state.identity = Rules.clamp(state.identity + 3, 0, 100);
      state.rewardPicks = [];
      addLog("你拒绝让新的叙述进入自己。身份完整度 +3。");
      if (checkDeathAndStop()) return;
      showContinueTransition(
        "拒绝构筑",
        "你保持了现有版本",
        "塔安静地收走了那些可能属于你的过去。"
      );
    });
    grid.appendChild(reject);
    ui.choiceArea.appendChild(grid);
    save();
    render();
  }

  function beginForgetRitual() {
    setScene(
      "ritual",
      `第 ${state.floor} 层 · 遗忘仪式`,
      "减轻灵魂的重量",
      "升降井拒绝承载完整的你。选择一段记忆永久舍弃：你会获得碎片，而它会成为可追踪的回声债务——在更高层以怪物形态追索你，或并入最终守门人。"
    );
    if (state.memoryIds.length <= 1) {
      addChoice("用身份代替记忆", "失去 12 身份完整度，获得 3 碎片。不产生回声。", () => {
        state.identity = Rules.clamp(state.identity - 12, 0, 100);
        state.fragments += 3;
        afterForget("你没有更多记忆可交出，于是塔取走了一部分名字。");
      });
      return;
    }
    state.memoryIds.forEach((id) => {
      const memory = memoryOf(id);
      const preview = Rules.createEchoDebt(id, state.floor, MAX_FLOOR, "preview");
      const sub = preview.foldsIntoBoss
        ? `${memory.type} · 获得 ${memory.cost + 1} 碎片；生成「${memory.echo}」，并直接并入最终守门人。`
        : `${memory.type} · 获得 ${memory.cost + 1} 碎片；生成「${memory.echo}」，最早第 ${preview.earliestFloor} 层可能回来。`;
      addChoice(`遗忘《${memory.title}》`, sub, () => forgetMemory(id));
    });
  }

  function forgetMemory(memoryId) {
    const result = Rules.applyForget(state, memoryId, memories, MAX_FLOOR, makeDebtId());
    if (!result.ok) return;
    state = result.state;
    const memory = result.memory;
    const debt = result.debt;
    if (debt.foldsIntoBoss) {
      addLog(`你遗忘了《${memory.title}》。${memory.echo} 将并入最终守门人。`);
      afterForget(
        `这段记忆离开技能栏，并沉入塔顶。守门人会多长出一张属于「${memory.echo}」的脸。你获得 ${result.fragmentsGained} 枚碎片。`
      );
    } else {
      addLog(
        `你遗忘了《${memory.title}》。${memory.echo} 已登记为回声债务，最早第 ${debt.earliestFloor} 层。`
      );
      afterForget(
        `这段记忆从技能栏消失，但债务已被记录：最早第 ${debt.earliestFloor} 层，你可能再次遇见「${memory.echo}」。你获得 ${result.fragmentsGained} 枚碎片。`
      );
    }
  }

  function afterForget(text) {
    if (checkDeathAndStop()) return;
    showContinueTransition("仪式完成", "升降井重新开始运转", text);
  }

  function finishGame() {
    // Cannot claim victory while dead (e.g. identity 0 after finishing blow)
    if (Rules.checkDeath(state).dead) {
      checkDeathAndStop();
      return;
    }
    state.enemy = null;
    const selected = Rules.selectEnding(state, endings);
    setScene(
      "victory",
      selected.tag || selected.endingId,
      selected.title,
      selected.text,
      { visual: "victory" }
    );
    addChoice("查看本轮人格档案", "打开记忆构筑面板。", openMemories);
    addChoice("重新攀登", "用另一种死亡解释开始。", () => {
      clearSaves();
      state = Rules.createBlankState();
      ui.startDialog.showModal();
      render();
    });
    addLog(`抵达终点：${selected.tag || selected.endingId}。`);
    save();
    render();
  }

  function checkDeathAndStop() {
    const d = Rules.checkDeath(state);
    if (!d.dead) return false;
    state.enemy = null;
    state.rewardPicks = [];
    const tag = d.cause === "hp" ? "灵魂崩解" : "身份归零";
    const title = d.cause === "hp" ? "你无法继续维持形体" : "你忘记了是谁在攀登";
    const text =
      d.cause === "hp"
        ? "死亡之后仍然存在第二次失败。塔把你留下的一句话刻进下一轮攀登。"
        : "身体仍站在楼梯上，但已经没有任何记忆愿意称它为「我」。";
    setScene("gameover", tag, title, text, { visual: "combat" });
    addChoice("重新开始", "选择新的死亡残响。", () => {
      clearSaves();
      state = Rules.createBlankState();
      ui.startDialog.showModal();
      render();
    });
    addLog("本次攀登结束。");
    save();
    render();
    return true;
  }

  function addChoice(label, sub, handler, options = {}) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `choice-btn${options.className ? ` ${options.className}` : ""}`;
    button.disabled = !!options.disabled;
    button.innerHTML = `<strong>${label}</strong><small>${sub}</small>`;
    if (!options.disabled) button.addEventListener("click", handler, { once: true });
    ui.choiceArea.appendChild(button);
  }

  function addLog(message) {
    const prefix = state.floor ? `F${String(state.floor).padStart(2, "0")}` : "--";
    state.log.unshift({ prefix, message });
    state.log = state.log.slice(0, 50);
    renderLog();
  }

  function render() {
    ui.floorValue.textContent = state.floor;
    if (ui.floorMax) ui.floorMax.textContent = String(MAX_FLOOR);
    ui.floatingFloor.textContent = String(state.floor).padStart(2, "0");
    ui.floorProgress.style.width = `${(state.floor / MAX_FLOOR) * 100}%`;
    ui.hpValue.textContent = state.started ? `${state.hp} / ${state.maxHp}` : "--";
    ui.hpProgress.style.width = state.maxHp ? `${(state.hp / state.maxHp) * 100}%` : "0%";
    ui.resolveValue.textContent = state.started ? `${state.resolve} / ${state.maxResolve}` : "--";
    ui.resolveProgress.style.width = `${(state.resolve / state.maxResolve) * 100}%`;
    ui.identityValue.textContent = state.started ? `${state.identity} / 100` : "--";
    ui.identityProgress.style.width = `${state.identity}%`;
    ui.fragmentValue.textContent = state.fragments;
    const openCount = Rules.unresolvedDebts(state).length;
    ui.echoValue.textContent = openCount;
    ui.archetypeLabel.textContent = state.archetype ? archetypes[state.archetype].name : "未定义";
    if (ui.chapterLabel) {
      ui.chapterLabel.textContent = state.chapter || (state.started ? "攀登中" : "未开始");
    }
    ui.acceptAxis.style.left = `${state.axes.accept + 50}%`;
    ui.attachAxis.style.left = `${state.axes.attach + 50}%`;
    ui.truthAxis.style.left = `${state.axes.truth + 50}%`;

    const inCombat = state.mode === "combat" && !!state.enemy;
    ui.enemyPanel.classList.toggle("hidden", !inCombat);
    ui.combatBar.classList.toggle("hidden", !inCombat);
    if (inCombat) {
      ui.enemyName.textContent = state.enemy.name;
      ui.enemyHpText.textContent = `${state.enemy.hp} / ${state.enemy.maxHp}`;
      ui.enemyHpBar.style.width = `${(state.enemy.hp / state.enemy.maxHp) * 100}%`;
      ui.enemyTrait.textContent = state.enemy.trait;
      ui.enemyIntent.textContent = `意图：造成 ${Math.max(0, state.enemy.min - (state.enemy.weakened || 0))}–${Math.max(
        0,
        state.enemy.max - (state.enemy.weakened || 0)
      )} 伤害`;
    }
    renderMemorySkills();
    renderEchoDebts();
    renderLog();
    renderMemoryDialog();
  }

  function renderEchoDebts() {
    if (!ui.echoDebtList) return;
    const debts = [...(state.echoDebts || [])].sort(
      (a, b) => Number(a.resolved) - Number(b.resolved) || a.createdAtFloor - b.createdAtFloor
    );
    const openCount = Rules.unresolvedDebts(state).length;
    if (ui.echoDebtCount) ui.echoDebtCount.textContent = `${openCount} 未解决`;
    if (!debts.length) {
      ui.echoDebtList.innerHTML = `<p class="empty-state">尚无被追索的过去</p>`;
      return;
    }
    ui.echoDebtList.innerHTML = debts
      .map((debt) => {
        const memory = memoryOf(debt.memoryId);
        if (!memory) return "";
        const when = debt.resolved
          ? `已了结 · ${debt.resolveMethod || "—"}`
          : debt.foldsIntoBoss
            ? "并入最终 Boss"
            : `最早 F${String(debt.earliestFloor).padStart(2, "0")}`;
        return `<article class="echo-debt-item${debt.resolved ? " resolved" : ""}">
        <div class="echo-debt-title">《${memory.title}》 → ${memory.echo}</div>
        <div class="echo-debt-meta">
          <span class="intensity" title="强度">${Rules.intensityMarks(debt.intensity)}</span>
          <span>${when}</span>
          ${debt.foldsIntoBoss && !debt.resolved ? `<span class="boss-tag">Boss</span>` : ""}
        </div>
      </article>`;
      })
      .join("");
  }

  function renderMemorySkills() {
    ui.memorySkillButtons.innerHTML = "";
    state.memoryIds.forEach((id) => {
      const memory = memoryOf(id);
      if (!memory) return;
      const cost = Math.max(0, memory.cost - state.nextMemoryDiscount);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "action-btn memory-skill";
      button.disabled = state.resolve < cost;
      button.innerHTML = `<span>${memory.skill}<em class="cost">${cost} 意志</em></span><small>${memory.skillText}</small>`;
      button.addEventListener("click", () => useMemory(id));
      ui.memorySkillButtons.appendChild(button);
    });
  }

  function renderMemoryDialog() {
    ui.memoryGrid.innerHTML = "";
    if (!state.memoryIds.length) {
      ui.memoryGrid.innerHTML = `<p class="empty-state">目前没有仍被你承认的记忆。</p>`;
    }
    state.memoryIds.forEach((id) => {
      const memory = memoryOf(id);
      if (!memory) return;
      const article = document.createElement("article");
      article.className = "memory-card";
      article.dataset.type = memory.type;
      article.innerHTML = `<header><div><h3>${memory.title}</h3><span class="type">${memory.type}记忆</span></div><strong>${memory.cost} 意志</strong></header><p>${memory.description}</p><p class="skill-line"><strong>${memory.skill}：</strong>${memory.skillText}</p><div class="memory-footer"><span>遗忘后生成</span><span>${memory.echo}</span></div>`;
      ui.memoryGrid.appendChild(article);
    });
    ui.forgottenList.innerHTML = "";
    if (!state.forgottenIds.length) {
      ui.forgottenList.innerHTML = `<span class="empty-state">你尚未主动舍弃任何过去。</span>`;
    }
    state.forgottenIds.forEach((id) => {
      const memory = memoryOf(id);
      if (!memory) return;
      const related = (state.echoDebts || []).filter((d) => d.memoryId === id);
      const open = related.find((d) => !d.resolved);
      const chip = document.createElement("span");
      chip.className = `forgotten-chip${open ? "" : related.length ? " resolved" : ""}`;
      const detail = open
        ? open.foldsIntoBoss
          ? `回声未结 · 并入 Boss · ${Rules.intensityMarks(open.intensity)}`
          : `回声未结 · F${String(open.earliestFloor).padStart(2, "0")} · ${Rules.intensityMarks(open.intensity)}`
        : related.length
          ? "债务已了结"
          : "已遗忘";
      chip.innerHTML = `<span>${memory.title}</span><small>${detail}</small>`;
      ui.forgottenList.appendChild(chip);
    });
  }

  function openMemories() {
    renderMemoryDialog();
    $("memoryDialog").showModal();
  }

  function renderLog() {
    ui.gameLog.innerHTML = state.log
      .map((entry) => `<li><time>${entry.prefix}</time>${entry.message}</li>`)
      .join("");
  }

  function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function save() {
    if (!state.started) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (_) {
      /* no-op */
    }
  }

  function loadSave() {
    try {
      let raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        for (const k of SAVE_KEYS_LEGACY) {
          raw = localStorage.getItem(k);
          if (raw) break;
        }
      }
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const migrated = Rules.migrateSave(parsed, MAX_FLOOR);
      if (!migrated || !migrated.started) return null;
      return migrated;
    } catch (_) {
      return null;
    }
  }

  init();
})();
