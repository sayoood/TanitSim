"""Hall 5: the short film (60 to 90 s) from the shots of the long one. Takes a part of every named shot and encodes it again; the music is made anew for the new length by film-gym.py.
  python gym/tools/truck-film-short.py <folder of truck-film.mjs> <new folder>          then: python gym/tools/film-gym.py <new folder> <short.mp4>
ffmpeg has to be in PATH."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
#      shot, first second, length: the parts in which the text has been read and something happens
CUT = [('a-open', .4, 6), ('b-problem', 3, 9), ('c-real', 4, 6), ('d-place', 1, 6), ('d-real', 4, 7), ('e-family', 4, 9), ('f-turn', 8, 9), ('j-hands', 5, 8), ('k-result', 8, 8), ('l-strangers', 3, 6), ('o-end', 2.5, 11.5)]
FPS = int(os.environ.get('FILM_FPS', '60'))      # the rate of truck-film.mjs --fps
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); have = {s['id']: s for s in json.load(open(os.path.join(src, 'order.json'), encoding='utf8'))}
def one(c):
    n, a, d = c; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-r', str(FPS), '-f', 'h264', '-i', os.path.join(src, n+'.h264'), '-vf', f'trim=start={a}:duration={d},setpts=PTS-STARTPTS', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-x264-params', 'keyint=60:bframes=0', '-frames:v', str(round(d*FPS)), '-f', 'h264', os.path.join(dst, n+'.h264')], check=True)
    return dict(have[n], seconds=d)
with ThreadPoolExecutor(2) as p: L = list(p.map(one, [c for c in CUT if c[0] in have]))
json.dump(L, open(os.path.join(dst, 'order.json'), 'w')); print(len(L), 'shots', sum(s['seconds'] for s in L), 's')
