# 死后第一百层

叙事型 Roguelike：死后攀登记忆之塔。构筑资源是人生经历；遗忘的记忆会化为回声怪物回来。

## 当前状态

- **完整单局**：浏览器 **20 层**可通关流程（事件 / 战斗 / 遗忘仪式 / 回声逼近 / 半塔 Boss / 最终 Boss）
- **胜利结局 ≥4**：接纳 / 遗忘 / 虚构 / 塔主
- **失败**：生命归零或身份完整度归零
- **技术**：Vanilla HTML / CSS / JavaScript（`content.js` + `rules.js` + `game.js`），零构建依赖

## 本地运行

```bash
cd prototype
python3 -m http.server 8080
```

浏览器打开：http://localhost:8080

也可直接用静态服务器打开 `prototype/index.html`（推荐 http 而非部分浏览器对 `file://` 的限制）。

## 目录

```text
prototype/
  index.html      入口页面
  styles.css      样式
  content.js      记忆 / 事件 / 敌人 / 楼层表 / 结局（可 Node require）
  rules.js        纯规则：遗忘、回声、伤害、死亡、结局（可测试）
  game.js         DOM 状态机与 UI
tests/
  rules.test.js   调用 shipped rules/content 的自动化测试
scripts/
  content-audit.js
  run-trace.js
  headless-load.js
docs/             设计文档（参考）
```

## 核心系统

- 开局身份：负重者 / 逃亡者 / 记录者
- 记忆构筑与技能消耗（意志）
- 事件分支选择
- 回合制战斗（普攻、防御、记忆技能）
- 遗忘仪式 → **结构化回声债务**
- 回声解法：战斗 / 承认伤害 / 再次否认 / 说出名字
- 侧栏债务面板 + HUD
- localStorage 自动存档（v3，兼容旧档迁移）

## 测试与验收

```bash
npm test
npm run verify
```

- `npm test` — 单元/规则测试（真实 `prototype/rules.js`）
- `npm run audit:content` — 内容数量门槛
- `npm run trace:run` — 无 UI 流程轨迹
- `npm run check:load` — 无头加载浏览器脚本

## 内容规模（门槛）

| 项 | 最低 | 说明 |
|----|------|------|
| 记忆 | ≥20 | 含技能与回声定义 |
| 事件 | ≥12 | 三分支选择 |
| 敌人模板 | ≥8 | 战斗缩放 |
| 楼层 | ≥20 | `FLOOR_PLAN` 显式编排 |
| 胜利结局 | ≥3 | `selectEnding` |
