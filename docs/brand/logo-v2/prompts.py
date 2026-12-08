import json, urllib.parse
STYLE = ("Flat 2D vector, Swiss modernist, ultra minimal, perfectly geometric, crisp hard edges, "
         "no gradients, no shadows, no glow, no texture, no 3D, no mockup scene, no extra elements. "
         "Monochrome black and white with exactly ONE accent color used on a single small element only.")
CTX = "Brand: 'orch', an open-source desktop app that orchestrates AI coding agents (terminals) on an infinite canvas. "
C = {
 "A": ("signal red #FF3B30",
  "The symbol is a bold lowercase letter 'o' built as a perfect thick circular ring (ring thickness about one third of its outer radius), "
  "followed by a small solid square sitting on the baseline at the lower right, like a period in 'o.' or a blinking text cursor. "
  "Only the square uses the accent color; the ring is pure white."),
 "B": ("electric blue #2F6BFF",
  "The symbol is a 2x2 grid of four equal squares with even gutters, read as four agent nodes on a canvas. "
  "The top-left square is solid and filled with the accent color (the Lead agent); the other three are white square outlines with thick borders and hollow centers. "
  "Sharp 90 degree corners, strict grid."),
 "C": ("hot pink #FF2D87",
  "The symbol is a thick white circular ring at the upper left; from its lower right edge a single thinner white cable drops down in a soft sagging rope curve "
  "and plugs horizontally into a small solid square at the lower right. Only the square uses the accent color. It reads as a conductor sending one wire to an agent node."),
 "D": ("mint green #2BD576",
  "The symbol is a canvas selection box: four thick white L-shaped corner brackets forming the corners of a square, with empty space between them, "
  "and one solid square centered inside filled with the accent color, like a selected node on a design canvas. Bold, chunky, balanced."),
}
out = {}
for k,(acc,desc) in C.items():
    nb = (CTX + "Design an app icon for macOS/Windows: a pure black (#000000) rounded-square tile, centered on a plain #1A1A1A background. "
          + desc + f" Accent color: {acc}. The symbol fills about 55% of the tile, optically centered. " + STYLE + " No text, no letters besides the shape described.")
    gpt = (CTX + "Design a horizontal logo lockup on a solid pure black (#000000) background, centered with generous margins. On the left the symbol: "
           + desc + f" Accent color: {acc}. To the right of the symbol, the wordmark 'orch' in lowercase, set in a tight modern geometric grotesk "
           "(like Geist or Inter Display, weight 700, slightly negative letter spacing), pure white, cap height aligned with the symbol. "
           "Spell it exactly: o-r-c-h. " + STYLE)
    out[k] = {"accent": acc, "nb_prompt": nb, "gpt_prompt": gpt,
      "nb": "paper-gen://google-nano-banana-2-1?prompt=" + urllib.parse.quote(nb) + "&aspect_ratio=1:1",
      "gpt": "paper-gen://openai-gpt-image-2-6?prompt=" + urllib.parse.quote(gpt) + "&aspect_ratio=1:1"}
json.dump(out, open("prompts.json","w",encoding="utf-8"), ensure_ascii=False, indent=1)
for k in out: print(k, len(out[k]["nb"]), len(out[k]["gpt"]))
