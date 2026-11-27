/**
 * Recebe os pedidos do CLI `orch` (via Rust, evento "orch://bridge") e responde.
 * O Rust já conferiu o token: `node` é mesmo o terminal que pediu.
 */
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/core/storage";
import { type Reply, runCommand } from "./commands";

interface BridgeEvent {
  id: number;
  node: string;
  argv: string[];
  stdin?: string | null;
}

export async function startBridgeListener(): Promise<() => void> {
  if (!isTauri) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<BridgeEvent>("orch://bridge", async ({ payload: p }) => {
    let r: Reply;
    try {
      r = await runCommand(p.node, p.argv, p.stdin ?? undefined);
    } catch (e) {
      r = { ok: false, error: String(e) };
    }
    await invoke("bridge_respond", { id: p.id, status: 200, body: JSON.stringify(r) }).catch(() => {});
  });
}

/** Variáveis de ambiente da ponte para um terminal local (token, porta, CLI no PATH). */
export async function bridgeEnv(node: string): Promise<[string, string][]> {
  if (!isTauri) return [];
  try {
    return await invoke<[string, string][]>("bridge_env", { node });
  } catch {
    return [];
  }
}
