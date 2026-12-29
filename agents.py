"""Đọc danh sách agent đang chạy trên máy và xếp chỗ ngồi. Không đụng tới GTK."""
import glob
import hashlib
import json
import os
import re
import sqlite3
import time
from collections import Counter
from datetime import datetime

HOME = os.path.expanduser('~')
SESSIONS_DIR = f'{HOME}/.claude/sessions'
PROJECTS_DIR = f'{HOME}/.claude/projects'
ORCA_DB = f'{HOME}/.config/orca/agent-session-domain.db'
MIN_SEATS = 12
WINDOW = 200_000  # cửa sổ context khi chưa tra được của model: mức chuẩn của Claude
TAIL = 256 * 1024
MODEL_CMD = b'<command-name>/model</command-name>'  # dòng Claude Code ghi khi nhận lệnh đổi model
COMPACT_WAIT = 10 * 60000  # sếp đã cho dọn đầu mà quá ngần này vẫn chưa thấy dọn thì cho bấm lại
SHELLS = {'bash', 'zsh', 'sh', 'fish', 'dash'}

# Nhân viên hư cấu. Thứ tự khớp với bảng ngoại hình LOOKS trong ui/art.js.
PEOPLE = [
    'Nguyễn Minh Khoa', 'Trần Thu Hà', 'Lê Quốc Bảo', 'Phạm Ngọc Lan', 'Hoàng Đức Anh', 'Vũ Thảo Vy',
    'Đặng Hải Nam', 'Bùi Khánh Linh', 'Đỗ Tuấn Kiệt', 'Ngô Phương Mai', 'Dương Gia Huy', 'Lý Bảo Trâm',
    'Phan Nhật Quang', 'Trịnh Mỹ Duyên', 'Đinh Công Thành', 'Mai Hồng Nhung', 'Tạ Trung Hiếu', 'Cao Diệu Anh',
    'Lương Thế Vinh', 'Hồ Yến Nhi', 'Võ Hoàng Long', 'Đoàn Thanh Trúc', 'Châu Anh Dũng', 'Kiều Bích Ngọc',
]


def _environ(pid, *names):
    """Chỉ lấy đúng các biến cần. Environ của agent có token, không giữ lại phần còn lại."""
    try:
        with open(f'/proc/{pid}/environ', 'rb') as f:
            raw = f.read().split(b'\0')
    except OSError:
        return {}
    out = {}
    for item in raw:
        key, _, value = item.partition(b'=')
        if key.decode(errors='replace') in names:
            out[key.decode()] = value.decode(errors='replace')
    return out


def _start_ticks(pid):
    try:
        with open(f'/proc/{pid}/stat') as f:
            return f.read().rpartition(')')[2].split()[19]
    except (OSError, IndexError):
        return None


def claude_sessions():
    """Session Claude Code còn sống, kèm ID của Orca nếu do Orca mở."""
    out = []
    for path in glob.glob(f'{SESSIONS_DIR}/*.json'):
        try:
            with open(path) as f:
                s = json.load(f)
            pid = s['pid']
        except (OSError, ValueError, KeyError):
            continue  # file đang được ghi dở, lần quét sau đọc lại
        # procStart chống nhầm với tiến trình khác dùng lại pid cũ
        if _start_ticks(pid) != str(s.get('procStart')):
            continue
        env = _environ(pid, 'ORCA_AGENT_SESSION_ID', 'ORCA_PANE_KEY')
        s['orcaId'] = env.get('ORCA_AGENT_SESSION_ID')
        s['paneKey'] = env.get('ORCA_PANE_KEY')
        out.append(s)
    return out


def running_orca_keys():
    """ID chat và pane đang có tiến trình agent, cho agent không phải Claude (Codex, Gemini…)."""
    keys, uid = set(), os.getuid()
    for entry in os.scandir('/proc'):
        try:
            if not entry.name.isdigit() or entry.stat().st_uid != uid:
                continue
            with open(f'/proc/{entry.name}/cmdline', 'rb') as f:
                exe = os.path.basename(f.read().split(b'\0')[0].decode(errors='replace'))
        except OSError:
            continue
        if exe == 'orca-provider-exec':
            keys.add(_environ(entry.name, 'ORCA_AGENT_SESSION_ID').get('ORCA_AGENT_SESSION_ID'))
        elif exe.lstrip('-') not in SHELLS:
            keys.add(_environ(entry.name, 'ORCA_PANE_KEY').get('ORCA_PANE_KEY'))
    return keys - {None}


def merge(orca_rows, sessions, running=()):
    """Gộp hai nguồn thành một danh sách agent đang có mặt."""
    by_orca = {s['orcaId']: s for s in sessions if s.get('orcaId')}
    by_pane = {s['paneKey']: s for s in sessions if s.get('paneKey') and not s.get('orcaId')}
    agents, used = {}, set()
    for row in orca_rows:
        oid = row.get('orcaSessionId')
        s = by_orca.get(oid) or by_pane.get(row.get('paneKey'))
        if s:
            used.add(s['sessionId'])
        alive = s or row['state'] != 'done' or oid in running or row.get('paneKey') in running
        if not oid or not alive:
            continue
        state = {'working': 'working', 'done': 'done'}.get(row['state'], 'waiting')
        agents[oid] = {
            'id': oid, 'orca': True, 'kind': row['kind'], 'agent': row['agent'], 'paneKey': row.get('paneKey'),
            'title': (s or {}).get('name') or row.get('title') or 'Chưa đặt tên',
            'cwd': (s or {}).get('cwd') or row['worktreeId'].partition('::')[2],
            'sessionName': (s or {}).get('name'),
            'project': os.path.basename((s or {}).get('cwd') or row['worktreeId'].partition('::')[2]),
            'branch': row.get('workspace') or '', 'state': state,
            'last': row.get('lastAssistantMessage') or '',
            'startedAt': (s or {}).get('startedAt'), 'updatedAt': row.get('updatedAt'),
            'claude': (s or {}).get('sessionId'),
        }
    for s in sessions:
        if s['sessionId'] in used:
            continue
        agents[s['sessionId']] = {
            'id': s['sessionId'], 'orca': False, 'kind': 'terminal', 'agent': 'claude',
            'title': s.get('name') or 'Chưa đặt tên', 'sessionName': s.get('name'), 'cwd': s['cwd'],
            'project': os.path.basename(s['cwd']), 'branch': '',
            'state': {'busy': 'working', 'idle': 'done'}.get(s.get('status'), 'waiting'),
            'last': '', 'startedAt': s.get('startedAt'), 'updatedAt': s.get('updatedAt'),
            'claude': s['sessionId'],
        }
    return agents


def _millis(stamp):
    try:
        return int(datetime.fromisoformat(stamp.replace('Z', '+00:00')).timestamp() * 1000)
    except (AttributeError, ValueError):
        return 0


def orca_windows(path=ORCA_DB):
    """Cửa sổ context Claude Code báo cho Orca ở cuối mỗi lượt. Trả về ({session: (model, cửa sổ)}, {model: cửa sổ}).

    Cùng một model có thể chạy cửa sổ khác nhau (bản 1M), nên ưu tiên số của đúng session.
    Đây là kho riêng của Orca: đọc không được thì trả về rỗng, phòng tự dùng mức WINDOW."""
    seen = []
    try:
        db = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=1)
        try:
            rows = db.execute('select session_id, payload_json from journal_items where context_window = 1').fetchall()
        finally:
            db.close()
    except sqlite3.Error:
        return {}, {}
    for sid, payload in rows:
        try:
            used = json.loads(payload)['body']['contextUsage']['used']
            if used['model'] and type(used['windowTokens']) is int and used['windowTokens'] > 0:
                seen.append((used.get('capturedAt') or 0, sid, used['model'], used['windowTokens']))
        except (ValueError, KeyError, TypeError):
            continue  # lượt chưa có báo cáo, hoặc Orca đổi khuôn dữ liệu
    seen.sort()  # báo cáo mới nhất ghi đè báo cáo cũ
    return {sid: (model, window) for _, sid, model, window in seen}, {model: window for _, _, model, window in seen}


class Context:
    """Mỗi session Claude đã dùng bao nhiêu phần trăm context.

    Số token lấy từ transcript của Claude Code: lượt gọi gần nhất đã gửi lên bao nhiêu token thì đó là lượng
    đang nằm trong context. Orca cũng có số này nhưng chỉ cập nhật cuối lượt, lượt dài thì lệch cả tiếng."""

    def __init__(self, root=PROJECTS_DIR, db=ORCA_DB):
        self.root, self.db = root, db
        self.files = {}  # session Claude -> {path, pos, used, model, compactedAt}
        self.by_session, self.by_model, self.asked = {}, {}, 0

    def usage(self, session_id):
        f = self.files.setdefault(session_id, {'path': None, 'pos': None, 'used': None, 'model': None, 'compactedAt': 0})
        if not f['path']:
            f['path'] = next(iter(glob.glob(f'{self.root}/*/{glob.escape(session_id)}.jsonl')), None)
        try:
            size = os.path.getsize(f['path'])
            with open(f['path'], 'rb') as h:
                if f['pos'] is None or size < f['pos']:  # lần đầu, hoặc file bị ghi lại từ đầu
                    f.update(pos=None, used=None)
                    back = TAIL
                    while f['used'] is None:  # dòng kết quả tool có thể dài cả MB: lùi dần tới khi gặp một lượt gọi
                        start = max(0, size - back)
                        h.seek(start)
                        self._scan(f, h.read(size - start), whole=not start, base=start)
                        if not start:
                            break
                        back *= 4
                elif size > f['pos']:
                    h.seek(f['pos'])
                    self._scan(f, h.read(size - f['pos']), whole=True, base=f['pos'])
        except (OSError, TypeError):
            return None  # chưa có transcript: session vừa mở
        return f if f['used'] is not None else None

    @staticmethod
    def _scan(f, data, whole, base):
        """Đọc các dòng trọn vẹn trong data. whole=False: data bắt đầu giữa một dòng, bỏ mẩu đầu."""
        end = data.rfind(b'\n') + 1
        lines = data[:end].split(b'\n')
        for line in lines if whole else lines[1:]:
            if b'"usage"' not in line and b'compact_boundary' not in line and MODEL_CMD not in line:
                continue
            try:
                d = json.loads(line)
                if d.get('type') == 'system' and d.get('subtype') == 'compact_boundary':
                    # vừa dọn xong: số của lượt trước không còn đúng, chờ lượt sau báo số mới
                    f.update(used=(d.get('compactMetadata') or {}).get('postTokens') or 0,
                             compactedAt=_millis(d.get('timestamp')))
                    continue
                if d.get('type') == 'user' and type(d['message']['content']) is str and MODEL_CMD.decode() in d['message']['content']:
                    # sếp vừa đổi model: lượt sau mới có câu trả lời mang tên model mới
                    asked = re.search(r'<command-args>\s*(\S+)\s*</command-args>', d['message']['content'])
                    if asked:
                        f['model'] = asked.group(1)
                    continue
                if d.get('type') != 'assistant' or d.get('isSidechain'):
                    continue
                u = d['message']['usage']
                used = sum(u.get(k) or 0 for k in ('input_tokens', 'cache_creation_input_tokens',
                                                   'cache_read_input_tokens', 'output_tokens'))
                if used:  # dòng báo lỗi do Claude Code tự chèn không có token nào
                    f.update(used=used, model=d['message'].get('model'))
            except (ValueError, KeyError, TypeError, AttributeError):
                continue
        f['pos'] = base + end

    def fill(self, agents):
        """Gắn ctx (phần trăm, None là không biết), ctxUsed, ctxWindow, compactedAt và model vào từng agent."""
        if time.time() - self.asked > 60:  # cửa sổ của một session hiếm khi đổi, khỏi hỏi lại mỗi lần quét
            self.asked = time.time()
            self.by_session, self.by_model = orca_windows(self.db)
        for stale in set(self.files) - {a.get('claude') for a in agents.values()}:
            del self.files[stale]
        for aid, a in agents.items():
            u = self.usage(a['claude']) if a.get('claude') else None
            if not u:
                a['ctx'] = a['model'] = None
                continue
            model, mine = self.by_session.get(aid, (None, None))
            window = (model == u['model'] and mine) or self.by_model.get(u['model']) or mine or WINDOW
            a.update(ctx=min(100, round(u['used'] * 100 / window)), ctxUsed=u['used'], ctxWindow=window,
                     compactedAt=u['compactedAt'], model=u['model'])


class Staff:
    """Nhớ ai ngồi đâu và ai đã làm xong mà sếp chưa xem."""

    def __init__(self, path):
        self.path = path
        self.names = {}  # sếp tự đặt: id -> {name, age, person}
        try:
            with open(path) as f:
                self.desks = json.load(f)
        except (OSError, ValueError):
            self.desks = {}

    def _hire(self, agent_id):
        h = int(hashlib.sha256(agent_id.encode()).hexdigest(), 16)
        taken = {d['person'] for d in self.desks.values()}
        free = [i for i in range(len(PEOPLE)) if i not in taken] or list(range(len(PEOPLE)))
        seats = {d['seat'] for d in self.desks.values()}
        seat = next(i for i in range(len(seats) + 1) if i not in seats)
        return {'person': free[h % len(free)], 'age': 23 + (h >> 16) % 20, 'seat': seat,
                'state': None, 'unread': False}

    def update(self, agents):
        """Cập nhật chỗ ngồi. Trả về các agent vừa xong việc hoặc vừa cần sếp."""
        news, now = [], int(time.time() * 1000)
        for gone in set(self.desks) - set(agents):
            del self.desks[gone]
        for aid, a in sorted(agents.items(), key=lambda kv: kv[1]['startedAt'] or 0):
            d = self.desks.get(aid) or self.desks.setdefault(aid, self._hire(aid))
            before, d['state'] = d['state'], a['state']
            if before != a['state'] or 'since' not in d:
                d['since'] = now
            if a['state'] == 'working':
                d['unread'] = False
            elif before != a['state'] and (before == 'working' or a['state'] == 'waiting'):
                d['unread'] = True
                news.append(aid)
            asked = d.get('compact')
            if asked and ((a.get('compactedAt') or 0) > asked or (a['state'] != 'working' and now - asked > COMPACT_WAIT)):
                del d['compact']
            a.update(seat=d['seat'], person=d['person'], age=d['age'], unread=d['unread'], since=d['since'],
                     name=PEOPLE[d['person']], compacting='compact' in d)
            custom = self.names.get(aid, {})
            a.update({k: custom[k] for k in ('name', 'age') if k in custom})
            if type(custom.get('person')) is int:  # sếp chọn lại ngoại hình
                a['person'] = custom['person'] % len(PEOPLE)
        self.save()
        return news

    def move(self, aid, seat):
        """Chuyển người sang ghế khác. Ghế đang có người thì hai người đổi chỗ cho nhau."""
        d = self.desks.get(aid)
        top = max([MIN_SEATS] + [x['seat'] + 1 for x in self.desks.values()])
        if not d or type(seat) is not int or not 0 <= seat < top:
            return False
        for other in self.desks.values():
            if other['seat'] == seat:
                other['seat'] = d['seat']
        d['seat'] = seat
        self.save()
        return True

    def arrange(self, agents):
        """Xếp người cùng dự án ngồi liền nhau, dự án đông ngồi trước, người không có dự án ngồi cuối. Trả về True nếu có ai đổi ghế."""
        team = sorted((aid for aid in agents if aid in self.desks), key=lambda aid: self.desks[aid]['seat'])
        size = Counter(agents[aid]['project'] for aid in team)

        def rank(aid):
            p = agents[aid]['project']
            return (0, -size[p], p.casefold(), p) if p else (1,)
        team.sort(key=rank)  # sort giữ thứ tự ghế cũ trong từng nhóm
        if all(self.desks[aid]['seat'] == i for i, aid in enumerate(team)):
            return False
        for i, aid in enumerate(team):
            self.desks[aid]['seat'] = i
        self.save()
        return True

    def compact(self, aid, on=True):
        """Ghi nhận sếp vừa cho dọn đầu. Trả về False nếu lệnh trước còn đang chờ: dọn hai lần liền là mất thêm trí nhớ."""
        d = self.desks.get(aid)
        if not d or (on and d.get('compact')):
            return False
        d.pop('compact', None)
        if on:
            d['compact'] = int(time.time() * 1000)
        self.save()
        return True

    def overdue(self, minutes):
        """Ai chờ sếp quá lâu mà chưa được nhắc lại. Mỗi lần chờ chỉ nhắc một lần."""
        late, now = [], time.time() * 1000
        for aid, d in self.desks.items():
            if minutes and d['unread'] and d.get('reminded') != d['since'] and now - d['since'] > minutes * 60000:
                d['reminded'] = d['since']
                late.append(aid)
        self.save()
        return late

    def seen(self, aid):
        if self.desks.get(aid, {}).get('unread'):
            self.desks[aid]['unread'] = False
            self.save()

    def save(self):
        data = json.dumps(self.desks)
        if data == getattr(self, '_saved', None):
            return
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        with open(self.path + '.tmp', 'w') as f:
            f.write(data)
        os.replace(self.path + '.tmp', self.path)
        self._saved = data


# Gắn vào mọi lời sếp gửi từ phòng, giao diện sẽ giấu đoạn này đi cho gọn.
# Lời mẫu trong file này KHÔNG được chứa từ ra lệnh git/deploy (commit, push, deploy, xóa…), kể cả ở câu phủ định:
# tin gửi từ phòng là tin của sếp trong session đó, công cụ canh lệnh git của session có thể hiểu thành sếp ra lệnh. Có test canh việc này.
POLITE = ('\n\n(Trả lời tôi như nhân viên báo cáo sếp: mở đầu bằng "Dạ", xưng em, ngắn gọn. Nói rõ việc đã xong, '
          'việc đang làm, chỗ vướng. Cần tôi quyết gì thì hỏi thẳng thành câu hỏi cụ thể. '
          'Chỉ dùng giọng này khi trả lời tôi trong chat, còn code và nội dung gửi người khác thì viết bình thường.)')


def boss_prompt(act, working):
    """Lời sếp khi quất roi (hỏi tiến độ), giục nhanh hoặc duyệt. Không bao giờ mở rộng phạm vi việc."""
    if act == 'approve':
        return ('Duyệt kết quả vừa báo cáo. Làm tiếp bước kế tiếp trong phạm vi đã giao, xong thì báo lại. '
                'Việc nào vốn cần tôi ra lệnh riêng thì vẫn phải hỏi.')
    if act == 'rush':
        return ('Làm nhanh lên! Tập trung việc chính, gác phần phụ, việc nào chạy song song được thì chạy. '
                'Không bỏ bước kiểm tra, không làm ngoài phạm vi đã giao.')
    if working:
        return ('Báo cáo tiến độ ngay: đã xong gì, đang làm gì, còn gì, có vướng gì không. '
                'Báo xong thì làm tiếp việc đang dở, không đổi phạm vi.')
    return ('Báo cáo tiến độ ngay: việc gần nhất đã xong gì, còn gì chưa làm, có vướng gì không. '
            'Chỉ báo cáo, không tự làm thêm việc mới.')


HOW_TO_SEND = '\n\nCách gửi:\n'  # tin nhắn hộ kiểu cũ còn trong hội thoại: giao diện giấu từ đây trở đi
