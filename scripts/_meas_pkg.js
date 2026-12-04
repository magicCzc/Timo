const fs = require('fs');
const path = require('path');

const IGNORE_DIRS = new Set([
  'package-specs', 'assets/fonts',
  '.git', 'node_modules', '.workbuddy', 'cloudfunctions', 'scripts'
]);
const IGNORE_FILES = new Set([
  '_spec.js', '_validate.js', '_audit.js',
  'BACKEND.md', 'DESIGN-SOWII.md',
  'package.json', 'project.private.config.json', '.gitignore'
]);

let bytes = 0, n = 0;
function walk(d) {
  let ents;
  try { ents = fs.readdirSync(d); } catch (e) { return; }
  for (const f of ents) {
    const fp = path.join(d, f);
    let st;
    try { st = fs.statSync(fp); } catch (e) { continue; }
    const rel = path.relative('.', fp).split(path.sep).join('/');
    if (st.isDirectory()) {
      if (IGNORE_DIRS.has(rel)) continue;
      walk(fp);
    } else {
      if (IGNORE_FILES.has(f)) continue;
      bytes += st.size; n++;
    }
  }
}
walk('.');
console.log('上传主包（含 packOptions 忽略效果）≈ ' + (bytes / 1024 / 1024).toFixed(2) + ' MB  文件数 ' + n);
console.log('微信主包上限 2.00 MB → ' + (bytes <= 2 * 1024 * 1024 ? '达标 ✓' : '超限 ✗'));
