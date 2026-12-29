#!/usr/bin/python3
"""Quay video demo phòng mẫu (nhân viên giả, 6 cảnh trong scenes.js) và cắt cảnh 3, 4 thành ảnh động .gif cạnh nó. Chạy ngầm, không cần Orca, không gửi gì tới agent thật.

    demo/record.py [--src <thư mục app>] [--out <file.mp4>] [--fps 30]

--src mặc định là thư mục cha của demo/ (hoặc biến LOBBY_SRC), --out mặc định demo/agent-lobby-demo.mp4.
Cần ffmpeg và một phiên đồ hoạ đang mở. Trang chạy theo đồng hồ ảo (clock.js): nhích một khung, chụp, đưa vào ffmpeg.
Vỏ chạy lệnh mà có LD_LIBRARY_PATH lạ thì thêm `env -u LD_LIBRARY_PATH -u GSETTINGS_SCHEMA_DIR` ở trước.
"""
import argparse
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.realpath(__file__))
cli = argparse.ArgumentParser()
cli.add_argument('--src', default=os.environ.get('LOBBY_SRC') or os.path.dirname(HERE))
cli.add_argument('--out', default=os.path.join(HERE, 'agent-lobby-demo.mp4'))
cli.add_argument('--fps', type=int, default=30)
opt = cli.parse_args()
SRC = os.path.realpath(opt.src)
sys.dont_write_bytecode = True
sys.path.insert(0, SRC)
import snap  # noqa: E402  (nhân viên giả và phần khởi tạo GTK dùng chung với snap.py)
from gi.repository import GLib, Gtk, WebKit2  # noqa: E402

W, H, MAX_SEC = 1240, 920, 90


def read(name):
    with open(os.path.join(HERE, name), encoding='utf-8') as f:
        return f.read()


manager = WebKit2.UserContentManager()
manager.register_script_message_handler('lobby')  # chỉ để trang có chỗ gửi; clock.js giữ lại hết
manager.add_script(WebKit2.UserScript.new(read('clock.js'), WebKit2.UserContentInjectedFrames.TOP_FRAME,
                                          WebKit2.UserScriptInjectionTime.START, None, None))
web = WebKit2.WebView.new_with_user_content_manager(manager)
win = Gtk.OffscreenWindow()
win.set_default_size(W, H)
win.add(web)
win.show_all()

part = opt.out + '.part.mp4'
ffmpeg = subprocess.Popen(
    ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{W}x{H}', '-r', str(opt.fps), '-i', '-',
     '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', part], stdin=subprocess.PIPE)
frames, code, began, marks = 0, 1, time.time(), []


def js(body, then):
    def done(_web, res):
        try:
            value = json.loads(web.call_async_javascript_function_finish(res).to_string())
        except GLib.Error as e:
            return stop('LỖI JS: ' + e.message)
        then(value)
    web.call_async_javascript_function(body, -1, None, None, None, None, done)


def stop(problem=None):
    global code
    ffmpeg.stdin.close()
    if ffmpeg.wait() == 0 and not problem:
        os.replace(part, opt.out)
        code = 0
    else:
        print(problem or 'ffmpeg lỗi')
        if os.path.exists(part):
            os.remove(part)
    Gtk.main_quit()


def step():
    js(f'await __step({1000 / opt.fps}); return JSON.stringify({{ rolling: window.__rolling, end: window.__end, errors: __errors, '
       'sent: window.__end ? __sent : 0 })', stepped)


def stepped(state):
    if state['errors']:
        return stop('LỖI TRANG: ' + '; '.join(state['errors']))
    if state.get('end'):
        marks.extend((name, (at - state['end'][0][1]) / 1000) for name, at in state['end'])
        for i, (name, at) in enumerate(marks, 1):
            print(f'cảnh {i}  {at:5.1f}s  {name}')
        quiet = {'ready', 'read', 'open', 'close', 'models', 'projects'}
        print('lệnh trang gửi về (đã giữ lại):', json.dumps([m for m in state['sent'] if m['cmd'] not in quiet], ensure_ascii=False))
        return stop()
    if frames > MAX_SEC * opt.fps:
        return stop(f'Quá {MAX_SEC} giây mà kịch bản chưa hết')
    if not state.get('rolling'):
        return step()
    web.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, shot)


def shot(_web, res):
    global frames
    pic = web.get_snapshot_finish(res)
    if (pic.get_width(), pic.get_height(), pic.get_stride()) != (W, H, W * 4):
        return stop(f'Khung hình {pic.get_width()}x{pic.get_height()}, cần {W}x{H}')
    pic.flush()
    ffmpeg.stdin.write(pic.get_data())
    frames += 1
    step()


def loaded(_web, event):
    if event == WebKit2.LoadEvent.FINISHED:
        # không chờ kịch bản xong: nó chỉ chạy tiếp khi step() nhích đồng hồ
        js(f'window.__rolling = false; (async () => {{ const DEMO = {json.dumps(snap.demo())}\n{read("scenes.js")}\n}})()'
           '.then(v => { window.__end = v }, e => { __errors.push(e.message) }); return "1"', lambda _: step())


web.connect('load-changed', loaded)
web.load_uri(GLib.filename_to_uri(f'{SRC}/ui/index.html'))
Gtk.main()
if code == 0:
    print(f'{opt.out}: {frames} khung, {frames / opt.fps:.1f} giây, {opt.fps} hình/giây, '
          f'{os.path.getsize(opt.out) / 1e6:.1f} MB, quay mất {time.time() - began:.0f} giây')
    gif, start, end = os.path.splitext(opt.out)[0] + '.gif', marks[2][1], marks[4][1]  # từ đầu cảnh 3 tới đầu cảnh 5
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(start), '-t', str(end - start), '-i', opt.out, '-filter_complex',
                    'fps=12.5,scale=620:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=none', '-loop', '0', gif], check=True)
    print(f'{gif}: {end - start:.1f} giây, {os.path.getsize(gif) / 1e6:.1f} MB')
sys.exit(code)
