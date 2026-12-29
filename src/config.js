import path from 'node:path';
import { ROOT_DIR, exists, readJson } from './util.js';

export const COMPONENTS = ['instructions', 'skills', 'agents', 'rules'];

export const DEFAULTS = {
  models: ['opencode/deepseek-v4.1-flash-free'],
  baselineProfile: 'baseline',
  reps: 1,
  timeoutMs: 300000,
  maxSteps: 0,
  maxToolCalls: 0,
};

export async function loadConfig(rootDir = ROOT_DIR) {
  const configPath = path.join(rootDir, 'harness-bench.config.json');
  if (await exists(configPath)) {
    const fileCfg = await readJson(configPath);
    let models = DEFAULTS.models;
    if (Array.isArray(fileCfg.models)) {
      models = fileCfg.models;
    } else if (typeof fileCfg.model === 'string') {
      models = [fileCfg.model];
    }
    let baselineProfile = DEFAULTS.baselineProfile;
    if (fileCfg.baselineProfile && typeof fileCfg.baselineProfile === 'string') {
      baselineProfile = fileCfg.baselineProfile;
    }
    let reps = DEFAULTS.reps;
    if (typeof fileCfg.reps === 'number' && fileCfg.reps > 0) {
      reps = fileCfg.reps;
    }
    let timeoutMs = DEFAULTS.timeoutMs;
    if (typeof fileCfg.timeoutMs === 'number' && fileCfg.timeoutMs > 0) {
      timeoutMs = fileCfg.timeoutMs;
    }
    let maxSteps = DEFAULTS.maxSteps;
    if (Number.isInteger(fileCfg.maxSteps) && fileCfg.maxSteps >= 0) {
      maxSteps = fileCfg.maxSteps;
    }
    let maxToolCalls = DEFAULTS.maxToolCalls;
    if (Number.isInteger(fileCfg.maxToolCalls) && fileCfg.maxToolCalls >= 0) {
      maxToolCalls = fileCfg.maxToolCalls;
    }
    return {
      rootDir,
      tasksDir: path.join(rootDir, 'tasks'),
      profilesDir: path.join(rootDir, 'profiles'),
      resultsDir: path.join(rootDir, '.harness-bench', 'results'),
      models,
      baselineProfile,
      reps,
      timeoutMs,
      maxSteps,
      maxToolCalls,
    };
  }
  return {
    rootDir,
    tasksDir: path.join(rootDir, 'tasks'),
    profilesDir: path.join(rootDir, 'profiles'),
    resultsDir: path.join(rootDir, '.harness-bench', 'results'),
    models: DEFAULTS.models,
    baselineProfile: DEFAULTS.baselineProfile,
    reps: DEFAULTS.reps,
    timeoutMs: DEFAULTS.timeoutMs,
    maxSteps: DEFAULTS.maxSteps,
    maxToolCalls: DEFAULTS.maxToolCalls,
  };
}
