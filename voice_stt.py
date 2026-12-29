#!/usr/bin/python3
"""Chép lời một file wav (một kênh, 16 bit), in một dòng JSON. Chạy riêng để model không nằm lại trong RAM của app."""
import json
import sys
import wave
from array import array

import voice


def listen(path):
    import sherpa_onnx  # nằm trong voice.SITE, voice.stt_argv đưa vào PYTHONPATH
    try:
        with wave.open(path) as wav:
            rate, pcm = wav.getframerate(), array('h', wav.readframes(wav.getnframes()))
    except EOFError:
        return ''  # bấm Dừng trước khi micro kịp mở: file còn trống
    if len(pcm) < rate * 0.3:
        return ''  # bấm nhầm: ngắn hơn một tiếng nói
    engine = sherpa_onnx.OfflineRecognizer.from_transducer(**voice.MODEL_FILES, num_threads=4)
    stream = engine.create_stream()
    stream.accept_waveform(rate, [s / 32768 for s in pcm])
    engine.decode_stream(stream)
    text = voice.tidy(stream.result.text)
    return '' if text == 'ừ' else text  # im lặng hay tiếng ồn, model này luôn ra đúng một chữ "ừ"


if __name__ == '__main__':
    try:
        out = {'ok': True, 'text': listen(sys.argv[1])}
    except Exception as e:  # lỗi gì cũng phải ra JSON cho app đọc
        out = {'ok': False, 'error': f'{type(e).__name__}: {e}'}
    print(json.dumps(out, ensure_ascii=False))
