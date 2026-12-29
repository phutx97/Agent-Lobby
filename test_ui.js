// node test_ui.js — hình vẽ, bảng đồ nghề, lời sếp và CSS phải khớp nhau
'use strict'
const fs = require('fs'), vm = require('vm'), assert = require('assert')
const read = name => fs.readFileSync(`${__dirname}/ui/${name}`, 'utf8')
const css = read('style.css'), app = read('app.js')
const api = vm.runInNewContext(read('art.js') + `;({ TOOLS, CARE, MOVES, HIT, MARK, FACE, FACES, BOSSES, STYLES, LOOKS, deskArt, standArt, snakeArt, headArt,
  bossArt, bossWalk, bossHead, bustArt, hitFx, setStyle, setBoss, snakeTalk, windowArt, SHELF_ART, PLANT_ART, POOF, PANTRY_ART, PANTRY_STAND, COPIER_ART, COPIER_STAND, HOLD, CLOCK_ART, PHASES, SEASONS, SKIES, ICON })`)
const { TOOLS, CARE, MOVES, HIT, MARK, FACE, FACES, BOSSES, STYLES, LOOKS } = api
const POSES = ['type', 'raise', 'rest', 'hurt', 'palms', 'stiff', 'salute', 'away', 'sip', 'fetch', 'drink', 'print', 'handin']
const VOID = /\/$/

// Mọi hình phải là SVG đóng mở thẻ đàng hoàng và không lọt giá trị rỗng
function wellFormed(svg, what) {
  assert(!/undefined|NaN|\[object/.test(svg), `${what}: có giá trị rỗng lọt vào hình`)
  assert(!/\sstyle=/.test(svg), `${what}: CSP chặn style trong thẻ, dùng data-css`)
  for (const [, css] of svg.matchAll(/data-css="([^"]*)"/g)) assert(css.split(';').every(rule => /^[\w-]+:[^:;]+$/.test(rule)), `${what}: data-css sai dạng "${css}"`)
  const open = []
  for (const [, close, tag, rest] of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:"[^"]*"|[^>"])*)>/g)) {
    if (close) assert.strictEqual(open.pop(), tag, `${what}: đóng nhầm thẻ </${tag}>`)
    else if (!VOID.test(rest)) open.push(tag)
  }
  assert.deepStrictEqual(open, [], `${what}: còn thẻ chưa đóng`)
}

let drawn = 0
const draw = (svg, what) => { wellFormed(svg, what); drawn++ }

for (const style of Object.keys(STYLES)) {
  api.setStyle(style)
  for (let p = 0; p < LOOKS.length; p++) {
    for (const pose of POSES) draw(api.deskArt(p, pose, 'focus'), `bàn ${style} ${p} ${pose}`)
    draw(api.standArt(p), `đứng ${style} ${p}`)
    for (const held of Object.keys(api.HOLD)) draw(api.standArt(p, held), `đứng cầm ${held} ${style} ${p}`)
    draw(api.snakeArt(p), `rắn ${style} ${p}`)
    draw(api.bustArt(p, style), `nửa người ${style} ${p}`)
  }
  for (const face of Object.keys(FACE)) draw(`<svg>${api.headArt(2, face)}</svg>`, `mặt ${style} ${face}`)
}
api.setStyle('que')
draw(api.deskArt(null), 'bàn trống')
for (const list of Object.values(FACES)) for (const face of list) assert(FACE[face], `FACES trỏ tới mặt lạ ${face}`)
// cửa sổ: mọi tổ hợp buổi × mùa × trời đều vẽ được; kịch bản trời mỗi mùa đủ 12 nhịp, hai nhịp liền nhau (kể cả nối vòng) không trùng
const WEATHERS = [...new Set(Object.values(api.SKIES).flat())]
for (const phase of api.PHASES) for (const season of api.SEASONS) for (const weather of WEATHERS) draw(api.windowArt({ phase, season, weather }), `cửa sổ ${phase} ${season} ${weather}`)
assert.deepStrictEqual(Object.keys(api.SKIES), [...api.SEASONS], 'SKIES phải có đủ bốn mùa')
for (const [season, sky] of Object.entries(api.SKIES)) {
  assert.strictEqual(sky.length, 12, `${season}: kịch bản trời phải đủ 12 nhịp`)
  sky.forEach((weather, i) => assert.notStrictEqual(weather, sky[(i + 1) % 12], `${season}: nhịp ${i} trùng nhịp kế, cửa sổ sẽ đứng hình`))
}
for (const weather of ['sun', 'cloud', 'rain', 'wind', 'storm', 'snow']) assert(WEATHERS.includes(weather), `không mùa nào có trời ${weather}`)
draw(api.CLOCK_ART, 'đồng hồ')
for (const hand of ['hand-h', 'hand-m', 'hand-s']) assert(api.CLOCK_ART.includes(`class="${hand}"`) && app.includes(`'.${hand}'`), `đồng hồ thiếu kim ${hand}`)
for (const [name, svg] of Object.entries({ kệ: api.SHELF_ART, cây: api.PLANT_ART, khói: api.POOF, 'quầy nước': api.PANTRY_ART, 'máy photocopy': api.COPIER_ART })) draw(svg, name)
for (let n = 0; n < 50; n++) wellFormed(api.snakeTalk(n), 'tiếng rắn')

const lines = vm.runInNewContext(app.slice(app.indexOf('const LINES = {'), app.indexOf('let BOSS = ')) + ';LINES')
const used = new Set()
for (const [key, boss] of Object.entries(BOSSES)) {
  api.setBoss(key)
  draw(`<svg>${api.bossHead()}</svg>`, `đầu sếp ${key}`)
  assert(boss.tools.length === 8 || boss.tools.length === 6, `${key}: tường chỉ xếp đẹp với 6 hoặc 8 món`)
  assert.deepStrictEqual(Object.keys(lines[key] || {}), Object.keys(lines.tuban), `${key}: thiếu nhóm lời thoại`)
  for (const said of Object.values(lines[key])) assert(said.length && said.every(text => text.trim()), `${key}: có câu rỗng`)
  // sếp tưởng tượng: mỗi câu gắn một món trên tường của chính sếp đó và nhắc tên người bị nhắm
  for (const group of ['dream', 'plot']) {
    assert(lines[key][group].length >= 3, `${key}: nhóm ${group} quá ít câu`)
    for (const text of lines[key][group]) {
      const [item, line, extra] = text.split('|')
      assert(boss.tools.includes(item) && !extra, `${key}: câu tưởng tượng "${text}" phải ghi "món|câu" với món trên tường của sếp này`)
      assert(line.split('{ai}').length === 2, `${key}: câu "${line}" phải có đúng một {ai}`)
    }
  }
  for (const tool of boss.tools) {
    const t = TOOLS[tool]
    assert(t, `${key}: món lạ ${tool}`)
    used.add(tool)
    for (const part of ['name', 'verb', 'after', 'art']) assert(t[part], `${tool}: thiếu ${part}`)
    assert(t.say.length, `${tool}: nhân viên chưa có câu trả lời`)
    assert(FACE[t.after] && FACE[t.mid || 'ouch'], `${tool}: mặt lạ`)
    assert(POSES.includes(t.pose || 'hurt'), `${tool}: tư thế lạ`)
    assert(HIT[tool] && tool in MARK, `${tool}: thiếu đòn hoặc di chứng`)
    draw(api.bossArt(tool), `sếp ${key} ngồi cầm ${tool}`)
    draw(api.bossWalk(tool), `sếp ${key} đi cầm ${tool}`)
    draw(api.hitFx(tool), `sếp ${key} ra đòn ${tool}`)
    draw(api.deskArt(3, t.pose || 'hurt', t.after, tool), `nhân viên lãnh ${tool}`)
    for (const cls of [`.s-${tool} {`, `.held-${tool} {`]) assert(css.includes(cls), `style.css thiếu ${cls}`)
  }
}
assert.deepStrictEqual(Object.keys(TOOLS).filter(tool => !used.has(tool)), [], 'có món không sếp nào treo')

// Tay không lúc cho dọn đầu: mỗi sếp một kiểu riêng, đủ hình, đủ lời, đủ CSS như một món đồ
const cares = Object.entries(BOSSES).map(([key, boss]) => {
  const move = boss.care, t = CARE[move]
  assert(t && MOVES[move] === t && !TOOLS[move], `${key}: kiểu dọn đầu lạ ${move}`)
  api.setBoss(key)
  assert(t.verb && t.art && t.say.length, `${move}: thiếu verb, art hoặc câu trả lời`)
  assert(FACE[t.after] && FACE[t.mid] && POSES.includes(t.pose), `${move}: mặt hoặc tư thế lạ`)
  assert(HIT[move] && move in MARK, `${move}: thiếu đòn hoặc di chứng`)
  draw(api.bossWalk(move), `sếp ${key} đi tay không`)
  draw(api.hitFx(move), `sếp ${key} ${move}`)
  draw(api.deskArt(3, t.pose, t.after, move), `nhân viên được ${move}`)
  for (const cls of [`.s-${move} {`, `.hit-${move} .`]) assert(css.includes(cls), `style.css thiếu ${cls}`)
  return move
})
assert.strictEqual(new Set(cares).size, cares.length, 'hai sếp trùng kiểu dọn đầu')
assert.deepStrictEqual(Object.keys(CARE).sort(), [...cares].sort(), 'có kiểu dọn đầu không sếp nào dùng')
// vòng context: class app.js gắn vào phải có trong CSS
for (const cls of ['.ctx-slot {', '.ctx {', '.ctx.high ', '.ctx.busy ']) assert(css.includes(cls), `style.css thiếu ${cls}`)
for (const key of ['weary', 'tired', 'burnout']) assert(FACES[key] && new RegExp(`\\b${key}: \\[`).test(app.slice(app.indexOf('const SAY = {'), app.indexOf('const LINES = {'))), `thiếu mặt hoặc lời cho mức ${key}`)

// animation nào cũng phải có @keyframes
const frames = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]))
for (const [, value] of css.matchAll(/animation: ([^;}]+)/g)) {
  for (const part of value.split(',')) {
    const name = part.trim().split(/\s+/).find(word => /^[a-z][\w-]*$/i.test(word) && !/^(ease|ease-in|ease-out|ease-in-out|linear|infinite|alternate|alternate-reverse|both|forwards|none|steps)$/.test(word))
    assert(!name || frames.has(name), `animation ${name} chưa có @keyframes`)
  }
}
// Hoa văn nền phải là ô nhỏ lặp lại (có kích thước sau dấu /). Gradient phủ cả mảng bị tính lại từng điểm ảnh
// mỗi lần vẽ: riêng lớp vạch sàn từng ngốn 41% một nhân CPU.
assert(!/repeating-\w+-gradient/.test(css), 'style.css: thay repeating-*-gradient bằng ô lặp có kích thước')
for (const [, name, value] of css.matchAll(/--(wall-art|floor-art): ([^;]+);/g)) {
  const layers = ['']
  let depth = 0
  for (const ch of value) {
    depth += (ch === '(') - (ch === ')')
    if (ch === ',' && !depth) layers.push('')
    else layers[layers.length - 1] += ch
  }
  for (const layer of layers) assert(!/gradient\(|--seam/.test(layer) || /\)[^()]*\/\s*[\d.]+(px|%)[^()]*$/.test(layer), `--${name}: lớp "${layer.trim()}" chưa có kích thước ô`)
}
// lựa chọn trong Cài đặt phải có CSS tương ứng
const choice = name => Object.keys(vm.runInNewContext(`(${app.match(new RegExp(`${name}: (\\{[^}]+\\})`))[1]})`))
// mọi phần tử app.js gọi theo id phải có trong index.html: thiếu một cái là cả phòng không vẽ được
const html = read('index.html')
for (const [, id] of app.matchAll(/\$\('([\w-]+)'\)/g)) assert(html.includes(`id="${id}"`), `index.html thiếu #${id}`)
assert(css.includes('.boss-plate {'), 'style.css thiếu .boss-plate')
// icon: tên ghi trong index.html phải có hình; tấm Cài đặt và bảng trò chuyện phải là tấm phủ (không nằm trong hàng với sàn)
const icons = [...html.matchAll(/data-ico="([\w-]+)"/g)].map(m => m[1])
assert(icons.length >= 8, 'index.html chưa gắn icon cho nút chữ')
for (const name of icons) assert(api.ICON[name], `art.js thiếu icon ${name}`)
for (const [name, svg] of Object.entries(api.ICON)) { draw(svg, `icon ${name}`); assert(icons.includes(name), `icon ${name} không dùng ở đâu`) }
assert(/<aside class="sheet desk-form" id="settings"/.test(html) && /\.sheet \{ position: fixed;/.test(css), 'Cài đặt phải là tấm phủ position: fixed')
assert(/<aside class="sheet" id="talk"/.test(html), 'bảng trò chuyện phải là tấm phủ như Cài đặt')
// bảng trò chuyện: ra lệnh thẳng cho người đang mở, không còn nhắn hộ và hai nút ra đòn
for (const gone of ['name="mode"', 'id="to-row"']) assert(!html.includes(gone), `index.html còn sót ${gone}`)
const acts = html.slice(html.indexOf('id="acts"'), html.indexOf('</div>', html.indexOf('id="acts"')))
assert.deepStrictEqual([...acts.matchAll(/data-act="(\w+)"/g)].map(m => m[1]), ['approve'], '#acts chỉ còn nút approve')
// quầy nước: lớp app.js bật lên, phần hình chỉ hiện lúc rót, kiểu cầm đồ uống và lời lúc rời bàn phải khớp nhau
for (const cls of ['.pantry {', '.brew .brew-cup', '.brew .brew-drip', '.glug .bubbles', '.glug .tap-cup']) assert(css.includes(cls), `style.css thiếu ${cls}`)
for (const cls of ['brew-cup', 'brew-drip', 'brew-light', 'bubbles', 'tap-cup', 'tap-drip']) assert(api.PANTRY_ART.includes(`class="${cls}"`), `hình quầy nước thiếu ${cls}`)
const quoted = call => [...app.matchAll(call)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(q => q[1]))
const states = quoted(/pantry\.classList\.add\(([^)]*)\)/g), holds = quoted(/\bhold\(([^)]*)\)/g)
assert(states.length >= 2 && holds.length >= 4, 'không đọc được trạng thái quầy hoặc kiểu cầm trong app.js')
for (const state of states) assert(css.includes(`.${state} .`), `style.css thiếu trạng thái quầy ${state}`)
for (const held of holds) assert(api.HOLD[held], `standArt không có kiểu cầm ${held}`)
for (const key of ['coffee', 'water']) assert(api.PANTRY_STAND[key] && new RegExp(`\\b${key}: \\[`).test(app.slice(app.indexOf('const SAY = {'), app.indexOf('const LINES = {'))), `thiếu chỗ đứng hoặc lời cho ${key}`)
// lệnh cho người đang bận mặc định vào thẳng lượt đang chạy; chỉ khi tick "Xếp sau" mới chờ lượt
assert(/id="later"> Xếp sau việc đang làm/.test(html) && !/id="now"[ >]/.test(html), 'index.html: ô chọn phải là "Xếp sau việc đang làm"')
assert(app.includes("now: !$('now-row').hidden && !$('later').checked"), 'app.js: người đang bận thì gửi với now, trừ khi tick Xếp sau')
// máy photocopy: chỗ đứng, ba phần chuyển động, kiểu cầm giấy và lời phải khớp nhau
for (const cls of ['copy-scan', 'copy-sheet', 'copy-led']) {
  assert(css.includes(`.copier.print .${cls}`), `style.css thiếu .copier.print .${cls}`)
  assert(new RegExp(`class="(?:[^"]* )?${cls}[ "]`).test(api.COPIER_ART), `hình máy photocopy thiếu ${cls}`)
}
assert(css.includes('.copier {'), 'style.css thiếu .copier {')
assert(api.COPIER_STAND.length === 2 && api.COPIER_STAND.every(Number.isFinite), 'COPIER_STAND phải là [x, y]')
assert(holds.includes('paper') && /copier\.classList\.add\('print'\)/.test(app), 'app.js: đi in phải bật lớp print và cầm giấy về')
assert(/id="copier"[^>]*><\/div>/.test(html) && /id="desks"[^>]*><\/div>/.test(html), 'index.html: #copier phải nằm ngoài #desks')
const { SAY } = vm.runInNewContext(app.slice(app.indexOf('const SAY = {'), app.indexOf('/* Lời sếp theo')) + ';({ SAY })')
for (const key of ['print', 'handin']) assert(SAY[key].length >= 3 && SAY[key].every(text => text.trim() && !/git|deploy|commit|push|merge/i.test(text)), `lời ${key} thiếu câu hoặc nhắc tới git`)
// việc giấy tờ: tên việc khớp rộng, tin cuối chỉ khớp nhóm chắc, file test không tính
const paperAt = app.indexOf('const PAPER = '), paperwork = vm.runInNewContext(app.slice(paperAt, app.indexOf('\n\n', paperAt)) + ';paperwork')
for (const [title, last] of [['viết spec cho tính năng đặt bàn'], ['Vẽ mockup trang cài đặt'], ['cập nhật tài liệu hướng dẫn'], ['SRS trang đặt bàn'], ['soạn PRD cho thẻ thành viên'], ['wireframe màn onboarding'],
  ['update README'], ['làm báo cáo tuần'], ['Chuyển kho ảnh sang máy mới', 'Đã viết xong spec, lưu ở docs/kho-anh.md'], ['Vẽ lại trang chủ'.normalize('NFD')], ['tổng hợp số liệu', 'File ở /tmp/bao-cao.pdf.']]) assert(paperwork({ title, last }), `phải là việc giấy tờ: ${title} / ${last}`)
for (const [title, last] of [['fix bug checkout'], ['Chuyển kho ảnh sang máy mới'], ['Các lỗi khách đã báo cáo'], ['sửa file cart.spec.ts'], ['inspect lỗi webhook'], ['tạo nhánh mới từ nhánh chính rồi update giỏ hàng.…'],
  ['thống kê lượt khách ghé cửa hàng trong…'], ['dọn dẹp code và đi về'], ['fix bug checkout', 'Đã sửa cart.spec.ts, chạy xanh'], ['sửa foo_spec.rb'], ['respect header cache'], ['fix bug checkout', 'Theo kế hoạch, đã sửa slide'],
  ['fix bug checkout', null]]) assert(!paperwork({ title, last }), `không phải việc giấy tờ: ${title} / ${last}`)
// tuyển vào thư mục Orca chưa biết: mục cuối của ô chọn mở hộp thoại, thư mục mới gửi bằng folder chứ không giả làm id chỗ làm
assert(app.includes("new Option('Thư mục khác…', '')") && app.split("post({ cmd: 'folder' })").length === 3, 'thiếu mục "Thư mục khác…" hoặc lệnh mở hộp thoại')
assert(app.includes("{ cmd: 'hire', folder: at.slice(FOLDER.length), text } : { cmd: 'hire', worktree: at, text }"), 'lệnh tuyển phải tách thư mục mới với chỗ làm có sẵn')
assert(app.includes('\n  folder(path, label) {'), 'thiếu lobby.folder')
// nói thành chữ: nút không được là nút gửi, lệnh bật/dừng/bỏ gửi về Python, chữ về thì nối vào ô chứ không tự gửi
assert(/<button type="button"[^>]* id="mic"/.test(html), 'index.html thiếu nút #mic, hoặc nút thiếu type="button" (bấm là gửi luôn)')
assert(app.includes("post({ cmd: 'voice', id: selected, on: !mics.has(selected) })") && app.includes("post({ cmd: 'voice', id, on: false, drop: true })"), 'app.js chưa gửi đủ lệnh voice')
const heard = app.slice(app.indexOf('\n  voice(id, state, text, error) {'), app.indexOf('\n  models(list)'))
assert(app.includes('\n  voice(id, state, text, error) {') && !/requestSubmit|cmd: 'send'/.test(heard), 'lobby.voice phải có và không được tự gửi')
const addText = vm.runInNewContext(app.match(/const addText = (.+)/)[1])
for (const [old, want] of [['', 'chào'], ['dạ', 'dạ chào'], ['dạ ', 'dạ chào'], ['dạ\n', 'dạ\nchào']]) assert.strictEqual(addText(old, 'chào'), want)
// đi tám phải đủ hai người rảnh: không còn nhánh đi một mình
assert(/free\.length < 2\) return/.test(app), 'idleLife: đi tám phải đủ hai người rảnh')

// xếp theo dự án: nút trong Cài đặt, thoát chế độ đổi chỗ tay rồi mới gửi lệnh
assert(/<button type="button"[^>]* id="s-arrange"[^>]*>Xếp theo dự án<\/button>/.test(html.slice(html.indexOf('id="settings"'))), 'Cài đặt thiếu nút "Xếp theo dự án"')
assert(/\$\('s-arrange'\)\.onclick = \(\) => \{\n  if \(moving\) pickSeat\(moving\)\n  post\(\{ cmd: 'arrange' \}\)\n  openForm\(null\)[^\n]*\n\}/.test(app), 'app.js: nút xếp phải thoát đổi chỗ tay, gửi lệnh arrange rồi cất Cài đặt')

for (const tone of choice('tone')) assert(css.includes(`[data-tone=${tone}]`), `thiếu tông màu ${tone}`)
for (const office of choice('office')) assert(css.includes(`[data-office=${office}]`), `thiếu kiểu phòng ${office}`)

console.log(`ui ok: ${drawn} hình, ${Object.keys(TOOLS).length} món, ${Object.keys(BOSSES).length} sếp, ${Object.keys(STYLES).length} kiểu nhân viên, ${frames.size} chuyển động`)
