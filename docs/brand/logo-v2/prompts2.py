import json, urllib.parse
STYLE = ("Flat 2D vector logo, bold sporty motorsport energy but ultra minimal and premium, crisp hard edges, perfect geometry, "
         "no gradients, no shadows, no glow, no texture, no 3D, no mockup scene, no extra decoration. "
         "Monochrome black and white with exactly ONE accent color used only where described.")
CTX = "Brand: 'orch', an open-source desktop app that orchestrates AI coding agents connected by cables on an infinite canvas. "
C = {
 "E": ("signal red #FF3B30",
  "The symbol is a single heavy italic capital letter 'O' in a sporty racing typeface, slanted forward about 15 degrees, a thick oval ring with a vertical oval counter. "
  "Three short horizontal speed lines trail behind it on the left, suggesting fast forward motion. Inside the counter of the O sits a small lightning bolt drawn as a thin white zigzag line "
  "(down-left, then right, then down-left) and each of its four vertices is a small round dot like a cable connector node, so the bolt also reads as a wire linking nodes. "
  "Only the four vertex dots use the accent color; everything else is pure white."),
 "F": ("electric blue #2F6BFF",
  "The symbol is a heavy italic lowercase letter 'o' slanted forward about 15 degrees, pure white, with two motion echoes behind it: two identical copies offset to the left, "
  "the nearest in mid grey #8F8F8F and the farthest in dark grey #2A2A2A, like a stroboscopic motion trail. At the lower right, on the baseline, a small solid slanted square like a period, "
  "forming 'o.'. Only the small square uses the accent color."),
 "G": ("mint green #2BD576",
  "The symbol is a heavy italic capital 'O' slanted forward about 15 degrees, drawn as a thick white oval race track ring; a thin black dashed lane line runs along the middle of the ring all the way around. "
  "At the top right of the track sits a solid circle like a racer node running on the track, outlined with a thin black gap. Two short white speed lines on the far left. "
  "Only the circle uses the accent color."),
 "H": ("hot pink #FF2D87",
  "The logo is only a wordmark: the lowercase word 'orch' followed by a period, set in an extra-bold heavy italic grotesk, very tight letter spacing, slanted forward, pure white. "
  "Two thin horizontal speed cuts slice through all the letters at mid height, as if the word is moving fast, the cuts are gaps showing the background. "
  "The period after the word is a solid slanted square. Spell it exactly: o-r-c-h. Only the square period uses the accent color."),
}
d = json.load(open("prompts.json", encoding="utf-8"))
for k,(acc,desc) in C.items():
    nb = (CTX + "Design an app icon: a pure black (#000000) rounded-square tile centered on a plain #1A1A1A background. " + desc +
          f" Accent color: {acc}. The symbol fills about 60% of the tile, optically centered. " + STYLE)
    gpt = (CTX + "Design a horizontal logo on a solid pure black (#000000) background, centered with generous margins. " + desc +
           (" To the right of the symbol, the wordmark 'orch' in lowercase, in a matching heavy italic grotesk, pure white. Spell it exactly: o-r-c-h. " if k!="H" else " ") +
           f"Accent color: {acc}. " + STYLE)
    d[k] = {"accent": acc, "nb_prompt": nb, "gpt_prompt": gpt,
      "nb": "paper-gen://google-nano-banana-2-1?prompt=" + urllib.parse.quote(nb) + "&aspect_ratio=1:1",
      "gpt": "paper-gen://openai-gpt-image-2-6?prompt=" + urllib.parse.quote(gpt) + "&aspect_ratio=1:1"}
json.dump(d, open("prompts.json","w",encoding="utf-8"), ensure_ascii=False, indent=1)
for k in "EFGH": print(k,"NB",d[k]["nb"]); print(k,"GPT",d[k]["gpt"])
