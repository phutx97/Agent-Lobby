import json
import os
import re
import sqlite3
import tempfile
import time
import unittest

import agents as ag


def row(oid, state='working', **kw):
    return {'orcaSessionId': oid, 'kind': 'chat', 'agent': 'claude', 'state': state, 'paneKey': 'p' + oid,
            'worktreeId': 'r::/x/shop', 'workspace': 'main', 'title': 'tab ' + oid, **kw}


def session(sid, oid=None, status='busy'):
    return {'sessionId': sid, 'orcaId': oid, 'paneKey': None, 'cwd': '/x/shop', 'name': 'việc ' + sid,
            'status': status, 'startedAt': 1}


class Merge(unittest.TestCase):
    def test_orca_and_claude_rows_become_one_person(self):
        got = ag.merge([row('a')], [session('s1', 'a')])
        self.assertEqual(list(got), ['a'])
        self.assertEqual(got['a']['title'], 'việc s1')

    def test_finished_chat_without_process_leaves(self):
        self.assertEqual(ag.merge([row('a', 'done')], []), {})
        self.assertEqual(list(ag.merge([row('a', 'done', agent='codex')], [], {'a'})), ['a'])

    def test_blocked_and_waiting_need_the_boss(self):
        got = ag.merge([row('a', 'blocked'), row('b', 'waiting')], [])
        self.assertEqual({a['state'] for a in got.values()}, {'waiting'})

    def test_session_outside_orca_is_view_only(self):
        self.assertFalse(ag.merge([], [session('s1')])['s1']['orca'])


def said(tokens, model='m-400', **kw):
    """Một lượt gọi trong transcript: tokens là tổng đã gửi lên."""
    return {'type': 'assistant', 'isSidechain': False, **kw,
            'message': {'model': model, 'usage': {'input_tokens': 2, 'cache_read_input_tokens': tokens - 12,
                                                   'cache_creation_input_tokens': 4, 'output_tokens': 6}}}


class ContextTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        os.mkdir(f'{self.root}/-x-shop')
        self.log = f'{self.root}/-x-shop/s1.jsonl'
        self.db = f'{self.root}/orca.db'
        self.ctx = ag.Context(self.root, self.db)

    def write(self, *rows, mode='a'):
        with open(self.log, mode) as f:
            for r in rows:
                f.write(r if isinstance(r, str) else json.dumps(r, separators=(',', ':')) + '\n')

    def reports(self, *rows):
        db = sqlite3.connect(self.db)
        db.execute('create table if not exists journal_items (session_id, payload_json, context_window)')
        for sid, at, model, window in rows:
            body = {'body': {'contextUsage': {'used': {'model': model, 'windowTokens': window, 'capturedAt': at}, 'window': None}}}
            db.execute('insert into journal_items values (?, ?, 1)', (sid, json.dumps(body)))
        db.execute("insert into journal_items values ('hỏng', 'không phải json', 1)")
        db.commit()
        db.close()

    def test_last_call_is_what_sits_in_context(self):
        self.assertIsNone(self.ctx.usage('s1'))  # chưa có transcript
        self.write({'type': 'user'}, said(1000), said(5000), said(9000, isSidechain=True),
                   {'type': 'assistant', 'message': {'model': '<synthetic>', 'usage': {'input_tokens': 0, 'output_tokens': 0}}},
                   {'type': 'user', 'message': {'content': 'chữ "usage" và compact_boundary trong lời người dùng'}})
        self.assertEqual(self.ctx.usage('s1')['used'], 5000)
        line = json.dumps(said(7000))
        self.write(line[:40])  # dòng đang ghi dở: chờ ghi xong mới đọc
        self.assertEqual(self.ctx.usage('s1')['used'], 5000)
        self.write(line[40:] + '\n')
        self.assertEqual(self.ctx.usage('s1')['used'], 7000)

    def test_model_follows_the_command_then_the_reply(self):
        cmd = '<command-name>/model</command-name>\n   <command-message>model</command-message>\n   <command-args>m-new</command-args>'
        self.write(said(1000, model='m-old'))
        self.assertEqual(self.ctx.usage('s1')['model'], 'm-old')
        self.write({'type': 'user', 'message': {'content': [{'type': 'tool_result', 'content': cmd}]}})  # chỉ là chữ trong kết quả tool
        self.assertEqual(self.ctx.usage('s1')['model'], 'm-old')
        self.write({'type': 'user', 'message': {'content': cmd}})
        self.assertEqual((self.ctx.usage('s1')['model'], self.ctx.usage('s1')['used']), ('m-new', 1000))
        self.write(said(1200, model='m-new-20261001'))
        people = {'a': {'claude': 's1'}}
        self.ctx.fill(people)
        self.assertEqual(people['a']['model'], 'm-new-20261001')

    def test_compact_resets_until_the_next_call(self):
        self.write(said(300000), {'type': 'system', 'subtype': 'compact_boundary', 'timestamp': '2026-12-29T05:06:21.362Z',
                                   'compactMetadata': {'trigger': 'manual', 'preTokens': 300100}})
        got = self.ctx.usage('s1')
        self.assertEqual((got['used'], got['compactedAt']), (0, 1798520781362))
        self.write({'type': 'system', 'subtype': 'compact_boundary', 'compactMetadata': {'postTokens': 41000}}, said(52000))
        self.assertEqual(self.ctx.usage('s1')['used'], 52000)

    def test_finds_the_last_call_behind_a_huge_tool_result(self):
        self.write(said(8000), {'type': 'user', 'blob': 'x' * (ag.TAIL * 3)})
        self.assertEqual(ag.Context(self.root, self.db).usage('s1')['used'], 8000)
        self.write(said(100), mode='w')  # file bị ghi lại từ đầu
        self.ctx.usage('s1')
        self.assertEqual(self.ctx.usage('s1')['used'], 100)

    def test_percent_uses_the_window_claude_reported(self):
        self.write(said(100000, model='m-400'))
        people = {'a': {'claude': 's1'}, 'b': {'claude': None}, 'c': {'claude': 'chưa-có-file'}}
        self.ctx.fill(people)  # chưa có kho Orca: mức chuẩn 200k
        self.assertEqual((people['a']['ctx'], people['a']['ctxWindow'], people['b']['ctx'], people['c']['ctx']), (50, 200000, None, None))
        # session a từng chạy model khác (cửa sổ 1M); model hiện tại lấy theo báo cáo mới nhất của session khác
        self.reports(('a', 5, 'm-1m', 1000000), ('z', 1, 'm-400', 200000), ('y', 9, 'm-400', 400000))
        self.ctx.asked = 0
        self.ctx.fill(people)
        self.assertEqual((people['a']['ctx'], people['a']['ctxWindow']), (25, 400000))
        self.reports(('a', 20, 'm-400', 1000000))  # chính session này báo: tin số của nó
        self.ctx.asked = 0
        self.ctx.fill(people)
        self.assertEqual((people['a']['ctx'], people['a']['ctxUsed']), (10, 100000))

    def test_unreadable_orca_store_is_not_fatal(self):
        self.assertEqual(ag.orca_windows(f'{self.root}/không-có.db'), ({}, {}))
        sqlite3.connect(self.db).execute('create table khac (x)').connection.commit()
        self.assertEqual(ag.orca_windows(self.db), ({}, {}))


class StaffTest(unittest.TestCase):
    def setUp(self):
        self.path = os.path.join(tempfile.mkdtemp(), 'desks.json')
        self.staff = ag.Staff(self.path)

    def tick(self, **states):
        agents = ag.merge([row(k, v) for k, v in states.items()], [session('s' + k, k) for k in states])
        return self.staff.update(agents), agents

    def test_announces_once_when_work_finishes(self):
        self.assertEqual(self.tick(a='working')[0], [])
        self.assertEqual(self.tick(a='done')[0], ['a'])
        self.assertEqual(self.tick(a='done')[0], [])

    def test_already_idle_at_first_sight_is_silent(self):
        self.assertEqual(self.tick(a='done')[0], [])

    def test_finish_while_app_was_off_is_announced(self):
        self.tick(a='working')
        self.staff = ag.Staff(self.path)
        self.assertEqual(self.tick(a='done')[0], ['a'])

    def test_seat_and_name_are_stable_and_freed(self):
        _, first = self.tick(a='working', b='working')
        _, later = self.tick(b='working', c='working')
        self.assertEqual((first['b']['seat'], first['b']['name']), (later['b']['seat'], later['b']['name']))
        self.assertEqual(later['c']['seat'], first['a']['seat'])
        self.assertNotEqual(later['b']['name'], later['c']['name'])

    def test_custom_name_wins_and_reminder_fires_once(self):
        self.staff.names = {'a': {'name': 'Tí Tồ', 'age': 9}}
        self.tick(a='working')
        self.assertEqual(self.tick(a='done')[1]['a']['name'], 'Tí Tồ')
        self.assertEqual(self.staff.overdue(15), [])
        self.staff.desks['a']['since'] -= 16 * 60000
        self.assertEqual((self.staff.overdue(0), self.staff.overdue(15), self.staff.overdue(15)), ([], ['a'], []))

    def test_move_swaps_seats_and_survives_restart(self):
        _, got = self.tick(a='working', b='working')
        sa, sb = got['a']['seat'], got['b']['seat']
        self.assertTrue(self.staff.move('a', sb))
        self.assertEqual((self.staff.desks['a']['seat'], self.staff.desks['b']['seat']), (sb, sa))
        self.assertTrue(self.staff.move('b', 7))
        for bad in (99, -1, '2', None):
            self.assertFalse(self.staff.move('a', bad))
        self.assertFalse(self.staff.move('nobody', 1))
        self.staff = ag.Staff(self.path)
        _, later = self.tick(a='working', b='working', c='working')
        self.assertEqual((later['a']['seat'], later['b']['seat'], later['c']['seat']), (sb, 7, sa))

    def seat_by_project(self, *projects):
        """Mỗi dự án một người, ngồi ghế 0, 1, 2… theo đúng thứ tự đưa vào; id là p0, p1, p2…"""
        agents = {f'p{i}': {'state': 'done', 'startedAt': i + 1, 'project': p} for i, p in enumerate(projects)}
        self.staff.update(agents)
        return agents

    def order(self):
        """Id theo thứ tự ghế; ghế phải liền nhau từ 0."""
        desks = self.staff.desks
        self.assertEqual(sorted(d['seat'] for d in desks.values()), list(range(len(desks))))
        return sorted(desks, key=lambda aid: desks[aid]['seat'])

    def test_arrange_groups_projects_biggest_first_and_keeps_order_inside(self):
        agents = self.seat_by_project('kho ảnh', 'đặt bàn', 'kho ảnh', 'đặt bàn', 'đặt bàn')
        self.staff.move('p4', 1)  # p4 đổi chỗ với p1: trong nhóm đặt bàn giờ là p4, p3, p1
        self.staff.desks['p0'].update(unread=True, since=5)
        before = {aid: {k: v for k, v in d.items() if k != 'seat'} for aid, d in self.staff.desks.items()}
        self.assertTrue(self.staff.arrange(agents))
        self.assertEqual(self.order(), ['p4', 'p3', 'p1', 'p0', 'p2'])
        self.assertEqual({aid: {k: v for k, v in d.items() if k != 'seat'} for aid, d in self.staff.desks.items()}, before)
        self.assertEqual(ag.Staff(self.path).desks, self.staff.desks)  # tắt mở app vẫn nhớ

    def test_arrange_breaks_ties_by_project_name(self):
        agents = self.seat_by_project('Thẻ', 'kho', 'thẻ', 'Kho', 'Thẻ', 'kho', 'thẻ', 'Kho', 'An')
        self.assertTrue(self.staff.arrange(agents))
        # chỉ khác hoa thường vẫn là hai dự án, không được ngồi xen kẽ
        self.assertEqual(self.order(), ['p3', 'p7', 'p1', 'p5', 'p0', 'p4', 'p2', 'p6', 'p8'])

    def test_arrange_puts_people_without_project_last(self):
        agents = self.seat_by_project('', 'kho ảnh', '', '', 'đặt bàn')
        self.assertTrue(self.staff.arrange(agents))
        self.assertEqual(self.order(), ['p1', 'p4', 'p0', 'p2', 'p3'])

    def test_arrange_closes_gaps_and_does_nothing_when_already_grouped(self):
        self.assertFalse(self.staff.arrange({}))
        agents = self.seat_by_project('kho ảnh', 'kho ảnh', 'đặt bàn')
        before = json.dumps(self.staff.desks)
        self.assertFalse(self.staff.arrange(agents))
        self.assertEqual(json.dumps(self.staff.desks), before)
        self.staff.move('p2', 7)
        self.assertTrue(self.staff.arrange(agents))
        self.assertEqual(self.order(), ['p0', 'p1', 'p2'])

    def test_custom_look_stays_in_range_and_keeps_name(self):
        _, first = self.tick(a='working')
        self.staff.names = {'a': {'person': len(ag.PEOPLE) + 3}}
        _, got = self.tick(a='working')
        self.assertEqual((got['a']['person'], got['a']['name']), (3, first['a']['name']))
        self.staff.names = {'a': {'person': 'x', 'name': 'Tí'}}
        _, got = self.tick(a='working')
        self.assertEqual((got['a']['person'], got['a']['name']), (first['a']['person'], 'Tí'))

    def test_more_agents_than_names(self):
        _, got = self.tick(**{f'n{i}': 'working' for i in range(30)})
        self.assertEqual(len({a['seat'] for a in got.values()}), 30)



    def test_compact_is_sent_once_until_it_lands(self):
        a = {'a': {'state': 'done', 'startedAt': 1}}
        self.staff.update(a)
        self.assertFalse(a['a']['compacting'])
        self.assertTrue(self.staff.compact('a'))
        self.assertFalse(self.staff.compact('a'))  # bấm lần hai: lệnh trước còn chờ
        self.assertFalse(self.staff.compact('người lạ'))
        self.staff.update(a)
        self.assertTrue(a['a']['compacting'])
        asked = self.staff.desks['a']['compact']
        self.assertTrue(ag.Staff(self.path).desks['a']['compact'])  # tắt mở app vẫn nhớ
        a['a']['compactedAt'] = asked - 1  # lần dọn cũ, không tính
        self.staff.update(a)
        self.assertTrue(a['a']['compacting'])
        a['a']['compactedAt'] = asked + 1
        self.staff.update(a)
        self.assertFalse(a['a']['compacting'])
        self.assertTrue(self.staff.compact('a'))

    def test_compact_that_never_ran_can_be_asked_again(self):
        a = {'a': {'state': 'working', 'startedAt': 1}}
        self.staff.update(a)
        self.staff.compact('a')
        self.staff.desks['a']['compact'] -= ag.COMPACT_WAIT + 1
        self.staff.update(a)
        self.assertTrue(a['a']['compacting'])  # còn dở lượt: lệnh đang xếp hàng
        a['a']['state'] = 'done'
        self.staff.update(a)
        self.assertFalse(a['a']['compacting'])
        self.staff.compact('a')
        self.assertTrue(self.staff.compact('a', on=False))  # gửi lỗi: gỡ cờ
        self.staff.update(a)
        self.assertFalse(a['a']['compacting'])

class Prompts(unittest.TestCase):
    def test_canned_words_never_unlock_git_or_deploy(self):
        canned = [ag.POLITE]
        canned += [ag.boss_prompt(act, w) for act in ('whip', 'rush', 'approve') for w in (True, False)]
        order = r'commit|push|đẩy|/ship|force|merge|gộp|rebase|reset|xoá|xóa|xoa|delete|remove|deploy|triển khai|release|prod'
        for text in canned:
            self.assertIsNone(re.search(order, text.lower()), text)


if __name__ == '__main__':
    unittest.main()
