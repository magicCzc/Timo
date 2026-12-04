const fs = require('fs');
const path = require('path');
const cp = require('child_process');

// ROOT 取脚本自身所在目录：换机器/换目录 clone 后仍能跑（曾硬编码 E:/workpath/... 导致换机即失效）
const ROOT = __dirname;
const COMPONENTS = ['icon','top-bar','timo-character','polaroid','photo-tile','note-card','day-divider','paper-button','paper-row'];

let errors = [];
let warns = [];

function check(cond, msg) { if (!cond) errors.push(msg); }

/* ========== 工具：收集所有页面（含主包 + subpackages 分包） ========== */
function collectAllPages(app) {
  const out = (app.pages || []).slice();
  (app.subpackages || []).forEach((sp) => {
    (sp.pages || []).forEach((p) => out.push(sp.root + '/' + p));
  });
  return out;
}

// wx:for 索引变量守卫
// wx:for 的默认下标名是 index、元素名是 item。如果模板里写了 {{idx}} / {{i}} 这类名字
// 却没有用 wx:for-index 声明，运行时就是 undefined —— 这正是 tabBar switchTab 全线崩溃的原因。
// 取 .js 里 Page/Component data 的顶层字段名（用于排除「其实是页面字段」的正常用法）
function dataKeys(jsFile) {
  const keys = new Set();
  if (!jsFile || !fs.existsSync(jsFile)) return keys;
  const s = fs.readFileSync(jsFile, 'utf8');
  const at = s.search(/\bdata\s*:\s*\{/);
  if (at < 0) return keys;
  const start = s.indexOf('{', at);
  let depth = 0, end = -1;
  for (let k = start; k < s.length; k++) {
    if (s[k] === '{') depth++;
    else if (s[k] === '}') { depth--; if (depth === 0) { end = k; break; } }
  }
  if (end < 0) return keys;
  const body = s.slice(start + 1, end);
  let d = 0, cur = '';
  const take = (seg) => { const mm = /^\s*([A-Za-z_$][\w$]*)\s*:/.exec(seg); if (mm) keys.add(mm[1]); };
  for (let k = 0; k < body.length; k++) {
    const ch = body[k];
    if (ch === '{' || ch === '[' || ch === '(') d++;
    else if (ch === '}' || ch === ']' || ch === ')') d--;
    if (d === 0 && ch === ',') { take(cur); cur = ''; continue; }
    cur += ch;
  }
  take(cur);
  return keys;
}

function scanWxml(file, jsFile, label) {
  if (!file || !fs.existsSync(file)) return;
  const w = fs.readFileSync(file, 'utf8');
  if (!/wx:for\s*=/.test(w)) return;                 // 无循环则无需检查
  const declared = new Set(['index', 'item']);
  let m;
  const reDecl = /wx:for-(?:index|item)\s*=\s*"([^"]+)"/g;
  while ((m = reDecl.exec(w))) declared.add(m[1]);
  const own = dataKeys(jsFile);                      // 页面自身字段 → 合法，不报错
  const flagged = new Set();
  const reBlock = /\{\{([^}]*)\}\}/g;
  while ((m = reBlock.exec(w))) {
    // 匹配表达式里的独立短名；前面带 "." 的（item.idx）不算
    const reTok = /(^|[^.\w$])(idx|i|j|k|n)([^.\w$]|$)/g;
    let t;
    while ((t = reTok.exec(m[1]))) flagged.add(t[2]);
  }
  flagged.forEach((n) => {
    if (!declared.has(n) && !own.has(n)) errors.push(`${label}: wx:for 使用 {{${n}}} 但未声明 wx:for-index="${n}" 且不是页面字段（运行时为 undefined）`);
  });
}

// 1) app.json
const appJsonPath = path.join(ROOT, 'app.json');
check(fs.existsSync(appJsonPath), 'app.json missing');
let app;
try { app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8')); }
catch (e) { errors.push('app.json parse fail: ' + e.message); }
if (app) {
  const pages = collectAllPages(app);
  // 2) each page has 4 files + valid json + js syntax
  pages.forEach((p) => {
    const base = path.join(ROOT, p);
    ['js','json','wxml','wxss'].forEach((ext) => {
      const f = base + '.' + ext;
      check(fs.existsSync(f), `missing file: ${p}.${ext}`);
    });
    const js = base + '.js';
    if (fs.existsSync(js)) {
      try { cp.execSync(`"C:/Users/chenzc/.workbuddy/binaries/node/versions/22.22.2/node.exe" --check "${js}"`, { stdio: 'pipe' }); }
      catch (e) { errors.push(`JS syntax error in ${p}.js: ` + e.stderr.toString().split('\n')[0]); }
    }
    const jf = base + '.json';
    let pj = null;
    if (fs.existsSync(jf)) {
      try { pj = JSON.parse(fs.readFileSync(jf, 'utf8')); }
      catch (e) { errors.push(`JSON parse fail ${p}.json: ` + e.message); }
    }
    // 3) wxml used custom components must be declared
    const wf = base + '.wxml';
    if (fs.existsSync(wf) && pj) {
      const w = fs.readFileSync(wf, 'utf8');
      const used = new Set();
      const re = /<([a-z][a-z0-9-]*)[\s>/]/g; let m;
      while ((m = re.exec(w))) { if (COMPONENTS.includes(m[1])) used.add(m[1]); }
      const uc = pj.usingComponents || {};
      used.forEach((c) => { if (!uc[c]) errors.push(`page ${p}: uses <${c}> but not declared in usingComponents`); });
    }
    scanWxml(wf, js, 'page ' + p);
  });
  // 4) custom-tab-bar exists
  ['js','json','wxml','wxss'].forEach((ext) => check(fs.existsSync(path.join(ROOT,'custom-tab-bar','index.'+ext)), `custom-tab-bar/index.${ext} missing`));
  scanWxml(path.join(ROOT,'custom-tab-bar','index.wxml'), path.join(ROOT,'custom-tab-bar','index.js'), 'custom-tab-bar');
  // 5) components exist
  COMPONENTS.forEach((c) => {
    ['js','json','wxml','wxss'].forEach((ext) => check(fs.existsSync(path.join(ROOT,'components',c,'index.'+ext)), `component ${c}/index.${ext} missing`));
    scanWxml(path.join(ROOT,'components',c,'index.wxml'), path.join(ROOT,'components',c,'index.js'), 'component ' + c);
  });
  // 6) utils exist
  ['model','library','schedule','story','config','store','art','data','api'].forEach((u) => check(fs.existsSync(path.join(ROOT,'utils',u+'.js')), `utils/${u}.js missing`));

  /* ========== 6b) 云函数语法门禁（v4：cloudfunctions 下各函数的 index.js） ==========
     微信云函数在 Node 运行时里跑，语法错误只在部署后才暴露 —— 这里提前拦。
     上传粒度 = 单函数目录，所以跨目录 require 也一并查（上传后必然失败）。 */
  const cfRoot = path.join(ROOT, 'cloudfunctions');
  if (fs.existsSync(cfRoot)) {
    fs.readdirSync(cfRoot).forEach((name) => {
      const dir = path.join(cfRoot, name);
      if (!fs.statSync(dir).isDirectory()) return;
      // __tests__ 是集成测试目录，不是云函数，跳过
      if (name === '__tests__' || !fs.existsSync(path.join(dir, 'index.js'))) return;
      const idx = path.join(dir, 'index.js');
      const pkg = path.join(dir, 'package.json');
      check(fs.existsSync(idx), `cloudfunctions/${name}/index.js missing`);
      check(fs.existsSync(pkg), `cloudfunctions/${name}/package.json missing`);
      if (fs.existsSync(idx)) {
        try { cp.execSync(`"C:/Users/chenzc/.workbuddy/binaries/node/versions/22.22.2/node.exe" --check "${idx}"`, { stdio: 'pipe' }); }
        catch (e) { errors.push(`云函数 ${name} JS 语法错误: ` + e.stderr.toString().split('\n')[0]); }
        const src = fs.readFileSync(idx, 'utf8');
        const m = /require\(\s*['"](\.[^'"]+)['"]\s*\)/.exec(src);
        // 同目录相对 require 合法（随函数目录一起上传）；真跨目录（../ 或不存在的文件）才拦
        const relOk = m && m[1].indexOf('..') !== 0 && fs.existsSync(path.join(dir, m[1]));
        if (m && !relOk) errors.push(`云函数 ${name} 出现跨目录 require("${m[1]}")：上传粒度为单函数目录，部署后必失败`);
      }
      if (fs.existsSync(pkg)) {
        try {
          const pj = JSON.parse(fs.readFileSync(pkg, 'utf8'));
          if (!pj.dependencies || !pj.dependencies['wx-server-sdk']) errors.push(`云函数 ${name}/package.json 缺少 wx-server-sdk 依赖`);
        } catch (e) { errors.push(`云函数 ${name}/package.json 解析失败: ` + e.message); }
      }
    });
  } else {
    warns.push('cloudfunctions/ 不存在：后端未随仓库提交（本地开发可忽略，发布前须部署）');
  }

  /* ========== 6c) 发布就绪检查（v4：包体 / CDN / 字体） ==========
     主包 ≤ 2MB 是微信硬上限。字体（1.48MB）必须走 CDN（微信禁用本地 @font-face），
     已通过 assets/fonts 进 packOptions.ignore 解决；封面视频（约 0.5MB）默认留本地，
     字体移出后主包 ≈ 1.83MB 仍 < 2MB，故视频不必上 CDN（离线也能播封面）。 */
  try {
    const cfg = require(path.join(ROOT, 'utils', 'config.js'));
    // packOptions.ignore 官方规范位置是 app.json（随代码仓库提交）；
    // 老工程可能放在 project.config.json，两者合并，app.json 优先。
    const ignored = new Set();
    for (const f of ['app.json', 'project.config.json']) {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
        ((j.packOptions && j.packOptions.ignore) || []).forEach((x) => ignored.add(x.value));
      } catch (e) { /* 读不到的配置文件忽略 */ }
    }
    if (!ignored.has('assets/fonts')) {
      warns.push('发布就绪：assets/fonts 未加入 packOptions.ignore —— 微信禁用本地 @font-face，1.48MB 字体属无效体积且会撑爆主包；务必 ignore 并改用 ASSETS.fontUrl 网络字体');
    }
    if (!cfg.ASSETS || !cfg.ASSETS.fontUrl) {
      warns.push('发布就绪：ASSETS.fontUrl 未配置 —— 标题字回退系统字体（设计稿圆体未生效，需托管 ZCOOLKuaiLe ttf 到 CDN）');
    }
    if (cfg.PRODUCT && (cfg.PRODUCT.subscribeTmplIds || []).some((t) => /_TMPL_ID$/.test(t))) {
      warns.push('发布就绪：订阅消息模板 ID 仍为占位符 —— 云端下发会返回 TMPL_NOT_CONFIGURED（申请步骤见 BACKEND.md）');
    }
    if (cfg.FEATURES && cfg.FEATURES.debugLog) {
      warns.push('发布就绪：FEATURES.debugLog 仍为 true —— 真机控制台会打印内部状态，发布前须置 false');
    }
  } catch (e) { warns.push('发布就绪检查跳过：config.js 读取失败 ' + e.message); }

  /* ========== 7) design-guard：R1 裸 hex / R2 emoji（移植自 timo-app） ==========
     设计契约见 timo-app/docs/DESIGN-SOWII.md。
     - R1：颜色必须走 design token（CSS 变量），不允许在 wxss/wxml 里写裸 #rrggbb。
       例外：app.wxss 自身（token 定义处）+ 注释 / 字符串 / URL 锚点。
     - R2：内容里禁止出现 emoji 字符（包括 ✓ ✔ ✗ ✘ 等常见勾叉），
           用内联 SVG / icon 组件替代。
     此处只做"硬编码扫描"，不评判美观 —— 真正品味靠人工 review，但先把规则立住。 */
  if (app) {
    const HEX_RE = /#[0-9a-fA-F]{3,8}\b/g;
    const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2700}-\u{27BF}\u{1F000}-\u{1F9FF}]/u;
    // 允许的 token：app.wxss 已声明的 CSS 变量值（即真正的设计色），以及白/黑等基础色
    const allowedHex = new Set([
      '#131710','#1D2317','#252D1D','#9CBE79','#5C7B4A','#E08B4F','#F6C96A',
      '#F2F4EC','#A3AD98','#6E7A65','#F6F8F0',
      '#F5EFE0','#FFFBF2','#EDE3CE','#E2D6BC',
      '#3B352B','#6E6656','#9C9383',
      '#6B7B4F','#4C5A38','#DEE3C7',
      '#C97B4A','#F3DCC6',
      '#F9F1DC','#26231C',
      '#000','#fff','#FFF','#000000','#FFFFFF','#2B3A22',
    ]);
    const designIssues = [];
    function scanBareHex(file, label) {
      if (!fs.existsSync(file)) return;
      const s = fs.readFileSync(file, 'utf8');
      let m;
      const stripped = s
        .replace(/\/\*[\s\S]*?\*\//g, '')  // 块注释
        .replace(/\/\/[^\n]*/g, '')         // 行注释
        .replace(/"[^"]*"/g, '""')          // 字符串
        .replace(/'[^']*'/g, "''")
        .replace(/url\([^)]*\)/g, 'url()');  // url(...) 锚点里也可能有 hex
      HEX_RE.lastIndex = 0;
      while ((m = HEX_RE.exec(stripped))) {
        const h = m[0].toUpperCase();
        if (!allowedHex.has(h) && !allowedHex.has(m[0])) {
          // app.wxss 是 token 定义点，必然出现裸 hex，不报错
          if (file.endsWith('app.wxss')) continue;
          designIssues.push(`${label}: R1 裸 hex ${m[0]}（应改用 var(--xxx)）`);
        }
      }
    }
    function scanEmoji(file, label) {
      if (!fs.existsSync(file)) return;
      const s = fs.readFileSync(file, 'utf8');
      // 去掉 SVG data URI（已自包含的图标不参与检查）
      const cleaned = s.replace(/data:image\/svg\+xml[^"'<>]+/g, '');
      const m = cleaned.match(EMOJI_RE);
      if (m) designIssues.push(`${label}: R2 出现 emoji/裸符号 "${m[0]}"（应改用 icon 组件 / SVG）`);
    }
    const allPages = collectAllPages(app);
    allPages.forEach((p) => {
      scanBareHex(path.join(ROOT, p + '.wxss'), 'page ' + p);
      scanEmoji(path.join(ROOT, p + '.wxml'), 'page ' + p);
    });
    COMPONENTS.forEach((c) => {
      scanBareHex(path.join(ROOT, 'components', c, 'index.wxss'), 'component ' + c);
      scanEmoji(path.join(ROOT, 'components', c, 'index.wxml'), 'component ' + c);
    });
    scanBareHex(path.join(ROOT, 'app.wxss'), 'app.wxss');
    // 设计类问题不直接卡红线，先在报告里列出 —— 由人决定
    if (designIssues.length) warns.push.apply(warns, designIssues);
  }
}

console.log('=== VALIDATION ===');
console.log('errors:', errors.length);
errors.slice(0, 60).forEach((e) => console.log('  ERR:', e));
console.log('warns:', warns.length);
warns.slice(0, 20).forEach((w) => console.log('  WARN:', w));
console.log('design-guard R1/R2:', warns.filter((w) => /R1|R2/.test(w)).length, '处（不阻塞）');
console.log(errors.length === 0 ? 'ALL GOOD' : 'HAS ERRORS');
