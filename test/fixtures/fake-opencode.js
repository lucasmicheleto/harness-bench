#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--version')) {
  console.log('fake-opencode 0.0.0');
  process.exit(0);
}

const logFile = process.env.FAKE_OPENCODE_LOG;
if (logFile) {
  const files = fs.readdirSync(process.cwd(), { recursive: true }).map(String).sort();
  fs.writeFileSync(logFile, JSON.stringify({
    argv: args,
    cwd: process.cwd(),
    env: {
      HOME: process.env.HOME,
      USERPROFILE: process.env.USERPROFILE,
      XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
      XDG_CACHE_HOME: process.env.XDG_CACHE_HOME,
      XDG_STATE_HOME: process.env.XDG_STATE_HOME,
      XDG_DATA_HOME: process.env.XDG_DATA_HOME,
      OPENCODE_DISABLE_CLAUDE_CODE: process.env.OPENCODE_DISABLE_CLAUDE_CODE,
      OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: process.env.OPENCODE_DISABLE_CLAUDE_CODE_PROMPT,
      FAKE_OPENCODE_LOG: process.env.FAKE_OPENCODE_LOG || null,
    },
    agentsMd: fs.existsSync(path.join(process.cwd(), 'AGENTS.md')),
    files,
    isolatedConfig: (() => {
      try {
        return fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME || '', 'opencode', 'opencode.json'), 'utf8');
      } catch {
        return null;
      }
    })(),
  }, null, 2), 'utf8');
}

const sleepMs = Number(process.env.FAKE_OPENCODE_SLEEP_MS || 0);
if (sleepMs > 0) await new Promise((resolve) => setTimeout(resolve, sleepMs));
if (process.env.FAKE_OPENCODE_FAIL === '1') {
  console.error('fake opencode failure');
  process.exit(3);
}

const slugifySource = `export function slugify(input, options = {}) {
  if (typeof input !== 'string') throw new TypeError('input must be a string');
  const separator = options.separator === undefined ? '-' : String(options.separator);
  const normalized = input.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
  const esc = separator.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
  let out = normalized.replace(/[^a-z0-9]+/g, () => separator);
  if (separator) {
    out = out.replace(new RegExp('^(' + esc + ')+|(' + esc + ')+$', 'g'), '');
    out = out.replace(new RegExp('(' + esc + ')+', 'g'), separator);
  } else {
    out = out.replace(/[^a-z0-9]/g, '');
  }
  if (Number.isFinite(options.maxLength) && options.maxLength > 0) {
    out = out.slice(0, options.maxLength);
    while (separator && out.endsWith(separator)) out = out.slice(0, -separator.length);
  }
  return out;
}
`;
fs.mkdirSync(path.join(process.cwd(), 'src'), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), 'src', 'slugify.js'), slugifySource, 'utf8');

const now = Date.now();
const emit = (ev) => console.log(JSON.stringify(ev));
const totalSteps = Math.max(1, Number(process.env.FAKE_OPENCODE_STEPS || 1));
for (let i = 1; i <= totalSteps; i++) {
  const msgId = `m${i}`;
  const base = now + (i - 1) * 100;
  emit({ type: 'step_start', timestamp: base, sessionID: 'ses_fake', part: { messageID: msgId, type: 'step-start' } });
  const toolInput = process.env.FAKE_OPENCODE_VARY_INPUT === '1' ? { filePath: `src/slugify-${i}.js` } : { filePath: 'src/slugify.js' };
  emit({ type: 'tool_use', timestamp: base + 10, sessionID: 'ses_fake', part: { messageID: msgId, type: 'tool', tool: process.env.FAKE_OPENCODE_TOOL || 'write', state: { status: 'completed', input: toolInput } } });
  emit({ type: 'text', timestamp: base + 20, sessionID: 'ses_fake', part: { messageID: msgId, type: 'text', text: i === totalSteps ? 'Implemented.' : `Step ${i}` } });
  emit({ type: 'step_finish', timestamp: base + 30, sessionID: 'ses_fake', part: { messageID: msgId, type: 'step-finish', reason: i === totalSteps ? 'stop' : 'tool-calls', cost: 0.001, tokens: { input: 100, output: 20, reasoning: 5, cache: { read: 50, write: 10 } } } });
}
