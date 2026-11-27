/**
 * Tests invoke shipped prototype/rules.js + content.js — no re-implemented oracles.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const root = path.join(__dirname, "..", "prototype");
const Content = require(path.join(root, "content.js"));
const Rules = require(path.join(root, "rules.js"));

describe("DeathTowerRules — forget → echo debt", () => {
  it("applyForget removes memory, grants fragments, creates unresolved debt", () => {
    let state = Rules.createBlankState();
    state.floor = 4;
    state.identity = 70;
    state.fragments = 0;
    state.memoryIds = ["rescue_rope", "sister_umbrella", "convenience_light"];
    state.axes = { accept: 0, attach: 0, truth: 0 };

    const result = Rules.applyForget(
      state,
      "sister_umbrella",
      Content.memories,
      Content.MAX_FLOOR,
      "debt_test_1"
    );

    assert.equal(result.ok, true);
    assert.ok(!result.state.memoryIds.includes("sister_umbrella"));
    assert.ok(result.state.forgottenIds.includes("sister_umbrella"));
    assert.equal(result.state.echoDebts.length, 1);
    const debt = result.state.echoDebts[0];
    assert.equal(debt.memoryId, "sister_umbrella");
    assert.equal(debt.resolved, false);
    assert.equal(debt.createdAtFloor, 4);
    assert.ok(debt.earliestFloor >= 5);
    assert.equal(result.fragmentsGained, Content.memories.sister_umbrella.cost + 1);
    assert.equal(result.state.fragments, result.fragmentsGained);
    assert.ok(result.state.identity < 70);
  });

  it("applyForget fails when memory not owned", () => {
    const state = Rules.createBlankState();
    state.memoryIds = ["rescue_rope"];
    const result = Rules.applyForget(state, "sister_umbrella", Content.memories, Content.MAX_FLOOR);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "not_owned");
  });
});

describe("DeathTowerRules — echo resolve methods differ", () => {
  function stateWithDebt() {
    let state = Rules.createBlankState();
    state.floor = 5;
    state.identity = 70;
    state.fragments = 5;
    state.memoryIds = ["convenience_light", "rescue_rope"];
    state.forgottenIds = ["sister_umbrella"];
    state.axes = { accept: 0, attach: 0, truth: 0 };
    state.scarGuardCharges = 0;
    state.echoDebts = [
      Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "d1")
    ];
    return state;
  }

  it("combat resolves debt without restoring memory", () => {
    const state = stateWithDebt();
    const r = Rules.resolveEchoByCombat(state, "d1", 5);
    assert.equal(r.ok, true);
    assert.equal(r.debt.resolved, true);
    assert.equal(r.debt.resolveMethod, "combat");
    assert.ok(!r.state.memoryIds.includes("sister_umbrella"));
    assert.ok(r.state.forgottenIds.includes("sister_umbrella"));
  });

  it("accept costs identity and marks accept method", () => {
    const state = stateWithDebt();
    const mem = Content.memories.sister_umbrella;
    const before = state.identity;
    const r = Rules.resolveEchoByAccept(state, "d1", mem, 5, () => 0.9);
    assert.equal(r.ok, true);
    assert.equal(r.method, "accept");
    assert.equal(r.debt.resolveMethod, "accept");
    assert.ok(r.state.identity < before);
    assert.equal(r.identityCost, Rules.identityCostForMemory(mem));
    assert.ok(r.state.axes.accept < 0);
  });

  it("deny does not resolve debt and increases intensity", () => {
    const state = stateWithDebt();
    const beforeIntensity = state.echoDebts[0].intensity;
    const r = Rules.resolveEchoByDeny(state, "d1", Content.MAX_FLOOR, 5);
    assert.equal(r.ok, true);
    assert.equal(r.method, "deny");
    assert.equal(r.debt.resolved, false);
    assert.ok(r.debt.intensity > beforeIntensity);
    assert.ok(r.fragmentsGained >= 2);
    assert.ok(r.state.fragments > state.fragments);
  });

  it("speak_name restores memory when gated and spends fragments", () => {
    const state = stateWithDebt();
    state.identity = 60;
    state.fragments = 3;
    const beforeFrag = state.fragments;
    const r = Rules.resolveEchoByName(state, "d1", Content.memories, 5);
    assert.equal(r.ok, true);
    assert.equal(r.method, "speak_name");
    assert.equal(r.restored, true);
    assert.ok(r.state.memoryIds.includes("sister_umbrella"));
    assert.ok(!r.state.forgottenIds.includes("sister_umbrella"));
    assert.ok(r.state.fragments < beforeFrag);
    assert.equal(r.debt.resolveMethod, "speak_name");
  });

  it("speak_name blocked without identity/daily/fragments", () => {
    const state = stateWithDebt();
    state.identity = 40;
    state.memoryIds = ["rescue_rope"]; // no daily
    state.fragments = 0;
    const r = Rules.resolveEchoByName(state, "d1", Content.memories, 5);
    assert.equal(r.ok, false);
  });
});

describe("DeathTowerRules — combat HP clamp and death", () => {
  it("applyPlayerDamageToEnemy clamps hp and reports defeat", () => {
    const enemy = { hp: 10, maxHp: 10 };
    const r = Rules.applyPlayerDamageToEnemy(enemy, 15);
    assert.equal(r.enemy.hp, 0);
    assert.equal(r.defeated, true);
    assert.equal(r.damage, 15);
  });

  it("applyEnemyDamageToPlayer respects fractional guard", () => {
    const state = { hp: 40, guard: 0.5 };
    const r = Rules.applyEnemyDamageToPlayer(state, 10);
    assert.equal(r.damage, 5);
    assert.equal(r.hp, 35);
    assert.equal(r.guard, 0);
  });

  it("clampHp never exceeds max or goes below 0", () => {
    assert.equal(Rules.clampHp(100, 40), 40);
    assert.equal(Rules.clampHp(-3, 40), 0);
  });

  it("checkDeath on hp and identity", () => {
    assert.equal(Rules.checkDeath({ hp: 0, identity: 50 }).dead, true);
    assert.equal(Rules.checkDeath({ hp: 0, identity: 50 }).cause, "hp");
    assert.equal(Rules.checkDeath({ hp: 10, identity: 0 }).cause, "identity");
    assert.equal(Rules.checkDeath({ hp: 10, identity: 10 }).dead, false);
  });
});

describe("DeathTowerRules — multi-ending selection", () => {
  it("selects accept ending for high identity and accept axis", () => {
    const s = Rules.createBlankState();
    s.identity = 70;
    s.axes = { accept: -10, attach: 0, truth: 0 };
    s.forgottenIds = [];
    const e = Rules.selectEnding(s, Content.endings);
    assert.equal(e.endingId, "accept");
    assert.ok(e.title.includes("完整者"));
  });

  it("selects forget ending for low identity or many forgotten", () => {
    const s = Rules.createBlankState();
    s.identity = 30;
    s.axes = { accept: 0, attach: 0, truth: 0 };
    s.forgottenIds = ["a", "b"];
    const e = Rules.selectEnding(s, Content.endings);
    assert.equal(e.endingId, "forget");
  });

  it("selects fiction ending for high truth (fiction) axis", () => {
    const s = Rules.createBlankState();
    s.identity = 50;
    s.axes = { accept: 10, attach: 0, truth: 30 };
    s.forgottenIds = [];
    const e = Rules.selectEnding(s, Content.endings);
    assert.equal(e.endingId, "fiction");
  });

  it("selects tower ending as default path", () => {
    const s = Rules.createBlankState();
    s.identity = 50;
    s.axes = { accept: 10, attach: 0, truth: 0 };
    s.forgottenIds = ["x"];
    const e = Rules.selectEnding(s, Content.endings);
    assert.equal(e.endingId, "tower");
  });

  it("catalog exposes at least 3 victory endings", () => {
    const ids = Object.keys(Content.endings);
    assert.ok(ids.length >= 3);
    assert.ok(ids.includes("accept"));
    assert.ok(ids.includes("forget"));
    assert.ok(ids.includes("fiction"));
  });
});

describe("DeathTowerContent — complete-run minima", () => {
  it("meets content depth bars", () => {
    assert.ok(Object.keys(Content.memories).length >= 20);
    assert.ok(Content.eventPool.length >= 12);
    assert.ok(Content.normalEnemies.length >= 8);
    assert.ok(Content.MAX_FLOOR >= 20);
    assert.equal(Content.FLOOR_PLAN.length, Content.MAX_FLOOR);
  });
});

describe("DeathTowerRules — resume / soft-lock prevention", () => {
  it("maps transition mode to transition resume action (not empty render-only)", () => {
    const s = Rules.createBlankState();
    s.started = true;
    s.mode = "transition";
    s.sceneTitle = "继续向上";
    const plan = Rules.resolveResumeAction(s);
    assert.equal(plan.action, "transition");
  });

  it("maps reward mode to reward with stored picks", () => {
    const s = Rules.createBlankState();
    s.started = true;
    s.mode = "reward";
    s.rewardPicks = ["medal_box", "library_key"];
    const plan = Rules.resolveResumeAction(s);
    assert.equal(plan.action, "reward");
    assert.deepEqual(plan.picks, ["medal_box", "library_key"]);
  });

  it("maps echo_approach mode with active debt (not ritual)", () => {
    const s = Rules.createBlankState();
    s.started = true;
    s.mode = "echo_approach";
    s.activeDebtId = "d1";
    s.echoDebts = [Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "d1")];
    const plan = Rules.resolveResumeAction(s);
    assert.equal(plan.action, "echo_approach");
    assert.equal(plan.debtId, "d1");
  });

  it("does not treat echo_approach as ritual", () => {
    const s = Rules.createBlankState();
    s.started = true;
    s.mode = "echo_approach";
    s.activeDebtId = "d1";
    s.echoDebts = [Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "d1")];
    assert.notEqual(Rules.resolveResumeAction(s).action, "ritual");
  });

  it("maps event and combat distinctly", () => {
    const ev = Rules.createBlankState();
    ev.started = true;
    ev.mode = "event";
    ev.currentEventId = "father_event";
    assert.equal(Rules.resolveResumeAction(ev).action, "event");

    const c = Rules.createBlankState();
    c.started = true;
    c.mode = "combat";
    c.enemy = { name: "x", hp: 1 };
    assert.equal(Rules.resolveResumeAction(c).action, "combat");
  });
});

describe("DeathTowerRules — no victory while dead", () => {
  it("outcomeAfterEnemyDefeated is gameover when identity is 0 after kill", () => {
    const s = Rules.createBlankState();
    s.hp = 20;
    s.identity = 0;
    const out = Rules.outcomeAfterEnemyDefeated(s, { boss: false, name: "x" });
    assert.equal(out.kind, "gameover");
    assert.equal(out.cause, "identity");
  });

  it("outcomeAfterEnemyDefeated is gameover when hp is 0", () => {
    const s = Rules.createBlankState();
    s.hp = 0;
    s.identity = 50;
    const out = Rules.outcomeAfterEnemyDefeated(s, { boss: true });
    assert.equal(out.kind, "gameover");
    assert.equal(out.cause, "hp");
  });

  it("boss kill with living player yields victory", () => {
    const s = Rules.createBlankState();
    s.hp = 10;
    s.identity = 40;
    const out = Rules.outcomeAfterEnemyDefeated(s, { boss: true });
    assert.equal(out.kind, "victory");
  });

  it("normal kill yields reward when alive", () => {
    const s = Rules.createBlankState();
    s.hp = 10;
    s.identity = 40;
    const out = Rules.outcomeAfterEnemyDefeated(s, { boss: false });
    assert.equal(out.kind, "reward");
  });

  it("resolveCombatVictory: identity 0 then echo kill is gameover — no +3 revive", () => {
    // Simulates: nonexistent_sister (or similar) drains identity to 0, then killing blow on echo
    const s = Rules.createBlankState();
    s.hp = 30;
    s.identity = 0;
    s.fragments = 1;
    s.axes = { accept: 0, attach: 0, truth: 20 };
    s.echoDebts = [Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "echo_d1")];
    const defeated = {
      name: "寻找哥哥的女孩",
      echoMemoryId: "sister_umbrella",
      debtId: "echo_d1",
      boss: false,
      midboss: false
    };
    const out = Rules.resolveCombatVictory(s, defeated, 5);
    assert.equal(out.kind, "gameover");
    assert.equal(out.cause, "identity");
    assert.equal(out.appliedRewards, false);
    assert.equal(out.state.identity, 0, "must not apply echo identity +3 before death check");
    assert.equal(out.state.fragments, 1, "must not grant kill fragments when already dead");
    assert.equal(out.state.enemy, null);
  });

  it("resolveCombatVictory: living player gets echo +3 and reward after kill", () => {
    const s = Rules.createBlankState();
    s.hp = 30;
    s.identity = 10;
    s.fragments = 0;
    s.axes = { accept: 0, attach: 0, truth: 0 };
    s.echoDebts = [Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "echo_d2")];
    const defeated = {
      name: "寻找哥哥的女孩",
      echoMemoryId: "sister_umbrella",
      debtId: "echo_d2",
      boss: false
    };
    const out = Rules.resolveCombatVictory(s, defeated, 5);
    assert.equal(out.kind, "reward");
    assert.equal(out.appliedRewards, true);
    assert.equal(out.state.identity, 13);
    assert.equal(out.rewardFragments, 3);
    assert.equal(out.state.fragments, 3);
    const debt = out.state.echoDebts.find((d) => d.id === "echo_d2");
    assert.equal(debt.resolved, true);
    assert.equal(debt.resolveMethod, "combat");
  });

  it("game.js winCombat uses resolveCombatVictory (shipped wiring)", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const gameSrc = fs.readFileSync(path.join(__dirname, "..", "prototype", "game.js"), "utf8");
    assert.match(gameSrc, /Rules\.resolveCombatVictory\s*\(/);
    // Must not apply identity +3 before calling resolveCombatVictory
    const winIdx = gameSrc.indexOf("function winCombat");
    const winBody = gameSrc.slice(winIdx, winIdx + 800);
    assert.match(winBody, /resolveCombatVictory/);
    assert.ok(
      !/identity\s*=\s*Rules\.clamp\(\s*state\.identity\s*\+\s*3/.test(winBody),
      "winCombat must not inline identity +3; rewards live in resolveCombatVictory"
    );
  });
});
