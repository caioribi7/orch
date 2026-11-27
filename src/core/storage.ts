/**
 * Acesso aos arquivos em ~/.orch/.
 *
 * Dentro do app (Tauri) chama os comandos Rust `storage_read` / `storage_write`, que fazem
 * escrita atômica (grava num .tmp e renomeia: se o app cair no meio, o arquivo antigo fica intacto).
 * Rodando só no navegador (`pnpm dev`, testes) cai para o localStorage, para a UI funcionar igual.
 */
import { invoke } from "@tauri-apps/api/core";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const LS_PREFIX = "orch:";

export async function readText(path: string): Promise<string | null> {
  if (isTauri) return (await invoke<string | null>("storage_read", { path })) ?? null;
  return localStorage.getItem(LS_PREFIX + path);
}

export async function writeText(path: string, contents: string): Promise<void> {
  if (isTauri) {
    await invoke("storage_write", { path, contents });
    return;
  }
  localStorage.setItem(LS_PREFIX + path, contents);
}

export async function removePath(path: string): Promise<void> {
  if (isTauri) {
    await invoke("storage_remove", { path });
    return;
  }
  for (const k of Object.keys(localStorage)) {
    if (k === LS_PREFIX + path || k.startsWith(LS_PREFIX + path + "/")) localStorage.removeItem(k);
  }
}

export async function storageRoot(): Promise<string> {
  if (isTauri) return invoke<string>("storage_root");
  return "localStorage (modo navegador)";
}

export async function readJson<T>(path: string): Promise<T | null> {
  const text = await readText(path);
  if (text == null) return null;
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    console.error(`[orch] JSON inválido em ${path}`, err);
    return null;
  }
}

export function writeJson(path: string, value: unknown): Promise<void> {
  // Indentado: os arquivos do ORCH são feitos para humanos lerem e versionarem.
  return writeText(path, JSON.stringify(value, null, 2) + "\n");
}

/** Agrupa gravações seguidas: só grava depois de `ms` sem mudanças. */
export function debounced<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  let lastArgs: A | undefined;
  const call = (...a: A) => {
    lastArgs = a;
    clearTimeout(t);
    t = setTimeout(() => {
      t = undefined;
      fn(...a);
    }, ms);
  };
  call.flush = () => {
    if (t !== undefined && lastArgs) {
      clearTimeout(t);
      t = undefined;
      fn(...lastArgs);
    }
  };
  return call;
}
