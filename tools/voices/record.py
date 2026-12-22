# Turns one Agora conversation into a recording, with free voices (Kokoro, open source). No account, no bill.
#
# HOW TO USE IT
#   python3 record.py conversation.json
#   conversation.json looks like: {"id": "...", "lines": [["Emerson", "What he says..."], ["Mill", "What he answers..."]]}
#
# WHAT IT MAKES, in the site's "voices" folder
#   <id>.mp3    the whole conversation, spoken
#   <id>.json   when each line and each sentence starts, so the table can move along with the voice
#   index.json  the list of conversations that have a recording (this is what makes the Listen button appear)
import json, os, re, subprocess, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'voices')
MODEL = os.environ.get('KOKORO_DIR', HERE)            # the folder that holds the two voice files

# Who sounds like what: a voice (or a mix of voices), how fast they talk, and which English they speak
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
# Names the voice would say wrong, spelled the way they sound. Only the recording sees this, never the page
SAY = {'Weil': 'Vay', 'Nietzsche': 'Neecha', 'Camus': 'Camoo', 'Sartre': 'Sart', 'Zhuangzi': 'Jwongdzuh', 'junzi': 'joondzuh', 'humaneness': 'humane-ness'}

SENTENCE_GAP, LINE_GAP, RATE = 0.30, 1.30, 24000       # seconds of quiet between sentences and between speakers

def voice(k, mix):
    return sum(k.get_voice_style(name) * share for name, share in mix.items())

def sentences(text):                                   # [(where it starts in the line, the sentence)]
    return [(m.start(), m.group().strip()) for m in re.finditer(r'[^.!?]+[.!?]+["\u201d\u2019)]*\s*|[^.!?]+$', text) if m.group().strip()]

def spoken(text):
    for word, sound in SAY.items(): text = re.sub(r'\b' + word + r'\b', sound, text)
    return text.replace('\u2019', "'")

def record(talk):
    k = Kokoro(os.path.join(MODEL, 'kokoro-v1.0.int8.onnx'), os.path.join(MODEL, 'voices-v1.0.bin'))
    parts, marks, now = [np.zeros(int(RATE * 0.4), 'float32')], [], 0.4
    for name, text in talk['lines']:
        c = CAST[name]; style = voice(k, c['voice']); start = now; at = []
        for where, s in sentences(text):
            a, _ = k.create(spoken(s), voice=style, speed=c['speed'], lang=c['english'])
            a = a.astype('float32'); a = np.clip(a * (0.075 / max(1e-4, float(np.sqrt((a ** 2).mean())))), -0.95, 0.95)      # everyone equally loud
            at.append([where, round(now, 2)]); parts += [a, np.zeros(int(RATE * SENTENCE_GAP), 'float32')]; now += len(a) / RATE + int(RATE * SENTENCE_GAP) / RATE
        end = now - SENTENCE_GAP
        parts.append(np.zeros(int(RATE * (LINE_GAP - SENTENCE_GAP)), 'float32')); now += int(RATE * (LINE_GAP - SENTENCE_GAP)) / RATE
        marks.append({'who': name, 'n': len(text), 'start': round(start, 2), 'end': round(end, 2), 'at': at})
    os.makedirs(OUT, exist_ok=True); wav = os.path.join(OUT, talk['id'] + '.wav'); sf.write(wav, np.concatenate(parts), RATE)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '56k', wav[:-4] + '.mp3'], check=True); os.remove(wav)
    json.dump({'length': round(now, 2), 'lines': marks}, open(wav[:-4] + '.json', 'w'), separators=(',', ':'))
    ids = sorted({f[:-4] for f in os.listdir(OUT) if f.endswith('.mp3')}); json.dump(ids, open(os.path.join(OUT, 'index.json'), 'w'))
    print(talk['id'], 'is', round(now / 60, 1), 'minutes long')

if __name__ == '__main__':
    record(json.load(open(sys.argv[1])))
