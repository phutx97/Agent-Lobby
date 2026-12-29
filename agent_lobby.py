#!/usr/bin/python3
"""Agent Lobby: phòng làm việc của các agent AI đang chạy trên máy."""
import contextlib
import glob
import json
import os
import signal
import subprocess
import sys
import tempfile

import gi
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.0')
gi.require_version('AyatanaAppIndicator3', '0.1')
gi.require_version('Dbusmenu', '0.4')
from gi.repository import AyatanaAppIndicator3 as Tray, Gdk, Gio, GLib, Gtk, WebKit2  # noqa: E402

import agents as ag  # noqa: E402
import voice  # noqa: E402

APP_ID = 'vn.agentlobby.App'
ROOT = os.path.dirname(os.path.realpath(__file__))
STATE = os.environ.get('AGENT_LOBBY_STATE') or f'{ag.HOME}/.local/state/agent-lobby/desks.json'
# Đường dẫn đầy đủ: `orca` trong PATH của hệ thống là trình đọc màn hình GNOME, không phải Orca IDE.
ORCA = f'{ag.HOME}/.config/orca/linux-orca-cli-shim/orca'
SETTINGS = os.path.join(os.path.dirname(STATE), 'settings.json') if 'AGENT_LOBBY_STATE' in os.environ else \
    f'{ag.HOME}/.config/agent-lobby/settings.json'
DEFAULTS = {'names': {}, 'remindMin': 15, 'antics': True, 'polite': True,
            'tone': 'am', 'office': 'go', 'boss': 'tuban', 'staff': 'que', 'bossName': ''}
POLL_VISIBLE, POLL_HIDDEN = 3, 15


def run_json(argv, done):
    """Chạy lệnh nền, gọi done(result, error). error là câu lỗi để hiện cho sếp."""
    try:
        proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE)
    except GLib.Error as e:
        return done(None, e.message)
    killer = [GLib.timeout_add_seconds(30, lambda: (killer.clear(), proc.force_exit()) and False)]

    def finish(p, res):
        if killer:
            GLib.source_remove(killer[0])
        try:
            _, out, err = p.communicate_utf8_finish(res)
            data = json.loads(out)
        except (GLib.Error, ValueError, TypeError):
            return done(None, 'Orca không trả lời. Mở Orca rồi thử lại.')
        if not data.get('ok'):
            return done(None, (data.get('error') or {}).get('message') or 'Orca từ chối lệnh này.')
        done(data['result'], None)
    proc.communicate_utf8_async(None, None, finish)


class Lobby(Gtk.Application):
    def __init__(self):
        super().__init__(application_id=APP_ID, flags=Gio.ApplicationFlags.FLAGS_NONE)
        self.staff = ag.Staff(STATE)
        self.context = ag.Context()
        self.models = []  # model Claude mà Orca cho chọn, hỏi một lần
        try:
            with open(SETTINGS) as f:
                self.settings = {**DEFAULTS, **json.load(f)}
        except (OSError, ValueError):
            self.settings = dict(DEFAULTS)
        self.staff.names = self.settings['names']
        self.agents, self.win, self.web, self.selected = {}, None, None, None
        self.ready = False  # trang đã nạp xong app.js chưa; gọi lobby.* trước lúc đó là lỗi
        self.polling = self.poll_again = False
        self.poll_timer = self.soon_timer = 0
        self.announced = set()  # agent đang có thông báo treo trên máy
        self.rec = None  # bản thu đang chạy: id, path, proc, timer. Mỗi lúc một bản
        self.folders, self.picker = set(), None  # thư mục sếp đã chọn để tuyển vào; hộp thoại đang mở

    # ---- vòng đời -------------------------------------------------------
    def do_startup(self):
        Gtk.Application.do_startup(self)
        self.hold()
        action = Gio.SimpleAction.new('open-agent', GLib.VariantType.new('s'))
        action.connect('activate', lambda _a, v: self.show(v.get_string()))
        self.add_action(action)
        self.build_tray()
        for old in glob.glob(os.path.join(GLib.get_user_runtime_dir(), 'agent-lobby-voice-*.wav')):
            self.voice_erase(old)  # lần trước app chết giữa lúc thu thì bản thu còn sót
        self.monitor = Gio.File.new_for_path(ag.SESSIONS_DIR).monitor_directory(Gio.FileMonitorFlags.NONE, None)
        self.monitor.connect('changed', lambda *_: self.poll_soon())
        self.poll()

    def do_activate(self):
        # Service khởi động ngầm; các lần gọi sau (mở từ menu ứng dụng) mới hiện phòng.
        if '--background' in sys.argv and not getattr(self, 'started', False):
            self.started = True
            return
        self.show()

    def quit_for_now(self):
        self.hide_room()
        subprocess.Popen(['systemctl', '--user', '--no-block', 'stop', 'agent-lobby.path', 'agent-lobby.service'])
        self.quit()

    # ---- icon trên thanh trên cùng --------------------------------------
    def build_tray(self):
        self.tray = Tray.Indicator.new_with_path('agent-lobby', 'agent-lobby-symbolic',
                                                 Tray.IndicatorCategory.APPLICATION_STATUS, f'{ROOT}/icons')
        self.tray.set_title('Agent Lobby')
        menu = Gtk.Menu()
        item = Gtk.MenuItem(label='Mở phòng làm việc')
        item.connect('activate', lambda *_: self.show())
        menu.append(item)
        menu.show_all()
        self.tray.set_menu(menu)
        self.tray.set_status(Tray.IndicatorStatus.ACTIVE)
        self.tray.get_property('dbus-menu-server').get_property('root-node').connect('event', self.on_tray_event)

    def on_tray_event(self, _root, name, *_):
        # GNOME chỉ biết mở menu khi click. Menu vừa mở thì hiện phòng luôn và đóng menu lại,
        # nhờ vậy click một lần là vào phòng. Ẩn icon một nhịp là cách duy nhất để đóng menu từ app.
        if name != 'opened':
            return False
        self.tray.set_status(Tray.IndicatorStatus.PASSIVE)

        def reopen():
            self.tray.set_status(Tray.IndicatorStatus.ACTIVE)
            self.show()
            return False
        GLib.timeout_add(250, reopen)
        return False

    # ---- cửa sổ ---------------------------------------------------------
    def show(self, agent_id=None):
        if agent_id:
            self.selected = agent_id
        if self.win:
            self.win.present()
            if agent_id:
                self.js('select', agent_id)
            return
        manager = WebKit2.UserContentManager()
        manager.register_script_message_handler('lobby')
        manager.connect('script-message-received::lobby', self.on_message)
        self.ready = False
        self.web = WebKit2.WebView.new_with_user_content_manager(manager)
        # Hẹp hơn 740 thì ba nút góc phải bị cắt. Đặt trên WebView: đặt trên cửa sổ thì tính cả viền bóng.
        # Giữ số này nhỏ hơn nửa màn hình, lớn hơn là hết ghim cửa sổ sang nửa màn hình được.
        self.web.set_size_request(740, -1)
        self.web.connect('decide-policy', self.on_policy)
        self.web.connect('context-menu', lambda *_: True)
        self.web.load_uri(GLib.filename_to_uri(f'{ROOT}/ui/index.html'))
        self.win = Gtk.ApplicationWindow(application=self, title='Agent Lobby', icon_name=APP_ID)
        self.win.set_default_size(1240, 920)
        self.win.add(self.web)
        self.win.connect('delete-event', lambda *_: self.hide_room() or True)
        self.win.connect('notify::is-active', self.on_focus)
        self.win.show_all()
        self.win.present()
        self.poll()

    def on_focus(self, *_):
        if self.win and self.win.is_active() and self.agents.get(self.selected, {}).get('unread'):
            self.mark_seen(self.selected)
            self.push()

    def hide_room(self):
        """Ẩn phòng. Bỏ hẳn cửa sổ để khi chạy ngầm không tốn RAM cho WebKit."""
        self.voice_stop(drop=True)
        if self.picker:
            self.picked(None)
        if self.win:
            win, self.win, self.web, self.selected = self.win, None, None, None
            win.destroy()
            self.schedule()

    def on_policy(self, _web, decision, kind):
        if kind == WebKit2.PolicyDecisionType.RESPONSE:
            return False
        uri = decision.get_navigation_action().get_request().get_uri()
        if uri.startswith('file://' + GLib.uri_escape_string(ROOT, '/', False)):
            return False
        decision.ignore()
        if uri.startswith(('https://', 'http://')):
            Gtk.show_uri_on_window(self.win, uri, Gdk.CURRENT_TIME)
        return True

    def js(self, fn, *args):
        if self.web and self.ready:
            self.web.evaluate_javascript(f'lobby.{fn}({",".join(json.dumps(a) for a in args)})', -1)

    # ---- theo dõi agent -------------------------------------------------
    def poll_soon(self):
        if not self.soon_timer:
            def fire():
                self.soon_timer = 0
                self.poll()
                return False
            self.soon_timer = GLib.timeout_add(700, fire)

    def schedule(self):
        if self.poll_timer:
            GLib.source_remove(self.poll_timer)

        def fire():
            self.poll_timer = 0
            self.poll()
            return False
        self.poll_timer = GLib.timeout_add_seconds(POLL_VISIBLE if self.win else POLL_HIDDEN, fire)

    def poll(self):
        if self.polling:
            self.poll_again = True
            return
        self.polling = True
        run_json([ORCA, 'agent', 'list', '--json'], self.on_agents)

    def on_agents(self, result, error):
        rows = result['agents'] if result else []
        sessions = ag.claude_sessions()
        # Có session của Orca mà Orca chưa trả lời: giữ nguyên phòng, đừng cho cả phòng về rồi vào lại.
        if not (error and any(s['orcaId'] for s in sessions)):
            others = any(r['state'] == 'done' and r['agent'] != 'claude' for r in rows)
            self.agents = ag.merge(rows, sessions, ag.running_orca_keys() if others else ())
            self.context.fill(self.agents)
            for aid in self.staff.update(self.agents):
                self.announce(self.agents[aid])
            for aid in self.staff.overdue(self.settings['remindMin']):
                self.announce(self.agents[aid], late=True)
        for aid in self.announced - set(self.agents):
            self.withdraw(aid)
        waiting = sum(a['unread'] for a in self.agents.values())
        self.tray.set_label(str(waiting) if waiting else '', '99')
        self.push()
        self.polling = False
        if self.poll_again:
            self.poll_again = False
            self.poll_soon()
        self.schedule()

    def push(self):
        self.js('render', {'agents': list(self.agents.values()), 'minSeats': ag.MIN_SEATS, 'settings': self.settings})

    # ---- thông báo ------------------------------------------------------
    def announce(self, a, late=False):
        if self.win and self.win.is_active() and self.selected == a['id']:
            self.mark_seen(a['id'])
            return
        waiting = a['state'] == 'waiting'
        note = Gio.Notification.new(f'{a["name"]} ' + (f'chờ sếp hơn {self.settings["remindMin"]} phút rồi ạ' if late else
                                                       'cần sếp quyết để làm tiếp' if waiting else
                                                       'đã làm xong, xin sếp cho ý kiến'))
        last = ' '.join(a['last'].replace('**', '').replace('`', '').split())
        note.set_body(f'{a["title"]} · {a["project"]}' + (f'\n{last[:180]}' if last else ''))
        note.set_priority(Gio.NotificationPriority.HIGH if waiting else Gio.NotificationPriority.NORMAL)
        target = GLib.Variant('s', a['id'])
        note.set_default_action_and_target('app.open-agent', target)
        note.add_button_with_target('Cho ý kiến', 'app.open-agent', target)
        self.send_notification(a['id'], note)
        self.announced.add(a['id'])

    def withdraw(self, aid):
        self.withdraw_notification(aid)
        self.announced.discard(aid)

    def mark_seen(self, aid):
        self.staff.seen(aid)
        if aid in self.agents:
            self.agents[aid]['unread'] = False
        self.withdraw(aid)

    # ---- lệnh từ giao diện ----------------------------------------------
    def on_message(self, _manager, result):
        msg = json.loads(result.get_js_value().to_string())
        getattr(self, 'cmd_' + msg.pop('cmd'))(**msg)

    def cmd_ready(self):
        self.ready = True
        self.push()
        if self.selected:
            self.js('select', self.selected)

    def cmd_hide(self):
        self.hide_room()

    def cmd_quit(self):
        self.quit_for_now()

    def cmd_close(self):
        self.selected = None

    def cmd_open(self, id):
        self.selected = id
        if self.agents.get(id, {}).get('unread'):
            self.mark_seen(id)
            self.push()
        self.cmd_read(id)

    def cmd_read(self, id):
        a = self.agents.get(id)
        if not a or not a['orca']:
            return
        def done(result, error):
            entries = result['entries'] if result else None
            for entry in entries or []:
                if entry.get('role') == 'user':
                    entry['text'] = entry.get('text', '').replace(ag.POLITE, '').partition(ag.HOW_TO_SEND)[0]
            self.js('thread', id, entries, error)
        run_json([ORCA, 'agent', 'read', f'orca_session_id:{id}', '--limit', '60', '--json'], done)

    def cmd_send(self, id, text, now):
        self.deliver(id, text, now, lambda error: self.js('sent', id, error))

    def cmd_settings(self, **patch):
        self.settings.update(patch)
        self.staff.names = self.settings['names']
        os.makedirs(os.path.dirname(SETTINGS), exist_ok=True)
        with open(SETTINGS, 'w') as f:
            json.dump(self.settings, f, ensure_ascii=False, indent=1)
        self.poll()

    def cmd_seat(self, id, seat):
        if self.staff.move(id, seat):
            self.staff.update(self.agents)
            self.push()

    def cmd_arrange(self):
        if self.staff.arrange(self.agents):
            self.staff.update(self.agents)
            self.push()

    def cmd_projects(self):
        def done(result, error):
            rows = [w for w in (result or {}).get('worktrees', []) if not w.get('isArchived')]
            self.js('projects', [{'id': w['worktreeId'], 'path': w['path'],
                                  'name': f'{os.path.basename(w["path"])} · {w["displayName"]}'} for w in rows], error)
        run_json([ORCA, 'worktree', 'ps', '--json'], done)

    def cmd_folder(self):
        """Tuyển vào thư mục Orca chưa biết: sếp chọn bằng hộp thoại của máy."""
        if self.picker:
            return
        self.picker = Gtk.FileChooserNative.new('Chọn thư mục làm việc', self.win, Gtk.FileChooserAction.SELECT_FOLDER,
                                                'Chọn', 'Thôi')
        self.picker.set_modal(True)
        self.picker.connect('response',
                            lambda d, r: self.picked(d.get_filename() if r == Gtk.ResponseType.ACCEPT else None))
        self.picker.show()

    def picked(self, path):
        if self.picker:
            self.picker.destroy()
        self.picker = None
        if path:
            self.folders.add(path)
        self.js('folder', path, '~' + path[len(ag.HOME):] if path and f'{path}/'.startswith(f'{ag.HOME}/') else path)

    def cmd_hire(self, text, worktree=None, folder=None):
        def done(_result, error):
            self.js('hired', error)
            self.poll_soon()

        def launch(worktree):
            run_json([ORCA, 'agent', 'launch', '--agent', 'claude', '--worktree', f'id:{worktree}',
                      f'--prompt={text}{ag.POLITE if self.settings["polite"] else ""}', '--json'], done)

        def added(result, error):
            repo = (result or {}).get('repo')
            if error or not repo:
                return done(None, error or 'Orca chưa nhận thư mục này.')
            launch(f'{repo["id"]}::{repo["path"]}')  # id của checkout chính, đúng dạng `orca worktree ps` trả về
        if not folder:
            return launch(worktree)
        if folder not in self.folders:  # trang chỉ được đưa vào Orca thư mục chính sếp vừa chọn trong hộp thoại
            return done(None, 'Sếp chọn lại thư mục giúp em.')
        kind = 'git' if os.path.exists(f'{folder}/.git') else 'folder'
        run_json([ORCA, 'repo', 'add', f'--path={folder}', '--kind', kind, '--json'], added)

    def cmd_models(self):
        if self.models:
            return self.js('models', self.models, None)

        def done(result, error):
            self.models = [{'id': m['id'], 'label': m.get('label') or m['id']} for m in (result or {}).get('models', [])]
            self.js('models', self.models, error)
        run_json([ORCA, 'agent', 'models', '--agent', 'claude', '--json'], done)

    def cmd_model(self, id, model):
        # Lệnh đổi model của chính Claude Code, gửi nguyên văn. Chỉ nhận id có trong danh sách Orca trả về.
        if self.agents.get(id, {}).get('agent') != 'claude' or model not in {m['id'] for m in self.models}:
            return
        self.deliver(id, f'/model {model}', False, lambda error: self.js('modeled', id, model, error), raw=True)

    def cmd_act(self, id, act):
        working = self.agents.get(id, {}).get('state') == 'working'
        if act == 'compact':
            # Lệnh dọn context của chính Claude Code: gửi nguyên văn, không kèm lời dặn. Đang dở lượt thì Orca
            # xếp hàng chờ lượt đó xong, không chen ngang.
            if self.agents.get(id, {}).get('ctx') is None or not self.staff.compact(id):
                return

            def told(error):
                if error:
                    self.staff.compact(id, on=False)
                self.js('acted', id, act, error)
            return self.deliver(id, '/compact', False, told, raw=True)
        if (act == 'rush') != working and act != 'whip':
            return  # người rảnh mà bị giục sẽ tự bịa việc, người đang làm thì chưa có gì để duyệt
        self.deliver(id, ag.boss_prompt(act, working), working, lambda error: self.js('acted', id, act, error))

    # ---- nói thành chữ --------------------------------------------------
    def cmd_voice(self, id, on, drop=False):
        if not on:
            return self.voice_stop(drop) if self.rec and self.rec['id'] == id else None
        if self.rec:
            return
        source = voice.find_mic() if voice.ready() else None
        if not source:
            return self.js('voice', id, 'idle', None, voice.NO_MIC if voice.ready() else voice.NO_ENGINE)
        # Thư mục runtime nằm trong RAM, chỉ user này đọc được: tiếng nói không chạm ổ đĩa.
        fd, path = tempfile.mkstemp(prefix='agent-lobby-voice-', suffix='.wav', dir=GLib.get_user_runtime_dir())
        os.close(fd)
        rec = {'id': id, 'path': path, 'drop': False}
        try:
            rec['proc'] = Gio.Subprocess.new(voice.record_argv(source, path), Gio.SubprocessFlags.STDERR_SILENCE)
        except GLib.Error as e:
            self.voice_erase(path)
            return self.js('voice', id, 'idle', None, e.message)
        rec['timer'] = GLib.timeout_add_seconds(voice.MAX_SECONDS, lambda: self.voice_stop() or True)
        self.rec = rec
        self.js('voice', id, 'rec', None, None)

        def ended(_proc, _res):
            if self.rec is rec:  # parecord tự thoát: micro bị rút hoặc sai tên
                self.voice_stop(drop=True, error=voice.NO_MIC)
            if rec['drop']:
                return self.voice_erase(path)
            self.voice_text(id, path)
        rec['proc'].wait_async(None, ended)

    def voice_stop(self, drop=False, error=None):
        rec, self.rec = self.rec, None
        if not rec:
            return
        GLib.source_remove(rec['timer'])
        rec['drop'] = drop
        rec['proc'].send_signal(signal.SIGINT)
        GLib.timeout_add_seconds(3, rec['proc'].force_exit)  # không chịu thoát thì dứt luôn
        if drop:
            self.voice_erase(rec['path'])  # xoá ngay, không chờ: app có thể đang thoát
        self.js('voice', rec['id'], 'idle' if drop else 'busy', None, error)

    def voice_erase(self, path):
        with contextlib.suppress(FileNotFoundError):
            os.unlink(path)

    def voice_text(self, id, path):
        # Lệnh con đọc bản thu qua stdin, nên xoá tên file được ngay khi nó vừa chạy.
        launcher = Gio.SubprocessLauncher.new(Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE)
        launcher.set_stdin_file_path(path)
        try:
            proc = launcher.spawnv(voice.stt_argv('/dev/stdin'))
        except GLib.Error as e:
            return self.js('voice', id, 'idle', None, e.message)
        finally:
            self.voice_erase(path)
        killer = [GLib.timeout_add_seconds(30, lambda: (killer.clear(), proc.force_exit()) and False)]

        def finish(p, res):
            if killer:
                GLib.source_remove(killer[0])
            try:
                data = json.loads(p.communicate_utf8_finish(res)[1])
            except (GLib.Error, ValueError, TypeError):
                data = {'ok': False, 'error': 'Bộ nhận không trả lời.'}
            error = f'Chưa chép được lời. {data["error"]}' if not data['ok'] else None if data['text'] else voice.NOT_HEARD
            self.js('voice', id, 'idle', data.get('text') or None, error)
        proc.communicate_utf8_async(None, None, finish)

    def deliver(self, id, text, now, tell, raw=False):
        a = self.agents.get(id)
        if not a or not a['orca']:
            return tell('Nhân viên này không còn ở phòng.')
        text += ag.POLITE if self.settings['polite'] and not raw else ''

        def done(_result, error):
            tell(error)
            self.poll_soon()
        if a['kind'] == 'chat':
            return run_json([ORCA, 'agent', 'send', f'orca_session_id:{id}', f'--text={text}', '--json'] +
                            (['--now'] if now else []), done)

        def to_terminal(result, error):
            handle = next((t['handle'] for t in (result or {}).get('terminals', [])
                           if f'{t["tabId"]}:{t["leafId"]}' == a['paneKey']), None)
            if not handle:
                return done(None, error or 'Không tìm thấy terminal của nhân viên này.')
            run_json([ORCA, 'terminal', 'send', '--terminal', handle, f'--text={text}', '--enter', '--json'], done)
        run_json([ORCA, 'terminal', 'list', '--json'], to_terminal)


if __name__ == '__main__':
    if '--background' not in sys.argv and not os.environ.get('AGENT_LOBBY_STATE'):
        # Mở từ menu ứng dụng: bật bộ chạy ngầm trước, rồi nhờ nó hiện phòng.
        subprocess.run(['systemctl', '--user', 'start', 'agent-lobby.path', 'agent-lobby.service'])
    GLib.set_prgname(APP_ID)
    GLib.set_application_name('Agent Lobby')
    sys.exit(Lobby().run(None))
