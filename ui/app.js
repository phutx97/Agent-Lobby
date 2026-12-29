'use strict'
const $ = id => document.getElementById(id)
const post = msg => window.webkit.messageHandlers.lobby.postMessage(JSON.stringify(msg))
// CSP chặn style viết thẳng trong thẻ. Hình vẽ ghi thông số vào data-css, ở đây gắn lại qua CSSOM.
new MutationObserver(list => {
  for (const m of list) for (const n of m.addedNodes) if (n.querySelectorAll) for (const e of n.querySelectorAll('[data-css]')) {
    for (const rule of e.dataset.css.split(';')) e.style.setProperty(...rule.split(':'))
  }
}).observe(document.documentElement, { childList: true, subtree: true })
// Chuyển động lặp mãi (gõ phím, gật đầu, hơi nước…) chỉ nhích 12 lần mỗi giây. WebKitGTK vẽ lại cả vùng bàn cho
// mỗi khung hình: để chạy tự do 60 hình/giây thì phòng ngốn trọn một nhân CPU suốt lúc mở (đo: trang 93%, giờ 24%).
// Chuyển động chạy một lần (ra đòn, bước tới bàn) không bị đụng tới, vẫn mượt.
// Giữ 12: ở 8 hay 10 nhịp, các vòng rất ngắn (run .12s, rung dùi cui .14s) trùng pha với nhịp nên trông như lắc lư chậm.
const FRAME = 1000 / 12
const flipper = setInterval(() => {
  for (const a of document.getAnimations()) {
    if (a.effect.getTiming().iterations !== Infinity) continue
    if (a.playState !== 'paused') a.pause()
    a.currentTime = (a.currentTime || 0) + FRAME
  }
}, FRAME)

let agents = [], minSeats = 12, selected = null, sending = null, settings = {}
const drafts = new Map(), notes = new Map()
let MODELS = null // model Claude mà Orca cho chọn: [{id, label}], hỏi một lần khi mở bảng trò chuyện
const wanted = new Map() // id -> model sếp vừa chọn, giữ tới khi session ghi nhận
const fx = new Map() // id -> { act, until }: đang phản ứng với roi hoặc lời giục
const REACT_MS = 9000, WALK_MS = 1000
let tool = localStorage.tool // món sếp đang cầm; buildWall() kiểm lại theo tường đồ nghề hiện tại
let moving = null // id người đang được xếp lại chỗ

/* working: đang làm · waiting: kẹt, cần sếp · done: xong mà sếp chưa xem · rest: rảnh */
const moodOf = a => a.state === 'done' && !a.unread ? 'rest' : a.state
const SAY = {
  working: ['Dạ em đang làm ạ', 'Vâng, em làm ngay ạ', 'Dạ em đang tập trung ạ', 'Dạ để em lo ạ'],
  weary: ['Dạ em vẫn ổn ạ', 'Vâng, đầu em còn chỗ ạ'],
  tired: ['Dạ đầu em hơi đầy rồi ạ', 'Vâng… em vẫn nhớ được ạ'],
  burnout: ['Dạ… đầu em sắp tràn rồi ạ', 'Sếp ơi… cho em dọn đầu với ạ'],
  done: ['Dạ em xong rồi ạ!', 'Thưa sếp, xong rồi ạ', 'Dạ mời sếp duyệt ạ'],
  waiting: ['Dạ sếp cho em hỏi ạ', 'Em xin ý kiến sếp ạ'],
  rest: ['Dạ em chờ việc ạ', 'Dạ sếp cần gì không ạ?', 'Em đang rảnh ạ', 'Dạ em ngồi đây ạ'],
  coffee: ['Em đi lấy cafe, máy vẫn chạy ạ', 'Máy đang chạy, em tranh thủ ly cafe ạ', 'Dạ em pha ly cafe rồi vào ngay ạ'],
  water: ['Em đi uống nước, máy vẫn chạy ạ', 'Dạ em uống ngụm nước rồi vào ngay ạ'],
  print: ['Em ra in tài liệu rồi báo sếp ngay ạ', 'Dạ em ra máy in một chút ạ', 'Em in xong là mang về trình sếp ạ'],
  handin: ['Dạ tài liệu đây ạ, mời sếp xem', 'Thưa sếp, em in xong rồi ạ', 'Dạ em gửi sếp bản in ạ!'],
  rush: ['Vâng vâng, em chạy đây!', 'Dạ em tăng tốc ngay ạ!', 'Dạ em bỏ ăn trưa luôn ạ!'],
  coming: ['Ơ… sếp xuống kìa!', 'Chết, sếp tới!', 'Dạ… em chào sếp ạ!'],
  approve: ['Dạ em cảm ơn sếp ạ!', 'Vâng, em làm tiếp liền ạ!'],
  lost: ['Dạ… em chưa nghe rõ ạ']
}
/* Lời sếp theo từng tính cách. Chỉ nói cho vui trong phòng, không gửi tới agent.
   full, tidy, tidied: lúc sếp xuống cho dọn đầu (đi tới, ra tay, quay về).
   dream, plot: sếp ngồi không thì nghĩ trò với một người đang rảnh (dream) hoặc đang làm (plot). Viết "món|câu":
   món phải nằm trên tường của chính sếp đó, {ai} là tên người bị nhắm. */
const LINES = {
  tuban: {
    mutter: ['Làm đi, không tao trừ lương!', 'Tăng ca là đặc quyền đấy.', 'Deadline là hôm qua.', 'KPI tháng này nhân đôi.', 'Đi muộn 1 phút, trừ nửa ngày công.',
      'Công ty là gia đình. Ai lại tính lương với gia đình?', 'Về đúng giờ à? Thiếu nhiệt huyết.', 'Thưởng Tết năm nay: một cái bắt tay.', 'Đi vệ sinh nhớ chấm công.', 'Cà phê tính vào lương nhé.'],
    idle: ['Đứa nào đang rảnh? Trừ lương!', 'Ngồi không mà cũng đòi lương à?', 'Rảnh thì ra lau nhà!', 'Tao trả lương để tụi bay tám à?'],
    coming: ['Tiến độ đâu?', 'Báo cáo mau, không tao trừ lương!', 'Lại đây tao hỏi tí!', 'Làm tới đâu rồi hả?'],
    hit: ['Phạt 200 nghìn!', 'Trừ nửa tháng lương!', 'Cắt thưởng quý này!', 'Phạt! Tối nay ở lại!', 'Trừ luôn tiền gửi xe!'],
    back: ['Lần sau tao trừ cả tháng.', 'Liệu hồn đấy!', 'Làm đi, đứng đó nhìn gì!', 'Tiền roi tính vào lương nhé.'],
    rush: ['NHANH LÊN! Không tao trừ lương!', 'NHANH! Chậm phút nào phạt phút đó!', 'LẸ LÊN! Khách chửi tao rồi kìa!'],
    approve: ['Được. Lương thì vẫn thế.', 'Tạm ổn. Làm tiếp, đừng đòi thưởng.'],
    hire: ['Thử việc hai tháng, không lương nhé!'],
    full: ['Đầu óc đầy rác rồi hả?', 'Nhớ lắm thế để làm gì?', 'Lại nhồi đầy đầu rồi!'],
    tidy: ['Dọn đầu ngay! Đồ ăn hại!', 'Đầu mày tao tính tiền thuê!', 'Quên bớt! Nợ tao thì nhớ!'],
    tidied: ['Dọn xong làm tiếp, không nghỉ!', 'Lần sau để đầy nữa là phạt.', 'Nhẹ đầu rồi thì tăng ca!'],
    dream: ['baton|{ai} ngồi rảnh kìa… chích điện nó cái cho vui nhỉ?', 'whip|Quất {ai} một roi cho tỉnh, có tính là đào tạo không ta?', 'hammer|Nện {ai} một búa, biết đâu rơi ra thêm KPI?',
      'bat|{ai} mà ngồi không nữa, cho ăn gậy rồi trừ luôn tiền gậy.', 'slipper|Vả {ai} một dép… mà dép mòn thì ai đền nhỉ?'],
    plot: ['baton|{ai} đang làm đấy à… chích thêm phát cho nhanh gấp đôi nhỉ?', 'whip|Quất {ai} lúc đang chạy, có tính là tăng tốc không ta?', 'ruler|Đo năng suất {ai} bằng thước, thiếu ly nào khẽ ly đó.']
  },
  phuhuynh: {
    mutter: ['Con nhà người ta làm xong từ sáng rồi!', 'Nuôi tụi bay tốn cơm tốn gạo!', 'Bằng tuổi mày, tao làm trưởng phòng rồi.', 'Suốt ngày cắm mặt vào máy tính!', 'Làm thì ít, ăn vặt thì nhiều.',
      'Tao nói có sai bao giờ đâu.', 'Ngồi thẳng lưng lên coi!', 'Tao khó là vì thương tụi bay thôi.', 'Nhìn bạn bên cạnh mà học tập kìa!', 'Lớn đầu rồi mà để nhắc hoài.'],
    idle: ['Rảnh quá ha? Ra quét nhà!', 'Ngồi chơi đó hả? Giỏi quá ha!', 'Không có việc thì đi rửa chén!', 'Tám nữa đi, tao cho ăn chổi bây giờ!'],
    coming: ['Mày làm tới đâu rồi?', 'Lại đây tao bảo!', 'Đưa bài đây tao kiểm tra!', 'Tao đếm tới ba nha. Một… hai…'],
    hit: ['Chừa chưa? Chừa chưa?', 'Cho nhớ đời nha con!', 'Thương cho roi cho vọt!', 'Đánh cho mà nên người!', 'Đau không? Đau mới nhớ!'],
    back: ['Khóc cái gì mà khóc!', 'Nín! Làm tiếp!', 'Lần sau là ăn đủ nha.', 'Tối nay khỏi cơm nước gì hết.'],
    rush: ['LẸ LÊN! Tao đếm tới ba!', 'NHANH! Hàng xóm cười cho bây giờ!', 'LÀM LẸ! Còn ngồi đó nữa hả!'],
    approve: ['Ừ, được. Mà con nhà người ta còn giỏi hơn.', 'Tạm được. Đừng thấy khen mà chủ quan.'],
    hire: ['Vào đây là phải ngoan, nghe chưa!'],
    full: ['Học nhiều quá mụ đầu rồi hả con?', 'Đầu đầy rồi kìa, lại đây tao coi!', 'Nhồi nhét gì mà lắm thế!'],
    tidy: ['Cố lên con! Ráng lên!', 'Mày làm được mà con!', 'Giỏi! Chép ý chính thôi!'],
    tidied: ['Xong rồi thì học tiếp nha con.', 'Tối nay tao cho thêm cái trứng.', 'Đừng để tao nhắc lần nữa.'],
    dream: ['duster|{ai} ngồi chơi kìa… chổi lông gà đâu rồi ta?', 'slipper|Phi cho {ai} chiếc dép, coi nó có né kịp không ha?', 'hanger|Lâu rồi chưa vụt móc áo… {ai} đang rảnh kìa.',
      'pan|Gõ chảo lên đầu {ai} một cái cho sáng dạ ra nhỉ?', 'megaphone|Bắc loa kể tội {ai} cho cả xóm nghe, hay đó.'],
    plot: ['ruler|{ai} làm vậy chứ chắc gì đúng… khẽ tay trước cho chắc ha?', 'megaphone|Đứng sau lưng {ai} bắc loa nhắc, chắc nó làm lẹ hơn.', 'duster|Cầm sẵn chổi lông gà đứng sau {ai}, coi còn dám lơ là không.']
  },
  trungsi: {
    mutter: ['Kỷ luật là sức mạnh!', 'Đổ mồ hôi lúc tập, bớt đổ máu lúc ra trận!', 'Sáu giờ sáng mai tập trung!', 'Đi đều… bước!', 'Ăn nhanh, ngủ ít, làm nhiều!',
      'Ở đây không có chữ "không thể"!', 'Mệt là do tư tưởng chưa thông!', 'Một, hai, ba, bốn!', 'Bàn phím là vũ khí, lau cho sạch!', 'Gấp chăn chưa mà ngồi đó?'],
    idle: ['Ai cho ngồi chơi? Hít đất 50 cái!', 'Rảnh hả? Chạy 10 vòng quanh phòng!', 'Tập hợp! Điểm danh!', 'Tám chuyện trong giờ gác à?'],
    coming: ['NGHIÊM!', 'Đồng chí báo cáo tình hình!', 'Kiểm tra đột xuất!', 'Đứng dậy! Báo cáo!'],
    hit: ['Phạt 50 cái hít đất!', 'Cấm trại cuối tuần!', 'Chạy 20 vòng sân!', 'Gác đêm ba hôm!', 'Lau sạch cả doanh trại!'],
    back: ['Giải tán! Về vị trí!', 'Lần sau phạt gấp đôi!', 'Tiếp tục nhiệm vụ!', 'Rõ chưa? RÕ!'],
    rush: ['TĂNG TỐC! Hành quân thần tốc!', 'KHẨN TRƯƠNG! Một hai, một hai!', 'NHANH! Địch tới chân rồi!'],
    approve: ['Tốt. Hoàn thành nhiệm vụ. Làm tiếp!', 'Đạt. Nhưng chưa có huân chương đâu.'],
    hire: ['Tân binh! Vào hàng!'],
    full: ['Ba lô nặng quá rồi, đồng chí!', 'Đầu toàn quân trang thừa!', 'Kiểm tra quân trang!'],
    tidy: ['Vứt đồ thừa! LÀM TIẾP!', 'Gọn đầu! Về vị trí!', 'Tóm tắt! Tiếp tục nhiệm vụ!'],
    tidied: ['Hành quân tiếp!', 'Nhẹ ba lô rồi, tăng tốc!', 'Rõ chưa? RÕ!'],
    dream: ['whistle|Đồng chí {ai} ngồi không… thổi còi cho hít đất 50 cái nhỉ?', 'megaphone|Bắc loa gọi {ai} ra chạy 10 vòng quanh phòng xem nào.', 'baton|{ai} thiếu kỷ luật… một phát dùi cui điện là nghiêm ngay.',
      'bat|Cho {ai} đứng nghiêm ôm gậy tới chiều, nghe cũng được.', 'whip|Lấy roi quất nhịp cho {ai} đi đều thì đẹp đội hình.'],
    plot: ['whistle|{ai} gõ phím chưa đều tay… thổi còi bắt nhịp nhỉ?', 'megaphone|Hô khẩu lệnh sát tai {ai}, năng suất chắc lên gấp ba.', 'hammer|Nện búa xuống bàn {ai} một phát kiểm tra phản xạ.']
  },
  tamly: {
    mutter: ['Anh tin tụi em làm được mà.', 'Mình là một gia đình mà, đúng không?', 'Em cố thêm tí nữa vì tập thể nhé.', 'Anh không ép đâu, tự giác là chính.', 'Lương không quan trọng bằng đam mê đâu em.',
      'Áp lực tạo nên kim cương đó em.', 'Anh hiểu mà. Nhưng deadline vẫn thế nhé.', 'Tối nay ở lại, anh mời trà sữa.', 'Anh coi tụi em như em ruột.', 'Cuối tuần team building, tự túc chi phí nhé.'],
    idle: ['Em rảnh à? Anh có việc này hay lắm.', 'Nghỉ ngơi cũng tốt. Năm phút thôi nhé.', 'Ai rảnh qua anh tâm sự chút nào.', 'Rảnh thì học thêm kỹ năng mới đi em.'],
    coming: ['Anh ghé hỏi thăm em tí.', 'Em ổn không? Tiến độ sao rồi?', 'Anh qua động viên em đây.', 'Kể anh nghe, tới đâu rồi em?'],
    hit: ['Thương lắm mới quan tâm đó.', 'Tiếp năng lượng cho em nè!', 'Cố lên, anh luôn ở sau lưng em!', 'Tăng ca vui vẻ nha em!', 'Em là niềm tự hào của anh.'],
    back: ['Anh tin ở em.', 'Có gì cứ chia sẻ với anh nhé.', 'Làm tiếp đi em, anh thương.', 'Nhớ uống đủ nước nha.'],
    rush: ['Nhanh giúp anh tí nhé, anh thương!', 'Em ơi gấp lắm, vì tập thể nha!', 'Chạy nước rút nào, anh tin em!'],
    approve: ['Tuyệt vời! Thưởng em một tràng pháo tay.', 'Giỏi lắm. Anh ghi nhận bằng tinh thần nhé.'],
    hire: ['Chào mừng em về với gia đình!'],
    full: ['Ôi, đầu em đầy quá rồi nè.', 'Em ôm nhiều thứ quá rồi đó.', 'Căng quá hả em? Để anh.'],
    tidy: ['Thở sâu… buông bớt đi em.', 'Ngoan, anh xoa cho nhẹ đầu.', 'Chuyện cũ tóm gọn thôi em.'],
    tidied: ['Nhẹ đầu rồi, làm tiếp nha em.', 'Anh luôn ở đây mà.', 'Nhớ uống đủ nước nha.'],
    dream: ['tea|{ai} đang rảnh kìa… mời ly trà sữa rồi giao thêm việc nhỉ?', 'feather|Cù {ai} một cái cho em nó tỉnh, vui mà.', 'pillow|Đập gối {ai} một phát, gọi là gắn kết đội nhóm.',
      'sticker|Dán cho {ai} phiếu bé ngoan, rồi nhờ em nó ở lại tối nay.', 'envelope|Phát {ai} cái phong bì… rỗng thôi, quan trọng là tấm lòng.'],
    plot: ['fan|{ai} làm chăm quá… quạt cho em nó mát rồi giao thêm nhé.', 'tea|Mang trà sữa cho {ai}, uống xong chắc tự nguyện tăng ca.', 'sticker|Hứa {ai} phiếu bé ngoan thay thưởng Tết, chắc em nó hiểu mà.']
  }
}
let BOSS = LINES.tuban
let bossTimer = 0
function bossSays(key, loud) {
  const p = $('boss-say')
  p.textContent = pick(BOSS[key], Math.floor(Math.random() * 99))
  p.className = loud ? 'loud' : ''
  p.hidden = false
  clearTimeout(bossTimer)
  bossTimer = setTimeout(() => { p.hidden = true }, loud ? 3000 : 5000)
}
/* Sếp ngồi không thì tưởng tượng: nhắm một người đang rảnh, không có ai rảnh thì nhắm người đang làm.
   Hiện trong bong bóng suy nghĩ kèm hình món đồ. Chỉ là nghĩ: không ra đòn, không gửi gì tới agent. */
function bossDreams() {
  const idle = agents.filter(a => moodOf(a) === 'rest'), prey = idle.length ? idle : agents.filter(a => moodOf(a) === 'working')
  if (!prey.length) return false
  const dice = Math.floor(Math.random() * 9973), p = $('boss-say')
  const [item, line] = pick(BOSS[idle.length ? 'dream' : 'plot'], dice).split('|'), icon = el('span', 'dream-tool')
  icon.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${TOOLS[item].art}</svg>`
  p.replaceChildren(icon, line.replace('{ai}', pick(prey, dice >> 4).name.split(' ').pop()))
  p.className = 'dream'
  p.hidden = false
  clearTimeout(bossTimer)
  bossTimer = setTimeout(() => { p.hidden = true }, 6000)
  return true
}
const AGENT = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini' }
const hash = str => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
// Đầu càng đầy thì mặt càng phờ: tính theo phần trăm context đã dùng (a.ctx), không theo số phút làm.
// Lúc chờ sếp thì giữ mặt báo việc; vòng số bên bàn vẫn cho biết đầu đầy tới đâu.
const WEARY = 30, RING = 50, BURNOUT = 75
const wear = a => {
  const mood = moodOf(a)
  if ((mood !== 'working' && mood !== 'rest') || !(a.ctx >= WEARY)) return mood
  return a.ctx >= BURNOUT ? 'burnout' : a.ctx >= RING ? 'tired' : 'weary'
}
// Việc giấy tờ (spec, mockup, tài liệu): xong thì ra máy photocopy. So nguyên từ, giữ dấu ("vẽ" khác "về").
// Tên việc thì khớp rộng; tin cuối dài, dễ nhắc thoáng qua nên chỉ khớp nhóm chắc. cart.spec.ts là file test, không tính.
const PAPER = String.raw`(?<!\.)specs?(?!\.(?:[cm]?[jt]sx?|rb)(?![\p{L}\p{N}_]))|srs|prd|đặc tả|mock-?ups?|wireframes?|figma|bản vẽ|sơ đồ|tài liệu`
const PAPER_TITLE = String.raw`specification|brd|prototypes?|vẽ|phác thảo|diagrams?|flowcharts?|docs?|documents?|documentation|readme|changelog|release notes?|user guides?|hướng dẫn sử dụng|playbook|kế hoạch|đề xuất|proposal|biên bản|bài viết|slides?|thuyết trình|(?:viết|làm|soạn|lập|bản) báo cáo`
const wholeWord = list => new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${list})(?![\p{L}\p{N}_])`, 'iu')
const PAPER_IN = { title: wholeWord(`${PAPER}|${PAPER_TITLE}`), last: wholeWord(String.raw`${PAPER}|(?<=[\p{L}\p{N}_)\]-]\.)(?:pdf|docx|pptx)`) }
const paperwork = a => Object.entries(PAPER_IN).some(([key, words]) => words.test((a[key] || '').normalize('NFC')))

const look = a => {
  const f = fx.get(a.id), beat = Math.floor(Date.now() / 8000), w = wear(a), seed = hash(a.id)
  if (f) {
    const base = { working: 'type', done: 'raise', waiting: 'raise' }[moodOf(a)] || 'rest'
    const says = key => pick(SAY[f.lost ? 'lost' : key], seed + f.n)
    if (f.act === 'rush') return { pose: 'type', face: 'panic', say: says('rush'), cls: 'rush' }
    if (f.act === 'approve') return { pose: 'raise', face: 'star', say: says('approve'), cls: 'approve' }
    const t0 = Date.now() - f.start // ms kể từ lúc ra đòn, âm là sếp còn đang đi tới
    if (t0 < 0) return { pose: base, face: 'panic', say: says('coming'), cls: 'whip' }
    const t = MOVES[f.tool]
    return { pose: t.pose || 'hurt', tool: f.tool, marked: t0 >= 420, face: t0 < 420 ? 'panic' : t0 < (t.turn || (t.ms || 1700) - 100) ? t.mid || 'ouch' : t.after, say: pick(f.lost ? SAY.lost : t.say, f.n), cls: 'whip' }
  }
  const trip = outings.get(a.id)
  if (trip && trip.mood === 'rest') return { pose: 'away', face: 'tea', say: '', cls: 'hush' }
  if (hosts.has(a.id)) return { pose: 'rest', face: pick(['tea', 'wink', 'proud', 'star'], seed + beat), say: '', cls: 'host' }
  if (trip && trip.mood === 'done') return { pose: 'print', face: 'tea', say: pick(SAY.print, seed + trip.n), cls: 'done' }
  // ra quầy thì ghế trống nhưng máy vẫn chạy, bong bóng vẫn báo việc
  if (trip) return { pose: trip.coffee ? 'fetch' : 'drink', face: 'tea', say: pick(SAY[trip.coffee ? 'coffee' : 'water'], seed + trip.n), cls: 'working' }
  if (sips.get(a.id) > Date.now() && moodOf(a) === 'working') return { pose: 'sip', face: 'tea', say: pick(SAY[w], seed + Math.floor(a.since / 1000)), cls: 'working' }
  const handin = settings.antics && moodOf(a) === 'done' && printed.get(a.id) === a.since
  const pose = handin ? 'handin' : { working: 'type', done: 'raise', waiting: 'raise' }[moodOf(a)] || 'rest'
  return { pose, face: pick(FACES[w], seed + beat), say: pick(SAY[handin ? 'handin' : w], seed + Math.floor(a.since / 1000)), cls: moodOf(a) }
}
const el = (tag, cls, text) => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text
  return n
}
const mins = ms => { const m = Math.floor((Date.now() - ms) / 60000); return m < 1 ? 'chưa tới 1 phút' : m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút` }
const since = ms => {
  const m = Math.round((Date.now() - ms) / 60000)
  return m < 1 ? 'vừa vào' : m < 60 ? `vào làm ${m} phút trước` : m < 1440 ? `vào làm ${Math.floor(m / 60)} giờ trước` : `vào làm ${Math.floor(m / 1440)} ngày trước`
}
const place = a => [a.project, a.branch !== a.project && a.branch].filter(Boolean).join(' · ')

// Bỏ dấu markdown để đọc gọn trong bong bóng
const plain = t => t.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`#|]+/g, '').replace(/\s+/g, ' ').trim()

function actButtons(id) {
  const box = el('div', 'acts')
  for (const [act, label, title] of [['whip', TOOLS[tool].verb, 'Hỏi tiến độ ngay'], ['rush', 'Giục nhanh', 'Bảo làm nhanh lên']]) {
    const b = el('button', 'btn act', label)
    b.title = title
    b.dataset.act = act
    b.onclick = () => bossAct(id, act)
    box.append(b)
  }
  return box
}

function deskNode(a, i) {
  const d = el('div', 'desk')
  if (!a) {
    d.classList.add('empty')
    const seat = el('button', 'seat')
    seat.innerHTML = deskArt(null)
    seat.append(el('div', 'plate', 'Chỗ trống'))
    seat.lastChild.append(el('p', 'invite', 'Bấm để tuyển người'))
    seat.onclick = () => seatClicked(i)
    d.append(seat)
    return d
  }
  const seat = el('button', 'seat'), plate = el('div', 'plate')
  plate.append(el('strong', '', a.name), el('p', 'job', a.title), el('p', 'where time'), el('p', 'where', place(a)))
  const art = el('div', 'art')
  art.append(el('div', 'scene'))
  seat.append(art, plate)
  seat.onclick = () => seatClicked(i, a)
  const slot = el('div', 'ctx-slot'), ring = slot.appendChild(el('button', 'ctx'))
  ring.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16"/><circle class="fill" cx="20" cy="20" r="16" pathLength="100" transform="rotate(-90 20 20)"/></svg>'
  ring.append(el('b'))
  ring.onclick = () => bossAct(a.id, 'compact')
  d.append(el('div', 'say'), slot, seat)
  if (a.orca) d.append(actButtons(a.id))
  return d
}

/* Đổi mặt, lời thoại mà không dựng lại cả bàn, để chuyển động không giật */
function animateDesk(node, a) {
  const l = look(a), art = node.querySelector('.art'), say = node.querySelector('.say')
  const pose = l.pose + (l.tool || '')
  if (art.pose !== pose) {
    art.pose = pose
    art.firstElementChild.innerHTML = deskArt(a.person, l.pose, l.face, l.tool)
  } else if (art.mien !== l.face) {
    const face = art.querySelector('.face')
    if (face) face.innerHTML = FACE[l.face]
  }
  art.mien = l.face
  art.classList.toggle('rushed', l.cls === 'rush')
  art.classList.toggle('marked', !!l.marked)
  art.dataset.got = l.marked ? l.tool : ''
  node.classList.toggle('mover', a.id === moving)
  const ring = node.querySelector('.ctx'), sig = [a.ctx, a.compacting, KIT.care].join()
  ring.parentNode.hidden = !(a.ctx >= RING)
  if (a.ctx >= RING && ring.sig !== sig) {
    const k = n => Math.round(n / 1000) + 'k'
    ring.sig = sig
    ring.className = 'ctx' + (a.ctx >= BURNOUT ? ' high' : '') + (a.compacting ? ' busy' : '')
    ring.querySelector('.fill').setAttribute('stroke-dasharray', `${a.compacting ? 28 : a.ctx} 100`)
    ring.lastChild.textContent = a.compacting ? 'dọn' : a.ctx + '%'
    ring.disabled = a.compacting || !a.orca
    ring.title = `Context đã dùng ${a.ctx}% (${k(a.ctxUsed)}/${k(a.ctxWindow)} token). ` + (a.compacting ? 'Đã cho dọn, chờ nhân viên dọn xong.'
      : a.orca ? `Bấm để sếp xuống ${MOVES[KIT.care].verb} rồi cho dọn đầu (compact).` : 'Session ngoài Orca, phòng không gửi lệnh được.')
    ring.ariaLabel = ring.title
  }
  const mood = moodOf(a)
  node.querySelector('.time').textContent = `${a.age} tuổi` + (mood === 'rest' ? '' : ` · ${mood === 'working' ? 'làm' : 'chờ sếp'} ${mins(a.since)}`)
  if (l.cls === 'host' || l.cls === 'hush') {
    const talk = l.cls === 'host' && hosts.get(a.id)
    say.sig = null
    say.className = 'say comic' + (talk ? '' : ' hush')
    if (talk && say.talk !== talk) say.innerHTML = snakeTalk(talk)
    say.talk = talk
    return node.querySelector('.seat').setAttribute('aria-pressed', a.id === selected)
  }
  const more = fx.has(a.id) || moodOf(a) === 'rest' ? '' : plain(a.last).slice(0, 120)
  if (say.sig !== l.say + more + l.cls) {
    say.sig = l.say + more + l.cls
    say.className = 'say ' + l.cls
    say.replaceChildren(l.say)
    if (more) say.append(el('p', '', more))
    say.title = more
  }
  node.querySelector('.seat').setAttribute('aria-pressed', a.id === selected)
  const rush = node.querySelector('[data-act=rush]')
  if (rush) rush.hidden = a.state !== 'working'
}

const deskOf = id => [...$('desks').children].find(n => n.agentId === id)

/* Diễn một đòn: sếp vung, đồ bay tới, nhân viên lãnh. Trúng ở mốc ~0,42 giây. */
function playHit(id, name) {
  const desk = deskOf(id), art = desk.querySelector('.art'), holder = el('div')
  holder.innerHTML = hitFx(name)
  art.append(holder.firstElementChild)
  desk.classList.add('front')
  art.classList.add('hit-' + name)
  setTimeout(refresh, 430)
  setTimeout(() => {
    desk.classList.remove('front')
    art.classList.remove('hit-' + name)
    art.querySelectorAll('.fx').forEach(n => n.remove())
    refresh()
  }, MOVES[name].ms || 1700)
}

const sleep = ms => new Promise(done => setTimeout(done, ms))
const go = (node, from, to, ms) => node.animate(
  [from, to].map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })), { duration: ms, fill: 'forwards' }).finished

/* Sếp rời ghế, đi xuống tận bàn, ra đòn, rồi về chỗ. lines: nhóm lời lúc đi tới, lúc ra tay, lúc quay về */
let bossOut = false
async function visit(id, name, [coming, hit, back] = ['coming', 'hit', 'back']) {
  const art = deskOf(id).querySelector('.art').getBoundingClientRect(), chair = $('boss').getBoundingClientRect()
  const k = art.width / 200, walker = el('div', 'walker')
  walker.innerHTML = bossWalk(name)
  const words = walker.appendChild(el('p', 'boss-words')), says = key => { words.textContent = pick(BOSS[key], Math.floor(Math.random() * 99)) }
  says(coming)
  $('boss-say').hidden = true
  walker.style.width = 96 * k + 'px'
  document.body.append(walker)
  const home = [chair.left + chair.width / 2 - 48 * k, chair.top - 20], spot = [art.left + 140 * k, art.top - 30 * k]
  bossOut = true
  $('boss').classList.add('out')
  await go(walker, home, spot, WALK_MS)
  walker.classList.add('busy') // lúc ra đòn, sếp được vẽ ngay trong khung bàn
  if (deskOf(id)) playHit(id, name)
  setTimeout(() => says(hit), 420)
  await sleep(MOVES[name].ms || 1700)
  says(back)
  walker.classList.replace('busy', 'back')
  await go(walker, spot, home, WALK_MS)
  walker.remove()
  $('boss').classList.remove('out')
  bossOut = false
  refresh()
}

function bossAct(id, act) {
  const a = agents.find(x => x.id === id)
  // mỗi lần là một tin nhắn thật, chờ phản ứng xong mới được làm tiếp
  // compact: sếp xuống tay không, mỗi tính cách một kiểu (KIT.care), rồi nhân viên dọn đầu
  const walks = act === 'whip' || act === 'compact', move = act === 'compact' ? KIT.care : tool
  if (!a || fx.has(id) || (walks && bossOut)) return
  stopOuting(id)
  const start = Date.now() + (walks ? WALK_MS : 0)
  fx.set(id, { act, tool: move, start, n: Math.floor(Math.random() * 9) })
  post({ cmd: 'act', id, act })
  deskOf(id).scrollIntoView({ block: 'nearest' })
  if (walks) visit(id, move, act === 'compact' ? ['full', 'tidy', 'tidied'] : undefined)
  else bossSays(act, act === 'rush')
  setTimeout(() => { fx.delete(id); refresh() }, start - Date.now() + REACT_MS)
  refresh()
}

/* ---- rời bàn: người rảnh đi tám rồi hoá rắn; người đang làm ra quầy lấy cafe, uống nước; xong việc giấy tờ thì ra máy in ---- */
const outings = new Map() // id người đi -> { node, mood, host hoặc coffee }; mood: trạng thái phải giữ suốt chuyến
const hosts = new Map() // id người được ghé -> số thứ tự câu nói, 0 là đang nghe
const drank = new Map() // id -> lúc về tới bàn sau lần ra quầy gần nhất
const sips = new Map() // id -> mốc thôi nhấp cafe tại bàn
// mới nhận việc thì ngồi đã · nghỉ giữa hai lần ra quầy · nhấp cafe sau khi bưng về
const SETTLE_MS = 30000, DRINK_GAP = 120000, SIP_MS = 6000
const printed = new Map() // id -> a.since của lần xong đã in tài liệu mang về
const PRINT_MS = 2600
let printQueue = [] // id những người chờ tới lượt ra máy photocopy
const lively = () => settings.antics && !matchMedia('(prefers-reduced-motion: reduce)').matches
const tripsOf = mood => [...outings.values()].filter(t => t.mood === mood).length
// góc trên trái của một hình trong phòng, kèm tỉ lệ so với khung vẽ rộng 200
const inRoom = n => {
  const r = n.getBoundingClientRect(), o = $('room').getBoundingClientRect()
  return [r.left - o.left, r.top - o.top, r.width / 200]
}
const pace = (p, q) => Math.max(700, Math.hypot(p[0] - q[0], p[1] - q[1]) * 5)

function stopOuting(id) {
  for (const [who, trip] of outings) {
    if (who !== id && trip.host !== id) continue
    trip.node.remove()
    outings.delete(who)
    hosts.delete(trip.host)
    if (trip.mood === 'working') $('pantry').classList.remove('brew', 'glug')
    if (trip.mood === 'done') $('copier').classList.remove('print')
  }
}

async function outing(id, host) {
  const a = agents.find(x => x.id === id), node = el('div', 'actor'), bubble = el('div', 'say comic hush'), body = el('div', 'body-art')
  const trip = { node, host, mood: 'rest' }, gone = () => outings.get(id) !== trip
  const at = who => inRoom(deskOf(who).querySelector('.art'))
  const talk = n => { bubble.classList.toggle('hush', !n); if (n) bubble.innerHTML = snakeTalk(n) }
  const [hx, hy, k] = at(id), home = [hx + 52 * k, hy - 6 * k], word = Math.floor(Math.random() * 1e6)
  outings.set(id, trip)
  node.append(bubble, body)
  $('room').append(node)
  body.innerHTML = standArt(a.person)
  body.style.width = 96 * k + 'px'
  node.classList.add('walking')
  refresh()
  const [x, y] = at(host), spot = [x - 34 * k, y - 6 * k]
  await go(node, home, spot, pace(home, spot))
  if (gone()) return
  node.classList.remove('walking')
  for (let i = 1; i <= 6; i++) {
    talk(i % 2 && word + i)
    hosts.set(host, i % 2 ? 0 : word + i)
    refresh()
    await sleep(2300)
    if (gone()) return
  }
  hosts.delete(host)
  // bụp, hoá rắn trườn về
  talk(0)
  body.insertAdjacentHTML('beforeend', POOF)
  await sleep(350)
  if (gone()) return
  body.innerHTML = snakeArt(a.person)
  body.style.width = 190 * k + 'px'
  node.classList.add('snake')
  refresh()
  const low = p => [p[0], p[1] + 84 * k]
  talk(word + 51)
  node.classList.toggle('flip', home[0] > spot[0])
  await go(node, low(spot), low(home), pace(spot, home) * 1.8 + 1200)
  if (gone()) return
  talk(0)
  body.insertAdjacentHTML('beforeend', POOF)
  await sleep(350)
  if (gone()) return
  node.remove()
  outings.delete(id)
  refresh()
}

/* Ra quầy. Cafe: cầm cốc của mình đi, đặt dưới vòi chờ máy rót, bưng về nhấp tại bàn.
   Nước: đi tay không, rót cốc giấy ở cây nước, uống tại chỗ rồi về. */
async function drinkTrip(id, coffee) {
  const a = agents.find(x => x.id === id), node = el('div', 'actor'), body = el('div', 'body-art'), pantry = $('pantry')
  const trip = { node, coffee, mood: 'working', n: Math.floor(Math.random() * 9) }, gone = () => outings.get(id) !== trip
  const hold = item => { body.innerHTML = standArt(a.person, item) }
  outings.set(id, trip)
  refresh() // lời ở bàn đổi theo, hàng bàn có thể cao thấp khác đi: vẽ lại rồi mới đo đường
  const [hx, hy, k] = inRoom(deskOf(id).querySelector('.art')), home = [hx + 52 * k, hy - 6 * k]
  const [px, py] = inRoom(pantry), [sx, sy] = PANTRY_STAND[coffee ? 'coffee' : 'water'], spot = [px + sx * k, py + sy * k]
  node.append(body)
  $('room').append(node)
  body.style.width = 96 * k + 'px'
  hold(coffee ? 'mug' : 'none')
  node.classList.add('walking')
  await go(node, home, spot, pace(home, spot))
  if (gone()) return
  node.classList.remove('walking')
  if (coffee) hold('none') // cốc đang nằm dưới vòi
  pantry.classList.add(coffee ? 'brew' : 'glug')
  await sleep(coffee ? 2600 : 1500)
  if (gone()) return
  pantry.classList.remove('brew', 'glug')
  hold(coffee ? 'coffee' : 'sip')
  if (!coffee) {
    await sleep(1700)
    if (gone()) return
    hold('none')
  }
  node.classList.add('walking')
  await go(node, spot, home, pace(spot, home))
  if (gone()) return
  node.remove()
  outings.delete(id)
  drank.set(id, Date.now())
  if (coffee) {
    sips.set(id, Date.now() + SIP_MS)
    setTimeout(refresh, SIP_MS + 50)
  }
  refresh()
}

/* Xong việc giấy tờ: tay không ra máy photocopy, chờ in, cầm xấp giấy về bàn giơ cho sếp. */
async function printTrip(id) {
  const a = agents.find(x => x.id === id), node = el('div', 'actor'), body = el('div', 'body-art'), copier = $('copier')
  const trip = { node, mood: 'done', n: Math.floor(Math.random() * 9) }, gone = () => outings.get(id) !== trip
  const hold = item => { body.innerHTML = standArt(a.person, item) }
  outings.set(id, trip)
  refresh() // như drinkTrip: vẽ lại rồi mới đo đường
  const [hx, hy, k] = inRoom(deskOf(id).querySelector('.art')), home = [hx + 52 * k, hy - 6 * k]
  const [cx, cy] = inRoom(copier), spot = [cx + COPIER_STAND[0] * k, cy + COPIER_STAND[1] * k]
  const ms = Math.min(4500, pace(home, spot)) // bàn xa thì rảo bước, cả chuyến dưới 12 giây
  node.append(body)
  $('room').append(node)
  body.style.width = 96 * k + 'px'
  hold('none')
  node.classList.add('walking')
  await go(node, home, spot, ms)
  if (gone()) return
  node.classList.remove('walking')
  copier.classList.add('print')
  await sleep(PRINT_MS)
  if (gone()) return
  copier.classList.remove('print')
  hold('paper')
  node.classList.add('walking')
  await go(node, spot, home, ms)
  if (gone()) return
  node.remove()
  outings.delete(id)
  printed.set(id, a.since)
  refresh()
}

// Máy photocopy mỗi lúc một người. Ai không còn chờ sếp xem, đang bị gọi hay đang mở bảng trò chuyện thì khỏi đi.
function printNext() {
  printQueue = printQueue.filter(id => lively() && id !== selected && !fx.has(id) && agents.some(a => a.id === id && moodOf(a) === 'done'))
  if (printQueue.length && !tripsOf('done')) printTrip(printQueue.shift())
}

function idleLife() {
  if (!lively() || outings.size > 1) return
  const calm = a => !fx.has(a.id) && !outings.has(a.id) && !hosts.has(a.id) && a.id !== selected, dice = Math.floor(Math.random() * 99)
  // quầy mỗi lúc một người
  const thirsty = agents.filter(a => moodOf(a) === 'working' && calm(a) && Date.now() - a.since > SETTLE_MS && !(Date.now() - drank.get(a.id) < DRINK_GAP))
  if (thirsty.length && !tripsOf('working') && Math.random() < 0.35) return void drinkTrip(pick(thirsty, dice).id, Math.random() < 0.6)
  // tám thì phải có người nghe: đủ hai người rảnh mới đi
  const free = agents.filter(a => moodOf(a) === 'rest' && calm(a))
  if (free.length < 2) return
  const who = free.splice(dice % free.length, 1)[0], host = pick(free, dice)
  hosts.set(host.id, 0)
  outing(who.id, host.id)
}

function takeTool(name) {
  tool = localStorage.tool = name
  $('boss').innerHTML = bossArt(name)
  document.querySelectorAll('[data-act=whip]').forEach(b => { b.textContent = TOOLS[name].verb })
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.tool === name)
}
/* Tường đồ nghề đổi theo tính cách sếp. Mỗi hàng 4 món chia hai bên ghế; hàng lẻ 2 món thì treo sát ghế. */
function buildWall() {
  const names = KIT.tools
  $('tools').replaceChildren(...names.map((name, i) => {
    const b = el('button', 'tool'), short = names.length - (i & ~3) < 4
    b.dataset.tool = name
    b.title = b.ariaLabel = TOOLS[name].name
    b.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${TOOLS[name].art}</svg>`
    b.style.gridArea = `${1 + (i >> 2)} / ${(short ? [2, 4] : [1, 2, 4, 5])[i & 3]}`
    b.onclick = () => takeTool(name)
    return b
  }))
  takeTool(names.includes(tool) ? tool : names[0])
}

const refresh = () => { renderDesks(); renderTalk() }

function renderDesks() {
  // đổi trạng thái, bị gọi hoặc đã về thì bỏ dở chuyến đi: thôi tám, bỏ quầy chạy về bàn
  for (const [who, trip] of outings) {
    const busy = id => id && !agents.some(a => a.id === id && moodOf(a) === trip.mood && !fx.has(id))
    if (busy(who) || busy(trip.host)) stopOuting(who)
  }
  const seats = new Map(agents.map(a => [a.seat, a]))
  const count = Math.max(minSeats, ...agents.map(a => a.seat + 1)), root = $('desks')
  for (let i = 0; i < count; i++) {
    const a = seats.get(i), old = root.children[i]
    const sig = a ? JSON.stringify([a.id, a.title, a.project, a.branch, a.name, a.person]) : ''
    if (!old || old.sig !== sig) {
      const node = deskNode(a, i), focused = old && old.contains(document.activeElement)
      node.sig = sig
      node.agentId = a && a.id
      old ? old.replaceWith(node) : root.append(node)
      if (focused && a) node.querySelector('.seat').focus()
    }
    if (a) animateDesk(root.children[i], a)
  }
  while (root.children.length > count) root.lastChild.remove()
  printNext()

  const n = m => agents.filter(a => moodOf(a) === m).length, tally = $('tally')
  tally.textContent = ''
  if (!agents.length) return void tally.append('Chưa có ai. Mở một session là có người vào chỗ.')
  const parts = [[n('done') + n('waiting'), 'chờ ý kiến sếp', 'call'], [n('working'), 'đang làm'], [n('rest'), 'đang rảnh']].filter(p => p[0])
  parts.forEach(([num, label, cls]) => {
    const s = el('span', cls)
    s.append(el('b', '', num), ' ' + label)
    tally.append(s)
  })
  const clash = clashes()
  if (clash.length) {
    const s = el('span', 'call clash', clash.join(', '))
    s.title = 'Cùng sửa một thư mục, dễ ghi đè nhau'
    tally.append(s)
  }
}

/* Hai người cùng làm trên một thư mục thì dễ ghi đè nhau */
function clashes() {
  const at = new Map()
  for (const a of agents) if (a.state === 'working') at.set(a.cwd, (at.get(a.cwd) || 0) + 1)
  return [...at].filter(([, n]) => n > 1).map(([cwd, n]) => `${n} người đang làm chung ${cwd.split('/').pop()}`)
}

/* ---- hội thoại ---- */
function inline(parent, text) {
  // Chỉ dựng node, không dùng innerHTML: nội dung hội thoại là dữ liệu không tin cậy.
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g
  let at = 0
  for (const m of text.matchAll(re)) {
    parent.append(text.slice(at, m.index))
    if (m[1]) parent.append(el('code', '', m[1]))
    else if (m[2]) inline(parent.appendChild(el('strong')), m[2])
    else parent.appendChild(el('a', '', m[3])).href = m[4]
    at = m.index + m[0].length
  }
  parent.append(text.slice(at))
}
const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())

function markdown(root, src) {
  const lines = src.split('\n')
  let list = null, para = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      const code = []
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i])
      root.append(el('pre', '', code.join('\n')))
      list = para = null
      continue
    }
    if (/^\s*\|/.test(line) && /^\s*\|[\s:|-]+$/.test(lines[i + 1] || '')) {
      const table = root.appendChild(el('div', 'table')).appendChild(el('table'))
      const head = table.insertRow()
      cells(line).forEach(c => inline(head.appendChild(el('th')), c))
      i++
      while (/^\s*\|/.test(lines[i + 1] || '')) {
        const tr = table.insertRow()
        cells(lines[++i]).forEach(c => inline(tr.insertCell(), c))
      }
      list = para = null
      continue
    }
    const item = line.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)/), head = line.match(/^#+\s+(.*)/)
    if (item) {
      const tag = item[1] ? 'OL' : 'UL'
      if (!list || list.tagName !== tag) {
        list = root.appendChild(el(tag))
        if (item[1]) list.start = +item[1]
      }
      inline(list.appendChild(el('li')), item[2])
      para = null
    } else if (!line.trim()) {
      para = null
    } else if (head) {
      inline(root.appendChild(el('h3')), head[1])
      list = para = null
    } else {
      if (para) para.append(' ')
      else para = root.appendChild(el('p'))
      inline(para, line.trim())
      list = null
    }
  }
}

function renderThread(entries, error) {
  const log = $('log'), sig = JSON.stringify([selected, entries, error])
  if (log.sig === sig) return
  const atEnd = log.who !== selected || log.scrollHeight - log.scrollTop - log.clientHeight < 60
  log.sig = sig
  log.who = selected
  log.textContent = ''
  if (error) log.append(el('p', 'hint', error))
  let tools = 0
  const flush = () => { if (tools) log.append(el('p', 'tools', `Đã làm ${tools} thao tác`)); tools = 0 }
  for (const e of entries || []) {
    if (e.kind === 'tool') { tools++; continue }
    if (e.kind !== 'message' || !e.text) continue
    flush()
    const m = log.appendChild(el('div', 'msg ' + (e.role === 'user' ? 'user' : 'staff')))
    markdown(m, e.text)
  }
  flush()
  if (atEnd) log.scrollTop = log.scrollHeight
}

/* ---- bảng trao đổi ---- */
const current = () => agents.find(a => a.id === selected)
// nền mờ đi theo hai tấm phủ: còn tấm nào mở thì còn nền
const syncShade = () => { $('shade').hidden = $('talk').hidden && $('settings').hidden }

function renderTalk() {
  const a = current()
  $('talk').hidden = !a || !!moving // đang chọn ghế thì cất đi cho thấy phòng
  syncShade()
  if (!a) return
  const l = look(a)
  if ($('face').dataset.sig !== a.person + l.face + l.marked) {
    $('face').dataset.sig = a.person + l.face + l.marked
    $('face').innerHTML = headArt(a.person, l.face, l.marked && l.tool)
  }
  $('acts').hidden = !a.orca || a.state === 'working'
  $('acts').firstElementChild.disabled = fx.has(a.id)
  $('t-name').textContent = `${a.name}, ${a.age} tuổi`
  $('t-title').textContent = a.title
  $('t-meta').textContent = [AGENT[a.agent] || a.agent, place(a), a.startedAt && since(a.startedAt)].filter(Boolean).join(' · ')
  // Model đang dùng, đổi được ngay tại đây. Chỉ session Claude mới có; session ngoài Orca thì chỉ xem.
  $('t-model-row').hidden = a.agent !== 'claude'
  if (a.agent === 'claude') {
    if (!MODELS) { MODELS = []; post({ cmd: 'models' }) }
    if (wanted.get(a.id) === a.model) wanted.delete(a.id)
    const sel = $('t-model'), now = wanted.get(a.id) || a.model || ''
    const list = !now || MODELS.some(m => m.id === now) ? MODELS : [{ id: now, label: now }, ...MODELS]
    const sig = [a.id, !now, ...list.map(m => m.id)].join()
    if (sel.sig !== sig) {
      sel.sig = sig
      sel.replaceChildren(...(now ? [] : [new Option('Chưa rõ', '')]), ...list.map(m => new Option(m.label, m.id)))
    }
    if (document.activeElement !== sel) sel.value = now
    sel.disabled = !a.orca
  }
  $('form').hidden = !a.orca
  $('outside').hidden = a.orca

  $('now-row').hidden = a.state !== 'working' || a.kind !== 'chat'
  const first = a.name.split(' ').pop()
  $('text').placeholder = a.state === 'working' ? `${first} đang làm. Sếp cứ ra lệnh, ${first} nhận ngay rồi tự chia việc.` : `Bảo ${first} làm gì?`
  const note = notes.get(a.id)
  $('note').textContent = sending === a.id ? 'Đang gửi…' : note ? note.text : ''
  $('note').className = note && note.bad ? 'bad' : ''
  $('send').disabled = !!sending
  renderMic()
}

/* Nói thành chữ: Python thu âm và chép lời, trang chỉ bật tắt rồi nhận chữ. */
const mics = new Map() // id → { state: 'rec' | 'busy', at: lúc bắt đầu }
// không thấy nút thì không được thu: rời người đang mở hoặc mở Cài đặt đè lên là bỏ bản thu
const dropMic = () => mics.forEach((m, id) => { if (m.state === 'rec') { mics.delete(id); post({ cmd: 'voice', id, on: false, drop: true }) } })
const addText = (old, text) => old + (old && !/\s$/.test(old) ? ' ' : '') + text

function renderMic() {
  const m = mics.get(selected), state = m && m.state
  $('mic').disabled = state === 'busy'
  $('mic').setAttribute('aria-pressed', state === 'rec')
  $('mic').lastChild.textContent = state === 'rec' ? `Dừng · ${Math.floor((Date.now() - m.at) / 1000)} giây` : state === 'busy' ? 'Đang chép lời…' : 'Nói'
}

window.lobby = {
  render(state) {
    const was = new Map(agents.map(a => [a.id, moodOf(a)])), sat = new Map(agents.map(a => [a.id, a.seat]))
    agents = state.agents
    // có người đổi ghế thì đường về đã đo hết đúng: cho mọi người về chỗ
    if (agents.some(a => sat.has(a.id) && sat.get(a.id) !== a.seat)) [...outings.keys()].forEach(stopOuting)
    // chỉ người vừa xong ngay trước mắt mới đi in; xong sẵn từ trước khi mở phòng thì thôi
    for (const a of agents) if (was.has(a.id) && was.get(a.id) !== 'done' && moodOf(a) === 'done' && paperwork(a)) printQueue.push(a.id)
    minSeats = state.minSeats
    settings = state.settings
    if (moving && !agents.some(a => a.id === moving)) pickSeat(moving)
    applyLook()
    if (selected && !current()) lobby.select(null)
    renderDesks()
    renderTalk()
    if (selected && current().orca) post({ cmd: 'read', id: selected })
  },
  select(id) {
    if (id !== selected) dropMic()
    if (id) openForm(null)
    if (selected) drafts.set(selected, $('text').value)
    selected = agents.some(a => a.id === id) ? id : null
    renderDesks()
    if (!selected) { renderTalk(); return post({ cmd: 'close' }) }
    $('text').value = drafts.get(selected) || ''
    $('later').checked = false
    renderTalk()
    if ($('log').who !== selected) { $('log').sig = null; $('log').textContent = '' }
    post({ cmd: 'open', id: selected })
    if (current().orca) $('text').focus()
    deskOf(id).scrollIntoView({ block: 'nearest' })
  },
  projects(list, error) {
    places = list
    renderWhere()
    if (error) hireNote(error, true)
  },
  folder(path, label) {
    if (!path) return
    const known = places.find(p => p.path === path)
    if (!known) newFolder = { path, label }
    renderWhere(known ? known.id : FOLDER + path)
  },
  hired(error) {
    $('h-go').disabled = false
    if (error) return hireNote(`Chưa tuyển được. ${error}`, true)
    post({ cmd: 'projects' }) // thư mục vừa đưa vào Orca giờ là một dự án trong danh sách
    $('h-text').value = ''
    hireNote('Dạ em chào sếp, em vào chỗ ngay ạ!')
    bossSays('hire')
  },
  thread(id, entries, error) { if (id === selected) renderThread(entries, error) },
  voice(id, state, text, error) {
    if (state === 'idle') mics.delete(id)
    else mics.set(id, { state, at: Date.now() })
    if (state === 'rec') notes.delete(id)
    if (error) notes.set(id, { text: error, bad: true })
    if (text && id === selected) {
      const box = $('text')
      box.value = addText(box.value, text)
      box.focus()
      box.setSelectionRange(box.value.length, box.value.length)
      box.scrollTop = box.scrollHeight
    } else if (text) drafts.set(id, addText(drafts.get(id) || '', text))
    if (state === 'rec' && (id !== selected || !$('settings').hidden)) dropMic() // máy bật xong thì sếp đã đi chỗ khác
    renderTalk()
  },
  models(list) { MODELS = list; renderTalk() },
  modeled(id, model, error) {
    if (error) wanted.delete(id)
    const label = ((MODELS || []).find(m => m.id === model) || { label: model }).label
    notes.set(id, error ? { text: `Chưa đổi được model. ${error}`, bad: true } : { text: `Đã bảo đổi sang ${label}. Dùng từ lượt sau.` })
    if (!error) setTimeout(() => { notes.delete(id); renderTalk() }, 5000)
    renderTalk()
  },
  acted(id, act, error) {
    if (!error) return
    const f = fx.get(id)
    if (f) f.lost = true
    notes.set(id, { text: `Chưa tới tai nhân viên. ${error}`, bad: true })
    refresh()
  },
  sent(id, error) {
    sending = null
    const a = agents.find(x => x.id === id), first = a ? a.name.split(' ').pop() : 'Nhân viên'
    notes.set(id, error ? { text: `Chưa gửi được. ${error}`, bad: true } : { text: `${first}: Dạ, em nhận việc ạ!` })
    if (!error) {
      drafts.delete(id)
      if (id === selected) { $('text').value = ''; $('later').checked = false }
      setTimeout(() => { notes.delete(id); renderTalk() }, 5000)
    }
    renderTalk()
  }
}

/* ---- tuyển người và cài đặt ---- */
const hireNote = (text, bad) => { $('h-note').textContent = text; $('h-note').className = bad ? 'bad' : '' }

/* Ô "Làm ở dự án": các chỗ làm Orca đang có, thư mục sếp vừa chọn mà Orca chưa biết, rồi tới mục mở hộp thoại chọn thư mục. */
const FOLDER = 'path:' // giá trị của mục thư mục mới; id chỗ làm của Orca không bao giờ mở đầu như vậy
let places = [], newFolder = null, where = '' // where: lựa chọn gần nhất, để quay về khi sếp mở hộp thoại rồi thôi

function renderWhere(pick) {
  const known = newFolder && places.find(p => p.path === newFolder.path)
  if (known) { // Orca đã nhận thư mục: nó thành một dự án bình thường
    if (where === FOLDER + newFolder.path) where = known.id
    newFolder = null
  }
  const box = $('h-where')
  box.replaceChildren(...places.map(p => new Option(p.name, p.id)),
    ...(newFolder ? [new Option(`${newFolder.path.split('/').pop() || newFolder.label} · thư mục mới · ${newFolder.label}`, FOLDER + newFolder.path)] : []),
    new Option('Thư mục khác…', ''))
  box.value = where = [pick, where].find(v => v && [...box.options].some(o => o.value === v)) || box.options[0].value
}

function openForm(name) {
  if (name) dropMic()
  if (name === 'hire' && selected) lobby.select(null) // Cài đặt thì mở đè lên bảng trò chuyện, đóng là về lại bảng
  if (moving) pickSeat(moving)
  $('hire').hidden = name !== 'hire'
  $('settings').hidden = name !== 'settings'
  syncShade()
  if (name === 'hire') {
    hireNote('')
    post({ cmd: 'projects' })
    $('h-text').focus()
  }
  if (name === 'settings') fillSettings()
}

/* Phòng, sếp và nhân viên trông ra sao: mỗi mục một hàng nút chọn, giá trị đầu là mặc định */
const CHOICES = {
  tone: { am: 'Bạc hà', keo: 'Kẹo ngọt', bien: 'Biển xanh', xam: 'Xám công sở', dem: 'Ca đêm' },
  office: { go: 'Sàn gỗ', xuong: 'Xưởng gạch', caro: 'Gạch caro', tham: 'Thảm chấm' },
  boss: Object.fromEntries(Object.entries(BOSSES).map(([key, b]) => [key, b.name])),
  staff: STYLES
}
const PREVIEW = {
  tone: () => '<span class="swatch"></span>',
  office: () => '<span class="swatch"></span>',
  boss: key => `<svg viewBox="-32 -50 64 76" aria-hidden="true">${bossHead(BOSSES[key])}</svg>`,
  staff: key => bustArt(1, key)
}
const chosen = key => Object.keys(CHOICES[key]).includes(settings[key]) ? settings[key] : Object.keys(CHOICES[key])[0]
let lookSig = ''
function applyLook() {
  const name = settings.bossName || 'Sếp'
  if ($('boss-name').textContent !== name) $('boss-name').textContent = name
  const sig = Object.keys(CHOICES).map(chosen).join()
  if (sig === lookSig) return
  lookSig = sig
  document.documentElement.dataset.tone = chosen('tone')
  document.documentElement.dataset.office = chosen('office')
  setStyle(chosen('staff'))
  setBoss(chosen('boss'))
  BOSS = LINES[chosen('boss')]
  buildWall()
  // vẽ lại cả phòng theo kiểu mới
  for (const id of [...outings.keys()]) stopOuting(id)
  for (const node of $('desks').children) node.sig = null
  $('face').dataset.sig = ''
  for (const key in CHOICES) for (const b of $('s-' + key).children) b.setAttribute('aria-pressed', b.dataset[key] === chosen(key))
  for (const b of document.querySelectorAll('.look')) b.redraw()
}
for (const [key, opts] of Object.entries(CHOICES)) {
  $('s-' + key).append(...Object.entries(opts).map(([value, label]) => {
    const b = el('button', 'pick')
    b.dataset[key] = value
    b.innerHTML = PREVIEW[key](value)
    b.append(el('span', '', label))
    b.onclick = () => save({ [key]: value })
    return b
  }))
}

/* Xếp lại chỗ: bấm "Đổi chỗ" ở một người rồi bấm ghế muốn tới */
function pickSeat(id) {
  moving = moving === id ? null : id
  const a = agents.find(x => x.id === moving)
  for (const who of [...outings.keys()]) stopOuting(who)
  $('room').classList.toggle('picking', !!a)
  const back = !a && !$('move-hint').hidden // vừa chọn xong hoặc thôi chọn
  $('move-hint').hidden = !a
  $('s-move').textContent = a ? `Bấm vào ghế muốn chuyển ${a.name.split(' ').pop()} tới. Ghế có người thì hai người đổi chỗ cho nhau.` : ''
  for (const b of document.querySelectorAll('.move')) b.setAttribute('aria-pressed', b.closest('.name-row').dataset.id === moving)
  // tấm Cài đặt phủ gần kín sàn: lúc chọn ghế thì cất đi cho thấy phòng, chọn xong mở lại (renderTalk cất bảng trò chuyện và nền)
  if (a) $('settings').hidden = true
  refresh()
  if (back) openForm('settings')
}
function seatClicked(i, a) {
  if (!moving) return a ? lobby.select(a.id) : openForm('hire')
  post({ cmd: 'seat', id: moving, seat: i })
  pickSeat(moving)
}

function fillSettings() {
  $('s-boss-name').value = settings.bossName || ''
  $('s-remind').value = settings.remindMin
  $('s-antics').checked = settings.antics
  $('s-polite').checked = settings.polite
  $('s-names').replaceChildren(...agents.map(a => {
    const row = el('div', 'name-row'), look = el('button', 'look'), name = el('input'), age = el('input'), move = el('button', 'link move', 'Đổi chỗ')
    let person = a.person
    // ghi đè lên tên, tuổi, ngoại hình gốc; null là trả về gốc
    const keep = patch => {
      const names = { ...settings.names }, mine = { ...names[a.id], ...patch }
      for (const k in mine) if (mine[k] == null) delete mine[k]
      if (Object.keys(mine).length) names[a.id] = mine
      else delete names[a.id]
      save({ names })
    }
    row.dataset.id = a.id
    look.title = look.ariaLabel = `Đổi ngoại hình của ${a.name}`
    look.redraw = () => { look.innerHTML = `<svg viewBox="64 0 72 76" aria-hidden="true">${headArt(person, 'tea')}</svg>` }
    look.onclick = () => { person = (person + 1) % LOOKS.length; look.redraw(); keep({ person }) }
    look.redraw()
    name.value = a.name
    name.maxLength = 40
    name.ariaLabel = `Tên của người đang làm ${a.title}`
    age.type = 'number'
    age.min = 1
    age.max = 120
    age.value = a.age
    age.ariaLabel = `Tuổi của ${a.name}`
    name.onchange = age.onchange = () => {
      const text = name.value.trim() // xoá trống là về tên gốc
      keep(text ? { name: text, age: Math.min(120, Math.max(1, Math.round(+age.value) || a.age)) } : { name: null, age: null })
    }
    move.setAttribute('aria-pressed', a.id === moving)
    move.onclick = () => pickSeat(a.id)
    row.append(look, name, age, el('p', 'where', a.title), move)
    return row
  }))
}
const save = patch => { Object.assign(settings, patch); post({ cmd: 'settings', ...patch }); applyLook(); refresh() }
$('setup').onclick = () => openForm($('settings').hidden ? 'settings' : null)
$('t-model').onchange = e => {
  const a = agents.find(x => x.id === selected), model = e.target.value
  if (!a || !model) return
  wanted.set(a.id, model)
  post({ cmd: 'model', id: a.id, model })
}
$('rename').onclick = () => {
  const id = selected
  openForm('settings')
  document.querySelector(`.name-row[data-id="${id}"] input`).select()
}
$('s-remind').onchange = e => save({ remindMin: +e.target.value })
$('s-boss-name').onchange = e => save({ bossName: e.target.value = e.target.value.trim() })
$('s-polite').onchange = e => save({ polite: e.target.checked })
$('s-antics').onchange = e => { save({ antics: e.target.checked }); if (!e.target.checked) [...outings.keys()].forEach(stopOuting); refresh() }
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => openForm(null) })
$('shade').onclick = () => $('settings').hidden ? lobby.select(null) : openForm(null)
$('s-move-stop').onclick = () => pickSeat(moving)
$('s-arrange').onclick = () => {
  if (moving) pickSeat(moving)
  post({ cmd: 'arrange' })
  openForm(null) // tấm Cài đặt phủ gần kín sàn: cất đi cho sếp thấy phòng vừa xếp
}
for (const n of document.querySelectorAll('[data-ico]')) n.insertAdjacentHTML('afterbegin', ICON[n.dataset.ico])
$('hire-form').onsubmit = e => {
  e.preventDefault()
  const text = $('h-text').value.trim(), at = $('h-where').value
  if (!at) return post({ cmd: 'folder' }) // chưa có chỗ nào để chọn: mở luôn hộp thoại
  if (!text) return hireNote('Sếp giao việc gì trước đã ạ.', true)
  $('h-go').disabled = true
  hireNote('Đang làm thủ tục…')
  post(at.startsWith(FOLDER) ? { cmd: 'hire', folder: at.slice(FOLDER.length), text } : { cmd: 'hire', worktree: at, text })
}
$('h-where').onchange = () => {
  if ($('h-where').value) return void (where = $('h-where').value)
  $('h-where').value = where // "Thư mục khác…" là lệnh mở hộp thoại, không phải một chỗ làm
  post({ cmd: 'folder' })
}

$('form').onsubmit = e => {
  e.preventDefault()
  const text = $('text').value.trim()
  if (!text || $('send').disabled) return
  sending = selected
  notes.delete(selected)
  renderTalk()
  post({ cmd: 'send', id: selected, text, now: !$('now-row').hidden && !$('later').checked }) // đang bận: vào thẳng lượt đang chạy như gõ trong chat của session; tick "Xếp sau" mới chờ lượt
}
$('text').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit() } }
$('mic').onclick = () => post({ cmd: 'voice', id: selected, on: !mics.has(selected) })
$('close').onclick = () => lobby.select(null)
$('hide').onclick = () => post({ cmd: 'hide' })
$('quit').onclick = () => post({ cmd: 'quit' })
document.onkeydown = e => { if (e.key !== 'Escape') return; if (moving) return pickSeat(moving); if (!$('hire').hidden || !$('settings').hidden) openForm(null); else selected ? lobby.select(null) : post({ cmd: 'hide' }) }
document.querySelectorAll('#acts button').forEach(b => { b.onclick = () => bossAct(selected, b.dataset.act) })
$('shelf').innerHTML = SHELF_ART
$('pantry').innerHTML = PANTRY_ART
$('copier').innerHTML = COPIER_ART
$('plant').innerHTML = PLANT_ART
applyLook()
/* Cảnh ngoài cửa sổ tính thẳng từ giờ máy, không lưu gì: mỗi giờ là một ngày gồm 6 buổi (10 phút một buổi, bình minh
   tới đêm), mỗi ngày một mùa (xuân, hạ, thu, đông nối nhau), và cứ 5 phút trời đổi một kiểu theo kịch bản của mùa đó. */
const PHASE_MIN = 10, SKY_MIN = 5
function sceneAt(now) {
  const local = now.getTime() - now.getTimezoneOffset() * 60000, hour = Math.floor(local / 3600000), min = Math.floor(local % 3600000 / 60000)
  const season = SEASONS[hour % SEASONS.length], sky = SKIES[season]
  return { season, phase: PHASES[Math.floor(min / PHASE_MIN) % PHASES.length], weather: sky[(Math.floor(min / SKY_MIN) + hour * 5) % sky.length] }
}
// Đồng hồ treo tường chạy theo giờ máy, kim giây nhích từng giây; rê chuột thì hiện giờ bằng số
$('clock').innerHTML = CLOCK_ART
const clockTick = () => {
  const now = new Date(), sec = now.getSeconds(), min = now.getMinutes() + sec / 60, face = $('clock')
  const turn = (hand, deg) => face.querySelector(hand).setAttribute('transform', `rotate(${deg} 50 50)`)
  turn('.hand-h', (now.getHours() % 12 + min / 60) * 30)
  turn('.hand-m', min * 6)
  turn('.hand-s', sec * 6)
  const text = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  if (face.title !== text) face.title = face.ariaLabel = text
}
clockTick()
setInterval(clockTick, 1000)
setInterval(renderMic, 500)
const tick = () => {
  const scene = sceneAt(new Date()), key = Object.values(scene).join()
  if ($('window').dataset.scene !== key) {
    $('window').dataset.scene = key
    $('window').innerHTML = windowArt(scene)
  }
  refresh()
}
tick()
setInterval(tick, 4000)
setInterval(idleLife, 5000)
// bàn đổi chỗ thì người đang đi sẽ lệch, cho về ghế luôn
// Phòng đổi bề ngang thì bàn dời cột, đường đi đã đo hết đúng: cho mọi người về chỗ. Chỉ đổi chiều cao
// (bong bóng lời dài ngắn khác nhau) thì bàn vẫn ở cột cũ: cứ để đi tiếp, không thì chuyến nào cũng bị cắt ngang.
// Dừng và vẽ lại ở khung hình sau: vẽ ngay trong lượt báo làm #room đổi chiều cao, WebKit báo lỗi vòng lặp ResizeObserver.
let roomWide = 0
new ResizeObserver(([e]) => {
  const wide = Math.round(e.contentRect.width)
  if (wide === roomWide) return
  roomWide = wide
  if (outings.size) requestAnimationFrame(() => { [...outings.keys()].forEach(stopOuting); refresh() })
}).observe($('room'))
setInterval(() => {
  if (!settings.antics || bossOut || !agents.length || Math.random() < 0.4 && bossDreams()) return
  bossSays(tripsOf('rest') || agents.some(a => moodOf(a) === 'rest') && Math.random() < 0.4 ? 'idle' : 'mutter')
}, 14000)
post({ cmd: 'ready' })
