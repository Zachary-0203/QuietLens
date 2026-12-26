"""Measure when the teacher's voice starts each word, for the word-by-word highlight.

Writes src/content/wordTiming.json: clip key -> start of every word as a share of the clip.
Run it after new sentences were recorded (npm run tts):

    node scripts/sentence-list.mjs > sentences.json
    pip install torch torchaudio librosa
    python scripts/align_words.py sentences.json
"""
import json
import re
import sys
from pathlib import Path

import librosa
import torch
import torchaudio

ROOT = Path(__file__).resolve().parent.parent
BUNDLE = torchaudio.pipelines.MMS_FA
MODEL = BUNDLE.get_model(with_star=False).eval()
SOUNDS = BUNDLE.get_dict(star=None)


def word_starts(clip, text):
    audio, _ = librosa.load(clip, sr=16000)
    words = [re.sub(r"[^a-z']", '', w.lower().replace('’', "'")) or 'a' for w in text.split()]
    tokens = [SOUNDS[c] for w in words for c in w if c in SOUNDS]
    with torch.inference_mode():
        emission, _ = MODEL(torch.tensor(audio)[None])
    path, score = torchaudio.functional.forced_align(emission, torch.tensor([tokens], dtype=torch.int32), blank=0)
    spans = torchaudio.functional.merge_tokens(path[0], score[0].exp())
    starts, i = [], 0
    for w in words:
        starts.append(round(spans[i].start / emission.shape[1], 4))
        i += sum(c in SOUNDS for c in w)
    return starts


sentences = json.loads(Path(sys.argv[1]).read_text())
timing = {key: word_starts(ROOT / 'public/tts' / f'{key}.mp3', text) for key, text in sentences.items()}
(ROOT / 'src/content/wordTiming.json').write_text(json.dumps(timing, separators=(',', ':')) + '\n')
print(len(timing), 'sentences')
