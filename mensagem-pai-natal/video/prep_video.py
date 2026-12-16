"""Prepara os dados do vídeo: boca por imagem, palavras/legendas e momentos da cena."""
import json, re, sys
import numpy as np
import soundfile as sf

EL = "/tmp/claude-0/s/177158812498/scratchpad/el/"
FPS = 30
d = json.load(open(EL + "v140_chars.json"))
mix = json.load(open(EL + "v140_mix.json"))
chars, st, en = d["chars"], d["st"], d["en"]
s = "".join(chars)
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else mix["duration"]
NF = int(round(DUR * FPS))

def find(ph, occ=1, after=0):
    i = after - 1
    for _ in range(occ):
        i = s.find(ph, i + 1)
        if i < 0: raise SystemExit("não encontrei " + ph)
    return i
def t0(ph, occ=1, after=0): return st[find(ph, occ, after)]
def t1(ph, occ=1, after=0):
    i = find(ph, occ, after); return en[i + len(ph) - 1]
def next_word(i):
    k = i
    while k < len(chars) and not chars[k].isalpha(): k += 1
    return st[k] if k < len(chars) else DUR

# ---------- palavras (sem as etiquetas [..]) ----------
words, cur, intag = [], None, False
for k, c in enumerate(chars):
    if c == "[": intag = True
    if intag:
        if c == "]": intag = False
        if cur: words.append(cur); cur = None
        continue
    if c.isspace():
        if cur: words.append(cur); cur = None
        continue
    if cur is None: cur = {"w": "", "st": st[k], "en": en[k]}
    cur["w"] += c; cur["en"] = en[k]
if cur: words.append(cur)

# ---------- legendas ----------
MAXC = 58
SHORT = {"da", "de", "do", "o", "a", "e", "um", "uma", "que", "à", "com", "os", "no", "na", "em", "te", "me", "ao", "dos", "das", "para", "tua", "teu", "meu"}
def glen(ws): return len(" ".join(w["w"] for w in ws))
sents, g = [], []
for w in words:
    g.append(w); ww = w["w"]
    if ww.endswith("..."):
        if glen(g) >= 12: sents.append(g); g = []
    elif re.search(r"[!?.]$", ww): sents.append(g); g = []
if g: sents.append(g)
def split(gr):
    if glen(gr) <= MAXC: return [gr]
    best = None
    for j in range(1, len(gr)):
        if gr[j - 1]["w"].endswith(","):
            sc = abs(glen(gr[:j]) - glen(gr[j:]))
            if best is None or sc < best[0]: best = (sc, j)
    if best is None:
        cands = [j for j in range(1, len(gr)) if gr[j - 1]["w"].lower().strip(",") not in SHORT]
        j = min(cands, key=lambda j: abs(glen(gr[:j]) - glen(gr[j:])) - (15 if gr[j]["w"] in ("e", "que") else 0))
        best = (0, j)
    j = best[1]
    return split(gr[:j]) + split(gr[j:])
groups = []
for sg in sents: groups += split(sg)
caps = []
for i, gr in enumerate(groups):
    a = gr[0]["st"] - 0.12
    b = gr[-1]["en"] + 1.3
    if i + 1 < len(groups): b = min(b, groups[i + 1][0]["st"] - 0.12)
    caps.append({"a": round(a, 3), "b": round(b, 3),
                 "w": [[x["w"], round(x["st"], 3), round(x["en"], 3)] for x in gr]})

# ---------- envelope da voz ----------
v, SR = sf.read(EL + "v140_voice.wav")
if v.ndim > 1: v = v.mean(1)
H = 120  # Hz
n = int(DUR * H) + 1
env = np.zeros(n)
w = int(0.03 * SR)
for i in range(n):
    c = int(i / H * SR); seg = v[max(0, c - w // 2): c + w // 2]
    env[i] = np.sqrt(np.mean(seg ** 2)) if len(seg) else 0
ref = np.percentile(env[env > 1e-4], 90)
envn = np.clip(env / ref, 0, 1.4)

# ---------- boca (abertura, largura) ----------
VIS = {}
for ch in "aáàâã": VIS[ch] = (1.0, .65)
for ch in "eéê": VIS[ch] = (.62, .85)
for ch in "ií": VIS[ch] = (.38, 1.0)
for ch in "oóôõ": VIS[ch] = (.78, .15)
for ch in "uú": VIS[ch] = (.42, 0.0)
for ch in "mbp": VIS[ch] = (0.0, .5)
for ch in "fv": VIS[ch] = (.12, .7)
letters = [k for k, c in enumerate(chars) if c.isalpha()]
tagmask = np.zeros(len(chars), bool); intag = False
for k, c in enumerate(chars):
    if c == "[": intag = True
    tagmask[k] = intag
    if c == "]": intag = False
spoken = [k for k in letters if not tagmask[k]]
sp_st = np.array([st[k] for k in spoken]); sp_en = np.array([en[k] for k in spoken])

o_t = np.zeros(n); w_t = np.full(n, .5)
for i in range(n):
    t = i / H + 0.04  # a boca antecipa o som
    j = np.searchsorted(sp_st, t, side="right") - 1
    e = envn[i]
    if j >= 0 and t < sp_en[j] + 0.02:
        c = chars[spoken[j]].lower()
        o, wd = VIS.get(c, (.28, .6))
        if c == "h": o, wd = .2, .55
        o_t[i] = o * float(np.clip(0.45 + 0.75 * e, 0.4, 1.15)); w_t[i] = wd
    elif e > 0.18:  # riso / respiração sem texto
        o_t[i] = float(np.clip(e, 0, 1)) * .85; w_t[i] = .55
# suavização (abre depressa, fecha um pouco mais devagar)
o_s = np.zeros(n); w_s = np.zeros(n); a, b = .5, .5
for i in range(n):
    k = 0.55 if o_t[i] > a else 0.35
    a += (o_t[i] - a) * k; b += (w_t[i] - b) * 0.3
    o_s[i], w_s[i] = a, b
step = H // FPS
mouth_o = [round(float(o_s[min(n - 1, f * step):min(n, f * step + step)].mean()), 3) for f in range(NF)]
mouth_w = [round(float(w_s[min(n - 1, f * step):min(n, f * step + step)].mean()), 3) for f in range(NF)]
envf = [round(float(envn[min(n - 1, f * step):min(n, f * step + step)].mean()), 3) for f in range(NF)]

# ---------- momentos ----------
EV = []
def ev(kind, a, b, **kw): EV.append(dict(k=kind, a=round(a, 3), b=round(b, 3), **kw))
i = find("[laughs]", 1); dis = find("Disney!")
ev("laugh", t0("Ho, ho, ho!", 1) - .05, t1("Ho, ho, ho!", 1) + .25)
ev("laugh", st[i], t1("Ho, ho, ho!", 2) + .3)
for occ in (2, 3, 4):
    i = find("[laughs]", occ)
    ev("laugh", st[i] - .05, min(next_word(i + 8) - .1, st[i] + 2.4))
ev("laugh", t0("Ho, ho, ho!", 3) - .05, t1("Ho, ho, ho!", 3) + .3)
ev("whisper", st[find("[whispers]", 1)], t1("barulho.") + .35)
ev("whisper", st[find("[whispers]", 2)], t1("gigante.") + .45)
ev("excited", st[find("[excited]")] - .1, t1("Ho, ho, ho!", 2) + .5)
ev("fireworks", t0("Disney!") - .05, t0("Disney!") + 4.5)
ev("castle", t0("Vais visitar o castelo"), t1("de neve!") + 1.0)
ev("palace", t0("Disney!") - .05, t1("de neve!") + 1.0)
ev("flakes", t0("floquinhos") - .35, t0("floquinhos") + 6.8)
ev("family", t0("Vais com o papá"), t1("mágica!") + .8)
ev("hug", t0("abraços quentinhos") - .1, next_word(find("[laughs]", 3) + 8) - .4)
ped = find("tenho um pedido.")
ev("point", st[ped], t1("pedido.") + .7)
ev("look", t0("As renas"), t1("lá fora.") + .4)
ev("sleigh", t0("Se ouvires guizos") - .4, t0("Se ouvires guizos") + 7.6)
ev("wave", t0("Feliz Natal, Alice!") - .25, DUR)
ev("endtitle", t0("Feliz Natal, Alice!") - .1, DUR)
ev("bell", mix["bell"], mix["bell"] + 3.5)

json.dump({"fps": FPS, "dur": DUR, "nf": NF, "mo": mouth_o, "mw": mouth_w, "env": envf,
           "caps": caps, "ev": EV, "intro": mix["intro"]},
          open("/tmp/claude-0/s/177158812498/scratchpad/video/data.json", "w"), ensure_ascii=False)
print("frames", NF, "caps", len(caps))
for c in caps: print(f'{c["a"]:7.2f}-{c["b"]:7.2f} ', " ".join(x[0] for x in c["w"]))
for e in EV: print(e)
