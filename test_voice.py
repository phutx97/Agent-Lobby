import os
import unittest
from unittest import mock

import voice

SPEAKER = 'alsa_output.pci.analog-stereo.monitor'
MIC, USB = 'alsa_input.pci.analog-stereo', 'alsa_input.usb-headset.mono'


def listing(*names):
    return '\n'.join(f'{i}\t{name}\tmodule-alsa-card.c\ts16le 2ch 44100Hz\tIDLE' for i, name in enumerate(names, 1))


@mock.patch.dict(os.environ)
class MicSource(unittest.TestCase):
    def setUp(self):
        os.environ.pop('AGENT_LOBBY_MIC', None)

    def test_speaker_monitor_is_not_a_mic(self):
        self.assertIsNone(voice.mic_source(listing(SPEAKER), SPEAKER))
        self.assertIsNone(voice.mic_source('', ''))

    def test_default_mic_wins(self):
        self.assertEqual(voice.mic_source(listing(SPEAKER, MIC, USB), USB), USB)

    def test_default_is_monitor_but_a_mic_exists(self):
        self.assertEqual(voice.mic_source(listing(SPEAKER, MIC), SPEAKER), MIC)

    def test_env_picks_the_mic(self):
        os.environ['AGENT_LOBBY_MIC'] = USB
        self.assertEqual(voice.mic_source(listing(SPEAKER, MIC), MIC), USB)


class Commands(unittest.TestCase):
    def test_record(self):
        argv = voice.record_argv(MIC, '/x/a.wav')
        self.assertEqual((argv[:4], argv[-1]), (['setpriv', '--pdeathsig', 'INT', 'parecord'], '/x/a.wav'))
        self.assertLessEqual({f'--device={MIC}', '--rate=16000', '--channels=1', '--format=s16le', '--file-format=wav'}, set(argv))

    def test_transcribe(self):
        argv = voice.stt_argv('/x/a.wav')
        self.assertEqual(argv[1], f'PYTHONPATH={voice.ENGINE_DIR}/site')
        self.assertEqual(argv[-2:], [f'{voice.ROOT}/voice_stt.py', '/x/a.wav'])
        self.assertTrue(os.path.exists(argv[-2]))

    def test_tidy(self):
        self.assertEqual(voice.tidy('  RỒI  CŨNG ĐƯỢC\n'), 'rồi cũng được')
        self.assertEqual(voice.tidy(' '), '')


if __name__ == '__main__':
    unittest.main()
