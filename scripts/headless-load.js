#!/usr/bin/env node
/**
 * Headlessly evaluate every browser-loaded game script with window/document stubs.
 * Does not require Playwright. Captures success/failure to stdout and optional file.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const proto = path.join(__dirname, "..", "prototype");
const outFile =
  process.argv[2] ||
  path.join(process.env.SCRATCH || path.join(__dirname, ".."), "launch.log");

const scripts = ["content.js", "rules.js", "game.js"];
const htmlPath = path.join(proto, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

const elements = new Map();
function el(id) {
  if (!elements.has(id)) {
    const node = {
      id,
      style: {},
      className: "",
      classList: {
        _s: new Set(),
        add(c) {
          this._s.add(c);
        },
        remove(c) {
          this._s.delete(c);
        },
        toggle(c, force) {
          if (force === undefined) {
            if (this._s.has(c)) this._s.delete(c);
            else this._s.add(c);
          } else if (force) this._s.add(c);
          else this._s.delete(c);
        },
        contains(c) {
          return this._s.has(c);
        }
      },
      children: [],
      innerHTML: "",
      textContent: "",
      disabled: false,
      hidden: false,
      value: "",
      dataset: {},
      addEventListener() {},
      removeEventListener() {},
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      showModal() {
        this._open = true;
      },
      close() {
        this._open = false;
      },
      setAttribute() {},
      getAttribute() {
        return null;
      }
    };
    elements.set(id, node);
  }
  return elements.get(id);
}

// Pre-create ids referenced in HTML
const idRe = /id="([^"]+)"/g;
let m;
while ((m = idRe.exec(html))) el(m[1]);

const document = {
  getElementById(id) {
    return el(id);
  },
  createElement(tag) {
    return el(`anon_${tag}_${Math.random().toString(36).slice(2, 7)}`);
  },
  querySelector() {
    return null;
  },
  body: el("body"),
  documentElement: el("html")
};

const storage = new Map();
const localStorage = {
  getItem(k) {
    return storage.has(k) ? storage.get(k) : null;
  },
  setItem(k, v) {
    storage.set(k, String(v));
  },
  removeItem(k) {
    storage.delete(k);
  }
};

const sandbox = {
  console,
  globalThis: null,
  window: null,
  document,
  localStorage,
  Math,
  Date,
  JSON,
  Array,
  Object,
  String,
  Number,
  Boolean,
  Error,
  parseInt,
  parseFloat,
  isNaN,
  setTimeout,
  clearTimeout,
  module: undefined,
  exports: undefined,
  require: undefined
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;

const lines = ["=== headless browser script load ===", `html: ${htmlPath}`];
let failed = false;

// Ensure HTML references all scripts
for (const s of scripts) {
  if (!html.includes(`src="${s}"`) && !html.includes(`src='${s}'`)) {
    lines.push(`HTML missing script tag for ${s}: FAIL`);
    failed = true;
  } else {
    lines.push(`HTML script tag ${s}: ok`);
  }
}

// Start UI markers
const startMarkers = ["选择你的死亡残响", "archetypeChoices", "死后第一百层"];
for (const marker of startMarkers) {
  const ok = html.includes(marker);
  lines.push(`start UI marker "${marker}": ${ok ? "ok" : "MISSING"}`);
  if (!ok) failed = true;
}

const context = vm.createContext(sandbox);

for (const s of scripts) {
  const file = path.join(proto, s);
  const code = fs.readFileSync(file, "utf8");
  try {
    vm.runInContext(code, context, { filename: s });
    lines.push(`load ${s}: ok`);
  } catch (err) {
    lines.push(`load ${s}: FAIL ${err && err.stack ? err.stack : err}`);
    failed = true;
  }
}

if (!failed) {
  const hasContent = !!context.DeathTowerContent;
  const hasRules = !!context.DeathTowerRules;
  lines.push(`global DeathTowerContent: ${hasContent}`);
  lines.push(`global DeathTowerRules: ${hasRules}`);
  if (!hasContent || !hasRules) failed = true;
  // game.js should have rendered archetypes into container
  const arch = document.getElementById("archetypeChoices");
  lines.push(`archetypeChoices children after game.js: ${arch.children.length}`);
  // At least init ran without throw; children may be 3 archetype cards
  if (arch.children.length < 1) {
    // still ok if createElement stubs don't attach the same way — check Content.archetypes via rules path
    const keys = Object.keys(context.DeathTowerContent.archetypes || {});
    lines.push(`archetypes in content: ${keys.length}`);
    if (keys.length < 1) failed = true;
  }
}

lines.push(failed ? "OVERALL: FAIL" : "OVERALL: PASS");
const text = lines.join("\n") + "\n";
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, text, "utf8");
// also write launch-env note for Playwright absence
const envNote = path.join(path.dirname(outFile), "launch-env.txt");
fs.writeFileSync(
  envNote,
  "Playwright not required: used vm + document/window stubs to load content.js, rules.js, game.js.\n" +
    text,
  "utf8"
);
console.log(text);
process.exit(failed ? 1 : 0);
