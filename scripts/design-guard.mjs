#!/usr/bin/env node
// 苔米 Timo · 设计一致性护栏（design guard）
//
// 目的：把"前端页面设计与 sowii 美术一致"这件事，从**靠自觉**变成**CI 会拦**。
// 灵感来自 sowii 参考稿：它的界面不是卡片列表，是一本被翻开的手账——
// 两套色板各有地盘、材质/拟物统一、图标全是矢量、没有 emoji 充数。
//
// 这些纪律原本只写在 AGENTS.md 的散文里，读不读全凭记性。这里逐条钉死：
//
//   R1 色值必须走 token      内容层不许出现裸 hex（'#FFF' / '#F9F1DC' …）
//   R2 不用 emoji 与图标字体 图标只用 src/ui.tsx 的 SVG 节点
//   R3 状态栏只许声明式      禁 StatusBar.setStyle()，由 App.tsx 统一驱动
//   R4 不用 legacy 容器原语  内容屏不许 import Card / Stat / Meter / ListRow
//
// 例外：tokens.ts（色板的唯一定义处）、art.tsx（SVG 美术资产层，本就该有颜色）。
// 个别行确实需要裸色时，在行尾写  // design-guard:allow  显式放行——出现得越多，
// 说明 token 越该补，而不是说明规则太严。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 受 R1 / R4 管辖的"内容层"文件 */
const CONTENT_FILES = [
  'src/screens-a.tsx',
  'src/screens-b.tsx',
  'src/screens-c.tsx',
  'src/ledger.tsx',
];
/** 受 R2 / R3 管辖的界面文件（含深色画面层） */
const UI_FILES = [...CONTENT_FILES, 'src/ui.tsx', 'src/nav.tsx', 'src/live.tsx'];

const HEX = /['"]#[0-9a-fA-F]{3,8}['"]/;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const ICON_FONT = /\b(Ionicons|FontAwesome5?|MaterialIcons|MaterialCommunityIcons|Fontisto|Entypo|Feather|AntDesign)\b/;
const IMPERATIVE_SB = /StatusBar\.setStyle\s*\(/;
const LEGACY_IMPORT = /import\s*\{[^}]*\b(Card|Stat|Meter|ListRow)\b[^}]*\}\s*from\s*['"]\.\/ui['"]/;

const violations = [];
const note = (file, lineNo, rule, msg, raw) =>
  violations.push({ file, lineNo, rule, msg, raw: raw.trim().slice(0, 96) });

function lines(file) {
  const abs = path.join(root, file);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs, 'utf8').split(/\r?\n/);
}

function scan(file, checks) {
  const ls = lines(file);
  if (!ls) { note(file, 0, 'FILE', '文件不存在（护栏与代码脱节了，请更新 CONTENT_FILES/UI_FILES）', ''); return; }
  ls.forEach((raw, i) => {
    if (raw.includes('design-guard:allow')) return;
    const code = raw.replace(/\/\/.*$/, ''); // 忽略行内注释
    const ln = i + 1;
    for (const c of checks) {
      if (c.re.test(code)) note(file, ln, c.id, c.msg, raw);
    }
  });
}

const contentChecks = [
  { id: 'R1', re: HEX, msg: '裸色值：请改用 tokens.ts 的 C / PAPER / PAPER_TYPE（确需硬编码请加 // design-guard:allow）' },
  { id: 'R4', re: LEGACY_IMPORT, msg: '内容层不许用 legacy 容器原语（Card/Stat/Meter/ListRow），请换 src/ledger.tsx 的 Papers 组件' },
];
const uiChecks = [
  { id: 'R2', re: EMOJI, msg: 'emoji：图标必须是 src/ui.tsx 的 SVG 矢量节点' },
  { id: 'R2', re: ICON_FONT, msg: '图标字体：禁止引入，统一用 SVG（react-native-svg）' },
  { id: 'R3', re: IMPERATIVE_SB, msg: '命令式状态栏：改为在 App.tsx 里声明式驱动（否则切屏会留下看不见的白字）' },
];

for (const f of CONTENT_FILES) scan(f, [...contentChecks, ...uiChecks]);
for (const f of UI_FILES) if (!CONTENT_FILES.includes(f)) scan(f, uiChecks);

const BAR = '─'.repeat(52);
if (!violations.length) {
  console.log('设计护栏 design-guard');
  console.log(`${BAR}\n  ${UI_FILES.length} 个文件 · R1 色值 / R2 图标 / R3 状态栏 / R4 容器\n  0 违规，全部通过\n`);
  process.exit(0);
}

console.log('设计护栏 design-guard');
console.log(BAR);
for (const v of violations) {
  console.log(`  ✗ [${v.rule}] ${v.file}:${v.lineNo}`);
  console.log(`      ${v.msg}`);
  console.log(`      > ${v.raw}`);
}
console.log(BAR);
const byRule = violations.reduce((m, v) => ((m[v.rule] = (m[v.rule] || 0) + 1), m), {});
console.log(`  ${violations.length} 违规：` + Object.entries(byRule).map(([k, n]) => `${k}×${n}`).join(' · '));
console.log('  色值/图标统一走 token 与 SVG，是"与 sowii 一致"能被守住的前提。\n');
process.exit(1);
