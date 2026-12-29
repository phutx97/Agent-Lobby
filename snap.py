#!/usr/bin/python3
"""Chụp giao diện bằng nhân viên giả, không cần Orca hay session thật. Dùng để soát hình sau khi sửa ui/.

    ./snap.py kich-ban.js [thư-mục-ảnh]

Kịch bản là thân một hàm async chạy trong trang. Có sẵn: DEMO (state mẫu cho lobby.render), sleep(ms),
freeze(ms) dừng mọi chuyển động ở mốc ms, snap(tên) chụp ra <thư-mục-ảnh>/<tên>.png.
Giá trị return, lỗi JS và các lệnh giao diện gửi về Python được in ra. Không lệnh nào tới agent thật.
"""
import json
import os
import sys
import time

os.environ.setdefault('WEBKIT_DISABLE_COMPOSITING_MODE', '1')
import gi  # noqa: E402
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.0')
from gi.repository import GLib, Gtk, WebKit2  # noqa: E402

import agents as ag  # noqa: E402

ROOT = os.path.dirname(os.path.realpath(__file__))
SIZE = tuple(int(n) for n in os.environ.get('SNAP_SIZE', '1240x920').split('x'))
ERRORS = '''window.__errors = []
addEventListener('error', e => __errors.push(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`))
addEventListener('unhandledrejection', e => __errors.push('promise: ' + (e.reason && e.reason.message || e.reason)))'''
HELPERS = '''const sleep = ms => new Promise(done => setTimeout(done, ms))
const freeze = ms => { clearInterval(flipper); document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms }) }
const snap = async name => { await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); post({ cmd: 'snap', name }); await sleep(300) }
'''


def demo():
    now = int(time.time() * 1000)
    # cột cuối: phần trăm context đã dùng (None là không biết)
    rows = [('working', False, 3, 'Sửa bộ lọc sản phẩm', 20), ('done', True, 2, 'Viết test giỏ hàng', 55), ('waiting', True, 9, 'Đổi schema đơn hàng', 82),
            ('done', False, 40, 'Dọn log cũ', 64), ('working', False, 70, 'Chuyển dữ liệu khách', 91), ('done', False, 5, 'Soát bản dịch', 77),
            ('working', False, 25, 'Tối ưu trang chủ', 38)]
    people = []
    for i, (state, unread, mins, title, ctx) in enumerate(rows):
        person = (i * 5 + 1) % len(ag.PEOPLE)
        people.append({
            'id': f'demo{i}', 'orca': i != 5, 'kind': 'chat', 'agent': 'claude', 'paneKey': None, 'title': title,
            'cwd': f'/x/shop{i % 3}', 'sessionName': title, 'project': f'shop{i % 3}', 'branch': 'main', 'state': state,
            'last': 'Đang chạy test.' if state == 'working' else 'Đã sửa xong **bộ lọc**, mời sếp xem.',
            'startedAt': now - 3600000, 'updatedAt': now, 'seat': i if i < 5 else i + 2, 'person': person,
            'age': 24 + i, 'unread': unread, 'since': now - mins * 60000, 'name': ag.PEOPLE[person],
            'ctx': ctx, 'ctxUsed': ctx * 4000, 'ctxWindow': 400000, 'compacting': i == 3})
    return {'agents': people, 'minSeats': ag.MIN_SEATS,
            'settings': {'names': {}, 'remindMin': 15, 'antics': False, 'polite': True}}


def main(script, out):
    os.makedirs(out, exist_ok=True)
    sent = []
    manager = WebKit2.UserContentManager()
    manager.register_script_message_handler('lobby')
    manager.add_script(WebKit2.UserScript.new(ERRORS, WebKit2.UserContentInjectedFrames.TOP_FRAME,
                                              WebKit2.UserScriptInjectionTime.START, None, None))
    web = WebKit2.WebView.new_with_user_content_manager(manager)
    win = Gtk.OffscreenWindow()
    win.set_default_size(*SIZE)
    win.add(web)
    win.show_all()

    def on_message(_manager, result):
        msg = json.loads(result.get_js_value().to_string())
        if msg['cmd'] != 'snap':
            return sent.append(msg)
        path = os.path.join(out, msg['name'] + '.png')
        GLib.timeout_add(120, lambda: win.get_pixbuf().savev(path, 'png', [], []) and False)
    manager.connect('script-message-received::lobby', on_message)

    def finished(_web, res):
        try:
            print(web.call_async_javascript_function_finish(res).to_string())
        except GLib.Error as e:
            print('LỖI KỊCH BẢN:', e.message)
        skip = {'ready', 'read', 'open', 'close', 'projects'}
        print('lệnh giao diện gửi về:', json.dumps([m for m in sent if m['cmd'] not in skip], ensure_ascii=False))
        Gtk.main_quit()

    def loaded(_web, event):
        if event != WebKit2.LoadEvent.FINISHED:
            return
        with open(script, encoding='utf-8') as f:
            body = f.read()
        body = (f'const DEMO = {json.dumps(demo())}\n{HELPERS}const result = await (async () => {{\n{body}\n}})()\n'
                'return JSON.stringify({ result, errors: window.__errors })')
        GLib.timeout_add(400, lambda: web.call_async_javascript_function(body, -1, None, None, None, None, finished) and False)
    web.connect('load-changed', loaded)
    web.load_uri(GLib.filename_to_uri(f'{ROOT}/ui/index.html'))
    GLib.timeout_add_seconds(120, lambda: (print('HẾT GIỜ'), Gtk.main_quit()) and False)
    Gtk.main()


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '/tmp/lobby-snap')
