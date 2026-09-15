#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
render.py — Monta as micro-aulas (slides + locução) em arquivos MP4.

COMO USAR
=========
1) Gere o áudio de cada aula no seu TTS a partir dos textos em /locucao/*.txt
   e salve em /audio/ com o MESMO nome da aula. Ex.: audio/02_aula1.mp3
   (extensões aceitas: .mp3 .wav .m4a .aac)
2) Tenha o ffmpeg e o ffprobe instalados.
3) Rode:  python3 render.py
   Os vídeos saem em /videos/<id>.mp4

OBS: Se não houver áudio para uma aula, o vídeo é gerado em silêncio usando as
durações-alvo do montagem.json (útil para pré-visualizar o tempo dos slides).
"""
import json, os, subprocess, tempfile, shutil, sys

BASE = os.path.dirname(os.path.abspath(__file__))
AUDIO_EXTS = (".mp3", ".wav", ".m4a", ".aac")
RES_W, RES_H, FPS = 1920, 1080, 30

def need(bin_):
    if shutil.which(bin_) is None:
        sys.exit(f"ERRO: '{bin_}' não encontrado. Instale o ffmpeg (inclui ffprobe).")

def audio_for(aid):
    for ext in AUDIO_EXTS:
        p = os.path.join(BASE, "audio", aid + ext)
        if os.path.exists(p): return p
    return None

def dur_of(path):
    out = subprocess.run(["ffprobe","-v","error","-show_entries","format=duration",
        "-of","default=noprint_wrappers=1:nokey=1", path],
        capture_output=True, text=True)
    try: return float(out.stdout.strip())
    except: return 0.0

def scene_durations(cenas, total):
    pesos = [max(1, c.get("seg",1)) for c in cenas]
    soma = sum(pesos)
    return [total * w / soma for w in pesos]

def build(aula):
    aid = aula["id"]
    cenas = aula["cenas"]
    audio = audio_for(aid)
    if audio:
        total = dur_of(audio)
        if total <= 0: total = float(aula["duracao_alvo_seg"])
        durs = scene_durations(cenas, total)
        print(f"  • {aid}: áudio {total:.1f}s — {len(cenas)} cena(s)")
    else:
        durs = [float(c["seg"]) for c in cenas]
        print(f"  • {aid}: SEM áudio — vídeo silencioso ({sum(durs):.0f}s)")

    # lista do concat demuxer (caminhos absolutos)
    lst = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8")
    last = None
    for c, d in zip(cenas, durs):
        img = os.path.join(BASE, c["slide"]); last = img
        lst.write(f"file '{img}'\n"); lst.write(f"duration {d:.3f}\n")
    if last: lst.write(f"file '{last}'\n")   # repete o último (exigência do demuxer)
    lst.close()

    vf = (f"fps={FPS},scale={RES_W}:{RES_H}:force_original_aspect_ratio=decrease,"
          f"pad={RES_W}:{RES_H}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p")
    out = os.path.join(BASE, "videos", aid + ".mp4")
    cmd = ["ffmpeg","-y","-f","concat","-safe","0","-i", lst.name]
    if audio: cmd += ["-i", audio]
    cmd += ["-map","0:v"]
    if audio: cmd += ["-map","1:a","-c:a","aac","-b:a","192k","-shortest"]
    cmd += ["-vf", vf, "-c:v","libx264","-preset","medium","-crf","20",
            "-pix_fmt","yuv420p", out]
    r = subprocess.run(cmd, capture_output=True, text=True)
    os.unlink(lst.name)
    if r.returncode != 0:
        print("    ! erro ffmpeg:\n", r.stderr[-800:]); return False
    return True

def main():
    need("ffmpeg"); need("ffprobe")
    with open(os.path.join(BASE,"montagem.json"), encoding="utf-8") as f:
        m = json.load(f)
    os.makedirs(os.path.join(BASE,"videos"), exist_ok=True)
    print(f"Renderizando {len(m['aulas'])} aula(s) em {RES_W}x{RES_H}@{FPS}…")
    ok = sum(1 for a in m["aulas"] if build(a))
    print(f"\nConcluído: {ok}/{len(m['aulas'])} vídeo(s) em /videos")

if __name__ == "__main__":
    main()
