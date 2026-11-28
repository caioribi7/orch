// Compila o CLI `orch` e copia para src-tauri/binaries/orch-cli-<triple> (sidecar do Tauri).
// Assim os instaladores levam o CLI junto do app. Uso: node scripts/sidecar.mjs [--release]
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";

const release = process.argv.includes("--release");
const triple = /host: (\S+)/.exec(execSync("rustc -vV").toString())[1];
const ext = process.platform === "win32" ? ".exe" : "";
execSync(`cargo build ${release ? "--release " : ""}-p orch-cli --manifest-path src-tauri/Cargo.toml`, { stdio: "inherit" });
mkdirSync("src-tauri/binaries", { recursive: true });
copyFileSync(`src-tauri/target/${release ? "release" : "debug"}/orch-cli${ext}`, `src-tauri/binaries/orch-cli-${triple}${ext}`);
