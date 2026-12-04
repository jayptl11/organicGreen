import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const port = process.env.OG_DEMO_PORT || "5174";
const password = process.env.OG_DEMO_PASSWORD || "OG-local-demo-2026";
console.log("Organic Green — http://localhost:" + port);
console.log("Quản trị cục bộ: quantri@example.test / " + password);
console.log("Đối tác cục bộ: doitac@example.test / " + password);

const child = spawn(process.execPath, [next, "dev", "--hostname", "localhost", "--port", port, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: {
    ...process.env, OG_LOCAL_DEMO: "1", OG_DEMO_PASSWORD: password,
    OG_DEMO_SESSION_SECRET: randomBytes(32).toString("hex"),
  },
});
child.on("exit", (code) => { process.exitCode = code ?? 1; });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
