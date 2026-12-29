import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const EDIT_TOOLS = new Set(["write", "edit", "patch", "apply_patch"]);
const JAVASCRIPT_EXTENSIONS = new Set([".js", ".cjs", ".mjs"]);
const CHECK_TIMEOUT_MS = 5000;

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
    return {
      ok: false,
      relativePath: path.relative(root, candidate).split(path.sep).join("/"),
      diagnostic: "File not found after the tool reported completion.",
    };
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
  const ok = check.status === 0 && !check.error;
  return {
    ok,
    relativePath,
    diagnostic: ok ? "" : diagnosticText(check),
  };
}

export function createPostEditHook({ workspace, nodeCommand, timeoutMs } = {}) {
  if (typeof workspace !== "string" || !workspace) {
    throw new Error("The post-edit hook requires the workspace path.");
  }

  return async (event) => {
    const check = await checkEditedJavaScript(event, { workspace, nodeCommand, timeoutMs });
    if (!check || check.ok) return;
    const message = [
      `[harness-bench post-edit check] ${check.relativePath}: node --check failed.`,
      check.diagnostic,
      "Fix the syntax error before continuing.",
    ].filter(Boolean).join("\n");
    event.result = appendDiagnostic(event.result, message);
  };
}
