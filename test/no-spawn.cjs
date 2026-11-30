// Preloaded by test/jj.ts: any attempt to start a process fails loudly.
const cp = require("node:child_process");
for (const k of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) cp[k] = () => { throw new Error(`spawned a process (${k})`); };
