import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// VITE_BASE_PATH é definido no workflow do GitHub Pages
// (/agente-auditor-vendas/); localmente a base continua "/".
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH ?? "/"
});
