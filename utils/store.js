// 苔米 Timo · 轻量状态广播（小程序版）
// 替代品：RN 的 bump() / useStore。这里用极简发布订阅。
let listeners = [];
let initialized = false;

function subscribe(fn) {
  listeners.push(fn);
  return function () { listeners = listeners.filter((f) => f !== fn); };
}

// 通知所有订阅者重渲染
function bump() {
  listeners.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
}

function markInitialized() { initialized = true; }
function isInitialized() { return initialized; }

module.exports = { subscribe, bump, markInitialized, isInitialized };
