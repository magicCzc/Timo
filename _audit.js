// 苔米 Timo · 导出审计（临时）
// 目的：找出「页面在调用、但 utils 里根本不存在或类型不对」的接口。
// 这是 _spec.js 抓不到的一类故障：页面能通过语法检查，运行时才 TypeError。
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

/* ---------- 1) 收集 utils 的导出名 ---------- */
function exportedNames(file) {
  const src = fs.readFileSync(file, 'utf8');
  const names = new Set();
  // 形式一：module.exports.X = ...
  let m;
  const re1 = /module\.exports\.(\w+)\s*=/g;
  while ((m = re1.exec(src))) names.add(m[1]);
  // 形式二/三：module.exports = { ... } / module.exports = Object.assign(module.exports, { ... })
  const anchors = [];
  const re2 = /module\.exports\s*=\s*\{/g;
  while ((m = re2.exec(src))) anchors.push(m.index + m[0].length - 1);
  const re3 = /module\.exports\s*=\s*Object\.assign\(\s*module\.exports\s*,\s*\{/g;
  while ((m = re3.exec(src))) anchors.push(m.index + m[0].length - 1);
  anchors.forEach((start) => {
    let depth = 0, body = '';
    // 从 start+1 开始（跳过开头的 '{'），否则第一个键会被 '{' 污染而漏列
    for (let k = start + 1; k < src.length; k++) {
      const c = src[k];
      if (c === '{') depth++;
      else if (c === '}') { if (depth === 0) break; depth--; }
      body += c;
    }
    // 只取「形如 key: value」的键名与裸标识符，避免把 value 侧的名字也算进来
    body.split(',').forEach((seg) => {
      const t = seg.trim();
      const km = t.match(/^([\w$]+)\s*:/);              // key: value
      if (km) { names.add(km[1]); return; }
      if (/^[\w$]+$/.test(t)) names.add(t);              // { a, b, c } 简写
    });
  });
  return names;
}

/* ---------- 2) 找出每个文件里的 require 别名 ---------- */
function aliasMap(file) {
  const src = fs.readFileSync(file, 'utf8');
  const map = {};            // alias -> 绝对模块路径
  const re = /(?:const|let|var)\s+([\w$]+)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    const alias = m[1];
    let target = m[2];
    if (target.startsWith('.')) {
      target = path.resolve(path.dirname(file), target);
      if (!fs.existsSync(target) && fs.existsSync(target + '.js')) target += '.js';
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.js');
    }
    map[alias] = target;
  }
  return map;
}

/* ---------- 3) 收集每个文件对别名的属性引用 ---------- */
function usages(file) {
  const src = fs.readFileSync(file, 'utf8');
  const aliases = aliasMap(file);
  const out = [];
  Object.keys(aliases).forEach((alias) => {
    // 关键：加负向后顾，排除 this.data.X / foo.data.X —— 那是页面自身 data，不是模块导出
    const re = new RegExp('(?<![.\\w$])' + alias + '\\.([A-Za-z_$][\\w$]*)', 'g');
    let m;
    const seen = new Set();
    while ((m = re.exec(src))) {
      const prop = m[1];
      if (seen.has(prop)) continue;
      seen.add(prop);
      // 判断是不是被当函数调用：alias.prop 后面紧跟 (
      const called = new RegExp('(?<![.\\w$])' + alias + '\\.' + prop + '\\s*\\(', 'g').test(src);
      out.push({ alias, prop, called, module: aliases[alias] });
    }
  });
  return out;
}

/* ---------- 4) 遍历工程文件 ---------- */
function walk(dir, acc) {
  fs.readdirSync(dir).forEach((f) => {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (f === 'node_modules' || f === 'assets') return;
      walk(p, acc);
    } else if (f.endsWith('.js') && !/^_/.test(f)) {
      acc.push(p);
    }
  });
  return acc;
}

// 只看消费方（页面/组件/app），utils 之间的调用也一并查
const utilsDir = path.join(ROOT, 'utils');
const utilFiles = fs.readdirSync(utilsDir).filter((f) => f.endsWith('.js')).map((f) => path.join(utilsDir, f));
const consumers = walk(ROOT, []).filter((f) => !utilFiles.includes(f));
const allFiles = consumers.concat(utilFiles);

/* ---------- 5) 运行时类型探测 ---------- */
const storage = {};
global.wx = {
  setStorageSync(k, v) { storage[k] = JSON.stringify(v); },
  getStorageSync(k) { return storage[k] ? JSON.parse(storage[k]) : ''; },
  showToast() {}, navigateTo() {}, switchTab() {}, navigateBack() {},
  showShareMenu() {}, hideShareMenu() {},
  getSystemInfoSync() { return { windowWidth: 375, windowHeight: 667, statusBarHeight: 20 }; },
  getWindowInfo() { return { windowWidth: 375, windowHeight: 667, statusBarHeight: 20 }; },
  getMenuButtonBoundingClientRect() { return { left: 280, top: 20, bottom: 60 }; },
};
global.Page = () => {}; global.Component = () => {}; global.App = () => {};
global.getCurrentPages = () => [];

const runtime = {};   // 模块路径 -> 导出对象
function loadRuntime(file) {
  if (runtime[file]) return runtime[file];
  try {
    let mod = require(file);
    // 页面模块导出的是 {}，不做属性检查
    runtime[file] = mod && typeof mod === 'object' ? mod : {};
  } catch (e) {
    runtime[file] = { __requireError: e.message };
  }
  return runtime[file];
}
require(path.join(utilsDir, 'data.js')).initData();

/* ---------- 6) 比对 ---------- */
const breakage = [];      // 引用不存在的导出 → 运行时必崩
const typeMismatch = [];  // 当函数调用但实际不是函数
const okList = [];
const exportCache = {};

allFiles.forEach((file) => {
  const rel = path.relative(ROOT, file);
  usages(file).forEach((u) => {
    if (!u.module || !u.module.startsWith(utilsDir)) return;       // 只看 utils 的调用
    if (!exportCache[u.module]) exportCache[u.module] = exportedNames(u.module);
    const declared = exportCache[u.module];
    const mod = loadRuntime(u.module);
    const utilName = path.basename(u.module, '.js');

    if (mod.__requireError) {
      breakage.push(`${rel}: require(${utilName}) 失败 → ${mod.__requireError}`);
      return;
    }
    const actual = typeof mod[u.prop];
    if (actual === 'undefined' && !declared.has(u.prop)) {
      breakage.push(`${rel}: ${utilName}.${u.prop} 未导出（模块里也不存在）`);
      return;
    }
    if (actual === 'undefined' && declared.has(u.prop)) {
      breakage.push(`${rel}: ${utilName}.${u.prop} 声明了导出但运行时是 undefined`);
      return;
    }
    if (u.called && actual !== 'function') {
      typeMismatch.push(`${rel}: ${utilName}.${u.prop}() 被当函数调用，实际是 ${actual}`);
      return;
    }
    okList.push(`${rel}: ${utilName}.${u.prop} (${actual})`);
  });
});

/* ---------- 7) 报告 ---------- */
console.log('=== EXPORT AUDIT ===');
console.log(`被调用方文件 ${consumers.length} 个，utils ${utilFiles.length} 个，跨模块引用 ${okList.length + breakage.length + typeMismatch.length} 处\n`);
if (breakage.length) {
  console.log('❌ 引用不存在的导出（运行时必崩）：');
  breakage.forEach((x) => console.log('   ' + x));
  console.log('');
}
if (typeMismatch.length) {
  console.log('❌ 类型不匹配（当函数调用但不是函数）：');
  typeMismatch.forEach((x) => console.log('   ' + x));
  console.log('');
}
console.log(`${okList.length} 处正常引用（utils）`);

/* ---------- 8) 组件声明审计：覆盖 _validate.js 的盲区 ----------
   _validate.js 只查「页面」wxml 的 usingComponents，
   不查「组件自身」和 custom-tab-bar 的嵌套声明 —— 这会导致某块区域整块不渲染。 */
const declIssues = [];
const appJsonPath = path.join(ROOT, 'app.json');
const appPages = fs.existsSync(appJsonPath)
  ? (JSON.parse(fs.readFileSync(appJsonPath, 'utf8')).pages || [])
  : [];
const BUILTIN_DASHED = new Set([
  'scroll-view', 'swiper-item', 'cover-view', 'cover-image', 'movable-area', 'movable-view',
  'rich-text', 'web-view', 'open-data', 'official-account', 'page-meta', 'navigation-bar',
  'keyboard-accessory', 'functional-page-navigator', 'live-player', 'live-pusher',
  'match-media', 'share-element', 'page-container', 'root-portal', 'grid-view', 'list-view',
  'sticky-section', 'sticky-header', 'picker-view', 'picker-view-column', 'ad-custom',
  'voip-room', 'channel-live', 'channel-video', 'wxs',
]);

function checkJsonDeclarations(wxmlPath, jsonPath, label) {
  if (!fs.existsSync(wxmlPath)) return;
  const w = fs.readFileSync(wxmlPath, 'utf8');
  const used = new Set();
  const re = /<([a-z][a-z0-9]*(?:-[a-z0-9]+)+)[\s/>]/g;    // 只取含「-」的自定义标签
  let m;
  while ((m = re.exec(w))) { if (!BUILTIN_DASHED.has(m[1])) used.add(m[1]); }
  if (!used.size) return;
  let pj = {};
  if (fs.existsSync(jsonPath)) {
    try { pj = JSON.parse(fs.readFileSync(jsonPath, 'utf8')); }
    catch (e) { declIssues.push(`${label}: ${path.basename(jsonPath)} JSON 解析失败 → ${e.message}`); return; }
  } else {
    declIssues.push(`${label}: 缺少 ${path.basename(jsonPath)}`);
    return;
  }
  const uc = pj.usingComponents || {};
  used.forEach((c) => {
    if (!uc[c]) { declIssues.push(`${label}: 用到 <${c}> 但 ${path.basename(jsonPath)} 未声明 usingComponents`); return; }
    // 声明了还要确认目标组件文件真的存在
    const target = path.resolve(path.dirname(jsonPath), uc[c]);
    const t = fs.existsSync(target) ? target : (fs.existsSync(target + '.js') ? target + '.js' : null);
    if (!t) { declIssues.push(`${label}: usingComponents.${c} → ${uc[c]} 指向的组件不存在`); return; }
    okList.push(`${label}: <${c}> 已声明且存在`);
  });
}

// 页面
function allPageEntries() {
  const out = (appPages || []).slice();
  if (fs.existsSync(appJsonPath)) {
    const a = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
    (a.subpackages || []).forEach((sp) => {
      (sp.pages || []).forEach((p) => out.push(sp.root + '/' + p));
    });
  }
  return out;
}
allPageEntries().forEach((p) => {
  checkJsonDeclarations(path.join(ROOT, p + '.wxml'), path.join(ROOT, p + '.json'), 'page ' + p);
});
// 自定义组件
const compDir = path.join(ROOT, 'components');
if (fs.existsSync(compDir)) {
  fs.readdirSync(compDir).forEach((c) => {
    checkJsonDeclarations(path.join(compDir, c, 'index.wxml'), path.join(compDir, c, 'index.json'), 'component ' + c);
  });
}
// custom-tab-bar
checkJsonDeclarations(path.join(ROOT, 'custom-tab-bar', 'index.wxml'), path.join(ROOT, 'custom-tab-bar', 'index.json'), 'custom-tab-bar');

/* ---------- 9) tabBar 与 sitemap ---------- */
if (fs.existsSync(appJsonPath)) {
  const app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  const tabSet = new Set((app.tabBar && app.tabBar.list || []).map((it) => it.pagePath));
  const allPagesSet = new Set(appPages || []);
  (app.subpackages || []).forEach((sp) => {
    (sp.pages || []).forEach((p) => allPagesSet.add(sp.root + '/' + p));
  });
  // tabBar 页面文件必须存在
  (app.tabBar && app.tabBar.list || []).forEach((it) => {
    if (!allPagesSet.has(it.pagePath)) declIssues.push(`app.json: tabBar 指向未声明的页面 ${it.pagePath}`);
    if (!fs.existsSync(path.join(ROOT, it.pagePath + '.js'))) declIssues.push(`app.json: tabBar 页面文件缺失 ${it.pagePath}`);
  });
  if (app.sitemapLocation && !fs.existsSync(path.join(ROOT, app.sitemapLocation))) {
    declIssues.push(`app.json: sitemapLocation "${app.sitemapLocation}" 指向的文件不存在`);
  }
  // navigateTo/switchTab 静态扫描：navigateTo 不能 target tabBar（否则静默失败）
  walk(ROOT, []).forEach((f) => {
    if (f.includes('node_modules') || f.includes('assets')) return;
    const s = fs.readFileSync(f, 'utf8');
    // 形态：wx.navigateTo({ url: '/pages/s04/index' })
    const reNav = /navigateTo\s*\(\s*\{\s*url\s*:\s*['"]([^'"]+)['"]/g;
    let mm;
    while ((mm = reNav.exec(s))) {
      const url = mm[1].replace(/^\//, '');        // 去前导 /
      const seg = url.split('/').slice(0, 2).join('/'); // pages/s04
      if (tabSet.has(seg)) {
        declIssues.push(`${path.relative(ROOT, f)}: navigateTo target ${seg} 是 tabBar 页（必须用 switchTab，否则静默失败）`);
      }
    }
  });
}

/* ---------- 11) WXML 绑定审计 ----------
   检查 {{ }} 里引用的顶层标识符，是否真在该页 Page/Component 的 data 里。
   绑定到不存在的字段 → 页面渲染成空白 / 条件分支永远为假 → 用户感知为「功能用不了」。
   这是 _validate.js 完全没有覆盖、也最容易被忽略的一类问题。 */
const RESERVED = new Set(['true', 'false', 'null', 'undefined', 'NaN']);

function topLevelDataKeys(jsFile) {
  const keys = new Set();
  if (!fs.existsSync(jsFile)) return keys;
  const s = fs.readFileSync(jsFile, 'utf8');
  // Page 用 data；Component 用 data + properties（对外属性也直接可用在模板里）
  const blocks = [];
  ['data', 'properties'].forEach((name) => {
    const re = new RegExp('\\b' + name + '\\s*:\\s*\\{', 'g');
    let m2;
    while ((m2 = re.exec(s))) blocks.push(m2.index + m2[0].length - 1);
  });
  blocks.forEach((start) => {
    let depth = 0, end = -1;
    for (let k = start; k < s.length; k++) {
      if (s[k] === '{') depth++;
      else if (s[k] === '}') { depth--; if (depth === 0) { end = k; break; } }
    }
    if (end < 0) return;
    const body = s.slice(start + 1, end);
    let d = 0, cur = '';
    // 注意：段首可能残留「上一个逗号之后」的注释（例如 `k: v, // 说明\n  nextKey: ...`）。
    // 旧写法用 ^\s* 直接锚定标识符，遇到注释就把 nextKey 整个吞掉（假阳性）。
    // 这里先允许吞掉行注释 / 块注释，再取标识符。
    const take = (seg) => { const mm = /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*([A-Za-z_$][\w$]*)\s*:/.exec(seg); if (mm) keys.add(mm[1]); };
    for (let k = 0; k < body.length; k++) {
      const ch = body[k];
      if (ch === '{' || ch === '[' || ch === '(') d++;
      else if (ch === '}' || ch === ']' || ch === ')') d--;
      if (d === 0 && ch === ',') { take(cur); cur = ''; continue; }
      cur += ch;
    }
    take(cur);
  });
  return keys;
}

function checkBindings(wxmlPath, jsFile, label) {
  if (!fs.existsSync(wxmlPath)) return;
  const w = fs.readFileSync(wxmlPath, 'utf8');
  const wxsMods = new Set();
  let mm;
  const reMod = /<wxs[^>]*module\s*=\s*"([^"]+)"/g;
  while ((mm = reMod.exec(w))) wxsMods.add(mm[1]);
  const locals = new Set(['item', 'index', 'true', 'false', 'null', 'undefined']);
  const reDecl = /wx:for-(?:index|item)\s*=\s*"([^"]+)"/g;
  while ((mm = reDecl.exec(w))) locals.add(mm[1]);
  const own = topLevelDataKeys(jsFile);
  const bad = new Set();
  const reMustache = /\{\{([\s\S]*?)\}\}/g;
  while ((mm = reMustache.exec(w))) {
    const expr = mm[1];
    // 取表达式里的独立标识符（排除 xxx.yyy 的属性名、排除字符串内容）
    const stripped = expr.replace(/'[^']*'/g, "''").replace(/"[^"]*"/g, '""');
    const reTok = /(^|[^.\w$'"])([A-Za-z_$][\w$]*)/g;
    let t;
    while ((t = reTok.exec(stripped))) {
      const name = t[2];
      if (RESERVED.has(name) || locals.has(name) || wxsMods.has(name)) continue;
      if (own.has(name)) continue;
      bad.add(name);
    }
  }
  bad.forEach((n) => declIssues.push(`${label}: 模板绑定 {{${n}}} 但该页 data 里没有这个字段（会渲染成空白）`));
}

(appPages || []).forEach((p) => {
  checkBindings(path.join(ROOT, p + '.wxml'), path.join(ROOT, p + '.js'), 'page ' + p);
});
if (fs.existsSync(compDir)) {
  fs.readdirSync(compDir).forEach((c) => {
    checkBindings(path.join(compDir, c, 'index.wxml'), path.join(compDir, c, 'index.js'), 'component ' + c);
  });
}
checkBindings(path.join(ROOT, 'custom-tab-bar', 'index.wxml'), path.join(ROOT, 'custom-tab-bar', 'index.js'), 'custom-tab-bar');

/* ---------- 12) 汇总 ---------- */
console.log('\n=== 组件声明 / 清单审计 ===');
if (declIssues.length) {
  console.log('❌ 问题：');
  declIssues.forEach((x) => console.log('   ' + x));
} else {
  console.log('✅ 组件声明与清单无问题');
}
console.log(`\n合计问题：${declIssues.length}`);
process.exit(breakage.length + declIssues.length ? 1 : 0);
