"""Gera a mensagem com o ElevenLabs (uma só gravação, com tempos por letra),
acrescenta as pausas do guião, a música, os guizos e o sino, e grava em WAV."""
import json, sys, os, base64, subprocess, urllib.request, tempfile
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
from scipy.ndimage import uniform_filter1d

SR = 48000
rng = np.random.default_rng(7)

def api_tts(voice_id, text, out_json, model="eleven_v3", settings=None, seed=None):
    body = {"text": text, "model_id": model}
    if settings: body["voice_settings"] = settings
    if seed is not None: body["seed"] = seed
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_128",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "xi-api-key": "proxy-injected"})
    try:
        d = json.load(urllib.request.urlopen(req, timeout=600))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"HTTP {e.code}: {e.read()[:600].decode(errors='replace')}")
    json.dump(d, open(out_json, "w"))
    return d

def decode_mp3(b64, path):
    open(path, "wb").write(base64.b64decode(b64))
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

# ---------- sound effects (same as the earlier versions) ----------
def env_tone(f, dur, vol, att=0.006):
    t = np.arange(int(dur * SR)) / SR
    return vol * np.minimum(t / att, 1) * np.exp(-t * (9.2 / dur)) * np.sin(2 * np.pi * f * t)

def place(buf, sig, t):
    i = max(0, int(t * SR))
    n = min(len(sig), len(buf) - i)
    if n > 0:
        buf[i:i + n] += sig[:n]

def bell(f):
    out = np.zeros(int(3.2 * SR))
    for m, v, d in [(1, .22, 3), (2.01, .1, 2), (2.76, .08, 1.6), (5.4, .04, 1), (8.93, .02, .6)]:
        s = env_tone(f * m, d, v); out[:len(s)] += s
    return out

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
            k = i / 29; f = 700 * 2 ** (k * 2.3) * (1 + rng.random() * .05); v = .015 + .05 * k
            place(b, env_tone(f, .4, v) + env_tone(3 * f, .4, v / 9), k * 1.5)
    elif name == "sleigh":
        dur = 7.5
        hp = butter(4, 6000, "highpass", fs=SR, output="sos")
        for s in range(int(dur / .16)):
            k = s * .16
            v = min(1, k / .8) * min(1, (dur - k) / 3.5) * (.5 if s % 2 else 1)
            if v < .02: continue
            for j in range(5):
                place(b, env_tone(2600 + rng.random() * 3800, .14, .022 * v), k + rng.random() * .03)
            n = int(.07 * SR)
            place(b, sosfilt(hp, rng.standard_normal(n)) * np.exp(-np.arange(n) / SR * 60) * .07 * v, k)
    return b

MEL = [[67,3],[69,1],[67,2],[64,6],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[71,6],[72,4],[72,2],[67,6],
 [69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],
 [74,4],[74,2],[77,3],[74,1],[71,2],[72,6],[76,6],[72,2],[67,2],[64,2],[67,3],[65,1],[62,2],[60,12]]

def music_box(N):
    m = np.zeros(N + 3 * SR); tm, i = 0.15, 0
    while tm < N / SR:
        if i >= len(MEL): i = 0; tm += 6 * .3; continue
        n, l = MEL[i]; i += 1
        f = 440 * 2 ** ((n + 12 - 69) / 12)
        note = env_tone(f, 2.2, .5)
        note[:int(.6 * SR)] += env_tone(2 * f, .6, .12)
        note[:int(.3 * SR)] += env_tone(3 * f, .3, .04)
        place(m, note, tm); tm += l * .3
    return m[:N]

def rms(x): return float(np.sqrt(np.mean(x ** 2) + 1e-12))
def db(g): return 10 ** (g / 20)

# ---------- assemble ----------
PAUSES = [  # (phrase, which occurrence, extra seconds after it, effect at start of the pause)
    ("para ti é...", 1, 1.2, "shimmer"),
    ("meu trenó! Ho, ho, ho!", 1, 0.5, None),
]
CUES = [  # (phrase, occurrence, effect at its start, offset)
    ("uma viagem à Disney", 1, "chord", -0.05),
    ("floquinhos", 1, "twinkle", -0.1),
    ("Se ouvires guizos", 1, "sleigh", -0.4),
]

def main(voice_id, out_wav, settings_json="{}", seed="11"):
    text = open("guiao.txt").read().strip()
    cache = out_wav.replace(".wav", ".json")
    try:
        d = json.load(open(cache))
    except FileNotFoundError:
        d = api_tts(voice_id, text, cache, settings=json.loads(settings_json) or None, seed=int(seed))
    x = decode_mp3(d["audio_base64"], out_wav.replace(".wav", "_raw.mp3"))
    al = d.get("normalized_alignment") or d["alignment"]
    chars, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    tempo = float(os.environ.get("TEMPO", "1"))
    if os.environ.get("TARGET"):
        tempo = (len(x) / SR) / float(os.environ["TARGET"])
    if tempo != 1:
        with tempfile.TemporaryDirectory() as tmp:
            i, o = os.path.join(tmp, "i.wav"), os.path.join(tmp, "o.wav")
            sf.write(i, x.astype(np.float32), SR, subtype="FLOAT")
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", i, "-af",
                            f"rubberband=tempo={tempo}:pitchq=quality:transients=mixed", o], check=True)
            x, _ = sf.read(o)
        st = [t / tempo for t in st]; en = [t / tempo for t in en]
    s = "".join(chars)

    def pos(phrase, occ):
        i = -1
        for _ in range(occ):
            i = s.find(phrase, i + 1)
            if i < 0: raise SystemExit(f"não encontrei: {phrase!r}")
        return i

    def cut_after(phrase, occ):
        j = pos(phrase, occ) + len(phrase) - 1
        a = en[j]
        k = j + 1
        while k < len(chars) and not chars[k].strip(): k += 1
        b = st[k] if k < len(chars) else len(x) / SR
        if b - a < 0.06: return (a + b) / 2
        # quietest 20 ms inside the gap
        w = int(.02 * SR); ia, ib = int(a * SR), int(b * SR)
        e = [rms(x[i:i + w]) for i in range(ia, max(ia + 1, ib - w), w // 2)]
        return (ia + int(np.argmin(e)) * (w // 2) + w // 2) / SR

    cuts = sorted((cut_after(p, o), extra, fx) for p, o, extra, fx in PAUSES)
    intro = 1.8
    def remap(t):  # time in the raw take -> time in the final mix
        return intro + t + sum(extra for c, extra, _ in cuts if c <= t)

    N = int((remap(len(x) / SR) + 5.0) * SR)
    voice = np.zeros(N); fxb = np.zeros(N)
    prev = 0.0
    for c, extra, fx in cuts + [(len(x) / SR, 0, None)]:
        seg = x[int(prev * SR):int(c * SR)]
        place(voice, seg, remap(prev))
        if fx: place(fxb, sfx(fx), remap(c) - extra + 0.05)
        prev = c
    for p, o, fx, off in CUES:
        place(fxb, sfx(fx), remap(st[pos(p, o)]) + off)
    end = remap(len(x) / SR)
    place(fxb, sfx("bell"), end + 0.3)

    voice = voice / rms(voice[np.abs(voice) > 1e-3]) * db(-19)
    if os.environ.get("DUMP"):
        sf.write(out_wav.replace(".wav", "_voice.wav"), (voice / max(1.0, np.max(np.abs(voice)) / 0.97)).astype(np.float32), SR, subtype="FLOAT")
        json.dump({"chars": chars, "st": [remap(t) for t in st], "en": [remap(t) for t in en]},
                  open(out_wav.replace(".wav", "_chars.json"), "w"), ensure_ascii=False)
    mus = music_box(N); mus = mus / rms(mus) * db(-35)
    venv = np.sqrt(np.maximum(uniform_filter1d(voice ** 2, int(.25 * SR)), 0))  # evita raízes de negativos (NaN)
    duck = uniform_filter1d(1 - 0.5 * np.clip(venv / db(-25), 0, 1), int(.3 * SR))
    fade = np.ones(N); fo = int(3.5 * SR); fade[-fo:] = np.linspace(1, 0, fo) ** 2
    fi = int(1.2 * SR); fade[:fi] = np.linspace(0, 1, fi)
    mix = voice + mus * duck * fade + fxb * 0.9
    if not np.isfinite(mix).all():
        raise SystemExit("mistura com valores inválidos (NaN)")
    sf.write(out_wav, (mix / max(1.0, np.max(np.abs(mix)) / 0.97)).astype(np.float32), SR, subtype="PCM_24")
    json.dump({"intro": intro, "tempo": tempo, "cuts": [[c, e] for c, e, _ in cuts], "duration": N / SR,
               "bell": end + 0.3}, open(out_wav.replace(".wav", "_mix.json"), "w"))
    print("ok", round(N / SR, 1), "s | take", round(len(x) / SR, 1), "s | cuts", [round(c, 2) for c, _, _ in cuts])

if __name__ == "__main__":
    main(*sys.argv[1:])
