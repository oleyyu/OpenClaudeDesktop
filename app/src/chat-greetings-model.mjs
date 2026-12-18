// Official Claude Desktop Chat / Cowork home greeting pools (unpacked from Claude Desktop 19.28495.1
// `static-composer-greeting-data-v2` bootstrap `personalized_greeting` entries: `chat`, `chat_hello`, `chat_question`).
//
// Produces the exact `{ surface: "chat", locale, days: [{ day, slots: [{ until, text }] }], default_slots }` schema
// consumed by `generated/home-chat-cowork/shared-23.mjs` (`Hb` / `useChatGreeting`).

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const GENERIC_NAMES = new Set(['local', 'user', 'account', 'claude', 'openclaude', 'deepseek', 'codex', 'default']);

const CORE_COFFEE_LABELS = {
  antigravity: 'Gemini',
  deepseek: 'DeepSeek',
  opencode: 'Code',
  codex: 'GPT',
};

/** Resolve the companion label for "Coffee and {companion} time?" from the active core. */
export function greetingCoffeeCompanion(core) {
  const raw = typeof core === 'string'
    ? core
    : (core?.id || core?.engine || core?.assistant || core?.name || '');
  const key = String(raw).trim().toLowerCase();
  if (key.includes('antigravity') || key.includes('gemini')) return CORE_COFFEE_LABELS.antigravity;
  if (key.includes('deepseek')) return CORE_COFFEE_LABELS.deepseek;
  if (key.includes('opencode')) return CORE_COFFEE_LABELS.opencode;
  if (key.includes('codex')) return CORE_COFFEE_LABELS.codex;
  const fallback = typeof core === 'object' && core ? (core.assistant || core.name) : raw;
  return typeof fallback === 'string' && fallback.trim() ? fallback.trim() : 'Claude';
}

/** Extract a clean first name for personalized greetings, or '' when absent / email / placeholder. */
export function greetingFirstName(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean || clean.includes('@')) return '';
  const first = clean.split(/\s+/)[0] || '';
  if (!first || GENERIC_NAMES.has(first.toLowerCase())) return '';
  return first;
}

const EN_POOLS = {
  lateNight: [
    () => 'It’s a late-night jam session.',
    () => 'Hello, night owl',
    () => 'What shall we think through?',
    () => 'Moonlit chat?',
    (n) => (n ? `Up late, ${n}?` : 'Up late?'),
    (n) => (n ? `Hey, ${n}!` : 'You’re here!'),
  ],
  earlyMorning: [
    (n) => (n ? `Hey there, ${n}` : 'Hey there'),
    () => 'Hey, early bird',
    (n) => (n ? `Welcome, ${n}` : 'Welcome'),
    (_n, _dayIdx, companion) => `Coffee and ${companion} time?`,
    (n, dayIdx) => (n ? `Happy ${WEEKDAYS_EN[dayIdx]}, ${n}` : `Happy ${WEEKDAYS_EN[dayIdx]}`),
    (n) => (n ? `Good morning, ${n}` : 'Good morning'),
    (n, dayIdx) => ((dayIdx === 0 || dayIdx === 6)
      ? (n ? `Welcome to the weekend, ${n}` : 'Welcome to the weekend')
      : (n ? `Back at it, ${n}` : 'Back at it')),
  ],
  lateMorning: [
    (n) => (n ? `What’s cooking, ${n}?` : 'What’s cooking?'),
    (n) => (n ? `Hey there, ${n}` : 'Hey there'),
    (n) => (n ? `What are we thinking about, ${n}?` : 'What are we thinking about?'),
    (n, dayIdx) => (n ? `Happy ${WEEKDAYS_EN[dayIdx]}, ${n}` : `Happy ${WEEKDAYS_EN[dayIdx]}`),
    (n) => (n ? `Good morning, ${n}` : 'Good morning'),
    () => 'Where should we start?',
    () => 'What are we working on?',
  ],
  afternoon: [
    (n) => (n ? `Afternoon, ${n}` : 'Good afternoon'),
    () => 'Let’s noodle',
    (n) => (n ? `Back at it, ${n}` : 'Back at it'),
    (n) => (n ? `Good afternoon, ${n}` : 'Good afternoon'),
    () => 'What are we working on?',
    () => 'What’s on your mind?',
    () => 'How can I help you today?',
  ],
  evening: [
    (n) => (n ? `Evening, ${n}` : 'Good evening'),
    () => 'Evening, how are things?',
    (n) => (n ? `Good evening, ${n}` : 'Good evening'),
    () => 'Evening thoughts',
    () => 'What’s on your mind tonight?',
    () => 'Ready when you are',
    () => 'What can I help with?',
  ],
};

const ZH_POOLS = {
  lateNight: [
    () => '深夜灵感时刻',
    () => '夜猫子，你好',
    () => '今晚想梳理点什么？',
    () => '月色正好，聊聊？',
    (n) => (n ? `${n}，这么晚还没睡？` : '这么晚还没睡？'),
    (n) => (n ? `嗨，${n}！` : '很高兴见到你！'),
  ],
  earlyMorning: [
    (n) => (n ? `早上好，${n}` : '早上好'),
    () => '早起的鸟儿，你好',
    (n) => (n ? `欢迎回来，${n}` : '欢迎回来'),
    (_n, _dayIdx, companion) => `咖啡配 ${companion} 的时间？`,
    (n, dayIdx) => (n ? `${WEEKDAYS_ZH[dayIdx]}愉快，${n}` : `${WEEKDAYS_ZH[dayIdx]}愉快`),
    (n, dayIdx) => ((dayIdx === 0 || dayIdx === 6)
      ? (n ? `周末愉快，${n}` : '周末愉快')
      : (n ? `嗨，${n}` : '今天想从哪里开始？')),
  ],
  lateMorning: [
    (n) => (n ? `${n}，今天在忙些什么？` : '今天在忙些什么？'),
    (n) => (n ? `上午好，${n}` : '上午好'),
    (n) => (n ? `${n}，在思考什么呢？` : '在思考什么呢？'),
    (n, dayIdx) => (n ? `${WEEKDAYS_ZH[dayIdx]}愉快，${n}` : `${WEEKDAYS_ZH[dayIdx]}愉快`),
    () => '我们从哪里开始？',
    () => '今天一起做点什么？',
  ],
  afternoon: [
    (n) => (n ? `下午好，${n}` : '下午好'),
    () => '一起来头脑风暴吧',
    (n) => (n ? `继续加油，${n}` : '继续开工'),
    () => '现在在忙什么？',
    () => '有什么想法想聊聊？',
    () => '今天有什么可以帮到你？',
  ],
  evening: [
    (n) => (n ? `晚上好，${n}` : '晚上好'),
    () => '晚上好，今天过得怎么样？',
    () => '晚间的思绪',
    () => '今晚在想些什么？',
    () => '随时准备好了',
    () => '有什么可以帮到你？',
  ],
};

function pickFrom(pool, index, firstName, dayIdx, companion) {
  const fn = pool[((index % pool.length) + pool.length) % pool.length];
  return fn(firstName, dayIdx, companion);
}

let visitCounter = Math.floor(Math.random() * 997);

/** Advance the visit seed so each fresh Home visit cycles cleanly without repeating back-to-back. */
export function nextChatGreetingSeed() {
  visitCounter = (visitCounter + 1) % 100000;
  return visitCounter;
}

/**
 * Build an official `personalized_greeting` table (`surface: "chat"`) covering all 7 days × 6 time slots
 * (`until: 5, 9, 12, 18, 22, 24`) plus `default_slots`.
 */
export function buildOfficialChatGreetings({ name = '', core = null, locale = 'en-US', seed = 0 } = {}) {
  const firstName = greetingFirstName(name);
  const companion = greetingCoffeeCompanion(core);
  const pools = typeof locale === 'string' && locale.toLowerCase().startsWith('zh') ? ZH_POOLS : EN_POOLS;

  const makeSlots = (dayIdx, offset) => {
    const late = pickFrom(pools.lateNight, offset + dayIdx, firstName, dayIdx, companion);
    return [
      { until: 5, text: late },
      { until: 9, text: pickFrom(pools.earlyMorning, offset + dayIdx, firstName, dayIdx, companion) },
      { until: 12, text: pickFrom(pools.lateMorning, offset + dayIdx, firstName, dayIdx, companion) },
      { until: 18, text: pickFrom(pools.afternoon, offset + dayIdx, firstName, dayIdx, companion) },
      { until: 22, text: pickFrom(pools.evening, offset + dayIdx, firstName, dayIdx, companion) },
      { until: 24, text: late },
    ];
  };

  return [
    {
      surface: 'chat',
      locale,
      days: DAYS.map((day, dayIdx) => ({ day, slots: makeSlots(dayIdx, seed) })),
      default_slots: makeSlots(0, seed),
    },
  ];
}
