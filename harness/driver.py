#!/usr/bin/python3
"""Driver test cho Agent Lobby: chạy Lobby từ LOBBY_SRC, thêm action js / reload.

An toàn: chỉ cho chạy lệnh Orca chỉ-đọc. Mọi lệnh khác (send, launch, close…) và mọi subprocess
(systemctl của nút "Tắt hẳn") bị chặn và ghi vào driver.log, giao diện nhận về như đã thành công.

Thử tuyển vào thư mục mới: LOBBY_PICK=<thư mục> trả thẳng thư mục đó thay cho hộp thoại chọn của máy;
LOBBY_ALLOW_ADD=<thư mục> cho đúng lệnh `orca repo add` của thư mục đó chạy thật (thử xong nhớ gỡ khỏi Orca);
LOBBY_ALLOW_LAUNCH=<thư mục> cho đúng lệnh `orca agent launch` vào thư mục đó chạy thật: mở một session thật, tốn token.
"""
import json
import os
import sys

T = '/tmp/lobbytest'
SRC = os.environ.get('LOBBY_SRC') or os.path.expanduser('~/agent-lobby')
sys.path.insert(0, SRC)
import agent_lobby as L  # noqa: E402
from gi.repository import Gio, GLib  # noqa: E402

READ_ONLY = {('agent', 'list'), ('agent', 'read'), ('agent', 'models'), ('worktree', 'ps'), ('terminal', 'list')}


def log(*parts):
    with open(f'{T}/driver.log', 'a') as f:
        f.write(' '.join(str(p) for p in parts) + '\n')


def write(text):
    with open(f'{T}/out.txt.tmp', 'w') as f:
        f.write(text)
    os.replace(f'{T}/out.txt.tmp', f'{T}/out.txt')


_run_json = L.run_json


PICK, ALLOW_ADD, ALLOW_LAUNCH = (os.environ.get(k) for k in ('LOBBY_PICK', 'LOBBY_ALLOW_ADD', 'LOBBY_ALLOW_LAUNCH'))


def run_json(argv, done):
    launch = ALLOW_LAUNCH and argv[1:3] == ['agent', 'launch'] and argv[argv.index('--worktree') + 1].endswith(f'::{ALLOW_LAUNCH}')
    if tuple(argv[1:3]) in READ_ONLY or launch or (ALLOW_ADD and argv[1:4] == ['repo', 'add', f'--path={ALLOW_ADD}']):
        return _run_json(argv, done)
    log('BLOCKED orca', json.dumps(argv[1:], ensure_ascii=False))
    done({}, None)


class NoSubprocess:
    def __getattr__(self, name):
        return lambda *a, **k: log(f'BLOCKED subprocess.{name}', a)


L.run_json = run_json
L.subprocess = NoSubprocess()


class Driver(L.Lobby):
    def do_startup(self):
        L.Lobby.do_startup(self)
        for name, kind, fn in (('js', 's', self.on_js), ('reload', None, self.on_reload)):
            action = Gio.SimpleAction.new(name, GLib.VariantType.new(kind) if kind else None)
            action.connect('activate', fn)
            self.add_action(action)

    def show(self, agent_id=None):
        fresh = not self.win
        L.Lobby.show(self, agent_id)
        if fresh and self.web:  # console.log và lỗi JS đi ra app.log
            self.web.get_settings().set_enable_write_console_messages_to_stdout(True)

    def cmd_folder(self):
        self.picked(PICK) if PICK else L.Lobby.cmd_folder(self)

    def on_reload(self, *_):
        if self.web:
            self.web.reload_bypass_cache()

    def on_js(self, _action, param):
        """Tham số: code JS, hoặc @file (chạy thường), hoặc ~file (thân hàm async, chờ Promise)."""
        code = param.get_string()
        wait = code.startswith('~')
        if code[:1] in ('@', '~'):
            with open(code[1:]) as f:
                code = f.read()
        if not self.web:
            return write('ERROR: cửa sổ đang ẩn. Chạy up.sh để hiện lại.')

        def done(web, res):
            try:
                finish = web.call_async_javascript_function_finish if wait else web.evaluate_javascript_finish
                out = finish(res).to_json(0)
                write('undefined' if out is None else out)
            except GLib.Error as e:
                write('ERROR: ' + e.message)
        if wait:
            self.web.call_async_javascript_function(code, -1, None, None, None, None, done)
        else:
            self.web.evaluate_javascript(code, -1, None, None, None, done)


if __name__ == '__main__':
    with open(f'{T}/app.pid', 'w') as f:
        f.write(str(os.getpid()))
    GLib.set_prgname(L.APP_ID)
    GLib.set_application_name('Agent Lobby')
    log('START', SRC)
    sys.exit(Driver().run(None))
