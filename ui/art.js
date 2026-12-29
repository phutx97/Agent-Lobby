'use strict'
/* Toàn bộ hình vẽ: người que, bàn, phòng. Chỉ trả về chuỗi SVG tĩnh, không nhận chữ từ bên ngoài.
   CSP chặn style viết thẳng trong thẻ: thông số chuyển động ghi vào data-css, app.js gắn lại qua CSSOM. */
const INK = '#2a2420'
const TONE = ['#e4572e', '#2e86ab', '#e9a820', '#4c9f70', '#9b5de5', '#ef6f8e', '#3d5a80', '#17a398']
// Tóc theo đúng thứ tự PEOPLE trong agents.py: s dựng, q vuốt, x xoăn, l dài, b bob, u búi; k là đeo kính
const LOOKS = ['s', 'l', 'qk', 'b', 's', 'u', 'x', 'lk', 'q', 'b', 'sk', 'u', 'q', 'l', 'x', 'bk', 's', 'u', 'qk', 'l', 'x', 'b', 's', 'uk']
const pick = (list, n) => list[n % list.length]
const ink = (d, w = 3, extra = '') => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
const dot = (x, y, r = 2.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/>`

const HAIR = {
  s: ink('M82 34L78 22M88 28L86 15M96 25L96 11M104 25L107 11M112 28L116 16M118 34L124 24'),
  q: `<path d="M79 40C76 24 88 20 101 21c13 0 22 6 21 16-9-1-15-4-19-9-5 7-14 11-24 12z" fill="${INK}"/>${ink('M118 24q8-4 9-11')}`,
  x: ink('M80 38c-8-3-6-13 2-12-3-9 8-13 13-7 2-9 14-8 15 0 7-5 15 2 11 9 8 1 7 10 0 11'),
  l: `${ink('M80 42C70 60 76 74 71 84M120 42c10 18 4 32 9 42')}${ink('M79 45c-3-24 12-27 21-27s24 3 21 27M100 18c-5 8-12 13-19 15M100 18c5 8 12 13 19 15')}`,
  b: `<path d="M77 62c-6-32 6-43 23-43s29 11 23 43l-7-1c4-12 3-20 0-26-10 3-23 3-32 0-3 6-4 14 0 26z" fill="${INK}"/>`,
  u: `<circle cx="100" cy="12" r="8" fill="${INK}"/>${ink('M80 38c4-14 13-18 20-18s16 4 20 18')}`
}

/* Mỗi biểu cảm vẽ quanh tâm mặt (100, 45) */
const sweat = (x, y) => `<path class="drip" d="M${x} ${y}q-5 8 0 10q5-2 0-10z" fill="#62b6e8" stroke="${INK}" stroke-width="1.400"/>`
const FACE = {
  // đang làm
  focus: ink('M86 38l9 2M105 40l9-2', 2.4) + dot(92, 46) + dot(108, 46) + ink('M96 57h8', 2.4),
  tongue: ink('M87 39l8-1M105 38l8 1', 2.2) + dot(92, 46) + dot(108, 46) + `<path d="M101 56q8 9 9-1" fill="#ef6f8e" stroke="${INK}" stroke-width="2"/>` + ink('M92 55q10 3 18-1', 2.4),
  fired: ink('M85 36l11 5M104 41l11-5', 3) + dot(92, 46) + dot(108, 46) + ink('M92 55q8 5 16 0', 2.6),
  hum: ink('M86 37q5-4 9 0M105 40h8', 2.2) + dot(92, 45) + dot(108, 45) + `<circle cx="101" cy="56" r="2.800" fill="none" stroke="${INK}" stroke-width="2.200"/>` + ink('M133 34v-13l9-2v12', 2.2, 'class="note"') + '<g class="note">' + dot(131, 35, 3) + dot(140, 32, 3) + '</g>',
  tired: ink('M86 42h11M103 42h11', 2.4) + dot(92, 46, 2) + dot(108, 46, 2) + ink('M88 51q4 2 7 0M105 51q4 2 7 0', 1.4) + ink('M93 58q3.500-4 7 0t7 0', 2.4) + sweat(124, 30),
  burnout: ink('M88 42l8 8M96 42l-8 8M104 42l8 8M112 42l-8 8', 2.6) + `<ellipse cx="100" cy="58" rx="6" ry="4" fill="#8c2f24" stroke="${INK}" stroke-width="2"/>` + sweat(125, 28) + sweat(76, 34) + ink('M84 14q-5-5 0-9M116 14q5-5 0-9', 2.4, 'class="steam"'),
  // xong việc
  proud: ink('M87 46q4.500-7 9 0M104 46q4.500-7 9 0', 2.8) + `<path d="M90 53h20q-2 10-10 10t-10-10z" fill="#fff" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/>`,
  star: '<path d="M91 38l2.200 5 5.400.500-4.100 3.600 1.300 5.300-4.800-2.900-4.800 2.900 1.300-5.300-4.100-3.600 5.400-.500zM109 38l2.200 5 5.400.500-4.100 3.600 1.300 5.300-4.800-2.900-4.800 2.900 1.300-5.300-4.100-3.600 5.400-.500z" fill="#e9a820" stroke="#2a2420" stroke-width="1.500"/>' + `<path d="M92 56h16q-2 8-8 8t-8-8z" fill="#8c2f24" stroke="${INK}" stroke-width="2.200"/>`,
  wink: dot(92, 45, 2.8) + ink('M104 46q5-4 9 0', 2.8) + ink('M90 54q11 9 20-1', 2.8) + '<circle cx="85" cy="54" r="4" fill="#f4a6a0" opacity=".8"/><circle cx="116" cy="54" r="4" fill="#f4a6a0" opacity=".8"/>',
  // cần sếp
  puzzled: `<circle cx="91" cy="45" r="6" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="109" cy="46" r="3.800" fill="#fff" stroke="${INK}" stroke-width="2"/>` + dot(91, 45, 1.8) + dot(109, 46, 1.6) + ink('M85 35q6-4 11 0', 2.2) + ink('M92 58q4-4 8 0t8-1', 2.4),
  worried: ink('M86 41l9-5M105 36l9 5', 2.6) + dot(92, 47) + dot(108, 47) + ink('M93 59q7-7 14 0', 2.6) + sweat(124, 32),
  pleading: ink('M86 38l8-3M106 35l8 3', 2.2) + dot(91, 47, 5) + dot(109, 47, 5) + '<circle cx="93" cy="45" r="1.800" fill="#fff"/><circle cx="111" cy="45" r="1.800" fill="#fff"/>' + ink('M96 60q4-3 8 0', 2.2),
  // rảnh
  sleep: ink('M87 47q4.500 3 9 0M104 47q4.500 3 9 0', 2.4) + `<ellipse cx="101" cy="58" rx="3.500" ry="3" fill="none" stroke="${INK}" stroke-width="2"/>` + ink('M130 26h7l-7 8h7M142 12h9l-9 10h9', 2.2, 'class="zzz"'),
  bored: ink('M86 42h11M103 42h11', 2.6) + dot(95, 46, 2.2) + dot(111, 46, 2.2) + ink('M95 58h10', 2.4),
  tea: ink('M87 45q4.500 4 9 0M104 45q4.500 4 9 0', 2.6) + ink('M93 54q7 6 14 0', 2.4) + '<circle cx="85" cy="53" r="3.500" fill="#f4a6a0" opacity=".8"/><circle cx="115" cy="53" r="3.500" fill="#f4a6a0" opacity=".8"/>',
  // bị sếp xử lý
  ouch: ink('M86 41l9 5-9 5M114 41l-9 5 9 5', 2.8) + `<path d="M91 56h18v7H91z" fill="#fff" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>` + ink('M97 56v7M103 56v7', 1.6) + sweat(76, 38) + sweat(125, 38),
  cry: ink('M86 43h10M104 43h10', 2.6) + '<path class="tears" d="M88 45v19M93 45v19M107 45v19M112 45v19" stroke="#62b6e8" stroke-width="3.200" stroke-linecap="round"/>' + `<ellipse cx="100" cy="58" rx="5" ry="4" fill="#8c2f24" stroke="${INK}" stroke-width="2"/>`,
  dizzy: ink('M91 45m0 0a2 2 0 0 1 3 2a4 4 0 0 1-7 0a6 6 0 0 1 10-4M109 45m0 0a2 2 0 0 1 3 2a4 4 0 0 1-7 0a6 6 0 0 1 10-4', 2) + ink('M91 58q3-4 6 0t6 0 6 0', 2.4) + '',
  zapped: `<circle cx="91" cy="45" r="6.500" fill="#fff" stroke="${INK}" stroke-width="2.200"/><circle cx="109" cy="45" r="6.500" fill="#fff" stroke="${INK}" stroke-width="2.200"/>` + ink('M88 45l2-3 2 5 3-2M106 45l2-3 2 5 3-2', 1.6) + `<path d="M90 55h20v8H90z" fill="#fff" stroke="${INK}" stroke-width="2.200"/>` + ink('M94 55v8M98 55v8M102 55v8M106 55v8M90 59h20', 1.2),
  blow: ink('M86 40l9 3M114 40l-9 3', 2.4) + dot(92, 47) + dot(108, 47) + `<ellipse cx="100" cy="58" rx="3" ry="3.500" fill="#fffdf6" stroke="${INK}" stroke-width="2.200"/>` + '<path class="puff" d="M95 66l-6 8M100 67v10M105 66l6 8" stroke="#8fb9c9" stroke-width="2.400" stroke-linecap="round"/>' + sweat(124, 32),
  panic: `<circle cx="91" cy="44" r="6.500" fill="#fff" stroke="${INK}" stroke-width="2.200"/><circle cx="109" cy="44" r="6.500" fill="#fff" stroke="${INK}" stroke-width="2.200"/>` + dot(91, 44, 1.5) + dot(109, 44, 1.5) + ink('M91 58l4-3 4 3 4-3 4 3 3-3', 2.4) + sweat(125, 26) + sweat(75, 28),
  // được sếp tâm lý chiều
  laugh: ink('M86 41l9 5-9 5M114 41l-9 5 9 5', 2.8) + `<path d="M89 54h22q-1 11-11 11T89 54z" fill="#8c2f24" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/><path d="M95 62q5-3 10 0" fill="none" stroke="#ef6f8e" stroke-width="3" stroke-linecap="round"/>` + sweat(77, 42) + sweat(124, 42),
  sip: ink('M87 45q4.500 4 9 0M104 45q4.500 4 9 0', 2.6) + `<circle cx="103" cy="58" r="3" fill="#8c2f24" stroke="${INK}" stroke-width="2"/>` + '<circle cx="85" cy="53" r="3.500" fill="#f4a6a0" opacity=".8"/><circle cx="115" cy="53" r="3.500" fill="#f4a6a0" opacity=".8"/>'
}
const FACES = {
  working: ['focus', 'tongue', 'fired', 'hum'], weary: ['bored', 'focus'], tired: ['tired', 'bored'], burnout: ['burnout', 'tired'],
  done: ['proud', 'star', 'wink'], waiting: ['puzzled', 'worried', 'pleading'], rest: ['sleep', 'bored', 'tea', 'hum'],
  rush: ['panic']
}

/* Kiểu vẽ nhân viên, sếp chọn trong Cài đặt */
const STYLES = { que: 'Người que', somi: 'Áo sơ mi', robot: 'Robot', meo: 'Mèo' }
let STYLE = 'que'
const setStyle = name => { STYLE = STYLES[name] ? name : 'que' }

function headArt(p, face, tool, kind = STYLE) {
  const [style, glasses] = LOOKS[p], c = pick(TONE, p), hair = kind === 'que' || kind === 'somi'
  const skull = kind === 'robot'
    ? `${ink('M100 25V11', 3)}<circle cx="100" cy="8" r="4.500" fill="${c}" stroke="${INK}" stroke-width="2.200"/><path d="M72 39h7v15h-7zM121 39h7v15h-7z" fill="${c}" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><rect x="78.500" y="24.500" width="43" height="43" rx="10" fill="#e3edf2" stroke="${INK}" stroke-width="3.200"/>`
    : `${kind === 'meo' ? `<path d="M83 33l-4-20 18 10zM117 33l4-20-18 10z" fill="${c}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` : ''}<circle cx="100" cy="46" r="21.500" fill="#fffdf6" stroke="${INK}" stroke-width="3.200"/>${kind === 'meo' ? ink('M81 51l-14-3M81 56l-13 3M119 51l14-3M119 56l13 3', 1.8) : ''}`
  return `${hair && (style === 'l' || style === 'b') ? HAIR[style] : ''}${skull}
    <g class="face">${FACE[face]}</g>
    ${glasses ? `<g fill="none" stroke="${INK}" stroke-width="1.800"><rect x="83" y="38" width="15" height="13" rx="4"/><rect x="102" y="38" width="15" height="13" rx="4"/><path d="M98 43h4"/></g>` : ''}
    ${hair ? HAIR[style] : ''}${tool ? `<g class="mark">${MARK[tool]}</g>` : ''}`
}

// Thân: người que chỉ có sống lưng; kiểu khác thêm áo, vỏ máy hoặc đuôi. y là đáy thân.
const torso = (p, y, kind = STYLE) => kind === 'somi' ? `<path d="M87 71q13-6 26 0l4 ${y - 71}H83z" fill="#fffdf6" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>`
  : kind === 'robot' ? `<rect x="85" y="70" width="30" height="${y - 70}" rx="6" fill="#e3edf2" stroke="${INK}" stroke-width="2.800"/><circle cx="109" cy="79" r="3" fill="${pick(TONE, p)}" stroke="${INK}" stroke-width="1.600"/>`
    : kind === 'meo' ? `<g class="tail"><path d="M100 ${y - 4}q30 2 30-18 0-12-9-12" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M100 ${y - 4}q30 2 30-18 0-12-9-12" fill="none" stroke="${pick(TONE, p)}" stroke-width="2.800" stroke-linecap="round"/></g>` : ''

function gear(p) { // đồ đeo để dễ phân biệt từng người
  const c = pick(TONE, p)
  return pick([
    `<path d="M96 72h8l-2 7 5 20-7 8-7-8 5-20z" fill="${c}" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>`,
    `<path d="M100 76l-12-7v14zM100 76l12-7v14z" fill="${c}" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>`,
    `<path d="M86 69q14 9 28 0l1 8q-15 9-30 0zM107 79l8 21-9 2-5-20z" fill="${c}" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>`,
    `<path d="M78 44v-4a22 22 0 0 1 44 0v4" fill="none" stroke="${c}" stroke-width="4.500"/><rect x="72" y="40" width="9" height="15" rx="4" fill="${c}" stroke="${INK}" stroke-width="2"/><rect x="119" y="40" width="9" height="15" rx="4" fill="${c}" stroke="${INK}" stroke-width="2"/>`
  ], p)
}

const PROPS = [
  `<path d="M34 104v-12q0-6 5-6t5 6v12M34 98h-4q-3 0-3-5M44 95h4q3 0 3-5" fill="none" stroke="#4c9f70" stroke-width="5" stroke-linecap="round"/><path d="M29 104h20l-3 17H32z" fill="#d9774f" stroke="${INK}" stroke-width="2.200"/>`,
  `<path d="M24 114h30v7H24z" fill="#2e86ab" stroke="${INK}" stroke-width="2"/><path d="M27 107h25v7H27z" fill="#e9a820" stroke="${INK}" stroke-width="2"/><path d="M25 100h27v7H25z" fill="#e4572e" stroke="${INK}" stroke-width="2"/>`,
  `<path d="M29 121h20M39 121l-6-19 12-11" fill="none" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/><path d="M38 84l15 9-6 8-13-9z" fill="#4c9f70" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>`,
  `<path d="M27 119q-2-11 9-11 0-10 9-9 8 1 6 9l5 1-5 4q1 8-10 8H31q-4 0-4-2z" fill="#f3c63f" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>${dot(44, 104, 1.6)}`,
  `<path d="M28 98h24v23H28z" fill="#fffdf6" stroke="${INK}" stroke-width="2.200"/><path d="M40 115l-7-7q-1-5 4-4l3 3 3-3q5-1 4 4z" fill="#ef6f8e"/>`
]
// cốc của mỗi người: nằm trên bàn (MUG), cầm trên tay hay đặt dưới vòi máy thì dời bằng translate; hot = đang bốc hơi
const cup = (hot, dx = 0, dy = 0) => `<g transform="translate(${dx} ${dy})"><path d="M152 106h16v15h-16zM168 109h4q3 0 3 4t-3 4h-4" fill="#fffdf6" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>${hot ? ink('M157 101q-3-4 0-7M164 101q-3-4 0-7', 1.8, 'class="steam"') : ''}</g>`
const MUG = `<g class="mug">${cup(true)}</g>`
// xấp giấy có dòng kẻ, góc trên trái ở (x, y), nghiêng r độ
const paper = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M4-3h23v30H4z" fill="#dfe7e2" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M0 0h23v30H0z" fill="#fffdf6" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M4.500 6h9" stroke="#2e86ab" stroke-width="3" stroke-linecap="round"/>${ink('M4.500 12.500h14M4.500 17.500h14M4.500 22.500h8', 1.5)}</g>`
// class t-*: màu bàn ghế đổi theo kiểu phòng, đặt trong style.css
const TABLE = `<path class="t-top" d="M8 121h184v9H8z" fill="#c98a4b" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M18 130v20M182 130v20" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path class="t-front" d="M27 130h146v12H27z" fill="#dda667" stroke="${INK}" stroke-width="2.200"/>`
const CHAIR = `<path class="t-chair" d="M80 121V99q0-7 20-7t20 7v22" fill="#d5e0cc" stroke="${INK}" stroke-opacity=".4" stroke-width="2.400"/>`

/* pose: type gõ máy · raise giơ tay · rest thả lỏng · hurt ôm đầu · sip nhấp cafe · handin giơ tài liệu báo sếp
   vắng mặt: away đi tám · fetch mang cốc ra quầy lấy cafe · drink ra quầy uống nước · print ra máy photocopy (ba kiểu sau máy tính vẫn sáng) */
function deskArt(p, pose, face, tool) {
  if (p == null) return `<svg viewBox="0 0 200 152" aria-hidden="true"><g opacity=".6">${CHAIR}${TABLE}</g></svg>`
  const arms = {
    type: ink('M100 84L72 98l8 20', 3.4, 'class="arm"') + ink('M100 84l28 14-8 20', 3.4, 'class="arm r"'),
    raise: ink('M100 84L74 100l6 20', 3.4) + `<g class="wave">${ink('M100 84l33-10 8-34M141 40l-6-8M141 40l1-10M141 40l8-6', 3.4)}</g>`,
    rest: ink('M100 84L76 102l4 18', 3.4) + ink('M100 84l24 18-4 18', 3.4),
    hurt: ink('M100 84L70 76l10-26', 3.4) + ink('M100 84l30-8-10-26', 3.4),
    // chìa hai tay ra cho sếp khẽ
    palms: [62, 138].map(x => `${ink(`M100 82L${x < 100 ? 72 : 128} 98L${x} 86`, 3.4)}<g class="palm"><circle cx="${x}" cy="83" r="7.500" fill="#fffdf6" stroke="${INK}" stroke-width="2.600"/>${ink(`M${x - 5} 76l-2-6M${x} 75v-7M${x + 5} 76l2-6`, 2.6)}</g>`).join(''),
    // điện giật: tay chân cứng đơ
    stiff: ink('M100 84L70 82l-10-20M60 62l-5-5M60 62v-7M60 62l5-5', 3.4) + ink('M100 84l30-2 10-20M140 62l-5-5M140 62v-7M140 62l5-5', 3.4),
    // nghe còi là giật mình đứng nghiêm chào
    salute: ink('M100 84L80 100l2 20', 3.4) + ink('M100 84l28-2-10-30M118 52l-9-3', 3.4),
    // tay phải đưa cốc lên miệng
    sip: ink('M100 84L76 102l4 18', 3.4) + ink('M100 84l25 6-5-20', 3.4) + cup(true, -42, -48),
    handin: ink('M100 84L74 100l6 20', 3.4) + `<g class="wave">${paper(137, 28, 6)}${ink('M100 84l34-6 12-24', 3.4)}</g>`
  }[pose]
  const out = ['away', 'fetch', 'drink', 'print'].includes(pose), lit = ['type', 'sip', 'fetch', 'drink', 'print'].includes(pose)
  return `<svg viewBox="0 0 200 152" aria-hidden="true" class="pose-${pose}">${CHAIR}
    ${out ? '' : `<g class="body">${ink('M100 67v56', 3.6)}${torso(p, 122)}<g class="head">${headArt(p, face, tool)}</g>${gear(p)}${arms}${tool === 'baton' ? XRAY : ''}</g>`}
    ${pick(PROPS, p * 3 + 1)}${pose === 'fetch' || pose === 'sip' ? '' : MUG}
    <path d="M78 98h44l5 23H73z" fill="${lit ? '#fff3b8' : '#cfd6d2'}" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
    <path d="M100 105l4 4-4 5-4-5z" fill="${lit ? '#e4572e' : '#8b9692'}"/>${TABLE}</svg>`
}

/* Tường đồ nghề. Vẽ trong khung 48x48, tay cầm ở góc dưới trái (12, 40). Món nào cũng chỉ mang nghĩa "báo cáo tiến độ". */
const O = `stroke="${INK}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"`
const TOOLS = {
  whip: { name: 'Roi da', verb: 'Quất roi', after: 'cry', say: ['Á! Dạ em báo cáo ngay!', 'Ui da! Vâng vâng ạ!'],
    art: `<path d="M8 44l9-13" stroke="#7a3b1d" stroke-width="6" stroke-linecap="round"/><path d="M17 31C22 6 46 8 40 22S20 30 30 38s14-2 12 6" fill="none" stroke="#7a3b1d" stroke-width="3" stroke-linecap="round"/>` },
  duster: { name: 'Chổi lông gà', verb: 'Vụt chổi lông gà', after: 'cry', pose: 'hurt', say: ['Dạ mẹ… à dạ sếp, em báo ngay!', 'Ui, chổi lông gà! Vâng ạ!'],
    art: `<path d="M7 45L24 24" stroke="#c98a4b" stroke-width="4.500" stroke-linecap="round"/><path d="M20 30q-4-9 4-11-1-9 7-9 2-8 10-6 5 6-1 11 1 8-7 8-1 8-13 7z" fill="#e4572e" ${O}/><path d="M25 25l12-15M27 18l1 5M33 13l1 5M31 23l4-1" fill="none" stroke="#ffc53d" stroke-width="2" stroke-linecap="round"/>` },
  slipper: { name: 'Dép tổ ong', verb: 'Vả dép tổ ong', after: 'dizzy', say: ['Rát má quá! Dạ em báo cáo ạ!', 'Trúng rồi ạ! Vâng em báo ngay!'],
    art: `<path d="M8 40Q3 32 14 24L28 9q8-7 14 0 5 8-3 14L23 38q-9 8-15 2z" fill="#fffdf6" ${O}/><path d="M22 17q12 0 14 13" fill="none" stroke="#e9a820" stroke-width="7"/><path d="M22 17q12 0 14 13" fill="none" stroke="${INK}" stroke-width="1.600"/><g fill="#b9ad97"><circle cx="13" cy="34" r="1.600"/><circle cx="19" cy="35" r="1.600"/><circle cx="17" cy="29" r="1.600"/><circle cx="35" cy="12" r="1.600"/><circle cx="39" cy="17" r="1.600"/></g>` },
  ruler: { name: 'Thước gỗ', verb: 'Khẽ thước gỗ', after: 'blow', pose: 'palms', say: ['Dạ em xòe tay rồi đây ạ!', 'Ui tay em! Dạ em báo cáo ạ!'],
    art: `<path d="M5 39L38 4l6 6L11 45z" fill="#f0c67c" ${O}/><path d="M12 33l3 3M17 27l4 4M23 21l3 3M28 15l4 4M34 9l3 3" stroke="${INK}" stroke-width="1.800"/>` },
  pan: { name: 'Chảo gang', verb: 'Gõ chảo', after: 'dizzy', say: ['Boong! Dạ… em báo cáo…', 'Em thấy sao rồi sếp ạ…'],
    art: `<path d="M7 43l13-15" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><circle cx="29" cy="18" r="14" fill="#5a6470" ${O}/><circle cx="29" cy="18" r="9.500" fill="#46505b"/><path d="M23 14q4-5 9-3" fill="none" stroke="#aab4bd" stroke-width="2" stroke-linecap="round"/>` },
  hammer: { name: 'Búa hơi', verb: 'Nện búa hơi', after: 'dizzy', say: ['Chít! Dạ em tỉnh rồi ạ!', 'Dạ em lùn đi 2 phân rồi ạ!'],
    art: `<path d="M8 44l18-20" stroke="#ffc53d" stroke-width="6" stroke-linecap="round"/><path d="M12 15l10-9 20 21-10 9z" fill="#e4572e" ${O}/><path d="M9 18l5-5 21 22-5 5zM20 7l5-5 21 22-5 5z" fill="#ffc53d" ${O}/>` },
  baton: { name: 'Dùi cui điện', verb: 'Chích dùi cui điện', after: 'zapped', pose: 'stiff', long: true, say: ['Rè rè! Dạ… em… báo… cáo!', 'Tóc em dựng rồi! Dạ báo ngay!'],
    art: `<path d="M5 44L38 9" stroke="${INK}" stroke-width="7.500" stroke-linecap="round"/><path d="M17 31L37 10" stroke="#5d6670" stroke-width="1.800" stroke-linecap="round"/><path d="M10 33l9 9" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M6 39l5 5M9 36l5 5" stroke="#5d6670" stroke-width="1.400"/><path d="M37 5l3-3M42 10l3-3" stroke="#aab4bd" stroke-width="2.800" stroke-linecap="round"/><path class="zap" d="M40 2l4 1-2 3 4 1M31 4l-4-2M44 15l3 4" fill="none" stroke="#ffc53d" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"/>` },
  bat: { name: 'Gậy bóng chày', verb: 'Vụt gậy bóng chày', after: 'dizzy', pose: 'hurt', ms: 2100, long: true, say: ['Home run! Dạ em khai hết ạ!', 'Răng em đâu? Dạ báo cáo ạ!'],
    art: `<path d="M9 42L22 27Q29 13 36 6q5-4 9 0t0 9Q38 22 23 29L11 44z" fill="#e0a95e" ${O}/><path d="M9 42l7-8 3 2-8 8z" fill="#c8402a" ${O}/><circle cx="8" cy="44" r="3" fill="#c98a4b" ${O}/><path d="M29 20q5-7 10-11" fill="none" stroke="#f7d9a3" stroke-width="2.200" stroke-linecap="round"/>` },
  // thêm cho phụ huynh và trung sĩ
  hanger: { name: 'Móc áo', verb: 'Vụt móc áo', after: 'cry', pose: 'hurt', say: ['Con xin… à dạ sếp, em báo ngay!', 'Ui da! Dạ em chừa rồi ạ!'],
    art: `<path d="M8 42L27 22l17 14z" fill="none" stroke="#2e86ab" stroke-width="4" stroke-linejoin="round"/><path d="M27 22v-5q0-7 6-7t6 6" fill="none" stroke="#8b9692" stroke-width="3" stroke-linecap="round"/>` },
  megaphone: { name: 'Loa cầm tay', verb: 'Quát loa', after: 'dizzy', say: ['Ù hết tai! Dạ em báo cáo ạ!', 'Dạ em nghe rõ lắm rồi ạ!'],
    art: `<path d="M9 45l7-10" stroke="${INK}" stroke-width="5.500" stroke-linecap="round"/><path d="M14 30L30 4l16 17-26 15z" fill="#e4572e" ${O}/><ellipse cx="38" cy="12.500" rx="4" ry="12" transform="rotate(-45 38 12.500)" fill="#fffdf6" ${O}/>` },
  whistle: { name: 'Còi', verb: 'Thổi còi', mid: 'panic', after: 'focus', pose: 'salute', say: ['Nghiêm! Dạ thưa sếp, có em!', 'Dạ rõ! Em xin báo cáo ạ!'],
    art: `<path d="M10 43Q12 30 23 27" fill="none" stroke="#d6402b" stroke-width="3" stroke-linecap="round"/><path d="M31 13l9-8 6 6-8 9z" fill="#ffc53d" ${O}/><circle cx="29" cy="22" r="9.500" fill="#ffc53d" ${O}/><circle cx="29" cy="22" r="3.500" fill="${INK}"/>` },
  // đồ của sếp tâm lý: chiều chuộng để hỏi tiến độ
  tea: { name: 'Trà sữa', verb: 'Mời trà sữa', mid: 'sip', after: 'star', pose: 'rest', say: ['Ngọt quá! Dạ em báo cáo ngay ạ!', 'Dạ em tỉnh cả người rồi ạ!'],
    art: `<path d="M27 14l5-13" stroke="#ef6f8e" stroke-width="3.500" stroke-linecap="round"/><path d="M11 15h24l-3 29H14z" fill="#e8c39a" ${O}/><path d="M9 11h28v5H9z" fill="#fffdf6" ${O}/><g fill="${INK}"><circle cx="18" cy="38" r="2.200"/><circle cx="24" cy="40" r="2.200"/><circle cx="29" cy="37" r="2.200"/><circle cx="21" cy="33" r="2.200"/><circle cx="27" cy="31" r="2.200"/></g>` },
  pillow: { name: 'Gối ôm', verb: 'Đập gối', after: 'dizzy', say: ['Êm quá… dạ em báo cáo ạ!', 'Dạ em chưa ngủ đâu ạ!'],
    art: `<path d="M7 41Q3 24 15 14 26 4 41 7q4 17-8 27Q22 44 7 41z" fill="#fffdf6" ${O}/><path d="M13 33L33 13M19 38L38 19M10 24L24 10" stroke="#8fc7e8" stroke-width="3" stroke-linecap="round"/>` },
  feather: { name: 'Lông vũ', verb: 'Cù lông vũ', mid: 'laugh', after: 'laugh', pose: 'stiff', ms: 2100, say: ['Há há nhột! Dạ em khai hết ạ!', 'Thôi thôi sếp ơi! Em báo cáo ạ!'],
    art: `<path d="M8 44L36 12" stroke="#c98a4b" stroke-width="2.600" stroke-linecap="round"/><path d="M17 33Q12 16 26 8q14-6 16 2 2 12-10 20-8 5-15 3z" fill="#4cc9c0" ${O}/><path d="M20 30L38 10M24 20l3 6M30 13l3 7M22 27l8-1M28 21l8-2" fill="none" stroke="${INK}" stroke-width="1.400" stroke-linecap="round"/><circle cx="33" cy="13" r="3.500" fill="#ef6f8e" stroke="${INK}" stroke-width="1.400"/>` },
  sticker: { name: 'Phiếu bé ngoan', verb: 'Dán phiếu bé ngoan', mid: 'puzzled', after: 'proud', pose: 'rest', say: ['Dạ em cảm ơn sếp! Em báo cáo ạ!', 'Em được phiếu bé ngoan rồi ạ!'],
    art: `<path d="M9 16l24-6 6 28-24 6z" fill="#fffdf6" ${O}/><path d="M23 16l2.600 6.300 6.800.500-5.200 4.400 1.700 6.600-5.900-3.600-5.800 3.700 1.600-6.700-5.300-4.300 6.800-.600z" fill="#e4572e" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"/>` },
  fan: { name: 'Quạt giấy', verb: 'Quạt mát', mid: 'tea', after: 'tea', pose: 'rest', ms: 2100, say: ['Mát quá sếp ơi… dạ em báo cáo ạ!', 'Dạ sếp quạt nữa đi ạ… à em báo ngay!'],
    art: `<path d="M10 42L15 9A34 34 0 0 1 44 35z" fill="#ffd98a" ${O}/><path d="M10 42L25 12M10 42L33 17M10 42L40 25" stroke="${INK}" stroke-width="1.400"/><path d="M12 28.500A14 14 0 0 1 24 39.500" fill="none" stroke="#ef6f8e" stroke-width="4"/><circle cx="10" cy="42" r="2.500" fill="${INK}"/>` },
  envelope: { name: 'Phong bì thưởng', verb: 'Phát phong bì', mid: 'star', after: 'cry', turn: 1050, pose: 'raise', ms: 2300, say: ['Ơ… rỗng ạ? Dạ em báo cáo ạ…', 'Dạ em cảm ơn tấm lòng của sếp ạ…'],
    art: `<path d="M6 20l30-8 6 22-30 8z" fill="#e4572e" ${O}/><path d="M6 20l19 9 11-17" fill="none" ${O}/><circle cx="24" cy="29" r="4" fill="#ffc53d" stroke="${INK}" stroke-width="1.600"/>` }
}
/* Tay không của sếp khi xuống cho nhân viên dọn đầu (bấm vào vòng context). Cùng khuôn với TOOLS nhưng không treo tường.
   Bàn tay vẽ như một món đồ: cổ tay ở (10, 42), ngón hướng lên góc phải. */
const SKIN = `fill="#fffdf6" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`
const HAND = {
  palm: `<circle cx="17" cy="35" r="7.5" ${SKIN}/>${ink('M19 28l3-8M23 30l7-6M25 35l8-3M12 31l-3-6', 2.8)}`,
  finger: `${ink('M21 31L36 16', 3.8)}<circle cx="16" cy="36" r="7" ${SKIN}/>${ink('M11 32l-3-5', 2.8)}`,
  fist: `<circle cx="17" cy="35" r="8" ${SKIN}/>${ink('M13 30l8-2M12 34.500l10-2M13 39l8-2', 1.8)}`
}
const CARE = {
  scold: { verb: 'chửi', mid: 'panic', after: 'cry', pose: 'hurt', say: ['Dạ dạ em dọn đầu ngay ạ!', 'Hu hu… dạ em quên bớt liền ạ!'], art: HAND.finger },
  cheer: { verb: 'động viên', mid: 'pleading', after: 'fired', pose: 'raise', say: ['Dạ em cố ạ! Em tóm gọn ngay!', 'Dạ em ráng! Em ghi lại ý chính đây ạ!'], art: HAND.fist },
  drill: { verb: 'bắt làm', mid: 'panic', after: 'focus', pose: 'type', say: ['Rõ! Em gọn đầu ngay ạ!', 'Dạ rõ! Tóm tắt xong làm tiếp ạ!'], art: HAND.finger },
  soothe: { verb: 'xoa dịu', mid: 'tea', after: 'tea', pose: 'rest', ms: 2100, say: ['Dạ… nhẹ cả đầu rồi sếp ạ', 'Dạ em thở đều rồi, em dọn ngay ạ'], art: HAND.palm }
}
const MOVES = { ...TOOLS, ...CARE }
const HEART = 'M0 4c-6-4-6-9-2-9 1.5 0 2 1 2 2 0-1 .5-2 2-2 4 0 4 5-2 9z'
const LUMP = `<path d="M103 27q1-18 11-15t5 19" fill="#ef8f86" stroke="${INK}" stroke-width="2.400"/>`
const STARS = `<g class="stars" fill="#f3c63f" stroke="${INK}" stroke-width="1.400"><path d="M72 10l2 5 5 0-4 3 2 5-5-3-4 3 1-5-4-3 5 0zM130 6l2 5 5 0-4 3 2 5-5-3-4 3 1-5-4-3 5 0z"/></g>`
const feather = (x, y, r, c, cls = '', css = '') => `<g transform="translate(${x} ${y})"><g class="${cls}"${css && ` data-css="${css}"`}><path transform="rotate(${r})" d="M0 9Q-6 0 0-10 6 0 0 9zM0 12V-5" fill="${c}" stroke="${INK}" stroke-width="1.500" stroke-linejoin="round"/></g></g>`

/* Di chứng còn lại trên đầu nhân viên, hiện từ lúc trúng đòn */
const MARK = {
  whip: '<path d="M80 47l17 8M82 54l13 6M104 40l14 7" stroke="#d6402b" stroke-width="3.200" stroke-linecap="round"/>',
  duster: feather(84, 22, -35, '#e4572e') + feather(104, 14, 15, '#ffc53d') + feather(119, 30, 60, '#e4572e') + '<path class="puff" d="M88 64l-9 5M92 68l-6 8" stroke="#8fb9c9" stroke-width="2.400" stroke-linecap="round"/>',
  slipper: '<g transform="rotate(-24 104 46)" opacity=".82"><path d="M96 30q8-7 16 0 3 8 0 15t0 15q-8 7-15 0-2-8 1-15t-2-15z" fill="#f0928a" stroke="#c8402a" stroke-width="1.800"/><g fill="#c8402a"><circle cx="101" cy="33" r="1.500"/><circle cx="107" cy="33" r="1.500"/><circle cx="104" cy="38" r="1.500"/><circle cx="101" cy="54" r="1.500"/><circle cx="107" cy="54" r="1.500"/><circle cx="104" cy="59" r="1.500"/></g></g>',
  ruler: '',
  pan: LUMP + STARS,
  hammer: LUMP + '<path d="M108 20h9M112.500 15v10" stroke="#fffdf6" stroke-width="3.600" stroke-linecap="round"/>',
  baton: `<g fill="#5b534c" opacity=".55"><ellipse cx="86" cy="54" rx="6" ry="4"/><ellipse cx="114" cy="36" rx="6" ry="3.500"/><ellipse cx="112" cy="58" rx="4" ry="3"/></g>${ink('M80 32L64 20M86 24L76 6M94 20L90 0M106 20l4-20M114 24l10-18M120 32l16-12', 3)}<g class="smoke" fill="none" stroke="#8d8579" stroke-width="2.600" stroke-linecap="round"><path d="M88-2q-5-6 0-12t0-11M112-2q5-6 0-12t0-11"/></g>`,
  bat: `${LUMP}${STARS}<g transform="rotate(-28 86 34)"><path d="M75 30h22v8H75z" fill="#f2cfa0" stroke="${INK}" stroke-width="1.800"/><path d="M83 30v8M89 30v8" stroke="${INK}" stroke-width="1.200"/></g>`,
  hanger: '<g fill="none" stroke="#d6402b" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round" opacity=".85"><path d="M102 41l10-9 9 7z"/><path d="M112 32v-3q0-3 3-3"/></g>',
  megaphone: `<g class="zap">${ink('M74 37l-7-2 5-5-7-2M126 37l7-2-5-5 7-2', 2.2)}</g>`,
  whistle: '',
  tea: `<g class="stars"><rect x="110" y="2" width="22" height="12" rx="2.500" fill="#fffdf6" stroke="${INK}" stroke-width="2"/><path d="M134.500 6v4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M113 5h4v6h-4zM119 5h4v6h-4zM125 5h4v6h-4z" fill="#4c9f70"/></g>`,
  pillow: feather(84, 22, -35, '#fffdf6') + feather(106, 13, 18, '#bfe3f7') + feather(120, 30, 62, '#fffdf6'),
  feather: '',
  sticker: `<g transform="translate(100 32)"><circle r="8.500" fill="#ffc53d" stroke="${INK}" stroke-width="1.800"/><path d="M0-6l1.800 3.700 4 .500-3 2.800.800 4L0 3.100l-3.600 1.900.800-4-3-2.800 4-.500z" fill="#e4572e"/></g>`,
  fan: '',
  envelope: '',
  scold: '',
  cheer: '',
  drill: '',
  soothe: `<g class="stars"><path transform="translate(126 14)" d="${HEART}" fill="#ef6f8e" stroke="${INK}" stroke-width="1.4"/></g>`
}
const XRAY = `<g class="xray"><circle cx="100" cy="46" r="24" fill="${INK}" stroke="#fff3b8" stroke-width="3"/><g fill="#fffdf6"><path d="M84 44q0-16 16-16t16 16q0 7-5 9v9H89v-9q-5-2-5-9z"/></g><g fill="${INK}"><circle cx="93" cy="44" r="4.500"/><circle cx="107" cy="44" r="4.500"/><path d="M100 49l3 5h-6z"/></g><path d="M94 57v5M98 57v5M102 57v5M106 57v5" stroke="${INK}" stroke-width="1.500"/>
  <path d="M100 70v52M86 80h28M88 88h24M90 96h20" stroke="#fffdf6" stroke-width="4.500" stroke-linecap="round"/><path d="M100 70v52M86 80h28M88 88h24M90 96h20" stroke="${INK}" stroke-width="1.200"/></g>`

// Tiếng động kiểu truyện tranh, hiện đúng lúc trúng
const boom = (word, fill, x = 34, y = 26) => `<g transform="translate(${x} ${y})"><g class="boom"><path d="M0-25l8 9 13-7 0 13 16 1-9 11 11 11-16 2 1 14-14-6-9 10-8-11-14 6 1-13-17-2 11-11-9-11 16-1-1-13 14 6z" fill="${fill}" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/><text y="7" text-anchor="middle" font-size="${word.length > 4 ? 15 : 19}" fill="${INK}">${word}</text></g></g>`

/* Tính cách sếp: mỗi kiểu một bộ mặt, một màu áo và một tường đồ nghề riêng.
   Đầu vẽ quanh tâm (0, 0), bán kính 21, mặt nhìn thẳng; lúc đứng thì lật ngang cho quay sang nhân viên. */
const BOSSES = {
  tuban: { name: 'Tư bản bóc lột', suit: '#a63d2f', care: 'scold', tools: ['whip', 'duster', 'slipper', 'ruler', 'pan', 'hammer', 'baton', 'bat'],
    head: `<path d="M-25-17h50M-17-18v-24h34v24" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M-17-25h34" stroke="#e4572e" stroke-width="5"/>${ink('M-14-7l10 5M4-2l10-5', 3)}${dot(-8, 1, 2.5)}${dot(8, 1, 2.5)}${ink('M-11 10q5.500-5 11 0 5.500-5 11 0', 3.2)}<path d="M8 14l15 4" stroke="#7a3b1d" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="18.500" r="2.500" fill="#e4572e"/><path class="steam" d="M28 11q-4-6 1-11t0-11" fill="none" stroke="#8d8579" stroke-width="2.400" stroke-linecap="round"/>` },
  phuhuynh: { name: 'Phụ huynh khó tính', suit: '#8a5aa6', care: 'cheer', tools: ['duster', 'slipper', 'ruler', 'pan', 'hanger', 'megaphone'],
    head: `<circle cx="0" cy="-27" r="8.500" fill="${INK}"/><path d="M-21-3q-3-22 21-22t21 22q-9-10-21-10t-21 10z" fill="${INK}"/><path d="M-19-24h10v7h-10zM9-24h10v7H9z" fill="#ef6f8e" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/>${ink('M-14-6l10 4M4-2l10-4', 3)}${dot(-8, 2, 2.5)}${dot(8, 2, 2.5)}${ink('M-7 12q7-5 14 0', 3)}${dot(13, 10, 1.6)}` },
  trungsi: { name: 'Trung sĩ thép', suit: '#5b6b3a', care: 'drill', tools: ['whistle', 'megaphone', 'baton', 'bat', 'whip', 'hammer'],
    head: `<path d="M-23-11q0-19 23-19t23 19z" fill="#5b6b3a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>${ink('M-27-10h54', 5)}<path d="M0-27L1.200-23.700 4.800-23.500 2-21.300 2.900-18 0-19.900-2.900-18-2-21.300-4.800-23.500-1.200-23.700z" fill="#ffc53d" stroke="${INK}" stroke-width="1.200" stroke-linejoin="round"/>${ink('M-15-5l11 3M4-2l11-3', 4)}${dot(-8, 2, 2.5)}${dot(8, 2, 2.5)}<path d="M-9 8h18v8H-9z" fill="#fffdf6" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/>${ink('M-9 12h18M-3 8v8M3 8v8', 1.3)}` },
  tamly: { name: 'Sếp tâm lý', suit: '#3f8f7a', care: 'soothe', tools: ['tea', 'pillow', 'feather', 'sticker', 'fan', 'envelope'],
    head: `<path d="M-21-5q-2-19 20-19 22 0 22 17-11 0-19-8-8 9-23 10z" fill="${INK}"/>${ink('M-13 1q4.500-6 9 0M4 1q4.500-6 9 0', 2.8)}${ink('M-9 9q9 9 18 0', 3)}<circle cx="-14" cy="9" r="3.500" fill="#f4a6a0" opacity=".8"/><circle cx="14" cy="9" r="3.500" fill="#f4a6a0" opacity=".8"/><path class="steam" d="M29-9c-7-5-7-11-3-11 2 0 3 2 3 3 0-1 1-3 3-3 4 0 4 6-3 11z" fill="#ef6f8e" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"/>` }
}
let KIT = BOSSES.tuban
const setBoss = name => { KIT = BOSSES[name] || BOSSES.tuban }
const bossHead = (kit = KIT) => `<circle r="21" fill="#fffdf6" stroke="${INK}" stroke-width="3.200"/>${kit.head}`

/* Sếp đứng, quay sang trái, vai ở (194, 58). Toạ độ trùng với khung bàn để đòn rơi đúng chỗ. */
const bossBody = () => `<path class="leg" d="M198 104l-9 24-3 21h-8" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path class="leg r" d="M198 104l9 24 1 21h-8" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M198 42v62" stroke="${INK}" stroke-width="4"/><path d="M186 52q12-7 24 0l5 48q-17 9-34 0z" fill="${KIT.suit}" stroke="${INK}" stroke-width="2.800" stroke-linejoin="round"/><path d="M193 50h9l-2 7 4 21-6 8-6-8 3-21z" fill="#e9a820" stroke="${INK}" stroke-width="2"/>
  <path d="M208 58l11 18-9 14" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <g transform="translate(196 22) scale(-.95 .95)">${bossHead()}</g>`
// tay cầm đồ: bàn tay ở (x, y), k là cỡ, r xoay món đồ quanh bàn tay
const arm = (tool, x, y, k, r = 0) => `<path d="M194 58L${(194 + x) / 2 + 3} ${(58 + y) / 2 + 9} ${x} ${y}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(${x} ${y}) rotate(${r}) scale(${-k} ${k}) translate(-10 -42)">${MOVES[tool].art}</g>`
const bossHit = (tool, ...at) => `<g class="boss-hit b-${tool}">${bossBody()}<g class="strike s-${tool}">${arm(tool, ...at)}</g></g>`
const bossWalk = tool => `<svg viewBox="140 -30 96 182" aria-hidden="true">${bossBody()}${arm(tool, 172, 66, 1.05, 10)}</svg>`

const plumes = (a, b) => [[-58, -30], [-30, -52], [6, -58], [40, -44], [60, -14], [-62, 6], [52, 20], [-26, 26]].map(([x, y], i) =>
  feather(108, 44, i * 47, i % 2 ? b : a, 'plume', `--x:${x}px;--y:${y}px;--r:${i * 90 - 300}deg;animation-delay:${0.32 + (i % 3) * 0.16}s`)).join('')
/* Đòn của từng món. Sếp đứng bên phải bàn, đồ trong tay sếp, trúng đúng bộ phận hợp với món đó. */
const HIT = {
  whip: () => bossHit('whip', 170, 48, 0.9, 20) + '<path class="lash" pathLength="1" d="M152 22C132-22 168 8 138 24S116 52 84 46" fill="none" stroke="#7a3b1d" stroke-width="4.500" stroke-linecap="round"/><path class="gash" d="M76 38l40 20" stroke="#fff" stroke-width="4" stroke-linecap="round"/>' + boom('VÚT!', '#ffb3a1'),
  duster: () => bossHit('duster', 164, 74, 1.5) + plumes('#e4572e', '#ffc53d') + boom('PHẠCH!', '#ffd98a', 30, 20),
  slipper: () => bossHit('slipper', 154, 70, 1.35) + boom('BỐP!', '#fff'),
  ruler: () => bossHit('ruler', 172, 74, 1.05) + '<path class="sting" d="M150 72l9-6M153 80l11 0M150 88l9 5M126 70l-6-7" stroke="#d6402b" stroke-width="3" stroke-linecap="round"/>' + boom('CHÁT!', '#ffe08a'),
  pan: () => bossHit('pan', 156, 68, 1.5) + [0, 1, 2].map(i => `<circle class="ring" data-css="animation-delay:${0.45 + i * 0.16}s" cx="112" cy="44" r="26" fill="none" stroke="${INK}" stroke-width="2.600"/>`).join('') + boom('BOONG', '#c9d3da'),
  hammer: () => bossHit('hammer', 150, 40, 1.7) + boom('CHÍT!', '#ffd0de'),
  // dí ngang vào sườn, không chọc vào mặt
  baton: () => bossHit('baton', 170, 88, 1.35, -45) + '<g class="arcs" fill="none" stroke="#ffc53d" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M108 76l8-9M108 98l9 8M94 88l-12-3 5 9-13 4M94 74l-9-6"/><path d="M70 30l-12 6 8 6-12 9M132 26l12 7-8 6 12 9" stroke="#fff3b8"/></g>' + boom('RẸT RẸT', '#fff27a', 22, 20),
  bat: () => bossHit('bat', 160, 62, 1.75) + `<path class="twinkle" d="M12-58l4 12 12 4-12 4-4 12-4-12-12-4 12-4z" fill="#fff3b8" stroke="${INK}" stroke-width="2"/>` + `<g class="thud">${ink('M66 118l-14-6M62 126H44M134 118l14-6M138 126h18', 3)}</g>` + boom('CỐP!', '#ffb45c', 40, 26),
  hanger: () => bossHit('hanger', 160, 66, 1.3) + '<path class="sting" d="M72 30l-9-6M70 42h-11M124 22l7-8" stroke="#d6402b" stroke-width="3" stroke-linecap="round"/>' + boom('VÈO!', '#cfe6f5'),
  // quát sát tai, sóng âm thổi bạt cả người
  megaphone: () => bossHit('megaphone', 177, 76, 1.45) + `<g class="blast">${ink('M118 16q-13 16 0 32', 3).repeat(3)}</g>` + boom('OANG!', '#ffd98a', 30, 22),
  // còi đưa lên miệng sếp, không chọc vào nhân viên
  whistle: () => bossHit('whistle', 163, 54, 0.62, 90) + `<g class="blast">${ink('M168 20q-10 12 0 24', 3).repeat(3)}</g>` + boom('TUÝT!', '#fff27a', 62, 8),
  // đưa ly tới tận miệng cho hút
  tea: () => bossHit('tea', 130, 104, 1.15) + boom('ỰC ỰC', '#f6dcc0', 36, 22),
  pillow: () => bossHit('pillow', 152, 44, 1.6) + plumes('#fffdf6', '#bfe3f7') + boom('BỤP!', '#dff1ff', 30, 20),
  // cù ngang sườn
  feather: () => bossHit('feather', 170, 88, 1.35, -45) + '<path class="sting" d="M112 74q4-4 8 0t8 0M110 86q4-4 8 0t8 0M112 98q4-4 8 0t8 0" fill="none" stroke="#17a398" stroke-width="2.600" stroke-linecap="round"/>' + boom('HÍ HÍ', '#c9f2ea', 30, 22),
  sticker: () => bossHit('sticker', 128, 58, 1.3) + boom('CHỤT!', '#ffe08a', 44, 8),
  fan: () => bossHit('fan', 175, 72, 1.4) + '<g class="gust" fill="none" stroke="#8fb9c9" stroke-width="3" stroke-linecap="round"><path d="M156 34q-10-6-20 0t-20 0"/><path d="M152 54q-10-6-20 0t-20 0"/><path d="M156 74q-10-6-20 0t-20 0"/></g>' + boom('PHÙ PHÙ', '#dff1ff', 30, 20),
  // mở ra chỉ có con ngài bay lên
  envelope: () => bossHit('envelope', 140, 86, 1.2) + `<path class="moth" d="M112 62q-9-11-13-2 0 7 13 2zm0 0q9-11 13-2 0 7-13 2z" fill="#b9ad97" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/><g class="late">${boom('RỖNG!', '#eee6d6', 36, 24)}</g>`,
  /* ---- tay không, lúc cho dọn đầu ---- */
  // chỉ mặt mà chửi: ngón tay dừng trước mặt chứ không chọc vào, tiếng quát phóng từ miệng sếp
  scold: () => bossHit('scold', 172, 50, 1.1, -45) + `<g class="blast">${ink('M170 20q-10 12 0 24', 3).repeat(3)}</g>` + boom('#@%!', '#ffb3a1', 36, 22),
  // giơ nắm tay hô cố lên, tinh thần bật quanh đầu nhân viên
  cheer: () => bossHit('cheer', 160, 24, 1.15) + '<path class="sting" d="M72 22l-9-8M100 13V1M128 22l9-8" stroke="#e9a820" stroke-width="3.2" stroke-linecap="round"/>' + boom('CỐ LÊN!', '#ffe08a', 34, 24),
  // chỉ thẳng xuống máy, dứ dứ bắt gõ tiếp. Tay dừng phía trên ly nước, ngón không chạm vào người
  drill: () => bossHit('drill', 168, 76, 1.1, -75) + '<path class="sting" d="M132 107h9M130 115l8 4" stroke="#d6402b" stroke-width="3" stroke-linecap="round"/>' + boom('LÀM!', '#ffd98a'),
  // đặt tay lên đầu mà xoa, tim bay lên
  soothe: () => bossHit('soothe', 118, 22, 1.1, -45) + `<g class="hearts" fill="#ef6f8e" stroke="${INK}" stroke-width="1.4">${[[84, 12], [104, 2], [128, 10]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><path data-css="animation-delay:${0.5 + i * 0.25}s" d="${HEART}"/></g>`).join('')}</g>` + boom('XOA XOA', '#ffd0de', 34, 26)
}
const hitFx = tool => `<svg class="fx" viewBox="0 0 200 152" aria-hidden="true">${HIT[tool]()}</svg>`

/* Món đồ trong tay sếp: mỗi món một kiểu nghịch */
const HELD_EXTRA = {
  duster: feather(34, 26, 20, '#e4572e', 'shed') + feather(24, 30, -30, '#ffc53d', 'shed late'),
  pan: `<path class="glint" d="M20 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fffdf6"/>`,
  hammer: '<path class="squeak" d="M44 4l5-4M47 11h6M38-1l1-6" stroke="#2a2420" stroke-width="2" stroke-linecap="round"/>',
  baton: '<circle class="glow" cx="41" cy="6" r="9" fill="#ffe45c" opacity=".5"/>'
}

/* Sếp ngồi ghế, một tay cầm món đang chọn */
const bossArt = tool => `<svg viewBox="0 0 220 150" aria-hidden="true">
  <path d="M62 150V70q0-16 46-16t46 16v80" fill="${KIT.suit}" stroke="${INK}" stroke-width="3"/>
  <path d="M74 150V78q0-10 34-10t34 10v72" fill="none" stroke="${INK}" stroke-opacity=".3" stroke-width="2.500"/>
  <g class="sitter"><path d="M108 72v60" stroke="${INK}" stroke-width="4"/>
  <path d="M102 82h12l-3 8 7 24-10 10-10-10 7-24z" fill="#e9a820" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/>
  <path d="M108 88L78 106l10 20" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <g transform="translate(108 50) scale(1.05)">${bossHead()}</g>
  <path d="M108 88l36 4 20-22" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <g transform="translate(${TOOLS[tool].long ? '150 4' : '153 26'}) scale(${TOOLS[tool].long ? 1.6 : 1.15})"><g class="grab"><g class="held held-${tool}">${TOOLS[tool].art}${HELD_EXTRA[tool] || ''}</g></g></g></g>
  <path d="M14 126h192v11H14z" fill="#8f5a2c" stroke="${INK}" stroke-width="3"/><path d="M26 137h168v14H26z" fill="#a96d38" stroke="${INK}" stroke-width="2.500"/>
  <path d="M34 126v-9h18v9zM36 117v-8h14v8zM38 109v-8h10v8z" fill="#e9c84a" stroke="${INK}" stroke-width="2"/></svg>`

/* Icon cho nút chữ và tiêu đề (khung 24x24, nét theo màu chữ). index.html ghi data-ico="tên", app.js chèn hình vào đầu phần tử. */
const cog = [...Array(8)].map((_, i) => [[9.6, -9], [9.6, 9], [7, 16], [7, 29]].map(([r, deg], j) => {
  const t = (i * 45 + deg) * Math.PI / 180
  return `${i || j ? 'L' : 'M'}${(12 + r * Math.sin(t)).toFixed(1)} ${(12 - r * Math.cos(t)).toFixed(1)}`
}).join('')).join('') + 'z'
const ICON = Object.fromEntries(Object.entries({
  gear: `<path d="${cog}"/><circle cx="12" cy="12" r="2.800"/>`,
  power: '<path d="M12 3v9M6.600 6.800a8 8 0 1 0 10.800 0"/>',
  hide: '<path d="M3 12q9-10 18 0-9 10-18 0z"/><circle cx="12" cy="12" r="2.600"/><path d="M5 19L19 5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  office: '<path d="M5 21V5h10v16M15 10h4v11M3 21h18M8 9h1M11 9h1M8 13h1M11 13h1M8 17h1M11 17h1"/>',
  mic: '<path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/>',
  boss: '<path d="M6 16V6h12v10M3 16h18M6 12h12"/>',
  staff: '<circle cx="12" cy="7.500" r="3.400"/><path d="M5 20q0-7 7-7t7 7"/>',
  rules: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21.500h4"/>',
  cluster: '<path d="M3 4.500h12v6H3zM9 4.500v6M9 13.500h12v6H9zM15 13.500v6"/>'
}).map(([name, d]) => [name, `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`]))

/* Đồng hồ treo tường, khung 100x100. Kim vẽ sẵn chỉ số 12; app.js xoay từng kim quanh tâm (50, 50) theo giờ máy. */
const CLOCK_ART = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#c98a4b" stroke="${INK}" stroke-width="4"/><circle cx="50" cy="50" r="37" fill="#fffdf6" stroke="${INK}" stroke-width="3"/>
  ${[...Array(12)].map((_, i) => `<path d="M50 ${i % 3 ? 18 : 17}v${i % 3 ? 4 : 8}" transform="rotate(${i * 30} 50 50)" stroke="${INK}" stroke-width="${i % 3 ? 2 : 3.6}" stroke-linecap="round"/>`).join('')}
  <g class="hand-h">${ink('M50 54V31', 5.4)}</g><g class="hand-m">${ink('M50 55V20', 3.6)}</g><g class="hand-s"><path d="M50 60V18" stroke="#e4572e" stroke-width="2" stroke-linecap="round"/></g>
  <circle cx="50" cy="50" r="3.600" fill="#e4572e" stroke="${INK}" stroke-width="1.600"/></svg>`

/* Cảnh ngoài cửa sổ = buổi × mùa × trời. Phần chuyển động mang lớp w-* (style.css), cắt gọn trong ô kính. */
const PHASES = ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night']
const SEASONS = ['spring', 'summer', 'autumn', 'winter']
// kịch bản trời cho một ngày của mỗi mùa: 12 nhịp nối vòng, hai nhịp liền nhau không trùng
const SKIES = {
  spring: ['sun', 'cloud', 'rain', 'sun', 'wind', 'cloud', 'rain', 'sun', 'wind', 'cloud', 'sun', 'rain'],
  summer: ['sun', 'cloud', 'sun', 'rain', 'storm', 'sun', 'wind', 'sun', 'cloud', 'storm', 'rain', 'cloud'],
  autumn: ['wind', 'cloud', 'sun', 'wind', 'rain', 'cloud', 'wind', 'sun', 'cloud', 'rain', 'wind', 'storm'],
  winter: ['snow', 'cloud', 'snow', 'wind', 'snow', 'sun', 'cloud', 'snow', 'storm', 'snow', 'wind', 'cloud']
}
const SKY = { dawn: '#f9c8a0', morning: '#bfe6f5', noon: '#8fd3f4', afternoon: '#a9dcef', dusk: '#f7a072', night: '#2c3e63' }
const SUN = { dawn: [62, 80], morning: [60, 50], noon: [128, 27], afternoon: [156, 44], dusk: [166, 94] } // mọc bên trái, lặn bên phải
const LEAF = { spring: ['#f6b6c8', '#fbd3dd'], summer: ['#4c9f70', '#6dbb8a'], autumn: ['#e9a820', '#e4572e'], winter: ['#fffdf6', '#fffdf6'] }
const puff = (x, y, k, fill, slow) => `<g transform="translate(${x} ${y}) scale(${k})"><path class="w-cloud${slow ? ' b' : ''}" d="M4 22a7 7 0 0 1 2-13 11 11 0 0 1 20-4 9 9 0 0 1 15 6 6 6 0 0 1 1 11z" fill="${fill}" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/></g>`
// hạt rơi xếp thành ô lặp: dịch đúng một ô (dx, dy) là trùng hình cũ nên vòng lặp không giật
const shower = (cls, step, dx, dy, mark) => {
  let out = ''
  for (let j = -1; j < 5; j++) for (let x = 12 - dx * 5; x < 200 + dx * 5; x += step) out += mark(x + dx * j + (j & 1) * step / 2, 8 + dy * j)
  return `<g class="${cls}">${out}</g>`
}
function windowArt({ phase, season, weather }) {
  const night = phase === 'night', late = night || phase === 'dusk', winter = season === 'winter', hard = weather === 'storm'
  const dim = { cloud: 0.3, rain: 0.5, storm: 0.72, snow: 0.4 }[weather] || 0, gusty = weather === 'wind' || hard
  const falls = weather === 'snow' || hard && winter ? 'snow' : weather === 'rain' || hard ? 'rain' : '' // mùa đông bão thành bão tuyết
  const [sx, sy] = SUN[phase] || [], warm = phase === 'dawn' || phase === 'dusk'
  const orb = night ? `<path d="M150 20a13 13 0 1 0 8 23 11 11 0 0 1-8-23z" fill="#ffe9a8" stroke="${INK}" stroke-width="1.600"/>${[[24, 20], [46, 36], [70, 18], [120, 24], [176, 20], [132, 44], [90, 32]].map(([x, y], i) => `<circle class="w-star" data-css="animation-delay:${-i * 0.7}s" cx="${x}" cy="${y}" r="1.500" fill="#fff3b8"/>`).join('')}`
    : `<g transform="translate(${sx} ${sy})">${dim ? '' : `<g class="w-rays" stroke="${warm ? '#ff9d3d' : '#ffb72b'}" stroke-width="2.600" stroke-linecap="round">${[...Array(8)].map((_, i) => `<path d="M0-16v-5" transform="rotate(${i * 45})"/>`).join('')}</g>`}<circle r="12" fill="${warm ? '#ff9d3d' : '#ffd34d'}" stroke="${INK}" stroke-width="2"/></g>`
  const tint = night ? '#8d99ae' : { storm: '#6f7b86', rain: '#aab6bf', snow: '#dfe6ea', cloud: '#eef2f3' }[weather] || '#fffdf6'
  const clouds = [[18, 12, 1], [112, 9, 0.85], [62, 30, 0.7]].slice(0, { sun: night ? 0 : 1, wind: 2, snow: 2 }[weather] || 3).map(([x, y, k], i) => puff(x, y, k, tint, i & 1)).join('')
  const [leaf, leaf2] = LEAF[season]
  const tree = `${ink('M8 28q22 2 36 16M26 31q6-9 18-10', 3)}` + (winter ? '<path d="M10 26q20 2 32 13M28 28q6-7 14-8" fill="none" stroke="#fffdf6" stroke-width="2.600" stroke-linecap="round"/>'
    : [[18, 24], [34, 20], [46, 24], [30, 36], [44, 42], [14, 36]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${season === 'spring' ? 4.5 : season === 'summer' ? 7.5 : 6}" fill="${i & 1 ? leaf2 : leaf}" stroke="${INK}" stroke-width="1.400"/>`).join(''))
  const drops = falls === 'rain' ? shower(`w-rain${hard ? ' hard' : ''}`, hard ? 13 : 22, -10, 30, (x, y) => `<path d="M${x} ${y}l-3 9" stroke="#e8f4fb" stroke-width="1.800" stroke-linecap="round"/>`)
    : falls ? shower(`w-snow${hard ? ' hard' : ''}`, hard ? 14 : 24, 6, 40, (x, y) => `<circle cx="${x}" cy="${y}" r="1.900" fill="#fffdf6" stroke="#8fa3b3" stroke-width=".600"/>`) : ''
  const gusts = gusty ? [[30, 34], [84, 62], [20, 92]].map(([x, y], i) => `<path class="w-gust" data-css="animation-delay:${-i * 0.6}s" d="M${x} ${y}q14-7 28 0t28 0" fill="none" stroke="#fffdf6" stroke-width="2.200" stroke-linecap="round"/>`).join('')
    + (hard ? '' : [[14, 30], [10, 58], [16, 84], [12, 44]].map(([x, y], i) => `<path class="w-leaf" data-css="animation-delay:${-i * 0.8}s" d="M${x} ${y}q5-6 10 0-5 6-10 0z" fill="${i & 1 ? leaf2 : leaf}" stroke="${INK}" stroke-width="1.200"/>`).join('')) : ''
  const bolt = hard && !winter ? `<rect class="w-flash" x="8" y="8" width="184" height="108" fill="#fffdf6"/><path class="w-bolt" d="M124 14l-13 24h9l-9 22 22-28h-10l9-18z" fill="#fff3b8" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/>` : ''
  return `<svg class="sky-${weather}" viewBox="0 0 200 130" aria-hidden="true"><clipPath id="pane"><rect x="8" y="8" width="184" height="108"/></clipPath><g clip-path="url(#pane)"><rect x="8" y="8" width="184" height="108" fill="${SKY[phase]}"/>${orb}
    ${dim ? `<rect x="8" y="8" width="184" height="108" fill="${night ? '#0d1424' : '#7f8c97'}" opacity="${dim}"/>` : ''}${clouds}
    <path d="M12 116V76h24v-14h18v26h16V52h26v64zM106 116V70h20v18h14V80h26v36z" fill="${night ? '#1c2742' : phase === 'dusk' ? '#5b6a8a' : phase === 'dawn' ? '#8b9db8' : '#7fa3ad'}" stroke="${INK}" stroke-width="2"/>
    <path d="M18 84h5M28 84h4M18 95h5M42 70h5M42 82h5M77 60h5M87 60h5M77 72h5M87 84h5M112 78h5M112 92h5M148 90h5M157 90h5M148 102h5" stroke="${late ? '#ffe28a' : '#fffdf6'}" stroke-width="4"/>
    ${winter ? '<path d="M13 76h22M37 62h16M71 52h24M107 70h18M141 80h24" stroke="#fffdf6" stroke-width="4" stroke-linecap="round"/>' : ''}${tree}${drops}${gusts}${bolt}</g>
    <path d="M8 8h184v108H8zM100 8v108M8 58h184" fill="none" stroke="${INK}" stroke-width="4"/><path d="M8 8h184v108H8zM100 8v108M8 58h184" fill="none" stroke="#fffdf6" stroke-width="1.500"/>
    <path class="w-curtain" d="M2 4h30q2 50-22 86-8 0-8-6z" fill="#e9795d" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path class="w-curtain" d="M198 4h-30q-2 50 22 86 8 0 8-6z" fill="#e9795d" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M0 4h200" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M2 118h196" stroke="${INK}" stroke-width="5" stroke-linecap="round"/></svg>`
}
const SHELF_ART = `<svg viewBox="0 0 120 150" aria-hidden="true"><path d="M8 14h104v136H8z" fill="#c98a4b" stroke="${INK}" stroke-width="3"/><path d="M15 21h90v36H15zM15 64h90v36H15zM15 107h90v43H15z" fill="#8f5a2c" stroke="${INK}" stroke-width="2"/>
  <g stroke="${INK}" stroke-width="1.800"><path d="M19 28h9v29h-9z" fill="#e4572e"/><path d="M28 32h8v25h-8z" fill="#2e86ab"/><path d="M36 26h10v31H36z" fill="#e9a820"/><path d="M50 57l9-28 8 3-9 25z" fill="#4c9f70"/><path d="M22 72h8v28h-8z" fill="#9b5de5"/><path d="M30 76h9v24h-9z" fill="#ef6f8e"/><path d="M60 92h30v8H60zM63 84h26v8H63z" fill="#fffdf6"/><path d="M20 116h11v34H20z" fill="#17a398"/><path d="M31 120h8v30h-8z" fill="#e9a820"/><path d="M39 114h10v36H39z" fill="#3d5a80"/></g>
  <path d="M78 50h12M84 50v-6M76 30h16v7q0 8-8 8t-8-8z" fill="#f3c63f" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M76 57h16v-7H76z" fill="#fffdf6" stroke="${INK}" stroke-width="2"/>
  <circle cx="80" cy="130" r="13" fill="#a9dcef" stroke="${INK}" stroke-width="2.200"/><path d="M71 126q6-7 10 0t9-3M74 137q6-4 10 1" fill="none" stroke="#4c9f70" stroke-width="3.500"/><path d="M72 150h16" stroke="${INK}" stroke-width="4"/></svg>`
const PLANT_ART = `<svg viewBox="0 0 90 150" aria-hidden="true"><g fill="#4c9f70" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"><path d="M44 110C36 74 22 62 6 60c2 24 16 42 38 50z"/><path d="M46 110c4-40 18-54 38-58-2 28-14 48-38 58z"/><path d="M45 110C30 70 32 38 46 18c16 22 16 54-1 92z" fill="#63b886"/></g>${ink('M45 110V40M44 108L18 70M47 106l26-42', 1.6)}<path d="M20 108h50l-6 42H26z" fill="#d9774f" stroke="${INK}" stroke-width="2.800" stroke-linejoin="round"/><path d="M22 120h46" stroke="#fffdf6" stroke-width="4"/></svg>`

/* Người rảnh đứng dậy đi tám */
// held: bỏ trống là vẫy tay (đi tám) · none buông tay · mug cầm cốc không · coffee cốc cafe nóng · sip đưa cốc giấy lên miệng · paper ôm xấp giấy vừa in
const HOLD = {
  none: ink('M100 82l20 12-8 16', 3.4),
  mug: ink('M100 82l19 13 9-9', 3.4) + cup(false, -30, -32),
  coffee: ink('M100 82l19 13 9-9', 3.4) + cup(true, -30, -32),
  sip: ink('M100 82l21 5-7-22', 3.4) + `<path d="M107 55h13l-2 14h-9z" fill="#fffdf6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M108.500 60h10" stroke="#62b6e8" stroke-width="3"/>`,
  paper: paper(118, 64, 6) + ink('M100 82l17 14 10-7', 3.4)
}
const standArt = (p, held) => `<svg viewBox="52 -6 96 160" aria-hidden="true">${ink('M100 108l-9 22-2 20h-7', 3.6, 'class="leg"')}${ink('M100 108l9 22 2 20h7', 3.6, 'class="leg r"')}${ink('M100 67v41', 3.6)}${torso(p, 108)}
  <g class="head">${headArt(p, held ? 'tea' : pick(['tea', 'wink', 'proud', 'hum'], p))}</g>${gear(p)}${ink('M100 82l-20 12 8 16', 3.4)}${held ? HOLD[held] : `<g class="wave">${ink('M100 82l22 8 10-20', 3.4)}</g>`}</svg>`

/* Quầy nước đứng sát tường, mặt sàn ở y=190 (khung vẽ bắt đầu từ y=50): cây nước bên trái, tủ quầy và máy pha cafe bên phải, người ra lấy đứng ở giữa.
   brew-*: chỉ hiện lúc máy đang rót (#pantry.brew) · bubbles, tap-*: bọt khí trong bình và cốc giấy hứng dưới vòi lúc có người lấy nước (#pantry.glug) */
const PANTRY_STAND = { coffee: [38, -20], water: [18, -20] } // góc trên trái của người đứng lấy (khung standArt), tính từ góc trên trái hình này
const PANTRY_ART = `<svg viewBox="0 50 200 140" aria-hidden="true">
  <path d="M17 101V67q0-9 12-9t12 9v34z" fill="#bfe3f7" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M22 90V72" stroke="#fffdf6" stroke-width="3" stroke-linecap="round"/>
  <g class="bubbles" fill="#fffdf6" stroke="${INK}" stroke-width="1.200"><circle cx="31" cy="95" r="2.800"/><circle cx="35" cy="88" r="1.900"/></g>
  <path d="M23 101h12v7H23z" fill="#8fb9c9" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M12 108h34v82H12z" fill="#fffdf6" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
  <path d="M17 115h24v24H17z" fill="#dfe7e2" stroke="${INK}" stroke-width="2"/><path d="M21 119h6v8h-6z" fill="#e4572e" stroke="${INK}" stroke-width="1.600"/><path d="M31 119h6v8h-6z" fill="#2e86ab" stroke="${INK}" stroke-width="1.600"/>
  <path d="M17 139h24v4H17z" fill="#8b9692" stroke="${INK}" stroke-width="1.600"/><g class="tap-cup"><path d="M29.500 130h9l-1.500 9h-6z" fill="#fffdf6" stroke="${INK}" stroke-width="1.600" stroke-linejoin="round"/><path class="tap-drip" d="M34 127v5" stroke="#62b6e8" stroke-width="2.600" stroke-linecap="round"/></g><path d="M19 156h20M19 164h20M19 172h20" stroke="${INK}" stroke-opacity=".25" stroke-width="2" stroke-linecap="round"/>
  <path class="t-front" d="M108 151h84v39h-84z" fill="#dda667" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>${ink('M150 151v39M143 167v7M157 167v7', 2.4)}
  <path class="t-top" d="M102 142h96v9h-96z" fill="#c98a4b" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
  <path d="M108 122h12M108.500 126h11M109 130h10l-1 12h-8z" fill="#fffdf6" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M137 80h30l-4 12h-22z" fill="#f4e8cf" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>${dot(147, 87, 1.8)}${dot(153, 85, 1.8)}${dot(158, 88, 1.8)}
  <path d="M127 92h50q3 0 3 3v47h-56V95q0-3 3-3z" fill="#e4572e" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M131 101h24" stroke="#fffdf6" stroke-width="3" stroke-linecap="round"/>
  <circle class="brew-light" cx="171" cy="101" r="3" fill="#7bd88f" stroke="${INK}" stroke-width="1.400"/>
  <path d="M133 110h38v32h-38z" fill="#fbe9c6" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M147 110h10v6h-10z" fill="#8b9692" stroke="${INK}" stroke-width="1.800"/>
  <path class="brew-drip" d="M152 117v10" stroke="#6b3e1e" stroke-width="3" stroke-linecap="round"/><g class="brew-cup">${cup(true, -8, 21)}</g></svg>`

/* Máy photocopy: cùng khung và mặt sàn với quầy nước, khay giấy ra bên phải, người đứng lấy ở cạnh khay.
   copy-*: vệt sáng quét dưới nắp và tờ giấy chỉ hiện lúc đang in (#copier.print); tờ giấy vẽ trước thân máy để chui từ trong ra */
const COPIER_STAND = [104, -17] // góc trên trái của người đứng lấy giấy, cùng nghĩa với PANTRY_STAND
const COPIER_ART = `<svg viewBox="0 50 200 140" aria-hidden="true">
  <path d="M100 143l40-12v6l-40 14z" fill="#8b9692" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>
  <g class="copy-sheet"><path d="M98 124l32-10 7 17-35 11z" fill="#fffdf6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>${ink('M110 126l17-5.300M112 132l18-5.600', 1.5)}</g>
  <path d="M12 143h90v47H12z" fill="#dfe7e2" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
  <path d="M19 149h76v15H19zM19 169h76v15H19z" fill="#fffdf6" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>${ink('M49 156h16M49 176h16', 3)}
  <path d="M8 112h98v31H8z" fill="#fffdf6" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M100 121v16" stroke="${INK}" stroke-width="3.400" stroke-linecap="round"/>
  <path d="M15 119h38v17H15z" fill="#2e86ab" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M20 125h16M20 130h10" stroke="#fffdf6" stroke-width="2.400" stroke-linecap="round"/>
  <path d="M61 121h4M69 121h4M61 128h4M69 128h4M61 135h4M69 135h4" stroke="#8b9692" stroke-width="3.400" stroke-linecap="round"/>
  <circle class="copy-led" cx="86" cy="128" r="5" fill="#7bd88f" stroke="${INK}" stroke-width="1.800"/>
  <path d="M11 103h92v9H11z" fill="#46505b" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path class="copy-scan" d="M15 107.500h18" stroke="#fff27a" stroke-width="6" stroke-linecap="round"/>
  <path d="M10 103V95q0-4 4-4h86q4 0 4 4v8z" fill="#e4572e" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><path d="M17 97h22" stroke="#fffdf6" stroke-width="3" stroke-linecap="round"/>
  <path d="M46 91l4-11h38l4 11z" fill="#f4e8cf" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M55 80l3-9h23l3 9z" fill="#fffdf6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></svg>`

// Nửa người, làm hình xem trước trong Cài đặt
const bustArt = (p, kind) => `<svg viewBox="62 0 76 104" aria-hidden="true">${ink('M100 67v37', 3.6)}${torso(p, 108, kind)}<g class="head">${headArt(p, 'tea', null, kind)}</g>${gear(p)}</svg>`

/* Rảnh quá hoá rắn: đầu vẫn là người đó, thân trườn từng khúc */
const snakeArt = p => {
  const c = pick(TONE, p), d = pick(TONE, p + 3)
  const body = Array.from({ length: 15 }, (_, i) => `<g class="seg" data-css="animation-delay:${-i * 0.11}s"><ellipse cx="${62 + i * 8}" cy="52" rx="8.500" ry="${i > 11 ? 14 - i * 0.75 : 7.5}" fill="${i % 2 ? c : d}" stroke="${INK}" stroke-width="2"/></g>`).reverse().join('')
  return `<svg viewBox="0 -6 190 76" aria-hidden="true">${body}<g class="seg"><g transform="translate(-26 4) scale(.780)"><path class="tongue" d="M82 60l-15 5M67 65l-7-2M67 65l-5 5" stroke="#d6402b" stroke-width="3" fill="none" stroke-linecap="round"/>${headArt(p, 'tea')}</g></g></svg>`
}

/* Bảng chữ cái tiếng rắn */
const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="1.500" fill="${INK}"/>`
const GLYPHS = [
  c => `<path d="M4 19q5 3 7-2t-2-7 5-6 6 2" stroke="${INK}" stroke-width="7"/><path d="M4 19q5 3 7-2t-2-7 5-6 6 2" stroke="${c}" stroke-width="4"/>${eye(19, 5)}<path d="M22 7l3 1" stroke="#d6402b" stroke-width="1.500"/>`,
  c => `<path d="M12 12a3 3 0 0 1 3 4 6 6 0 0 1-10-3 8 8 0 0 1 14-5l2-5" stroke="${INK}" stroke-width="6.500"/><path d="M12 12a3 3 0 0 1 3 4 6 6 0 0 1-10-3 8 8 0 0 1 14-5l2-5" stroke="${c}" stroke-width="3.600"/>${eye(21, 4)}`,
  c => `<path d="M2 15q3-8 6 0t6 0 6-3" stroke="${INK}" stroke-width="7"/><path d="M2 15q3-8 6 0t6 0 6-3" stroke="${c}" stroke-width="4"/>${eye(20, 11)}<path d="M23 12l3-1" stroke="#d6402b" stroke-width="1.500"/>`,
  c => `<path d="M5 21h12q4-1 2-5l-5-4" stroke="${INK}" stroke-width="6.500"/><path d="M5 21h12q4-1 2-5l-5-4" stroke="${c}" stroke-width="3.600"/><path d="M13 14Q5 10 12 3q8 5 2 11z" fill="${c}" stroke="${INK}" stroke-width="1.800"/>${eye(12, 7)}`,
  c => `<path d="M12 20V9q0-5 5-5" stroke="${INK}" stroke-width="7"/><path d="M12 20V9q0-5 5-5" stroke="${c}" stroke-width="4"/>${eye(17, 4)}<path d="M20 5l3 2" stroke="#d6402b" stroke-width="1.500"/>`,
  c => `<path d="M3 6h14L6 18h15" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M3 6h14L6 18h15" stroke="${c}" stroke-width="4" stroke-linejoin="round"/>${eye(21, 17)}`
]
const snakeTalk = n => {
  let h = n
  const next = m => {
    h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0
    return ((h ^ h >>> 13) >>> 0) % m
  }
  return Array.from({ length: 2 + next(2) }, () => `<span class="word">${Array.from({ length: 1 + next(3) }, () => `<svg viewBox="-1 -1 28 26" fill="none" stroke-linecap="round" aria-hidden="true">${GLYPHS[next(GLYPHS.length)](TONE[next(TONE.length)])}</svg>`).join('')}</span>`).join('')
}
const POOF = `<svg class="poof" viewBox="0 0 100 80" aria-hidden="true"><path d="M20 58q-16-4-9-18 2-14 18-11 6-16 22-9 16-7 21 8 17 0 14 15 8 14-9 17-9 10-19 3-10 10-20 2-11 5-18-7z" fill="#fffdf6" stroke="${INK}" stroke-width="3"/></svg>`
