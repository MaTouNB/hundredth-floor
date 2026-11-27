#!/usr/bin/env node
/**
 * Dry-run state transitions using shipped Rules + Content (no DOM).
 * Logs mode sequence: start → event → forget → echo approach paths → boss/end.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const Content = require(path.join(__dirname, "..", "prototype", "content.js"));
const Rules = require(path.join(__dirname, "..", "prototype", "rules.js"));

const outFile =
  process.argv[2] ||
  path.join(process.env.SCRATCH || path.join(__dirname, ".."), "run-trace.txt");

const modes = [];
function log(step, detail) {
  const line = `${String(modes.length + 1).padStart(2, "0")}. ${step}${detail ? ` — ${detail}` : ""}`;
  modes.push(line);
}

// Start
let state = Rules.createBlankState();
const arch = Content.archetypes.rescuer;
state.started = true;
state.archetype = "rescuer";
state.maxHp = arch.hp;
state.hp = arch.hp;
state.identity = arch.identity;
state.axes = { ...arch.axes };
state.memoryIds = [...arch.starter];
state.mode = "start";
log("start", `archetype=${state.archetype} hp=${state.hp}`);

// Climb floors with scripted choices
for (let floor = 1; floor <= Content.MAX_FLOOR; floor += 1) {
  state.floor = floor;
  const entry = Rules.getFloorPlanEntry(floor, Content);
  state.chapter = entry.chapter;

  if (entry.type === "event") {
    state.mode = "event";
    const ev = Content.eventPool[(floor - 1) % Content.eventPool.length];
    state.currentEventId = ev.id;
    // apply first choice effect lightly
    const eff = ev.choices[0].effect || {};
    if (eff.identity) state.identity = Rules.clamp(state.identity + eff.identity, 0, 100);
    if (eff.hp) state.hp = Rules.clamp(state.hp + eff.hp, 1, state.maxHp);
    if (eff.memory && Content.memories[eff.memory] && !state.memoryIds.includes(eff.memory) && !state.forgottenIds.includes(eff.memory)) {
      state.memoryIds.push(eff.memory);
    }
    log("event", `F${floor} ${ev.id}`);
  } else if (entry.type === "forget") {
    state.mode = "ritual";
    const victim = state.memoryIds.find((id) => id !== state.memoryIds[0]) || state.memoryIds[0];
    if (state.memoryIds.length > 1) {
      const r = Rules.applyForget(state, victim, Content.memories, Content.MAX_FLOOR, `trace_${floor}`);
      if (r.ok) {
        state = r.state;
        log("forget", `F${floor} forgot=${victim} debt=${r.debt.id} earliest=${r.debt.earliestFloor}`);
      } else {
        log("forget", `F${floor} skip reason=${r.reason}`);
      }
    } else {
      state.identity = Rules.clamp(state.identity - 12, 0, 100);
      log("forget", `F${floor} identity-sacrifice`);
    }
  } else if (entry.type === "combat") {
    // If due echo, demonstrate approach + one non-combat path alternating
    const due = Rules.activeEncounterDebts(state, floor)[0];
    if (due) {
      state.mode = "echo_approach";
      state.activeDebtId = due.id;
      log("echo_approach", `F${floor} memory=${due.memoryId} intensity=${due.intensity}`);
      const mem = Content.memories[due.memoryId];
      if (floor % 2 === 0) {
        const r = Rules.resolveEchoByAccept(state, due.id, mem, floor, () => 0.1);
        if (r.ok) {
          state = r.state;
          log("echo_resolve_accept", `identity=${state.identity}`);
        }
      } else {
        const r = Rules.resolveEchoByCombat(state, due.id, floor);
        if (r.ok) {
          state = r.state;
          log("echo_resolve_combat", `resolved=${r.debt.resolveMethod}`);
        }
        // simulate short combat damage
        let enemy = Rules.createEchoEnemy(due, mem, floor);
        const hit = Rules.applyPlayerDamageToEnemy(enemy, enemy.hp);
        log("combat_echo", `defeated=${hit.defeated}`);
      }
    } else {
      state.mode = "combat";
      let enemy = Rules.scaleNormalEnemy(Content.normalEnemies[floor % Content.normalEnemies.length], floor);
      const atk = Rules.basicAttackDamage(() => 0.5, 0);
      const pr = Rules.applyPlayerDamageToEnemy(enemy, atk.damage * 8);
      log("combat", `F${floor} enemy=${enemy.name} defeated_sim=${pr.defeated || pr.enemy.hp < enemy.maxHp}`);
    }
  } else if (entry.type === "midboss") {
    state.mode = "combat";
    const enemy = Rules.createBossEnemy(state, Content.MAX_FLOOR, true);
    log("midboss", `F${floor} hp=${enemy.hp}`);
  } else if (entry.type === "boss") {
    state.mode = "combat";
    const enemy = Rules.createBossEnemy(state, Content.MAX_FLOOR, false);
    log("boss", `F${floor} hp=${enemy.hp} openDebts=${Rules.unresolvedDebts(state).length}`);
    // force kill
    state.enemy = null;
    state.mode = "victory";
    const ending = Rules.selectEnding(state, Content.endings);
    log("victory", `ending=${ending.endingId} title=${ending.title}`);
  }

  const death = Rules.checkDeath(state);
  if (death.dead) {
    log("gameover", `cause=${death.cause}`);
    break;
  }
}

// Extra branch: deny path unit in isolation
{
  let s = Rules.createBlankState();
  s.floor = 5;
  s.identity = 60;
  s.fragments = 1;
  s.memoryIds = ["a"];
  s.echoDebts = [Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "deny_demo")];
  const r = Rules.resolveEchoByDeny(s, "deny_demo", Content.MAX_FLOOR, 5);
  log("echo_resolve_deny_demo", `ok=${r.ok} intensity=${r.debt && r.debt.intensity} resolved=${r.debt && r.debt.resolved}`);
}

// Speak name demo
{
  let s = Rules.createBlankState();
  s.floor = 6;
  s.identity = 70;
  s.fragments = 4;
  s.memoryIds = ["convenience_light"];
  s.forgottenIds = ["sister_umbrella"];
  s.echoDebts = [Rules.createEchoDebt("sister_umbrella", 4, Content.MAX_FLOOR, "name_demo")];
  const r = Rules.resolveEchoByName(s, "name_demo", Content.memories, 6);
  log("echo_resolve_speak_name_demo", `ok=${r.ok} restored=${r.restored}`);
}

// Failure path
{
  const deadHp = Rules.checkDeath({ hp: 0, identity: 50, mode: "combat" });
  const deadId = Rules.checkDeath({ hp: 20, identity: 0, mode: "combat" });
  log("failure_hp", `dead=${deadHp.dead} cause=${deadHp.cause}`);
  log("failure_identity", `dead=${deadId.dead} cause=${deadId.cause}`);
}

const needed = [
  "start",
  "event",
  "forget",
  "echo_approach",
  "echo_resolve_accept",
  "echo_resolve_combat",
  "echo_resolve_deny_demo",
  "echo_resolve_speak_name_demo",
  "midboss",
  "boss",
  "victory",
  "failure_hp",
  "failure_identity"
];

const blob = modes.join("\n");
const missing = needed.filter((n) => !blob.includes(n));
const header = [
  "=== run-trace (shipped Rules + Content) ===",
  `steps: ${modes.length}`,
  `missing markers: ${missing.length ? missing.join(", ") : "(none)"}`,
  ""
].join("\n");

const text = header + blob + "\n\n" + (missing.length ? "OVERALL: FAIL\n" : "OVERALL: PASS\n");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, text, "utf8");
console.log(text);
process.exit(missing.length ? 1 : 0);
