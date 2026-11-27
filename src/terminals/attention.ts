/**
 * Regra do "ponto de atenção": um terminal pede atenção quando produziu saída DEPOIS do seu último
 * comando (Enter) e ficou quieto por QUIET_MS. Ex.: o agente terminou e espera você.
 * Sem Enter nenhum (só o banner do shell ao abrir) não conta.
 * Lógica pura, sem timers, para ser testável; quem agenda o timer é sessions.ts.
 */
export const QUIET_MS = 2500;

export class AttentionTracker {
  private lastInput = 0;
  private lastOutput = 0;
  private outputAfterInput = false;

  /** O usuário apertou Enter (ou o ORCH digitou o comando do agente). */
  submit(now: number) {
    this.lastInput = now;
    this.outputAfterInput = false;
  }

  output(now: number) {
    this.lastOutput = now;
    if (this.lastInput > 0) this.outputAfterInput = true;
  }

  /** O usuário viu o terminal (foco/digitação): zera o pedido. */
  seen() {
    this.outputAfterInput = false;
  }

  needsAttention(now: number): boolean {
    return this.outputAfterInput && now - this.lastOutput >= QUIET_MS;
  }
}
