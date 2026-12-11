#!/usr/bin/env python3
"""Kokoro-82M text to speech, many sentences in one run (the model loads once).
Usage: kokoro_say.py <model.onnx> <voices.bin> <voice> <speed> <lang> <jobs.json>
jobs.json = [{"text": "...", "out": "/path/tts_0.wav"}, ...]. Needs: pip install kokoro-onnx soundfile"""
import json, sys
import soundfile as sf
from kokoro_onnx import Kokoro

model, voices, voice, speed, lang, jobs = sys.argv[1:7]
k = Kokoro(model, voices)
for j in json.load(open(jobs)):
    samples, rate = k.create(j['text'], voice=voice, speed=float(speed), lang=lang)
    sf.write(j['out'], samples, rate)
print('ok')
