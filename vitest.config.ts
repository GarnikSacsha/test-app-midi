import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({ plugins: [react()], test: { environment: "jsdom", setupFiles: ["./client/test/setup.ts"], exclude: [...configDefaults.exclude, ".worktrees/**", ".pnpm-store/**", "dist/**", "tests/e2e/**"] } });
