/**
 * Dispositivos no portal: emulador Android ou celular por USB (adb) e Simulador iOS (xcrun simctl,
 * só no macOS). A tela é um screenshot atualizado em ciclo; toques e texto vão pelo adb.
 * Usa as ferramentas que o usuário já tem (Android SDK / Xcode); o ORCH não instala nada.
 */
import { invoke } from "@tauri-apps/api/core";
import { storageRoot } from "@/core/storage";
import { join, run } from "@/code/git";

export interface Device {
  id: string;
  kind: "android" | "ios";
  name: string;
}

/** `adb devices -l` → aparelhos prontos. */
export function parseAdbDevices(out: string): Device[] {
  return out
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => /\sdevice(\s|$)/.test(l))
    .map((l) => {
      const id = l.split(/\s+/)[0]!;
      const model = /model:(\S+)/.exec(l)?.[1]?.replace(/_/g, " ");
      return { id, kind: "android" as const, name: model ?? id };
    });
}

/** `xcrun simctl list devices booted` → simuladores ligados. */
export function parseSimctl(out: string): Device[] {
  return [...out.matchAll(/^\s+(.+?) \(([0-9A-F-]{36})\) \(Booted\)/gm)].map((m) => ({ id: m[2]!, kind: "ios" as const, name: m[1]! }));
}

export async function listDevices(): Promise<Device[]> {
  const [a, i] = await Promise.all([run("adb", ["devices", "-l"]).catch(() => null), run("xcrun", ["simctl", "list", "devices", "booted"]).catch(() => null)]);
  return [...(a?.code === 0 ? parseAdbDevices(a.stdout) : []), ...(i?.code === 0 ? parseSimctl(i.stdout) : [])];
}

/** Emuladores Android instalados (para ligar). */
export async function listAvds(): Promise<string[]> {
  const r = await run("emulator", ["-list-avds"]).catch(() => null);
  return r?.code === 0 ? r.stdout.split("\n").map((s) => s.trim()).filter(Boolean) : [];
}
export const startAvd = (name: string) => invoke("proc_spawn", { program: "emulator", args: ["-avd", name], cwd: null });

const adb = async (d: Device, ...args: string[]) => {
  const r = await run("adb", ["-s", d.id, ...args]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || `adb ${args[0]} failed`);
  return r.stdout;
};

/** Screenshot do aparelho em ~/.orch/portal/device-<id>.png; devolve o caminho. */
export async function deviceShot(d: Device): Promise<string> {
  const file = join(join(await storageRoot(), "portal"), `device-${d.id.replace(/[^\w-]/g, "_")}.png`);
  if (d.kind === "ios") {
    const r = await run("xcrun", ["simctl", "io", d.id, "screenshot", file]);
    if (r.code !== 0) throw new Error(r.stderr.trim());
  } else {
    await adb(d, "shell", "screencap", "-p", "/sdcard/orch-shot.png");
    await adb(d, "pull", "/sdcard/orch-shot.png", file);
  }
  return file;
}

export function deviceTap(d: Device, x: number, y: number) {
  if (d.kind === "ios") throw new Error("iOS Simulator does not accept taps from the command line; use the Simulator window");
  return adb(d, "shell", "input", "tap", String(Math.round(x)), String(Math.round(y)));
}

/** `input text` não aceita espaço nem alguns símbolos: escapa. */
export const adbText = (s: string) => s.replace(/([\\'"`$&|;<>()*?#~!])/g, "\\$1").replace(/ /g, "%s");

export function deviceType(d: Device, text: string) {
  if (d.kind === "ios") throw new Error("typing into the iOS Simulator is not supported from the command line");
  return adb(d, "shell", "input", "text", adbText(text));
}

export const ANDROID_KEYS = { back: 4, home: 3, recents: 187, enter: 66, delete: 67 } as const;
export const deviceKey = (d: Device, key: keyof typeof ANDROID_KEYS) => adb(d, "shell", "input", "keyevent", String(ANDROID_KEYS[key]));

export function deviceOpen(d: Device, target: string) {
  if (d.kind === "ios") return run("xcrun", ["simctl", "openurl", d.id, target]);
  // URL → navegador do aparelho; nome de pacote → abre o app.
  return /:\/\//.test(target) ? adb(d, "shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", target) : adb(d, "shell", "monkey", "-p", target, "1");
}
