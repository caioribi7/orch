/**
 * Markdown → HTML seguro para o modo formatado da nota.
 *
 * - markdown-it: tabelas, listas de tarefas simples, links automáticos; HTML cru DESLIGADO.
 * - LaTeX: `$...$` (inline) e `$$...$$` (bloco) viram KaTeX.
 * - Código: highlight.js. Blocos ```mermaid viram um marcador que o NoteBody desenha depois
 *   (o Mermaid é pesado: só é carregado quando a nota tem diagrama).
 * - Imagens: caminhos locais são trocados por URLs do protocolo de assets.
 * - Tudo passa pelo DOMPurify no fim.
 */
import MarkdownIt, { type StateBlock, type StateInline } from "markdown-it";
import katex from "katex";
import hljs from "highlight.js/lib/common";
import DOMPurify from "dompurify";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function tex(src: string, display: boolean): string {
  try {
    return katex.renderToString(src, { displayMode: display, throwOnError: false, output: "htmlAndMathml" });
  } catch {
    return `<code>${esc(src)}</code>`;
  }
}

/** `$...$` inline. Não pega preços ("custa $5 e $6"): exige não-espaço logo depois do `$` e antes do `$` final. */
function mathInline(state: StateInline, silent: boolean): boolean {
  const s = state.src;
  const start = state.pos;
  if (s[start] !== "$" || s[start + 1] === "$") return false;
  if (!s[start + 1] || /\s/.test(s[start + 1]!)) return false;
  let end = start + 1;
  while ((end = s.indexOf("$", end)) !== -1) {
    if (s[end - 1] !== "\\") break;
    end++;
  }
  if (end === -1 || /\s/.test(s[end - 1]!) || /\d/.test(s[end + 1] ?? "")) return false;
  if (!silent) {
    const tok = state.push("math_inline", "math", 0);
    tok.content = s.slice(start + 1, end);
  }
  state.pos = end + 1;
  return true;
}

/** `$$` numa linha, conteúdo, `$$` numa linha (ou tudo numa linha só). */
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const first = state.src.slice(state.bMarks[startLine]! + state.tShift[startLine]!, state.eMarks[startLine]).trim();
  if (!first.startsWith("$$")) return false;
  if (silent) return true;
  let content: string;
  let next = startLine;
  if (first.length > 4 && first.endsWith("$$")) {
    content = first.slice(2, -2);
  } else {
    const lines: string[] = [first.slice(2)];
    let closed = false;
    while (++next < endLine) {
      const line = state.src.slice(state.bMarks[next]! + state.tShift[next]!, state.eMarks[next]);
      if (line.trim().endsWith("$$")) {
        lines.push(line.trim().slice(0, -2));
        closed = true;
        break;
      }
      lines.push(line);
    }
    if (!closed) return false;
    content = lines.join("\n");
  }
  const tok = state.push("math_block", "math", 0);
  tok.block = true;
  tok.content = content.trim();
  tok.map = [startLine, next + 1];
  state.line = next + 1;
  return true;
}

let md: InstanceType<typeof MarkdownIt> | null = null;

function engine(): InstanceType<typeof MarkdownIt> {
  if (md) return md;
  md = new MarkdownIt({
    html: false,
    linkify: true,
    breaks: true,
    highlight(code, lang) {
      if (lang === "mermaid") return "";
      try {
        const out = lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value : hljs.highlightAuto(code).value;
        return `<pre class="hljs"><code>${out}</code></pre>`;
      } catch {
        return "";
      }
    },
  });
  md.inline.ruler.after("escape", "math_inline", mathInline);
  md.block.ruler.before("fence", "math_block", mathBlock, { alt: ["paragraph", "reference", "blockquote", "list"] });
  md.renderer.rules.math_inline = (t, i) => tex(t[i]!.content, false);
  md.renderer.rules.math_block = (t, i) => `<div class="math-block">${tex(t[i]!.content, true)}</div>`;
  const fence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, idx, opts, env, self) => {
    const t = tokens[idx]!;
    if (t.info.trim() === "mermaid") return `<div class="mermaid-src" data-src="${esc(encodeURIComponent(t.content))}"></div>`;
    return fence(tokens, idx, opts, env, self);
  };
  // Listas de tarefa: "- [ ]" / "- [x]" viram caixinhas (só visuais).
  md.core.ruler.push("tasks", (state) => {
    for (const t of state.tokens) {
      if (t.type !== "inline" || !t.children?.length) continue;
      const first = t.children[0]!;
      const m = /^\[([ xX])\]\s/.exec(first.content);
      if (first.type === "text" && m) {
        first.content = first.content.slice(m[0].length);
        const box = new state.Token("html_inline", "", 0);
        box.content = `<input type="checkbox" disabled${m[1] !== " " ? " checked" : ""}> `;
        t.children.unshift(box);
      }
    }
  });
  return md;
}

/**
 * Renderiza Markdown. `resolveSrc` troca o `src` de imagens locais (relativas à pasta da nota ou
 * absolutas) por uma URL que o WebView consegue carregar.
 */
export function renderMarkdown(text: string, resolveSrc: (src: string) => string = (s) => s): string {
  const html = engine().render(text);
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    ADD_ATTR: ["data-src", "target"],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|asset|http):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  });
  if (!/<img/i.test(clean)) return clean;
  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, "text/html");
  for (const img of doc.querySelectorAll("img")) {
    const src = img.getAttribute("src");
    if (src && !/^(https?:|data:|asset:|http:\/\/asset\.)/i.test(src)) img.setAttribute("src", resolveSrc(decodeURI(src)));
    img.setAttribute("loading", "lazy");
  }
  return doc.body.firstElementChild!.innerHTML;
}

// ---------- tabelas → área de transferência ----------

const cellText = (c: Element) => (c.textContent ?? "").replace(/\s+/g, " ").trim();
const rows = (table: HTMLTableElement) => Array.from(table.rows).map((r) => Array.from(r.cells).map(cellText));

export function tableToTsv(table: HTMLTableElement): string {
  return rows(table).map((r) => r.map((c) => c.replace(/\t/g, " ")).join("\t")).join("\n");
}

export function tableToMarkdown(table: HTMLTableElement): string {
  const r = rows(table);
  if (!r.length) return "";
  const n = Math.max(...r.map((x) => x.length));
  const line = (cells: string[]) => `| ${Array.from({ length: n }, (_, i) => (cells[i] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`;
  return [line(r[0]!), `| ${Array.from({ length: n }, () => "---").join(" | ")} |`, ...r.slice(1).map(line)].join("\n");
}
