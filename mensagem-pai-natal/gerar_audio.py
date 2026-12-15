import sys, json, re
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt, lfilter
from scipy.linalg import solve_toeplitz
from kokoro_onnx import Kokoro

LANG = sys.argv[1]          # "pt" (Portugal) or "pt-br"
OUT = sys.argv[2]           # wav path
VOICE = sys.argv[3] if len(sys.argv) > 3 else "pm_santa"
SHIFT = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0   # semitones
import subprocess, tempfile, os
SR = 48000
rng = np.random.default_rng(7)

k = Kokoro("models/kokoro-v1.0.onnx", "models/voices-v1.0.bin")
tok = k.tokenizer

FIX = {
    "pt": [("ɹ", "ɾ"), ("puɾəkˈe", "puɾkˈe"), ("ˈelsɐ", "ˈɛlsɐ"), ("diʒnˈeɪ", "dˈiʒneɪ"), ("ɔlˈaf", "ˈɔlɐf"),
           ("fˌostʃɨ", "fˈɔʃtɨ"), ("estˌa", "ɨʃtˈa"), ("kˈom ", "kˈõ "), ("pˈoɾəkɨ", "pˈuɾkɨ")],
    "pt-br": [("dʒiznˈeɪ", "dʒˈizneɪ"), ("olˈaf", "ˈɔlaf")],
}[LANG]

HO3 = "hˈoʊ, hˈoʊ, hˈoʊ!"
HO2 = "hˌoʊ hˌoʊ hˈoʊ."

# (kind, payload, options)
# kinds: say(text), ho(phonemes), gap(sec), shush(sec), fx(name)
S = []
def say(t, **o): S.append(("say", t, o))
def ho(p=HO3, **o): S.append(("ho", p, o))
def gap(s): S.append(("gap", s, {}))
def fx(n): S.append(("fx", n, {}))
def shush(): S.append(("shush", 0.85, {}))
def mark(n): S.append(("mark", n, {}))

P = 0.9   # (pausa)
G = 0.55  # between paragraphs

mark(1); ho(HO3, gain=-3, speed=0.82); gap(0.8)
mark(2); say("Olá, Alice! Sou eu... o Pai Natal!"); gap(P)
mark(3); say("Acabei de deixar os presentes aqui em tua casa!"); gap(0.45); shush(); gap(0.25)
say("tentei entrar sem fazer barulho.", mode="sus"); gap(G + 0.2)
mark(4); say("Mas antes de ir embora, tinha de te deixar um recado."); gap(P)
mark(5); say("Sabes porquê?"); gap(P)
say("Porque me contaram que foste uma menina muito, muito bem comportada e amiga durante este ano!"); gap(G)
mark(6); say("Ouvi dizer que gostas muito da Ana e da Elsa."); gap(P)
say("Tenho uma surpresa para ti..."); gap(0.45)
say("uma surpresa gigante.", mode="sus"); gap(G + 0.2)
mark(7); say("Para além dos presentes que deixei debaixo da árvore, a minha prenda especial para ti é..."); fx("shimmer"); gap(1.9)
fx("chord"); say("uma viagem à Disney!", gain=1.5, speed=0.95); gap(0.2); ho(HO3, gain=1); gap(G + 0.1)
mark(8); say("Vais visitar o castelo da Ana e da Elsa! Aquele castelo todo de gelo e de neve!"); gap(0.25); ho(HO2, gain=-3); gap(0.35)
fx("twinkle"); say("Até pedi à Elsa que fizesse uns floquinhos de neve só para ti."); gap(G)
mark(9); say("E sabes o que é melhor? Não vais sozinha!"); gap(0.35)
say("Vais com o papá, com a mamã, com o teu mano Tiago e a tua madrinha! Vão todos juntos viver uma aventura mágica!"); gap(G)
mark(10); say("O Olaf mandou-me dizer que já está a ensaiar os abraços quentinhos para ti!"); gap(0.25); ho(HO2, gain=-3); gap(G)
mark(11); say("Agora, Alice, tenho um pedido."); gap(0.6)
say("Continua a ser uma menina muito querida, dá muitos beijinhos à tua família e leva um casaquinho bem quente para a viagem.", mode="soft"); gap(G + 0.1)
mark(12); say("Agora tenho de ir, que ainda tenho muitas casas para visitar! As renas estão à minha espera lá fora."); gap(0.25); ho(HO2, gain=-3); gap(0.3)
fx("sleigh"); say("Se ouvires guizos lá longe, sou eu a voar no meu trenó!"); gap(0.2); ho(HO3); gap(0.8)
mark(13); say("Feliz Natal, Alice! Um beijinho grande do Pai Natal!"); gap(0.45); fx("bell"); gap(4.5)

BASE_SPEED = 0.86
MODE = {"": (0, 1.0), "soft": (-4, 0.93), "sus": (-7, 0.9)}

def phon(t):
    p = tok.phonemize(t, LANG)
    for a, b in FIX:
        p = p.replace(a, b)
    if LANG == "pt":
        p = re.sub(r"ɾə(?=[bcdfgklmnpqstvzʃʒɡʎɲ])", "ɾ", p)
    return p

def rms(x):
    return float(np.sqrt(np.mean(x ** 2) + 1e-12))

def db(g):
    return 10 ** (g / 20)

def whisperize(x, sr):
    """LPC re-synthesis with a noise source: keeps the words, removes the voicing."""
    n, hop, order = 1024, 256, 22
    win = np.hanning(n)
    pre = np.append(x[0], x[1:] - 0.95 * x[:-1])
    pad = np.concatenate([np.zeros(n), pre, np.zeros(n)])
    out = np.zeros_like(pad)
    norm = np.zeros_like(pad)
    for s in range(0, len(pad) - n, hop):
        f = pad[s:s + n] * win
        r = np.correlate(f, f, "full")[n - 1:n + order]
        if r[0] < 1e-7:
            continue
        r[0] *= 1.0001
        a = solve_toeplitz(r[:order], r[1:order + 1])
        err = max(r[0] - np.dot(a, r[1:order + 1]), 1e-10)
        e = rng.standard_normal(n)
        y = lfilter([np.sqrt(err / n)], np.concatenate([[1.0], -a]), e) * win
        out[s:s + n] += y
        norm[s:s + n] += win ** 2
    out = out / np.maximum(norm, 1e-3)
    out = out[n:n + len(x)]
    out = lfilter([1.0], [1.0, -0.95], out)
    # match the loudness envelope of the original
    env_o = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, "same") + 1e-10)
    env_w = np.sqrt(np.convolve(out ** 2, np.ones(480) / 480, "same") + 1e-10)
    return out * np.clip(env_o / env_w, 0, 8)

def tts(kind, payload, o):
    mode = o.get("mode", "")
    g, sp = MODE[mode]
    g += o.get("gain", 0)
    speed = o.get("speed", BASE_SPEED * sp)
    ph = payload if kind == "ho" else phon(payload)
    a, sr = k.create(ph, voice=VOICE, speed=speed, lang=LANG, is_phonemes=True)
    a = a.astype(np.float64)
    a = a / rms(a) * db(-20)
    if mode == "sus":
        w = whisperize(a, sr)
        w = w / rms(w) * rms(a)
        a = 0.45 * a + 0.75 * w
        a = a / rms(a) * db(-20)
    a = resample_poly(a, SR // 1000, sr // 1000)
    if SHIFT:
        a = deepen(a)
    return a * db(g), ph

def deepen(a):
    with tempfile.TemporaryDirectory() as d:
        i, o = os.path.join(d, "i.wav"), os.path.join(d, "o.wav")
        sf.write(i, np.concatenate([np.zeros(2400), a, np.zeros(9600)]).astype(np.float32), SR, subtype="FLOAT")
        r = 2 ** (SHIFT / 12)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", i, "-af",
                        f"rubberband=pitch={r:.5f}:formant=preserved:pitchq=quality,bass=g=3:f=170", o], check=True)
        b, _ = sf.read(o)
    b = b[2400:]
    nz = np.where(np.abs(b) > 1e-4)[0]
    b = b[: nz[-1] + 1] if len(nz) else b
    return b / rms(b) * rms(a)

# ---------- sound effects ----------
def env_tone(f, dur, vol, att=0.006):
    t = np.arange(int(dur * SR)) / SR
    e = np.minimum(t / att, 1) * np.exp(-t * (9.2 / dur))
    return vol * e * np.sin(2 * np.pi * f * t)

def bell(f):
    parts = [(1, .22, 3), (2.01, .1, 2), (2.76, .08, 1.6), (5.4, .04, 1), (8.93, .02, .6)]
    out = np.zeros(int(3.2 * SR))
    for m, v, d in parts:
        s = env_tone(f * m, d, v)
        out[:len(s)] += s
    return out

def place(buf, sig, t):
    i = int(t * SR)
    if i + len(sig) > len(buf):
        buf.resize(i + len(sig), refcheck=False)
    buf[i:i + len(sig)] += sig

def sfx(name):
    b = np.zeros(int(8 * SR))
    if name == "bell":
        place(b, bell(1174.7), 0); place(b, bell(1174.7), 0.6)
    elif name == "twinkle":
        for i, f in enumerate([2093, 2637, 3136, 4186]):
            place(b, env_tone(f, .6, .05), i * .07)
    elif name == "chord":
        for i, f in enumerate([1046.5, 1318.5, 1568, 2093]):
            place(b, env_tone(f, 2.2, .06), i * .03)
        for i, f in enumerate([2093, 2637, 3136, 4186]):
            place(b, env_tone(f, .6, .05), i * .07)
    elif name == "shimmer":
        for i in range(30):
            kk = i / 29
            f = 700 * 2 ** (kk * 2.3) * (1 + rng.random() * .05)
            v = .015 + .05 * kk
            place(b, env_tone(f, .4, v) + env_tone(3 * f, .4, v / 9), kk * 1.7)
    elif name == "sleigh":
        dur = 7.5
        hp = butter(4, 6000, "highpass", fs=SR, output="sos")
        for s in range(int(dur / .16)):
            kk = s * .16
            v = min(1, kk / .8) * min(1, (dur - kk) / 3.5) * (.5 if s % 2 else 1)
            if v < .02:
                continue
            for j in range(5):
                place(b, env_tone(2600 + rng.random() * 3800, .14, .022 * v), kk + rng.random() * .03)
            nb = sosfilt(hp, rng.standard_normal(int(.07 * SR))) * np.exp(-np.arange(int(.07 * SR)) / SR * 60) * .07 * v
            place(b, nb, kk)
    return b

def shush_sound(dur):
    n = int(dur * SR)
    bp = butter(4, [1800, 6500], "bandpass", fs=SR, output="sos")
    x = sosfilt(bp, rng.standard_normal(n))
    t = np.arange(n) / SR
    e = np.minimum(t / .15, 1) * np.minimum((dur - t) / .4, 1)
    x = x * np.clip(e, 0, 1)
    return x / rms(x[int(.15 * SR):-int(.4 * SR)]) * db(-27)

# ---------- assemble ----------
voice = np.zeros(int(2 * SR))
fxbuf = np.zeros(int(2 * SR))
t = 1.8  # short music-box intro before the first words
fxbuf_events = []
marks = {}
segs = []
for kind, payload, o in S:
    if kind in ("say", "ho"):
        a, ph = tts(kind, payload, o)
        place(voice, a, t)
        segs.append({"t0": round(t, 2), "t1": round(t + len(a) / SR, 2), "text": payload if kind == "say" else "Ho, ho, ho!", "ph": ph})
        t += len(a) / SR
    elif kind == "gap":
        t += payload
    elif kind == "shush":
        a = shush_sound(payload)
        place(voice, a, t)
        segs.append({"t0": round(t, 2), "t1": round(t + payload, 2), "text": "Shhh...", "ph": "(ruído)"})
        t += payload
    elif kind == "fx":
        fxbuf_events.append((name := payload, t - (0.3 if payload == "sleigh" else 0)))
    elif kind == "mark":
        marks[payload] = round(t, 2)

total = t + 0.5
N = int(total * SR)
voice.resize(N, refcheck=False)
fxbuf = np.zeros(N)
for name, tt in fxbuf_events:
    s = sfx(name)
    s = s[: max(0, N - int(tt * SR))]
    place(fxbuf, s, tt)
fxbuf = fxbuf[:N]

# music box: Silent Night (public domain), looped, ducked under the voice
MEL = [[67,3],[69,1],[67,2],[64,6],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[71,6],[72,4],[72,2],[67,6],
 [69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],
 [74,4],[74,2],[77,3],[74,1],[71,2],[72,6],[76,6],[72,2],[67,2],[64,2],[67,3],[65,1],[62,2],[60,12]]
E8 = 0.3
music = np.zeros(N + SR * 3)
tm, i = 0.15, 0
while tm < total:
    if i >= len(MEL):
        i = 0; tm += 6 * E8; continue
    m, l = MEL[i]; i += 1
    f = 440 * 2 ** ((m + 12 - 69) / 12)
    note = env_tone(f, 2.2, .5) + np.pad(env_tone(2 * f, .6, .12), (0, int(1.6 * SR))) + np.pad(env_tone(3 * f, .3, .04), (0, int(1.9 * SR)))
    place(music, note, tm)
    tm += l * E8
music = music[:N]
music = music / rms(music) * db(-34)
venv = np.sqrt(np.convolve(voice ** 2, np.ones(int(.25 * SR)) / int(.25 * SR), "same"))
duck = 1 - 0.5 * np.clip(venv / db(-24), 0, 1)
duck = np.convolve(duck, np.ones(int(.3 * SR)) / int(.3 * SR), "same")
fade = np.ones(N)
fo = int(3.5 * SR)
fade[-fo:] = np.linspace(1, 0, fo) ** 2
fi = int(1.2 * SR)
fade[:fi] = np.linspace(0, 1, fi)
mix = voice + music * duck * fade + fxbuf * 0.9
from scipy.ndimage import minimum_filter1d, uniform_filter1d
vr = rms(voice[np.abs(voice) > 1e-4])
mix = mix * (db(-18) / vr)
peak = float(np.max(np.abs(mix)))
thr = 0.89
g = np.minimum(1.0, thr / np.maximum(np.abs(mix), 1e-9))
g = uniform_filter1d(minimum_filter1d(g, int(.012 * SR) | 1), int(.006 * SR))
g = np.minimum(g, uniform_filter1d(minimum_filter1d(g, int(.08 * SR) | 1), int(.04 * SR)) + 0.0)
mix = mix * g
over = np.abs(mix) > 0.97
mix = np.clip(mix, -0.97, 0.97)
sf.write(OUT, mix.astype(np.float32), SR, subtype="PCM_24")
json.dump({"duration": round(total, 2), "marks": marks, "segments": segs,
           "limited_samples": int(over.sum()), "min_gain_db": round(float(20*np.log10(g.min())),1), "time_limited_s": round(float((g<0.999).sum()/SR),1),
           "peak_before_norm": round(float(peak), 3)},
          open(OUT.replace(".wav", ".json"), "w"), ensure_ascii=False, indent=1)
print("ok", round(total, 1), "s; peak", round(float(peak), 3))
