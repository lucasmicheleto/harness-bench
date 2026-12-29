import { Plugin } from "@opencode/plugin";
import { createStaticCheckHook } from "../harness-bench/static-check-core.js";

export default Plugin.define({
  id: "harness-bench.static-check",
  async setup(ctx) {
    await ctx.tool.hook(
      "execute.after",
      createStaticCheckHook({ workspace: ctx.location.directory }),
    );
  },
});
