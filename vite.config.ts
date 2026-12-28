import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { versionDefine } from "./vite/appVersion.ts";
import { bootFallbackPlugin } from "./vite/bootFallback.ts";
import { cspPlugin } from "./vite/csp.ts";
import { editionCheckPlugin } from "./vite/editionCheck.ts";
import {
  basePath,
  editionAliases,
  editionDefine,
  editionFromMode,
  outDir,
} from "./vite/edition.ts";
import { importPagePlugin } from "./vite/importPage.ts";
import { licensesPlugin } from "./vite/licenses.ts";
import { pwaOptions } from "./vite/pwa.ts";

export default defineConfig(({ command, mode }) => {
  const edition = editionFromMode(mode);
  const base = basePath(edition, command);
  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA(pwaOptions(edition, base)),
      cspPlugin(edition),
      bootFallbackPlugin(),
      importPagePlugin(base),
      licensesPlugin(),
      editionCheckPlugin(edition),
    ],
    define: { ...versionDefine(edition), ...editionDefine(edition) },
    build: {
      outDir: outDir(edition),
      emptyOutDir: true,
      // Zwei Seiten: Handy-App und PC-App unter /import/
      rolldownOptions: {
        input: {
          main: path.resolve(import.meta.dirname, "index.html"),
          import: path.resolve(import.meta.dirname, "import/index.html"),
        },
      },
    },
    resolve: {
      alias: editionAliases(edition, path.resolve(import.meta.dirname, "src")),
    },
  };
});
