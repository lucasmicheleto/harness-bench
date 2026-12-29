import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createPostEditHook } from "../harness-packs/post-edit-hook/.opencode/harness-bench/js-check-core.js";

async function createWorkspace() {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "hb-post-edit-"));
  await fs.mkdir(path.join(workspace, "src"), { recursive: true });
  return workspace;
}

test("post-edit hook leaves successful JavaScript edits unchanged", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(path.join(workspace, "src", "valid.js"), "export const valid = true;\n");
    const result = { content: "Wrote src/valid.js" };
    const event = {
      tool: "write",
      status: "completed",
      input: { filePath: "src/valid.js" },
      result,
    };

    await createPostEditHook({ workspace, nodeCommand: process.execPath })(event);

    assert.equal(event.result, result);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("post-edit hook appends the first syntax diagnostic to a failed edit result", async () => {
  const workspace = await createWorkspace();
  try {
    await fs.writeFile(path.join(workspace, "src", "broken.js"), "const = ;\n");
    const event = {
      tool: "edit",
      status: "completed",
      input: { filePath: "src/broken.js" },
      result: { content: [{ type: "text", text: "Edited src/broken.js" }] },
    };

    await createPostEditHook({ workspace, nodeCommand: process.execPath })(event);

    assert.equal(event.result.content[0].text, "Edited src/broken.js");
    assert.match(event.result.content[1].text, /src\/broken\.js: node --check failed/);
    assert.match(event.result.content[1].text, /SyntaxError/);
    assert.match(event.result.content[1].text, /Fix the syntax error/);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("post-edit hook checks CommonJS and ECMAScript module files", async () => {
  const workspace = await createWorkspace();
  try {
    for (const extension of [".cjs", ".mjs"]) {
      const filePath = path.join("src", `broken${extension}`);
      await fs.writeFile(path.join(workspace, filePath), "const = ;\n");
      const event = {
        tool: "write",
        status: "completed",
        input: { filePath },
        result: { content: "Wrote file" },
      };

      await createPostEditHook({ workspace, nodeCommand: process.execPath })(event);

      assert.match(event.result.content, new RegExp(`src/broken${extension.replace(".", "\\.")}: node --check failed`));
      assert.match(event.result.content, /SyntaxError/);
    }
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});

test("post-edit hook ignores non-edit, failed, non-JavaScript, and out-of-workspace calls", async () => {
  const workspace = await createWorkspace();
  try {
    const events = [
      { tool: "read", status: "completed", input: { filePath: "src/valid.js" } },
      { tool: "write", status: "error", input: { filePath: "src/valid.js" } },
      { tool: "write", status: "completed", input: { filePath: "README.md" } },
      { tool: "edit", status: "completed", input: { filePath: "../outside.js" } },
    ];
    for (const event of events) {
      event.result = { content: "unchanged" };
      const result = event.result;
      await createPostEditHook({ workspace, nodeCommand: process.execPath })(event);
      assert.equal(event.result, result);
    }
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
});
