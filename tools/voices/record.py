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
import glob, hashlib, json, os, re, subprocess, sys
import numpy as np, soundfile as sf, onnxruntime, phonemizer, espeakng_loader
from scipy.signal import resample_poly
from kokoro_onnx import Kokoro
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'voices')
MODEL = os.environ.get('KOKORO_DIR', HERE)            # the folder that holds the voice files

# Who sounds like what: a voice (or a mix of voices), how fast they talk, and which English they speak.
# A few have an accent (see below)
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
# Names the voice would say wrong, spelled the way they sound. Only the recording sees this, never the page
SAY = {'Weil': 'Vay', 'Nietzsche': 'Neecha', 'Camus': 'Camoo', 'Sartre': 'Sart', 'Zhuangzi': 'Jwongdzuh', 'junzi': 'joondzuh', 'humaneness': 'humane-ness'}

SENTENCE_GAP, LINE_GAP, RATE = 0.30, 1.30, 24000       # seconds of quiet between sentences and between speakers

def voice(k, mix):
    return sum(k.get_voice_style(name) * share for name, share in mix.items())

def sentences(text):                                   # [(where it starts in the line, the sentence)]
    out = []
    for m in re.finditer(r'[^.!?]+(?:[.!?]+["\'\u201d\u2019)]*(?:\s+|$)|$|[.!?]+)', text):
        joins = out and (re.search(r'(\b(Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|[A-Z])\.|[.!?]\S*)$', out[-1][1]) and not out[-1][1].endswith((' ', '\n')) or re.search(r'\b(Mr|Mrs|Ms|Dr|St|vs|[A-Z])\.\s*$', out[-1][1]) or not re.search('[A-Za-z]', m.group()))
        if joins and len(out[-1][1].strip()) < 400: out[-1][1] += m.group()          # "Mr. Hume" is one name, not two sentences
        else: out.append([m.start(), m.group()])
    return [(where, s.strip()) for where, s in out if re.search('[A-Za-z]', s)]

def spoken(text):
    for word, sound in SAY.items(): text = re.sub(r'\b' + word + r'\b', sound, text)
    return text.replace('\u2019', "'")

# A German accent: the English sounds a German speaker finds hard, swapped for the nearest ones they'd use
END = '(?=[ ,.!?;:]|$)'
def german(ph, how):
    if how == 'light': return re.sub('(?<!k)w', 'v', ph)                                     # only "what" > "vat"
    ph = ph.replace('w', 'v').replace('\u00e6', '\u025b'); ph = re.sub('d' + END, 't', ph); ph = re.sub('z' + END, 's', ph)      # also "bat" > "bet", "good" > "goot"
    if how != 'native': return ph.replace('\u0279', '\u027e')                                # the r is tapped
    for eng, ger in {'\u0279': '\u027e', '\u028c': 'a', '\u025a': '\u0250', '\u0251\u02d0': 'a\u02d0', 'o\u028a': 'o\u02d0', 'e\u026a': 'e\u02d0', '\u1d7b': '\u026a'}.items(): ph = ph.replace(eng, ger)
    return ph                                                                                # for a voice that only ever learned German sounds

# Most voices come from Kokoro. A few come from Piper, which has more people to choose from
kokoro, pipers = None, {}
def say(c, text):
    global kokoro
    if 'piper' in c:
        if c['piper'] not in pipers: pipers[c['piper']] = Piper(os.path.join(MODEL, c['piper']))
        ph = phonemizer.phonemize(spoken(text), 'en-us', preserve_punctuation=True, with_stress=True).strip()
        a = pipers[c['piper']].say(german(ph, c['accent']) if c.get('accent') else ph, c.get('person', 0), c['slow']); rate = pipers[c['piper']].rate
        if rate != RATE: a = resample_poly(a, RATE, rate)
    else:
        if not kokoro: kokoro = Kokoro(os.path.join(MODEL, 'kokoro-v1.0.onnx'), os.path.join(MODEL, 'voices-v1.0.bin'))
        a, _ = kokoro.create(spoken(text), voice=voice(kokoro, c['voice']), speed=c['speed'], lang=c['english'])
    a = np.asarray(a, 'float32'); return np.clip(a * (0.075 / max(1e-4, float(np.sqrt((a ** 2).mean())))), -0.95, 0.95).astype('float32')      # everyone equally loud

class Piper:
    def __init__(self, folder):
        f = glob.glob(os.path.join(folder, '*.onnx'))[0]; self.how = json.load(open(f + '.json')); self.rate = self.how['audio']['sample_rate']
        self.net = onnxruntime.InferenceSession(f, providers=['CPUExecutionProvider'])
    def say(self, ph, person, slow):
        m = self.how['phoneme_id_map']; ids = [*m['^'], *m['_']]
        for c in ph:
            if c in m: ids += [*m[c], *m['_']]
        ids += m['$']; i = self.how['inference']
        x = {'input': np.array([ids], 'int64'), 'input_lengths': np.array([len(ids)], 'int64'), 'scales': np.array([i['noise_scale'], slow, i['noise_w']], 'float32')}
        if 'sid' in [n.name for n in self.net.get_inputs()]: x['sid'] = np.array([person], 'int64')
        return self.net.run(None, x)[0].squeeze()

# A short code for who speaks, in which voice, saying what. If any of it changes, the code changes, and catchup.py records it again
def stamp(talk):
    return hashlib.sha256(json.dumps([[n, t, CAST[n], SAY] for n, t in talk['lines']], sort_keys=True).encode()).hexdigest()[:12]

def record(talk):
    parts, marks, now = [np.zeros(int(RATE * 0.4), 'float32')], [], 0.4
    for name, text in talk['lines']:
        c = CAST[name]; start = now; at = []
        for where, s in sentences(text):
            a = say(c, s)
            at.append([where, round(now, 2)]); parts += [a, np.zeros(int(RATE * SENTENCE_GAP), 'float32')]; now += len(a) / RATE + int(RATE * SENTENCE_GAP) / RATE
        end = now - SENTENCE_GAP
        parts.append(np.zeros(int(RATE * (LINE_GAP - SENTENCE_GAP)), 'float32')); now += int(RATE * (LINE_GAP - SENTENCE_GAP)) / RATE
        marks.append({'who': name, 'n': len(text), 'start': round(start, 2), 'end': round(end, 2), 'at': at})
    os.makedirs(OUT, exist_ok=True); wav = os.path.join(OUT, talk['id'] + '.wav'); sf.write(wav, np.concatenate(parts), RATE)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '56k', wav[:-4] + '.mp3'], check=True); os.remove(wav)
    json.dump({'length': round(now, 2), 'made': stamp(talk), 'lines': marks}, open(wav[:-4] + '.json', 'w'), separators=(',', ':'))
    ids = sorted({f[:-4] for f in os.listdir(OUT) if f.endswith('.mp3')}); json.dump(ids, open(os.path.join(OUT, 'index.json'), 'w'))
    print(talk['id'], 'is', round(now / 60, 1), 'minutes long')

if __name__ == '__main__':
    record(json.load(open(sys.argv[1])))
