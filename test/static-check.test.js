import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  checkEditedJavaScript,
  createStaticCheckHook,
} from "../harness-packs/static-checks/.opencode/harness-bench/static-check-core.js";

async function createWorkspace() {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "hb-static-check-"));
  await fs.mkdir(path.join(workspace, "src"), { recursive: true });
  return workspace;
}

function contentText(result) {
  if (typeof result === "string") return result;
  if (Array.isArray(result)) {
    return result.map((item) => item.text || "").join("\n");
  }
  return "";
}

async function run(workspace, event) {
  const result = await checkEditedJavaScript(event, {
    workspace,
    nodeCommand: process.execPath,
  });
  return { result, text: contentText(result?.content) };
}

test("static check leaves clean valid JavaScript edits unchanged", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(path.join(workspace, "src", "valid.js"), "export const valid = true;\n");
    const event = {
      tool: "write",
      status: "completed",
      input: { filePath: "src/valid.js" },
      result: { content: "Wrote src/valid.js" },
    };

    const { result, text } = await run(workspace, event);

    assert.equal(result, null);
    assert.equal(text, "");
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("static check reports syntax errors with static-check diagnostic", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(path.join(workspace, "src", "broken.js"), "const = ;\n");
    const event = {
      tool: "edit",
      status: "completed",
      input: { filePath: "src/broken.js" },
      result: { content: [{ type: "text", text: "Edited src/broken.js" }] },
    };

    const { result, text } = await run(workspace, event);

    assert.ok(result);
    assert.equal(result.content[0].text, "Edited src/broken.js");
    assert.match(result.content[1].text, /^static-check: syntax error/);
    assert.match(result.content[1].text, /src\/broken\.js/);
    assert.match(text, /SyntaxError/);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("static check reports forbidden eval pattern with line number", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(
      path.join(workspace, "src", "unsafe.js"),
      "export function run(value) {\n  return eval(value);\n}\n",
    );
    const event = {
      tool: "write",
      status: "completed",
      input: { filePath: "src/unsafe.js" },
      result: { content: "Wrote src/unsafe.js" },
    };

    const { result, text } = await run(workspace, event);

    assert.ok(result);
    assert.match(text, /static-check: forbidden pattern "eval\(" at line 2/);
    assert.match(result.content, /Wrote src\/unsafe\.js/);
    assert.match(result.content, /eval\(/);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("static check reports debugger and TODO markers", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(
      path.join(workspace, "src", "markers.js"),
      "export function todo() {\n  debugger;\n  // TODO: finish\n}\n",
    );
    const event = {
      tool: "patch",
      status: "completed",
      input: { path: "src/markers.js" },
      result: { content: "Patched src/markers.js" },
    };

    const { result, text } = await run(workspace, event);

    assert.ok(result);
    assert.match(text, /forbidden pattern "debugger" at line 2/);
    assert.match(text, /warning pattern "TODO" at line 3/);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("static check ignores non-edit, failed, non-JavaScript, and out-of-workspace calls", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(path.join(workspace, "src", "valid.js"), "export const valid = true;\n");
    const events = [
      { tool: "read", status: "completed", input: { filePath: "src/valid.js" } },
      { tool: "write", status: "error", input: { filePath: "src/valid.js" } },
      { tool: "write", status: "completed", input: { filePath: "README.md" } },
      { tool: "edit", status: "completed", input: { filePath: "../outside.js" } },
    ];
    for (const event of events) {
      event.result = { content: "unchanged" };
      const result = event.result;
      const outcome = await checkEditedJavaScript(event, {
        workspace,
        nodeCommand: process.execPath,
      });
      assert.equal(outcome, null);
      assert.equal(event.result, result);
    }
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("static check hook delegates to the checker", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(path.join(workspace, "src", "unsafe.js"), "new Function('return 1');\n");
    const event = {
      tool: "write",
      status: "completed",
      input: { filePath: "src/unsafe.js" },
      result: { content: "Wrote src/unsafe.js" },
    };
    const hook = createStaticCheckHook({ workspace, nodeCommand: process.execPath });

    const result = await hook(event);

    assert.ok(result);
    assert.match(contentText(result.content), /forbidden pattern "new Function\(" at line 1/);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});
