// The encoder must write limited (tv) range H.264 whatever FFmpeg does by default: FFmpeg 7+ keeps the JPEG frames' full range, and a dark
// background then reads as black (QC "black bars", seen on an ubuntu-26.04 runner with FFmpeg 8). Skipped when ffmpeg is not installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const has = spawnSync('ffmpeg', ['-version']).status === 0;

test('encode_video.sh writes tv-range yuv420p from full-range JPEG frames', { skip: !has }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'enc-'));
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x0a1025:s=64x64:r=30:d=0.2', '-pix_fmt', 'yuvj420p', '-start_number', '0', path.join(d, 'f%05d.jpg')]);
  const out = path.join(d, 'o.mp4');
  execFileSync('sh', [new URL('../engine/encode_video.sh', import.meta.url).pathname, d, out, '30']);
  const info = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=pix_fmt,color_range', '-of', 'csv=p=0', out]).toString().trim();
  assert.equal(info, 'yuv420p,tv');
});
