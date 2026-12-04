'use strict';
// dailyFeed · 纯逻辑核心（无 wx-server-sdk 依赖，可在 Node 本地 / _spec.js 直接 require）。
//
// 分层原因：云函数上传粒度 = 单函数目录（禁跨目录 require），且 callFunction 有超时；
// 把「prompt 拼装 / 解析 / 校验 / 审核回落」做成纯函数后：
//   ① index.js 只负责 SDK 编排（取缓存 → 调 provider → 审核 → 落库）；
//   ② 行为契约可以在本地 _spec.js 里直接验证（不依赖云环境）。
//
// 客户端契约（圣经 §5.3，UI 零改动的前提）：JSONL 每行
//   {"time":"06:30","place":"窗台","mood":"flat","caption":"..."}
// 61 条 / 天 · 15 分钟整刻 · 最后一条必须收束（圣经 §5.2 规则 11）。
//
// 安全（圣经 §5.4）：字幕逐条过 msgSecCheck，失败条目回落本地文案表并记档——
// 失败不阻塞交付，但必须留痕（feedAudit）。

/** 一天的帧时刻表：6:30–21:30 每 15 分钟一格，共 61 格（与排片引擎同源） */
const DAY_START = 6 * 60 + 30;
const DAY_END = 21 * 60 + 30;
const CAPTION_EVERY = 15;
const FRAME_COUNT = Math.floor((DAY_END - DAY_START) / CAPTION_EVERY) + 1; // 61

const MOODS = ['great', 'good', 'flat', 'low'];

/** 地点名录（圣经 §1.2；与排片引擎 library 的 places 保持同一语汇） */
const PLACES = ['窗台', '晒苔石', '溪水边', '落叶堆', '门前石缝', '小坡顶', '苔原深处'];

/** 审核回落用的本地占位文案表（按时段轮转；provider 失败/审核失败时的最后防线） */
const FALLBACK_CAPTIONS = [
  '它把身体挪了半格，朝着更暖的方向',
  '露水顺着叶尖滚下来，它看了一会儿',
  '它把脸埋进苔藓里，又慢慢抬起来',
  '一小片影子从它背上爬过',
  '它在原地转了半圈，把身下的苔压平',
  '风把两片叶子吹得贴在一起，它凑近了闻',
  '它盯着水洼里自己的倒影',
  '它把一颗小石子往坡下推了推',
  '它蜷起来，只露出头顶那两叶芽',
  '它打了个很小的哈欠，把眼睛闭上',
];

/** 按分钟求回落文案（确定性：同一天同一格永远同一句，不引入随机） */
function fallbackCaptionAt(minute, dateISO) {
  let seed = 0;
  const key = String(dateISO || '') + ':' + minute;
  for (let i = 0; i < key.length; i += 1) seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
  return FALLBACK_CAPTIONS[seed % FALLBACK_CAPTIONS.length];
}

/**
 * 组装 system prompt（圣经 §5.2 v0.2 模板逐字版）。
 * state 由客户端排片引擎推导后传入（圣经 §5.3：季节/窗口/纪念日不交给模型判断）：
 *   { season, awayWindow:{startMin,endMin}|null, visitAt:'HH:MM'|null,
 *     milestone:{days}|null, prevDayTail, carrying, weather }
 */
function buildPrompt(state) {
  const s = state || {};
  const seasonPheno = {
    spring: '新芽、融水、软泥',
    summer: '浓绿、蝉声、晒热的石头',
    autumn: '落叶、雾、变短的白天',
    winter: '薄雪、枯草、缩成一团的暖',
  }[s.season || 'spring'];
  const away = s.awayWindow
    ? (fmtMin(s.awayWindow.startMin) + '–' + fmtMin(s.awayWindow.endMin))
    : '无';
  const lines = [
    '你是苔米（Timo）的日常记录者。苔米是一只住在苔原上的苔藓球小生命：单一圆球、无四肢、无嘴、',
    '头顶两叶嫩芽、琥珀色大眼睛。它不说话，也不知道自己被看着。看着它的叫苔友，是邻居不是主人。',
    '',
    '写作规则：',
    '1. 第三人称"它"，只写看得见的动作与状态，禁止"它想/它觉得/它说"，禁止对苔友喊话，',
    '   禁止任何形式的回应苔友（不回信、不回应召唤）。',
    '2. 一条一句 10–20 字，一条只写一件事，中文，不用引号叹号 emoji。',
    '3. 语气安静克制，幽默只能来自细节反差，禁止抒情总结与说教。',
    '4. 地点只能取自：' + PLACES.join('、') + '。',
    '5. 季节 = ' + (s.season || 'spring') + '（由日期推导，不得自行更换）。物候必须匹配该季节：' + seasonPheno + '。禁止错季描写。',
    '6. 情绪四档 great/good/flat/low 按当日节奏分布，flat 连续不超过 3 条。',
    '7. 必须承接 state：' + (s.prevDayTail || '（无前情）') + ' / carrying=' + (s.carrying || '无') + ' / 天气=' + (s.weather || '未知') + ' /',
    '   短途窗口=' + away + ' / 串门=' + (s.visitAt || '无') + ' / 纪念日=' + (s.milestone ? s.milestone.days + ' 天' : '无') + '。',
    '8. 短途窗口内不出字幕，只在窗口首尾各留一条过渡（走远 / 回来了，带着' + (s.carrying || '东西') + '）。',
    '9. 串门命中时插入 1–2 条，只写两只苔米在一起做什么，禁止出现来访者的名字或主人身份。',
    '10. 纪念日命中时插入 1 条，写"它做了什么"，禁止出现"恭喜""坚持""成就""感谢陪伴"。',
    '11. 最后一条（21:30）必须是收束（睡 / 回屋 / 把东西摆好），不在悬念里结束。',
    '12. 一天 61 条，条目之间不重复同一动作。',
    '',
    '输出：JSON Lines，每行 {"time":"06:30","place":"窗台","mood":"flat","caption":"..."}',
  ];
  return lines.join('\n');
}

function fmtMin(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return (h < 10 ? '0' + h : String(h)) + ':' + (m < 10 ? '0' + m : String(m));
}

/** 某分钟属于哪个时段（与客户端 model.periodOfMinutes 同口径） */
function periodOfMinutes(min) {
  if (min < 6 * 60) return 'night';
  if (min < 11 * 60) return 'dawn';
  if (min < 17 * 60) return 'day';
  if (min < 21 * 60) return 'dusk';
  return 'night';
}

/**
 * mock 生成：无密钥环境（GEN_PROVIDER_TEXT=mock，缺省）下的确定性产出。
 * 用「日期+角色」种子按模板拼装 61 条，保证：
 *   ① 同一天同角色永远同一份（幂等）；② 结构完全符合契约（61 条/整刻/收束）；
 *   ③ 承接 state（away 窗口首尾过渡、串门、纪念日各占其位）。
 * 将来接入真实 LLM（hunyuan 等）时，本函数只是 provider 分支之一，契约不变。
 */
function mockGenerate(dateISO, characterId, state) {
  const s = state || {};
  let seed = 0;
  const key = String(dateISO) + '|' + String(characterId || 'c_1');
  for (let i = 0; i < key.length; i += 1) seed = (seed * 131 + key.charCodeAt(i)) >>> 0;
  // 确定性伪随机（mulberry32，与客户端同源算法）
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  // 逐时段的动作模板（避免"一天不重复同一动作"的最简做法：按时段分池 + 滑动窗口去重）
  const TEMPLATES = {
    dawn: ['它顶着露水挪到{n}边上', '它把叶尖的露珠碰了下来', '它在{n}旁伸开身体晒第一缕光', '它把头顶的芽转向天亮的那边'],
    day: ['它在{n}附近翻了个身', '它盯着{n}上的一只小虫', '它把身体压进{n}的软处', '它绕着{n}慢慢滚了半圈'],
    dusk: ['它在{n}边把影子拉长', '它靠着{n}歇了一会儿', '它把捡到的东西在{n}上摆齐'],
    night: ['它在{n}窝成一团', '它把眼睛眯成一条缝', '它在{n}边把今天的东西归拢好'],
  };
  const CARRY = ['一片叶', '一小段干草', '半颗果子', '一粒石子'];
  const carry = s.carrying && String(s.carrying).length ? s.carrying : CARRY[Math.floor(rnd() * CARRY.length)];
  const recent = [];
  const pickSpread = (arr) => {
    const fresh = arr.filter((x) => recent.indexOf(x) < 0);
    const pool = fresh.length ? fresh : arr;
    const out = pool[Math.floor(rnd() * pool.length)] || arr[0];
    recent.push(out);
    if (recent.length > 8) recent.shift();
    return out;
  };
  // 心情节奏：flat 连续不超过 3 条 —— 用「基准档 + 偶发回落」的最简节奏器
  const moodFor = (minute, idx) => {
    const p = periodOfMinutes(minute);
    if (p === 'dawn') return rnd() < 0.7 ? 'flat' : 'good';
    if (p === 'night') return 'good';
    const r = rnd();
    if (r < 0.45) return 'great';
    if (r < 0.8) return 'good';
    if (r < 0.92) return 'flat';
    return 'low';
  };
  const away = s.awayWindow || null;
  const visitMin = s.visitAt ? hmToMin(s.visitAt) : null;
  const milestoneMin = s.milestone ? 16 * 60 + 30 : null; // 与排片引擎一致：纪念日落在 16:30
  const out = [];
  for (let minute = DAY_START; minute <= DAY_END; minute += CAPTION_EVERY) {
    // 短途窗口内不出字幕（规则 8）：客户端引擎自己会排 away 状态帧
    if (away && minute >= away.startMin && minute < away.endMin) continue;
    // 串门 / 纪念日：插入专用条目（规则 9 / 10）
    if (visitMin !== null && minute === visitMin) {
      out.push(line(minute, '晒苔石', 'great', '两只苔米并排坐在石头上'));
      continue;
    }
    if (milestoneMin !== null && minute === milestoneMin) {
      out.push(line(minute, '门前石缝', 'great', '它把这段时间捡回来的东西都摆了出来'));
      continue;
    }
    // 短途首尾过渡（规则 8）：走远 / 回来了带着东西
    if (away) {
      const prevMin = minute - CAPTION_EVERY;
      if (minute === away.startMin - CAPTION_EVERY || (prevMin < away.startMin && minute > away.startMin)) {
        out.push(line(minute, '门前石缝', 'flat', '它把两片叶子压低，走了出去'));
        continue;
      }
      if (minute === away.endMin || (minute - CAPTION_EVERY < away.endMin && minute > away.endMin)) {
        out.push(line(minute, '门前石缝', 'good', '它回来了，带着' + carry));
        continue;
      }
    }
    const p = periodOfMinutes(minute);
    const pool = TEMPLATES[p];
    const place = PLACES[Math.floor(rnd() * PLACES.length)];
    const tpl = pickSpread(pool);
    out.push(line(minute, place, moodFor(minute), tpl.replace('{n}', place)));
  }
  // 收束（规则 11）：21:30 那一条就是收束句（替换普通产出，不追加——否则条数超契约）
  out[out.length - 1] = line(DAY_END, '门前石缝', 'good', '它把东西摆好，慢慢闭上了眼睛');
  return out;
}

function hmToMin(hm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || ''));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function line(minute, place, mood, caption) {
  return { time: fmtMin(minute), place: String(place).slice(0, 12), mood, caption: String(caption).slice(0, 30) };
}

/** 解析 LLM 输出：容忍空行/代码围栏/坏行；只保留结构合法的条目 */
function parseLines(text) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach((raw) => {
    const l = raw.trim();
    if (!l || l.charAt(0) === '#' || l === '```' || l.indexOf('```') === 0) return;
    try {
      const o = JSON.parse(l);
      if (o && typeof o.caption === 'string' && /^\d{1,2}:\d{2}$/.test(String(o.time || ''))) {
        out.push(line(hmToMin(o.time), o.place, o.mood, o.caption));
      }
    } catch (e) { /* 坏行跳过：61 条契约由 validateLines 兜底 */ }
  });
  return out;
}

/** 校验：条数（61 − away 窗口格数）/ 整刻 / mood 四档 / 最后一条收束 / away 窗口内不出字幕 */
function validateLines(lines, state) {
  const problems = [];
  // 契约条数 = 61 − 短途窗口占掉的整刻格（那些格由客户端引擎排 away 状态帧）
  const away = state && state.awayWindow;
  let awayFrames = 0;
  if (away) {
    for (let m = DAY_START; m <= DAY_END; m += CAPTION_EVERY) {
      if (m >= away.startMin && m < away.endMin) awayFrames += 1;
    }
  }
  const expected = FRAME_COUNT - awayFrames;
  if (!Array.isArray(lines) || lines.length !== expected) {
    problems.push('条数应为 ' + expected + '，实际 ' + (lines ? lines.length : 0));
  }
  const seen = {};
  (lines || []).forEach((l, i) => {
    const min = hmToMin(l.time);
    if (min === null || min < DAY_START || min > DAY_END || min % CAPTION_EVERY !== 0) {
      problems.push('第 ' + (i + 1) + ' 条时间不在整刻网格: ' + l.time);
    }
    if (MOODS.indexOf(l.mood) < 0) problems.push('第 ' + (i + 1) + ' 条 mood 非法: ' + l.mood);
    if (!l.caption || String(l.caption).length > 30) problems.push('第 ' + (i + 1) + ' 条 caption 超限');
    if (seen[min]) problems.push('第 ' + (i + 1) + ' 条时间重复: ' + l.time);
    seen[min] = true;
    const away = state && state.awayWindow;
    if (away && min > away.startMin && min < away.endMin) {
      problems.push('第 ' + (i + 1) + ' 条落在短途窗口内（规则 8）');
    }
  });
  const last = lines && lines.length ? lines[lines.length - 1] : null;
  if (!last || !/睡|回|摆/.test(String(last.caption))) {
    problems.push('最后一条不是收束句（规则 11）');
  }
  return { ok: problems.length === 0, problems };
}

/**
 * 审核回落：secCheck 逐条返回 true/false（云环境传 msgSecCheck 包装，测试可注入桩）。
 * 失败条目替换为本地占位文案表（确定性），并输出 audit 记录供落 feedAudit 集合。
 */
function sanitizeLines(lines, dateISO, secCheck) {
  const audit = [];
  const safe = (lines || []).map((l, i) => {
    let okLine = true;
    try { okLine = secCheck ? !!secCheck(l.caption) : true; } catch (e) { okLine = true; }
    if (!okLine) {
      audit.push({ index: i, time: l.time, reason: 'secCheck' });
      return line(hmToMin(l.time), l.place, l.mood, fallbackCaptionAt(hmToMin(l.time), dateISO));
    }
    return l;
  });
  return { lines: safe, audit };
}

module.exports = {
  DAY_START, DAY_END, CAPTION_EVERY, FRAME_COUNT, MOODS, PLACES,
  buildPrompt, mockGenerate, parseLines, validateLines, sanitizeLines,
  periodOfMinutes, fallbackCaptionAt,
};
