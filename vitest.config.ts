import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      remoteBindings: false,
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Test-only PINs. Real PINs come from secrets.
        bindings: { KITCHEN_PIN: "test-kitchen-1111", ADMIN_PIN: "test-admin-2222" },
      },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
});
