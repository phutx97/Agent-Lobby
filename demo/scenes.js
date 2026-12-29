/* Kịch bản 6 cảnh: thân một hàm async chạy trong trang, sau app.js. Có sẵn DEMO (nhân viên giả của snap.py) và mọi tên cấp cao
   của app.js. sleep() của app.js chạy theo đồng hồ ảo trong clock.js. Vị trí luôn lấy từ phần tử thật, không ghi toạ độ. */
const NS = 'http://www.w3.org/2000/svg'
const find = target => {
  const n = typeof target === 'string' ? document.querySelector(target) : target
  if (!n) throw new Error('Không thấy ' + target)
  return n
}

/* ---- con trỏ giả ---- */
const hand = document.documentElement.appendChild(document.createElementNS(NS, 'svg'))
hand.setAttribute('viewBox', '-40 -40 80 80')
hand.innerHTML = `<circle r="0" fill="#ffc53d" fill-opacity=".45" stroke="#e4572e" stroke-width="3"/>
  <path d="M0 0v27l7-6 5 11 5-2-5-11h9z" fill="#fffdf6" stroke="#2a2420" stroke-width="2.400" stroke-linejoin="round"/>`
Object.assign(hand.style, { position: 'fixed', left: '-40px', top: '-40px', width: '80px', height: '80px', zIndex: 9999, pointerEvents: 'none' })
let at = [innerWidth / 2, innerHeight / 2]
const put = p => { at = p; hand.style.transform = `translate(${p[0]}px, ${p[1]}px)` }
put(at)
// con trỏ giả không làm :hover chạy: tự hiện nút trên thẻ bàn đang rê tới, như luật .desk:hover .acts
__hooks.add(() => {
  const under = document.elementFromPoint(...at), desk = under && under.closest('.desk')
  for (const n of document.querySelectorAll('.desk .acts')) {
    const on = n.parentNode === desk
    n.style.opacity = on ? 1 : ''
    n.style.pointerEvents = on ? 'auto' : ''
  }
})
// chạy f(0..1) theo giờ ảo, mỗi khung một lần
const tween = (ms, f) => new Promise(done => {
  const start = __now(), hook = t => { const k = Math.min(1, (t - start) / ms); f(k); if (k === 1) { __hooks.delete(hook); done() } }
  __hooks.add(hook)
})
const glide = async (target, dx = .5, dy = .5) => {
  const n = find(target)
  n.scrollIntoView({ block: 'nearest' })
  const r = n.getBoundingClientRect(), from = at, to = [r.left + r.width * dx, r.top + r.height * dy]
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]), bend = Math.min(40, far * .1)
  await tween(Math.min(1000, 350 + far * .9), k => {
    const e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2
    put([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e - Math.sin(Math.PI * e) * bend])
  })
  return n
}
const click = async (target, dx, dy) => {
  const n = await glide(target, dx, dy), hit = document.elementFromPoint(...at)
  if (n !== hit && !n.contains(hit)) throw new Error(`Con trỏ không trúng ${n.id || n.className}`)
  await sleep(140)
  const [ring, arrow] = hand.children
  tween(420, k => {
    ring.setAttribute('r', k === 1 ? 0 : 6 + 26 * k)
    ring.setAttribute('opacity', 1 - k)
    arrow.setAttribute('transform', `scale(${k < .4 ? .84 : 1})`)
  })
  await sleep(80)
  n.click()
}
// cất con trỏ vào một bàn trống cho khỏi che người đang diễn
const park = () => glide('.desk.empty', .8, .9)
const type = async text => {
  const box = $('text')
  for (const c of text) { box.value += c; await sleep(c === ' ' ? 70 : 42) }
}
const marks = []
// phụ đề: tên cảnh hiện 3 giây ở sát đáy, mờ vào và mờ ra 0,25 giây
const caption = document.documentElement.appendChild(document.createElement('div'))
Object.assign(caption.style, { position: 'fixed', left: '50%', bottom: '14px', transform: 'translateX(-50%)', zIndex: 9998, pointerEvents: 'none', opacity: 0,
  padding: '8px 22px', borderRadius: '99px', background: 'var(--ink)', color: 'var(--paper)', font: '24px/1.2 var(--hand)', whiteSpace: 'nowrap' })
const scene = name => {
  marks.push([name, __now()])
  caption.textContent = name
  tween(3000, k => { if (caption.textContent === name) caption.style.opacity = Math.min(1, k * 12, (1 - k) * 12) })
}
const until = async (test, ms = 15000) => {
  for (const end = __now() + ms; !test();) { if (__now() > end) throw new Error('Chờ quá lâu: ' + test); await sleep(50) }
}

/* ---- phòng mẫu: khung người lấy từ DEMO, tên việc bịa ---- */
const CAST = [
  ['working', 14, 'Gộp ảnh trùng', 'kho-anh', 'Đang lọc ảnh trùng, còn hai thư mục.', 22],
  ['working', 11, 'Viết spec tính năng đặt bàn', 'dat-ban', 'Đang viết nốt phần huỷ bàn.', 34],
  ['done', 9, 'Dọn log cũ', 'cong-cu', 'Đã dọn xong ba thư mục log.', 12],
  ['done', 21, 'Đổi màu thẻ', 'the-thanh-vien', 'Đã đổi xong màu thẻ hạng vàng.', 18],
  ['working', 26, 'Tối ưu trang chủ', 'trang-chu', 'Đang nén ảnh đầu trang.', 56],
  ['done', 6, 'Soát bản dịch', 'the-thanh-vien', 'Đã soát xong bản dịch.', 25],
  ['waiting', 4, 'Nâng cấp thư viện', 'cong-cu', 'Sếp chọn giúp em: giữ bản 4 hay lên bản 5 ạ?', 28]
]
const people = DEMO.agents.slice(0, CAST.length)
people.forEach((a, i) => {
  const [state, min, title, project, last, ctx] = CAST[i]
  Object.assign(a, { state, title, sessionName: title, project, cwd: '/x/' + project, last, ctx, ctxUsed: ctx * 4000, compacting: false, orca: true,
    unread: state === 'waiting', since: Date.now() - min * 60000, updatedAt: Date.now(), startedAt: Date.now() - (i + 3) * 1500000 })
})
settings = { ...DEMO.settings, antics: true }
const draw = () => lobby.render({ agents: JSON.parse(JSON.stringify(people)), minSeats: DEMO.minSeats, settings })
const change = (a, patch) => { Object.assign(a, { since: Date.now(), updatedAt: Date.now() }, patch); draw() }
const [cafe, writer, host, hired, lazy, chatty] = people
const chat = [{ kind: 'message', role: 'user', text: 'Đổi màu thẻ hạng vàng cho dễ đọc.' }, { kind: 'tool' }, { kind: 'tool' },
  { kind: 'message', role: 'assistant', text: 'Dạ em báo cáo sếp:\n\n- Đã đổi màu thẻ **hạng vàng**\n- Chữ trên thẻ rõ hơn trước\n\nSếp có việc gì tiếp không ạ?' }]
window.__reply = m => {
  if (m.cmd === 'open' || m.cmd === 'read') lobby.thread(m.id, [...chat], null)
  if (m.cmd === 'models') lobby.models([{ id: 'opus', label: 'Opus' }, { id: 'sonnet', label: 'Sonnet' }])
  if (m.cmd === 'send') {
    chat.push({ kind: 'message', role: 'user', text: m.text })
    lobby.sent(m.id, null)
    change(people.find(a => a.id === m.id), { state: 'working', last: 'Dạ em bắt tay vào làm ngay ạ.' })
  }
}
for (const a of people) a.model = 'opus'
draw()
park()
await sleep(1500) // hết cảnh mờ dần của cửa sổ rồi mới bắt đầu quay
__rolling = true

scene('Mỗi agent là một nhân viên')
await sleep(1000)
bossSays('mutter')
await sleep(2200)

scene('Giao việc')
await click(deskOf(hired.id).querySelector('.seat'), .5, .4)
await sleep(600)
await click('#text', .3, .4)
await type('Làm thêm thẻ hạng bạc cho khách quen nhé')
await sleep(250)
await click('#send')
await sleep(1300)
await click('#close')
await sleep(500)

scene('Sếp ra đòn')
const tools = [...$('tools').children]
await click(tools.find(b => b.dataset.tool === 'hammer') || tools[1])
await sleep(350)
await glide(deskOf(lazy.id), .5, .55)
await sleep(250)
await click(deskOf(lazy.id).querySelector('[data-act=whip]'))
await until(() => bossOut)
await until(() => !bossOut)

scene('Đi in tài liệu')
park()
await sleep(300)
change(writer, { state: 'done', unread: true, last: 'Em viết xong spec đặt bàn rồi ạ.' })
await until(() => outings.has(writer.id))
await until(() => !outings.has(writer.id))
await sleep(400)

scene('Đi tám, hoá rắn, lấy cafe')
hosts.set(host.id, 0)
outing(chatty.id, host.id)
await sleep(3500)
drinkTrip(cafe.id, true)
await until(() => !outings.has(chatty.id), 30000)
await sleep(300)

scene('Cài đặt')
await click('#setup')
await sleep(500)
await click('#s-tone [data-tone=bien]')
await sleep(350)
await click('#s-office [data-office=caro]')
await sleep(350)
await click('#s-boss [data-boss=trungsi]')
await sleep(600)
await click('#settings [data-close]')
await sleep(600)
bossSays('mutter')
await sleep(2400)
return marks
