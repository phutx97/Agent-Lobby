/* Phòng demo: 7 nhân viên giả, không gửi gì ra ngoài. Nạp lại sau mỗi lần reload trang:  js.sh -f demo.js
   - window.__sent      mọi lệnh giao diện định gửi cho Python (đã bị chặn lại ở đây)
   - window.__render    lobby.render gốc; lobby.render bị khoá để Python không đè phòng demo
   - window.__state     {agents, minSeats, settings} đang hiển thị
   - demo(patch, edit)  đổi settings và/hoặc sửa danh sách agent rồi vẽ lại: demo({antics:true}), demo(null, a => a.pop())
   - window.__on[cmd]   tự xử lý một lệnh mới: __on.seat = m => { ...; demo() }
   - freeze(ms)         dừng mọi animation tại mốc ms */
(() => {
  const now = Date.now(), min = 60000
  const person = (id, seat, who, name, age, more) => ({
    id, orca: true, kind: 'chat', agent: 'claude', paneKey: `tab-${id}:leaf-1`, title: 'Chưa đặt tên', cwd: '/home/demo/shop',
    sessionName: null, project: 'shop', branch: 'main', state: 'working', last: '', startedAt: now - 95 * min, updatedAt: now - min,
    seat, person: who, age, unread: false, since: now - 4 * min, name, ...more
  })
  const agents = [
    person('a1', 0, 0, 'Nguyễn Minh Khoa', 31, { title: 'Sửa lỗi giỏ hàng', sessionName: 'Sửa lỗi giỏ hàng', branch: 'fix-cart',
      last: 'Đang chạy lại **test** cho `cart.js`, còn 2 case đỏ.' }),
    person('a2', 1, 1, 'Trần Thu Hà', 27, { title: 'Viết API báo cáo doanh thu', sessionName: 'Viết API báo cáo doanh thu',
      since: now - 27 * min, last: 'Xong endpoint tổng hợp, đang viết phần lọc theo ngày.' }),
    person('a3', 2, 5, 'Vũ Thảo Vy', 24, { title: 'Thiết kế trang chủ', sessionName: 'Thiết kế trang chủ', cwd: '/home/demo/landing',
      project: 'landing', branch: 'redesign', state: 'done', unread: true, since: now - 6 * min,
      last: 'Em làm xong trang chủ rồi ạ. Sếp xem giúp em phần banner.' }),
    person('a4', 3, 2, 'Lê Quốc Bảo', 38, { kind: 'terminal', agent: 'codex', title: 'Nâng cấp thư viện', cwd: '/home/demo/api',
      project: 'api', state: 'waiting', unread: true, since: now - 18 * min, last: 'Em cần sếp chọn: giữ bản 4 hay lên bản 5 ạ?' }),
    person('a5', 4, 7, 'Bùi Khánh Linh', 29, { title: 'Dọn log cũ', sessionName: 'Dọn log cũ', cwd: '/home/demo/tools', project: 'tools',
      state: 'done', since: now - 40 * min, last: 'Đã dọn xong 3 thư mục log.' }),
    person('a6', 6, 10, 'Dương Gia Huy', 35, { orca: false, kind: 'terminal', paneKey: null, cwd: '/home/demo/notes', project: 'notes',
      branch: '', state: 'done', since: now - 12 * min }),
    person('a7', 9, 13, 'Trịnh Mỹ Duyên', 26, { orca: false, kind: 'terminal', paneKey: null, title: 'Đọc tài liệu', sessionName: 'Đọc tài liệu',
      cwd: '/home/demo/docs', project: 'docs', branch: '', since: now - 75 * min })
  ]
  const born = new Map(agents.map(a => [a.id, [a.name, a.age]]))
  const thread = [
    { kind: 'message', role: 'user', text: 'Làm tới đâu rồi?' },
    { kind: 'tool' }, { kind: 'tool' }, { kind: 'tool' },
    { kind: 'message', role: 'assistant', text: 'Dạ, em báo cáo sếp:\n\n- Đã sửa `cart.js`\n- Còn **2 test** đỏ\n\n| Việc | Trạng thái |\n|---|---|\n| Giỏ hàng | Xong |\n| Thanh toán | Đang làm |\n\nSếp cho em hỏi: có cần giữ API cũ không ạ?' }
  ]

  // settings lấy từ lần render thật gần nhất của Python để có đủ khoá mặc định mới
  const base = typeof settings === 'object' && settings ? settings : {}
  if (!window.__render) window.__render = lobby.render
  lobby.render = () => {}
  window.__state = { agents, minSeats: 12, settings: { ...base, names: {}, remindMin: 15, antics: false, polite: true } }
  window.__sent = []
  window.__on = window.__on || {}

  const draw = () => {
    const names = __state.settings.names || {}
    for (const a of __state.agents) if (born.has(a.id)) [a.name, a.age] = names[a.id] ? [names[a.id].name, names[a.id].age] : born.get(a.id)
    __render.call(lobby, __state)
  }
  window.demo = (patch, edit) => {
    Object.assign(__state.settings, patch)
    if (edit) edit(__state.agents)
    draw()
    return __state.agents.length
  }
  window.freeze = ms => {
    clearInterval(flipper) // bộ nhịp trong app.js sẽ nhích tiếp nếu không tắt
    const all = document.getAnimations()
    all.forEach(a => { a.pause(); a.currentTime = ms })
    return all.length
  }
  // trả lời thay Python, đủ để các bảng bên phải chạy được
  const reply = m => {
    if (__on[m.cmd]) return __on[m.cmd](m)
    if (m.cmd === 'open' || m.cmd === 'read') lobby.thread(m.id, thread, null)
    else if (m.cmd === 'send') lobby.sent(m.id, null)
    else if (m.cmd === 'projects') lobby.projects([{ id: 'w1', name: 'shop · main' }, { id: 'w2', name: 'landing · redesign' }], null)
    else if (m.cmd === 'hire') lobby.hired(null)
    else if (m.cmd === 'settings') { const { cmd, ...patch } = m; demo(patch) }
  }
  const logger = text => {
    const m = JSON.parse(text)
    __sent.push(m)
    setTimeout(() => reply(m), 30)
  }
  // window.webkit không định nghĩa lại được, nên đè postMessage ngay trên handler.
  // Giữ handler trong biến toàn cục để wrapper không bị thu gom rồi mất bản đè.
  window.__handler = window.webkit.messageHandlers.lobby
  __handler.postMessage = logger
  if (window.webkit.messageHandlers.lobby.postMessage !== logger) throw new Error('Không thay được postMessage, phòng demo chưa an toàn')
  draw()
  return __state.agents.length
})()
