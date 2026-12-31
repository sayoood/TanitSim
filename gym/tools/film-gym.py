"""Score and assembly of the TanitRLGym film. Original music made here from sine waves and noise.
  FILM_SONG=113 (default): 112 BPM, D minor. FILM_SONG=114: 104 BPM, A minor, other chords and melody. FILM_SONG=116: 100 BPM, B minor. FILM_SONG=118: 106 BPM, F sharp minor. FILM_SONG=5 (hall 5): 110 BPM, E minor. FILM_SONG=119: 96 BPM, G major. FILM_SONG=120 and 121 (operation center): 108 BPM, C minor and 98 BPM, E flat major. FILM_TITLE=title in the file
  python film-gym.py <folder with order.json and *.h264> <out.mp4> [ffmpeg video options, default -c:v copy]
order.json: [{id, seconds, level, build}]  level 0..1 = energy of the music, build = the music rises during the shot"""
import sys, json, os, wave, subprocess, numpy as np
folder, out = sys.argv[1:3]; shots = json.load(open(os.path.join(folder, 'order.json'), encoding='utf-8'))
R = 48000; tau = 2*np.pi; SONG = os.environ.get('FILM_SONG', '113'); rng = np.random.default_rng(int(SONG)); starts = np.cumsum([0]+[s['seconds'] for s in shots]); total = float(starts[-1]); N = int((total+.5)*R)
mix = np.zeros((N, 2), np.float32); send = np.zeros((N, 2), np.float32); side = np.ones(N, np.float32)
clock = lambda d: np.arange(int(d*R))/R
hz = lambda n: 440*2**((n-69)/12)
env = lambda t, a, r: np.minimum(1, t/a)*np.minimum(1, np.maximum(0, t[-1]-t)/r)
def filt(x, f, q=4): X = np.fft.rfft(x); w = np.fft.rfftfreq(len(x), 1/R); return np.fft.irfft(X/(1+(w/f)**q)**.5, len(x))
def put(at, x, gain=1., pan=0., wet=0.):
    i = int(at*R); n = min(N-i, len(x))
    if n <= 0 or i < 0: return
    s = np.stack([x[:n]*np.cos((pan+1)*np.pi/4), x[:n]*np.sin((pan+1)*np.pi/4)], 1).astype(np.float32)*gain if x.ndim == 1 else (x[:n]*gain).astype(np.float32)
    mix[i:i+n] += s
    if wet: send[i:i+n] += s*wet
BEAT = 60/{'114': 104, '116': 100, '118': 106, '5': 110, '119': 96, '120': 108, '121': 98}.get(SONG, 112); BAR = 4*BEAT
chords = [(38, [50, 57, 62, 65, 69]), (34, [53, 58, 62, 65, 70]), (41, [53, 57, 60, 65, 72]), (36, [52, 55, 60, 64, 67])]       # Dm Bb F C
if SONG == '114': chords = [(33, [57, 60, 64, 69, 71]), (41, [53, 60, 64, 67, 69]), (36, [55, 60, 64, 67, 74]), (31, [55, 59, 62, 67, 74])]       # Am9 Fmaj7 Cadd9 G
if SONG == '116': chords = [(35, [59, 62, 66, 69, 73]), (31, [55, 59, 62, 66, 69]), (38, [57, 62, 66, 69, 76]), (33, [57, 61, 64, 69, 71])]       # Bm9 Gmaj7 Dadd9 A
if SONG == '118': chords = [(30, [54, 57, 61, 64, 68]), (38, [54, 57, 61, 62, 69]), (33, [57, 61, 64, 69, 71]), (28, [56, 59, 64, 66, 71])]       # F#m9 Dmaj7 Aadd9 E9
if SONG == '5': chords = [(28, [52, 55, 59, 62, 66]), (36, [55, 60, 64, 67, 71]), (31, [55, 59, 62, 67, 69]), (38, [54, 57, 62, 66, 69])]       # Em9 Cmaj7 Gadd9 D
if SONG == '119': chords = [(31, [55, 59, 62, 66, 69]), (28, [55, 59, 62, 64, 66]), (36, [55, 59, 60, 64, 67]), (38, [57, 62, 64, 66, 69])]       # Gmaj9 Em9 Cmaj7 D9
if SONG == '120': chords = [(36, [55, 60, 63, 67, 70]), (32, [56, 60, 63, 67, 72]), (39, [55, 58, 63, 65, 70]), (34, [53, 58, 62, 65, 72])]       # Cm7 Abmaj7 Eb9 Bb9
if SONG == '121': chords = [(39, [55, 58, 62, 65, 70]), (36, [55, 58, 60, 63, 70]), (32, [56, 60, 63, 67, 70]), (34, [53, 58, 60, 65, 70])]       # Ebmaj9 Cm7 Abmaj9 Bbsus9
def pad(notes, d, bright):
    t = clock(d); x = np.zeros((len(t), 2))
    for n in notes:
        for det, p in ((-.06, -.8), (.05, .8), (0, 0)):
            f = hz(n+det); ph = rng.random()*tau; s = sum(np.sin(tau*f*k*t+ph*k)/k**1.4 for k in range(1, 8)); x += np.stack([s*(1-p*.6), s*(1+p*.6)], 1)
    return np.stack([filt(x[:, i], 380+1900*bright) for i in (0, 1)], 1)*env(t, .9, 1.2)[:, None]*.012
def pluck(n, d=.9): t = clock(d); f = hz(n); return (np.sin(tau*f*t+2.2*np.exp(-14*t)*np.sin(tau*3*f*t))+.3*np.sin(tau*2.002*f*t))*np.exp(-5*t)*env(t, .003, .1)
def bass(n, d, b): t = clock(d); f = hz(n); return filt(sum(np.sin(tau*f*k*t)/k for k in range(1, 12)), 160+900*b*np.float64(1))*env(t, .006, .05)*np.exp(-2.2*t)
def kick(): t = clock(.4); return np.sin(tau*(45*t+2.1*(1-np.exp(-42*t))))*np.exp(-9*t)+.12*np.exp(-300*t)*np.sin(tau*1800*t)
def clap(): t = clock(.25); X = np.fft.rfft(rng.standard_normal(len(t))); w = np.fft.rfftfreq(len(t), 1/R); x = np.fft.irfft(X*np.exp(-((w-1900)/1100)**2), len(t)); return x/np.abs(x).max()*(np.exp(-26*t)+.5*np.exp(-60*np.maximum(0, t-.012)))
def hat(d=.05): t = clock(d); return np.diff(rng.standard_normal(len(t)), prepend=0)*np.exp(-85*t)*.5
def rise(d): t = clock(d); x = filt(rng.standard_normal(len(t)), 3200)*(t/d)**2.6; return x/np.abs(x).max()
def boom(): t = clock(3.); return np.sin(tau*(36*t+2.4*(1-np.exp(-11*t))))*np.exp(-1.6*t)*env(t, .004, .6)
K, C = kick(), clap()
def energy(at):
    i = int(min(max(0, np.searchsorted(starts, at, 'right')-1), len(shots)-1)); s = shots[i]; e = s.get('level', .6)
    return e*(.45+.55*(at-starts[i])/s['seconds']) if s.get('build') else e
for b in range(int(total/BAR)+1):
    at = b*BAR; e = energy(at+.1); root, notes = chords[(b//2) % 4]; end = at > total-7
    if b % 2 == 0: put(at, pad(notes, 2*BAR+1., e), 1., wet=.55)
    if end: continue
    if at > 3.5:
        for k in range(4):
            if e >= .45: put(at+k*BEAT, K, .34*min(1, e+.15)); i = int((at+k*BEAT)*R); m = min(int(.22*R), N-i); side[i:i+m] = np.minimum(side[i:i+m], .45+.55*np.arange(m)/(.22*R)) if m > 0 else side[i:i+m]
            if e >= .62 and k % 2: put(at+k*BEAT, C, .11*e, .05, .3)
        if e >= .5:
            for k in range(16 if e > .85 else 8): put(at+k*BAR/(16 if e > .85 else 8), hat(), (.06 if k % 2 else .03)*e, .4 if k % 2 else -.35)
        for k in range(8):
            if e >= .5 or k in (0, 3): put(at+k*BEAT/2, bass(root+(12 if k in (3, 6) and e > .6 else 0), BEAT*.48, e), .10+.05*e)
    seq = [0, 2, 4, 1, 3, 2, 4, 3, 0, 1, 4, 2, 3, 4, 2, 1] if SONG == '120' else [3, 1, 4, 2, 0, 2, 4, 1, 3, 0, 2, 4, 1, 4, 3, 2] if SONG == '121' else [1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 2, 4, 1, 2, 3, 4] if SONG == '5' else [0, 3, 1, 4, 2, 4, 1, 3, 0, 4, 2, 3, 1, 3, 2, 4] if SONG == '118' else [4, 2, 3, 1, 2, 0, 3, 4, 4, 1, 3, 2, 0, 2, 1, 3] if SONG == '116' else [0, 1, 2, 4, 3, 2, 1, 2, 0, 2, 3, 4, 2, 3, 1, 4] if SONG == '114' else [0, 2, 4, 3, 1, 4, 2, 3, 0, 3, 4, 2, 1, 2, 4, 3]; step = 16 if e >= .75 else 8
    for k in range(step):
        if e < .45 and k % 2: continue
        put(at+k*BAR/step, pluck(notes[seq[(k*16//step+b*3) % 16]]+12+(12 if e > .85 and k % 5 == 4 else 0)), .034+.026*e, -.6+1.2*((k*3) % 7)/6, .7)
for i, s in enumerate(shots):
    if i and os.path.basename(s['id'])[0] != os.path.basename(shots[i-1]['id'])[0]: put(starts[i]-1.9, rise(1.9), .05, wet=.4); put(starts[i], boom(), .24, wet=.2)
    if s.get('build'): put(starts[i], rise(s['seconds']), .05, wet=.3)
put(.2, boom(), .26, wet=.3); mix *= (.35+.65*side)[:, None]
L = int(2.4*R); ir = rng.standard_normal((L, 2))*np.exp(-np.arange(L)/R*2.6)[:, None]; ir[:int(.01*R)] = 0; n = 1 << int(np.ceil(np.log2(N+L)))
for c in (0, 1): mix[:, c] += (np.fft.irfft(np.fft.rfft(send[:, c], n)*np.fft.rfft(filt(ir[:, c], 5600), n), n)[:N]*.017).astype(np.float32)
# sound of single shots (the drive to the hall), if there is any
for s, at in zip(shots, starts):
    f = os.path.join(folder, s['id']+'.wav')
    if not os.path.exists(f): continue
    w = wave.open(f); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2).astype(np.float32)/32768; m = min(len(x), int(s['seconds']*R), N-int(at*R)); x = x[:m].copy(); k = int(.3*R); x[:k] *= np.linspace(0, 1, k)[:, None]; x[-k:] *= np.linspace(1, 0, k)[:, None]; mix[int(at*R):int(at*R)+m] += x*s.get('road', .4)
k = int(2.2*R); mix[-k:] *= np.linspace(1, 0, k)[:, None]; y = np.tanh(mix*1.25)/1.25; y *= .89/max(1e-6, np.abs(y).max()); a = os.path.join(folder, 'mix.wav')
with wave.open(a, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(R); w.writeframes((y[:int(total*R)]*32767).astype(np.int16).tobytes())
extra = sys.argv[3:] or ['-c:v', 'copy']
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-r', os.environ.get('FILM_FPS', '60'), '-f', 'h264', '-i', 'pipe:0', '-i', a, '-map', '0:v', '-map', '1:a', *extra, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-ar', '48000', '-c:a', 'aac', '-b:a', '224k', '-metadata', 'title='+os.environ.get('FILM_TITLE', 'TanitRLGym in TaniWorld 0.113'), '-movflags', '+faststart', out], stdin=subprocess.PIPE)
for s in shots:
    with open(os.path.join(folder, s['id']+'.h264'), 'rb') as f:
        while b := f.read(1 << 22): p.stdin.write(b)
p.stdin.close()
if p.wait(): raise SystemExit('ffmpeg failed')
print(out, round(total, 1), 's,', len(shots), 'shots')
