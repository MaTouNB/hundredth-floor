#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const Content = require(path.join(__dirname, "..", "prototype", "content.js"));
const Rules = require(path.join(__dirname, "..", "prototype", "rules.js"));

const outDir = process.env.SCRATCH || path.join(__dirname, "..");
const outFile = process.argv[2] || path.join(outDir, "content-audit.txt");

const memoryCount = Object.keys(Content.memories).length;
const eventCount = Content.eventPool.length;
const enemyCount = Content.normalEnemies.length;
const floorCount = Content.MAX_FLOOR;
const planLen = Content.FLOOR_PLAN.length;
const endingIds = Object.keys(Content.endings);
const floorTypes = Content.FLOOR_PLAN.reduce((acc, f) => {
  acc[f.type] = (acc[f.type] || 0) + 1;
  return acc;
}, {});

const lines = [
  "=== 《死后第一百层》 content audit ===",
  `memories: ${memoryCount} (min 20) ${memoryCount >= 20 ? "PASS" : "FAIL"}`,
  `events: ${eventCount} (min 12) ${eventCount >= 12 ? "PASS" : "FAIL"}`,
  `enemies: ${enemyCount} (min 8) ${enemyCount >= 8 ? "PASS" : "FAIL"}`,
  `floors MAX_FLOOR: ${floorCount} (min 20) ${floorCount >= 20 ? "PASS" : "FAIL"}`,
  `FLOOR_PLAN length: ${planLen}`,
  `floor types: ${JSON.stringify(floorTypes)}`,
  `victory endings: ${endingIds.length} → ${endingIds.join(", ")} (min 3) ${endingIds.length >= 3 ? "PASS" : "FAIL"}`,
  `rules module: STATE_VERSION=${Rules.STATE_VERSION}`,
  `non-combat resolve exports: resolveEchoByAccept=${typeof Rules.resolveEchoByAccept}, resolveEchoByDeny=${typeof Rules.resolveEchoByDeny}, resolveEchoByName=${typeof Rules.resolveEchoByName}, resolveEchoByCombat=${typeof Rules.resolveEchoByCombat}`,
  ""
];

const ok =
  memoryCount >= 20 &&
  eventCount >= 12 &&
  enemyCount >= 8 &&
  floorCount >= 20 &&
  endingIds.length >= 3;

lines.push(ok ? "OVERALL: PASS" : "OVERALL: FAIL");
const text = lines.join("\n");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, text, "utf8");
console.log(text);
process.exit(ok ? 0 : 1);
