# Finds every Question of the Day that has no recording yet, and records it. GitHub runs this by itself (see .github/workflows/voices.yml).
# It reads the same public conversations a visitor sees. It never changes anything in the Agora.
import json, os, re, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(HERE, '..', '..'); VOICES = os.path.join(SITE, 'voices')
MINUTES = float(os.environ.get('MINUTES', 45))         # stop starting new ones after this long; the next run carries on

core = open(os.path.join(SITE, 'agora-core.js')).read()                                        # the site's own public address and public key
URL = re.search(r'https://[a-z0-9]+\.supabase\.co', core).group(); KEY = re.search(r'sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]+', core).group()

def ask(what):
    r = urllib.request.Request(URL + '/rest/v1/' + what, headers={'apikey': KEY})
    return json.load(urllib.request.urlopen(r, timeout=30))

def main():
    import record as R
    began, made, failed = time.time(), 0, 0
    for c in ask('conversations?select=id,question&is_qotd=eq.true&order=qotd_date.desc&limit=1000'):
        lines = ask('lines?select=speaker,body&conversation_id=eq.' + c['id'] + '&order=position.asc')
        talk = {'id': c['id'], 'lines': [[l['speaker'], l['body']] for l in lines]}
        if not lines or any(n not in R.CAST for n, _ in talk['lines']): print('skipped (nobody has cast one of the speakers):', c['question']); continue
        have = os.path.join(VOICES, c['id'] + '.json')
        if os.path.exists(have) and json.load(open(have)).get('made') == R.stamp(talk): continue
        if time.time() - began > MINUTES * 60: print('out of time, the rest will be done next run'); break
        print('recording:', c['question'], flush=True)
        try: R.record(talk); made += 1
        except Exception as e: failed += 1; print('  could not record this one:', repr(e)[:300], flush=True)      # carry on with the others
    print(made, 'recorded,', failed, 'failed')
    if failed: sys.exit(1)                             # so GitHub shows a red mark and we know to look

if __name__ == '__main__': main()
