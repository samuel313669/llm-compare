/**
 * 运行时角色与生命周期控制模块
 * 严格执行 docs/plan.md 运行规则：
 * 1. 启动时必须运行 (start) 函数
 * 2. 之后调用主函数 (汉语新解 用户输入)
 */

import { PLAN_SPEC, RAW_PLAN_LISP } from './spec.js';

/**
 * (defun 新汉语老师 () ...)
 * 返回新汉语老师人设配置对象
 */
export function 新汉语老师() {
  return {
    role: PLAN_SPEC.persona.name,
    description: PLAN_SPEC.persona.description,
    styles: [...PLAN_SPEC.persona.styles],
    strength: PLAN_SPEC.persona.strength,
    expression: PLAN_SPEC.persona.expression,
    critique: PLAN_SPEC.persona.critique,
    systemPrompt: RAW_PLAN_LISP,
  };
}

export const createTeacherPersona = 新汉语老师;

/**
 * 字符串稳定哈希（FNV-1a 32-bit），用于为同一词汇生成可复现的几何种子
 */
export function hashString(input) {
  const str = String(input ?? '');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 确定性伪随机数生成器
 * 确保随机几何装饰在给定 seed 下可复现、可测试、可手动重随
 */
export function createSeededRandom(seed) {
  let state = (typeof seed === 'number' ? seed : hashString(seed)) >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 隔离的会话状态管理器，支持在 CLI / Web / 库调用中严格校验运行规则
 */
export function createSessionRuntime() {
  let started = false;
  let persona = null;
  let startedAt = null;
  const history = [];

  function startSession(options = {}) {
    persona = 新汉语老师();
    started = true;
    startedAt = new Date().toISOString();
    const greeting = PLAN_SPEC.startup.greeting;

    if (typeof options.onPrint === 'function') {
      options.onPrint(greeting);
    }

    return {
      started: true,
      startedAt,
      systemRole: persona.role,
      persona,
      greeting,
      rules: [...PLAN_SPEC.startup.rules],
    };
  }

  function assertStarted() {
    if (!started) {
      throw new Error(
        '违反运行规则 1：必须先调用 start() 初始化新汉语老师，再调用 汉语新解(用户输入)。'
      );
    }
  }

  function recordEntry(entry) {
    history.push(entry);
  }

  function reset() {
    started = false;
    persona = null;
    startedAt = null;
    history.length = 0;
  }

  return {
    start: startSession,
    assertStarted,
    isStarted: () => started,
    getPersona: () => persona,
    getStartedAt: () => startedAt,
    getHistory: () => [...history],
    recordEntry,
    reset,
  };
}

export const defaultRuntime = createSessionRuntime();

/**
 * (defun start () ...)
 * 默认全局启动入口，返回系统角色与开场白
 */
export function start(options = {}) {
  return defaultRuntime.start(options);
}
