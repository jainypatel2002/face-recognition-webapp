import path from "node:path";
import { spawn } from "node:child_process";

import { loadFrontendAppEnv, printFrontendEnvWarnings } from "./load-env.mjs";

const [command = "dev", ...args] = process.argv.slice(2);
const status = loadFrontendAppEnv({ dev: command === "dev" });

printFrontendEnvWarnings(status);

const nextBin = path.join(status.frontendDir, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextBin, command, ...args], {
  cwd: status.frontendDir,
  env: process.env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (!child.killed) {
      child.kill(signal);
    }
  });
}

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});

child.on("error", (error) => {
  console.error(error);
  process.exit(1);
});
