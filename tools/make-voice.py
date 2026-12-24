"""Records the coach: turns tools/lines.json into voice/*.mp3 and voice/clips.js.

    pip install kokoro-onnx soundfile lameenc
    python tools/make-voice.py kokoro-v1.0.onnx voices-v1.0.bin

The voice is Kokoro-82M (Apache 2.0), "af_heart". Model files:
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
After changing any line, bump VOICE_VERSION in sw.js.
"""
import json, pathlib, sys
import lameenc
import numpy as np
from kokoro_onnx import Kokoro

ROOT = pathlib.Path(__file__).resolve().parent.parent
NUMBERS = ("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
           "seventeen eighteen nineteen twenty").split()
NUMBERS += [f"twenty {n}" for n in NUMBERS[:9]] + ["thirty"]

lines = json.loads((ROOT / "tools/lines.json").read_text())
lines.update({f"n-{i}": [f"{word.capitalize()}."] for i, word in enumerate(NUMBERS, 1)})
lines["n-6"] = ["And six."]   # on its own, "six" comes out garbled
kokoro = Kokoro(sys.argv[1], sys.argv[2])


def record(text, short):
    audio, rate = kokoro.create(text, voice="af_heart", speed=0.95 if short else 1.05, lang="en-us")
    # Trim silence so words land on the beat, then even out the loudness.
    loud = np.flatnonzero(np.abs(audio) > 0.004)
    audio = audio[max(0, loud[0] - int(rate * 0.03)): loud[-1] + int(rate * 0.12)].copy()
    level = np.sqrt(np.mean(audio[np.abs(audio) > 0.02] ** 2))
    audio = np.tanh(audio * 0.17 / level) * 0.95
    fade = int(rate * 0.04)
    audio[-fade:] *= np.linspace(1, 0, fade)
    return audio, rate


clips = {}
for name, takes in lines.items():
    clips[name] = []
    for i, text in enumerate(takes, 1):
        audio, rate = record(text, name.startswith(("word-", "n-")))
        mp3 = lameenc.Encoder()
        mp3.set_bit_rate(56); mp3.set_in_sample_rate(rate); mp3.set_channels(1); mp3.set_quality(2); mp3.silence()
        file = f"{name}-{i}.mp3"
        (ROOT / "voice" / file).write_bytes(bytes(mp3.encode((audio * 32767).astype(np.int16).tobytes()) + mp3.flush()))
        clips[name].append([file, round(len(audio) / rate, 2)])

# Loaded by both the page and the service worker, so a plain script rather than a module.
(ROOT / "voice/clips.js").write_text(
    "/* Made by tools/make-voice.py: line name -> takes as [file, seconds]. */\nglobalThis.VOICE_CLIPS = "
    + json.dumps(clips, separators=(",", ":")).replace('"],[', '"],[').replace(']],"', ']],\n"') + ";\n")
print(sum(len(t) for t in clips.values()), "clips")
