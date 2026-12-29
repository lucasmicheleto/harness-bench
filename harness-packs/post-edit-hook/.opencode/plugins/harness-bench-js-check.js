import { Plugin } from "@opencode/plugin";
import { createPostEditHook } from "../harness-bench/js-check-core.js";

export default Plugin.define({
  id: "harness-bench.js-check",
  async setup(ctx) {
    await ctx.tool.hook(
      "execute.after",
      createPostEditHook({ workspace: ctx.location.directory }),
    );
  },
});
