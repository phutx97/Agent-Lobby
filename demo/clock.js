/* Đồng hồ ảo, nạp trước mọi script của trang. Trang chỉ nhích khi record.py gọi __step(ms): hẹn giờ, Date và chuyển động
   đều theo đồng hồ này, nên chụp một khung lâu bao nhiêu thì hình ra vẫn đều nhịp. Math.random có hạt giống: lần quay nào cũng như nhau. */
(() => {
  const RealDate = Date, realTimeout = setTimeout.bind(window)
  const T0 = new RealDate(2026, 0, 5, 9, 11).getTime() // buổi sáng, trời nắng
  let now = 0, last = 0, seed = 7
  const timers = new Map()
  window.__errors = []
  window.__sent = [] // mọi lệnh trang gửi về Python: giữ lại đây, không tới agent thật
  window.__hooks = new Set() // hàm chạy mỗi khung, nhận mốc giờ ảo
  addEventListener('error', e => __errors.push(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`))
  addEventListener('unhandledrejection', e => __errors.push('promise: ' + (e.reason && e.reason.message || e.reason)))

  window.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(T0 + now) } static now() { return T0 + now } }
  Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const add = (fn, ms, args, loop) => { timers.set(++last, { fn, args, at: now + Math.max(0, +ms || 0), every: loop && Math.max(1, +ms || 0) }); return last }
  window.setTimeout = (fn, ms, ...args) => add(fn, ms, args)
  // idleLife tự chọn ngẫu nhiên ai đi đâu: kịch bản tự gọi từng chuyến, khỏi để chuyến lạ chen vào
  window.setInterval = (fn, ms, ...args) => fn.name === 'idleLife' ? 0 : add(fn, ms, args, true)
  window.clearTimeout = window.clearInterval = id => { timers.delete(id) }

  const handler = window.__handler = window.webkit.messageHandlers.lobby
  const keep = text => { const m = JSON.parse(text); __sent.push(m); if (window.__reply) add(() => __reply(m), 60, []) }
  handler.postMessage = keep
  if (window.webkit.messageHandlers.lobby.postMessage !== keep) throw new Error('Không chặn được lệnh gửi ra ngoài')

  const born = new WeakMap(), breathe = () => new Promise(done => realTimeout(done, 0))
  window.__step = async ms => {
    const end = now + ms
    for (;;) {
      let id = 0, next = null
      for (const [k, t] of timers) if (t.at <= end && (!next || t.at < next.at)) { id = k; next = t }
      if (!next) break
      now = Math.max(now, next.at)
      next.every ? next.at += next.every : timers.delete(id)
      try { next.fn(...next.args) } catch (e) { __errors.push(e.message) }
      await null
    }
    now = end
    // chuyển động chạy một lần: đặt đúng mốc theo giờ ảo. Chuyển động lặp mãi: dừng lại, bộ nhịp của app tự nhích.
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { a.pause(); a.currentTime = 0; born.set(a, now) }
      const t = a.effect.getComputedTiming()
      if (t.iterations === Infinity || a.playState === 'finished') continue
      if (now - born.get(a) >= t.endTime) a.finish()
      else a.currentTime = now - born.get(a)
    }
    for (const f of [...__hooks]) f(now)
    await breathe()
  }
  window.__now = () => now
})()
