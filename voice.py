"""Nói thành chữ: chọn micro, dựng lệnh thu và lệnh chép lời. Bộ nhận do voice-setup.sh cài, chạy ngay tại máy."""
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.realpath(__file__))
ENGINE_DIR = os.path.expanduser('~/.local/share/agent-lobby-voice')  # ngoài thư mục cài của app: cài lại app không mất
SITE, MODEL = f'{ENGINE_DIR}/site', f'{ENGINE_DIR}/model'
MODEL_FILES = {'encoder': f'{MODEL}/encoder-epoch-12-avg-8.int8.onnx', 'decoder': f'{MODEL}/decoder-epoch-12-avg-8.onnx',
               'joiner': f'{MODEL}/joiner-epoch-12-avg-8.int8.onnx', 'tokens': f'{MODEL}/tokens.txt'}
MAX_SECONDS = 60
NO_ENGINE = f'Chưa cài bộ nhận giọng nói. Chạy {ROOT}/voice-setup.sh rồi bấm lại.'.replace(os.path.expanduser('~'), '~')
NO_MIC = 'Máy chưa có micro. Cắm micro rồi bấm lại.'
NOT_HEARD = 'Không nghe rõ, sếp nói lại giúp em.'


def ready():
    return all(os.path.exists(path) for path in (f'{SITE}/sherpa_onnx', *MODEL_FILES.values()))


def mic_source(sources, default):
    """Nguồn thu, từ output của `pactl list sources short`. Nguồn .monitor là tiếng loa, không phải micro."""
    if os.environ.get('AGENT_LOBBY_MIC'):
        return os.environ['AGENT_LOBBY_MIC']
    names = [line.split('\t')[1] for line in sources.splitlines() if '\t' in line]
    mics = [name for name in names if not name.endswith('.monitor')]
    return default if default in mics else next(iter(mics), None)


def find_mic():
    def pactl(*args):
        return subprocess.run(['pactl', *args], capture_output=True, text=True, timeout=2).stdout.strip()
    try:
        return mic_source(pactl('list', 'sources', 'short'), pactl('get-default-source'))
    except (OSError, subprocess.TimeoutExpired):
        return None


def record_argv(source, path):
    # setpriv: app chết đột ngột thì máy thu dừng theo, micro không bị bỏ quên đang bật.
    # Không xin độ trễ ngắn thì PulseAudio gom tới 2 giây mới giao một lần, bấm Dừng là mất đoạn cuối câu.
    return ['setpriv', '--pdeathsig', 'INT', 'parecord', f'--device={source}', '--rate=16000', '--channels=1', '--format=s16le', '--file-format=wav',
            '--latency-msec=50', path]


def stt_argv(path):
    return ['env', f'PYTHONPATH={SITE}', sys.executable, f'{ROOT}/voice_stt.py', path]


def tidy(text):
    """Model trả CHỮ HOA, không dấu câu."""
    return ' '.join(text.lower().split())
