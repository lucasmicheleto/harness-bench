import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const EDIT_TOOLS = new Set(["write", "edit", "patch", "apply_patch"]);
const JAVASCRIPT_EXTENSIONS = new Set([".js", ".cjs", ".mjs"]);
const CHECK_TIMEOUT_MS = 5000;

const FORBIDDEN_PATTERNS = [
  { label: "eval(", pattern: /\beval\s*\(/ },
  { label: "new Function(", pattern: /\bnew\s+Function\s*\(/ },
  { label: "debugger", pattern: /\bdebugger\b/ },
];

const WARNING_PATTERNS = [
  { label: "TODO", pattern: /\bTODO\b/ },
  { label: "FIXME", pattern: /\bFIXME\b/ },
];

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative === "" || (
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function diagnosticText(check) {
  const output = [check.error?.message, check.stderr, check.stdout]
    .filter((value) => typeof value === "string" && value.trim())
    .join("\n")
    .trim();
  if (output) return output.split(/\r?\n/).slice(0, 6).join("\n").slice(0, 1200);
  if (check.signal) return `node --check stopped with signal ${check.signal}`;
  return `node --check exited with status ${check.status}`;
}

function appendDiagnostic(result, message) {
  const current = result && typeof result === "object" ? result : {};
  const content = current.content;
  if (Array.isArray(content)) {
    return { ...current, content: [...content, { type: "text", text: message }] };
  }
  if (typeof content === "string" && content) {
    return { ...current, content: `${content}\n\n${message}` };
  }
  return { ...current, content: message };
}

function findPatternIssues(text) {
  const issues = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lineNumber = index + 1;
    for (const { label, pattern } of FORBIDDEN_PATTERNS) {
      if (pattern.test(line)) {
        issues.push(`static-check: forbidden pattern "${label}" at line ${lineNumber}`);
      }
    }
    for (const { label, pattern } of WARNING_PATTERNS) {
      if (pattern.test(line)) {
        issues.push(`static-check: warning pattern "${label}" at line ${lineNumber}`);
      }
    }
  }
  return issues;
}

export async function checkEditedJavaScript(event, {
  workspace,
  nodeCommand = process.env.HARNESS_BENCH_NODE || "node",
  timeoutMs = CHECK_TIMEOUT_MS,
} = {}) {
  if (
    !event ||
    event.status !== "completed" ||
    !EDIT_TOOLS.has(event.tool) ||
    !workspace
  ) return null;

  const input = event.input && typeof event.input === "object" ? event.input : {};
  const requestedPath = [input.filePath, input.path, input.file]
    .find((value) => typeof value === "string" && value.trim());
  if (!requestedPath || !JAVASCRIPT_EXTENSIONS.has(path.extname(requestedPath).toLowerCase())) return null;

  const root = await fs.realpath(workspace);
  const candidate = path.resolve(root, requestedPath);
  if (!isWithin(root, candidate)) return null;

  let actualPath;
  try {
    actualPath = await fs.realpath(candidate);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
  if (!isWithin(root, actualPath)) return null;

  const relativePath = path.relative(root, actualPath).split(path.sep).join("/");
  const check = spawnSync(nodeCommand, ["--check", actualPath], {
    cwd: root,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 16 * 1024,
    windowsHide: true,
  });
  if (check.status !== 0 || check.error) {
    const message = [
      `static-check: syntax error in ${relativePath}`,
      diagnosticText(check),
      "Fix the syntax error before continuing.",
    ].filter(Boolean).join("\n");
    return appendDiagnostic(event.result, message);
  }

  const text = await fs.readFile(actualPath, "utf8");
  const issues = findPatternIssues(text);
  if (issues.length === 0) return null;
  return appendDiagnostic(event.result, issues.join("\n"));
}

export function createStaticCheckHook(options = {}) {
  if (typeof options.workspace !== "string" || !options.workspace) {
    throw new Error("The static-check hook requires the workspace path.");
  }

  return async (event) => checkEditedJavaScript(event, options);
}
