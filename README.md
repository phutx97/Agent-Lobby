# Agent Lobby

Phòng làm việc của các agent AI đang chạy trên máy (Ubuntu GNOME). Mỗi session là một nhân viên, bạn là sếp.

![Sếp xuống tận bàn ra đòn, nhân viên viết xong tài liệu thì đi in](demo/agent-lobby-demo.gif)

Video đầy đủ 58 giây: [demo/agent-lobby-demo.mp4](demo/agent-lobby-demo.mp4).

```
./install.sh            # cài hoặc cập nhật
./install.sh --remove   # gỡ
python3 -m unittest     # test logic
node test_ui.js         # test hình vẽ, bảng đồ nghề, lời sếp, CSS
./voice-setup.sh        # cài bộ nhận giọng nói (tuỳ chọn, xem mục Giọng nói)
./snap.py kich-ban.js   # chạy giao diện ngầm với nhân viên giả, chụp ảnh từng bước (xem đầu file)
demo/record.py          # quay lại video demo và ảnh động trong demo/ (cần ffmpeg, mất hơn 1 phút)
```

Cần có: Ubuntu 22.04 GNOME (mới chạy thử trên đúng bản này), các gói `python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.0 gir1.2-ayatanaappindicator3-0.1`, và Orca đã bật CLI
(`~/.config/orca/linux-orca-cli-shim/orca`). Không có Orca thì phòng vẫn hiện các session Claude Code đang chạy nhưng chỉ để xem. `test_ui.js` cần Node. Giọng nói cần thêm
`pulseaudio-utils` và `pip`.

`harness/` chạy app thật trong một GNOME Shell không màn hình (có GPU, tray, thông báo) để bấm thử, chụp ảnh và đo CPU mà không đụng
phòng đang mở. Mọi lệnh Orca không chỉ-đọc bị chặn, state nằm riêng trong `/tmp/lobbytest`. Các script trỏ cứng vào thư mục đó:

```
cp -r harness /tmp/lobbytest && /tmp/lobbytest/up.sh    # bật (khoảng 25 giây); down.sh để tắt
/tmp/lobbytest/reload.sh [--real]                       # nạp lại UI với nhân viên giả, --real là agent thật (chỉ đọc)
/tmp/lobbytest/js.sh '<code>' · shot.sh out.png -w · click.sh -s '<selector>' · cpu.sh <nhãn> [giây]
```

Biến môi trường cho `up.sh --restart`: `AGENT_LOBBY_MIC=<nguồn>` chọn nguồn thu, `LOBBY_PICK=<thư mục>` trả thẳng thư mục đó thay cho hộp thoại chọn,
`LOBBY_ALLOW_ADD=<thư mục>` cho riêng lệnh `orca repo add` của thư mục đó chạy thật (thử xong nhớ gỡ khỏi Orca),
`LOBBY_ALLOW_LAUNCH=<thư mục>` cho riêng lệnh `orca agent launch` vào thư mục đó chạy thật (mở một session thật, tốn token).

- `agents.py`: đọc `orca agent list` và `~/.claude/sessions`, xếp chỗ, soạn lời sếp. Lời mẫu nằm ở `boss_prompt`, `POLITE`.
- `agent_lobby.py`: icon, thông báo, cửa sổ, gửi lệnh qua `orca agent send`.
- `ui/art.js`: hình vẽ, biểu cảm (`FACE`), đồ nghề (`TOOLS`), tính cách sếp (`BOSSES`), kiểu vẽ nhân viên (`STYLES`).
- `ui/app.js`: giao diện, lời nhân viên (`SAY`), lời sếp theo tính cách (`LINES`), các lựa chọn trong Cài đặt (`CHOICES`).
- `ui/style.css`: tông màu là các khối `[data-tone=…]`, kiểu phòng là `[data-office=…]`.
- Thêm một món đồ: `TOOLS` + `HIT` + `MARK` trong `art.js`, `.s-<món>` và `.held-<món>` trong `style.css`, rồi treo vào `tools` của một sếp (6 hoặc 8 món). Thêm tính cách: `BOSSES` + `LINES`.
- systemd `agent-lobby.path` bật app khi `~/.claude/sessions` thay đổi.

- Cài đặt lưu ở `~/.config/agent-lobby/settings.json`.
- Lời mẫu gửi cho agent không được chứa từ ra lệnh git/deploy: tin gửi từ phòng là tin của sếp trong session đó, công cụ canh lệnh git của session (nếu có) sẽ hiểu là sếp ra lệnh. `test_agents.py` canh việc này.
- CSP chặn `style="…"` viết trong thẻ, kể cả qua `innerHTML`. Hình vẽ ghi `data-css="…"`, `app.js` gắn lại bằng CSSOM.
- CPU: WebKitGTK vẽ lại cả vùng bàn cho mỗi khung hình. Hai luật giữ phòng nhẹ (60 hình/giây tốn trọn một nhân, hiện còn khoảng một phần tư):
  hoa văn nền phải là ô nhỏ lặp lại, không dùng gradient phủ cả mảng; chuyển động lặp mãi do bộ nhịp đầu `app.js` nhích 12 lần mỗi giây.
  Đo: `systemctl --user show agent-lobby.service -p CPUUsageNSec` hai lần cách nhau 10 giây, lúc phòng đang mở.
- Context: `ctx` của mỗi nhân viên là phần trăm context session đó đã dùng. Số token lấy từ transcript của Claude Code
  (`~/.claude/projects/*/<session>.jsonl`, lượt gọi gần nhất), kích thước cửa sổ lấy từ báo cáo Claude Code gửi Orca
  (`~/.config/orca/agent-session-domain.db`, chỉ đọc; không đọc được thì dùng 200k). Vòng context trong Orca cũng là
  số này nhưng chỉ cập nhật cuối lượt. Từ 30% mặt bắt đầu phờ, từ 50% bàn hiện vòng số; bấm vòng là gửi `/compact`
  nguyên văn. Sau khi bấm, vòng khoá tới khi transcript có dấu compact mới (hoặc 10 phút mà session không chạy gì).
  Agent không phải Claude chưa có số này.
- Model: bảng trò chuyện có ô chọn model. Model hiện tại đọc từ transcript (câu trả lời gần nhất, hoặc lệnh đổi model
  vừa nhận); danh sách lấy từ `orca agent models --agent claude`. Đổi model là gửi `/model <id>` nguyên văn, session
  đang dở lượt thì xếp hàng. Ô chọn model của riêng Orca không đổi theo.
- Bảng trò chuyện (`#talk`): bấm vào một nhân viên là mở, cùng kiểu tấm trượt với Cài đặt (`.sheet`), không dồn sàn. Gõ lệnh rồi Enter là gửi thẳng cho người đó (Shift+Enter xuống dòng); lệnh cho người đang làm vào thẳng lượt đang chạy như gõ trong chat của session (`orca agent send --now`), session tự chia việc; tick "Xếp sau việc đang làm" thì lệnh mới chờ hết lượt. Người không bận thì có nút "Duyệt, làm tiếp". Ra đòn và giục nhanh nằm ở thẻ bàn trên sàn. Đóng bằng nút Đóng, bấm nền mờ hoặc Esc. "Đổi tên, đổi chỗ" mở Cài đặt đè lên, đóng Cài đặt là về lại bảng.
- Giọng nói (`voice.py`, `voice_stt.py`): cài một lần bằng `./voice-setup.sh` (khoảng 125 MB trong `~/.local/share/agent-lobby-voice`, gỡ bằng cách xoá thư mục đó; `install.sh --remove` không đụng tới). Trong bảng trò chuyện bấm "Nói", nói xong bấm "Dừng" (tự dừng sau 60 giây): chữ nối vào ô ra lệnh, không tự gửi, sửa rồi Enter. Chữ ra viết thường, không dấu câu. Đóng bảng, sang người khác hay mở Cài đặt giữa chừng là bỏ bản thu. Chép lời chạy ngay tại máy, âm thanh không đi đâu; bản thu nằm trong RAM (`$XDG_RUNTIME_DIR`) và bị xoá ngay. App chết giữa lúc thu thì máy thu dừng theo, bản thu sót bị dọn ở lần mở sau. Nhiều micro thì chọn bằng biến môi trường `AGENT_LOBBY_MIC=<tên nguồn>` (xem `pactl list sources short`).
- Tuyển nhân viên (`#hire`): ô "Làm ở dự án" liệt kê các chỗ làm của `orca worktree ps`. Mục cuối "Thư mục khác…" mở hộp thoại chọn thư mục của máy.
  Tới lúc bấm "Nhận vào làm" app mới đưa thư mục vào Orca (`orca repo add --path … --kind git|folder`, có `.git` thì là git) rồi mở agent ở
  checkout chính (`id:<repo-id>::<đường dẫn>`). Python chỉ nhận thư mục vừa được chọn trong hộp thoại, trang không tự đưa đường dẫn khác vào được.
  Gỡ một dự án khỏi Orca: `orca project setups` để lấy id, rồi `orca project setup-delete --setup <id>`.
- Cửa sổ hẹp (ghim nửa màn hình): tường trên tự co bằng các khối `@media` cuối `style.css`. Từ 1188px cửa sổ trời nhỏ dần, từ 1040px ẩn hẳn,
  từ 899px ẩn đồng hồ. Cửa sổ không thu hẹp dưới 740px (`set_size_request` trên WebView): hẹp hơn thì ba nút góc phải bị cắt.
  Giữ số này nhỏ hơn nửa màn hình, lớn hơn là hết ghim cửa sổ sang nửa màn hình được.
- Bảng tên sếp: tấm bảng dựng trên bàn sếp (`#boss-name`), chữ lấy từ `bossName` trong Cài đặt, để trống thì ghi "Sếp". Tối đa 20 ký tự; tên dài thì bảng nở sang trái.
- Quầy nước (`#pantry`): cây nước và máy pha cafe, giữ ô góc phải hàng đầu của sàn, kê sát chân tường ngay dưới đồng hồ. Người đang làm (máy đang chạy việc) thỉnh thoảng rời bàn ra quầy: lấy cafe thì cầm cốc đi, chờ máy rót, bưng về nhấp 6 giây; uống nước thì rót cốc giấy, uống tại chỗ. Quầy mỗi lúc một người; mới nhận việc dưới 30 giây chưa đi; mỗi người cách ít nhất 2 phút mới đi lần nữa. Xong việc, bị sếp gọi hoặc đổi trạng thái giữa chừng thì về bàn ngay. Tắt cùng công tắc "Trò vui".
- Máy photocopy (`#copier`): giữ ô góc trái hàng đầu của sàn. Người làm việc giấy tờ (spec, mockup, tài liệu) vừa xong thì ra máy in, cầm xấp giấy về bàn, giơ lên báo sếp tới khi sếp xem; máy mỗi lúc một người, người sau chờ tại bàn. Sếp gọi hoặc đổi trạng thái giữa chừng thì về bàn ngay. Tắt cùng công tắc "Trò vui".
- Đi tám: phải có ít nhất hai người rảnh (một người đi, một người nghe). Còn một người rảnh thì ngồi yên, không hoá rắn một mình.
- Đồng hồ treo tường (`#clock`): đồng hồ kim chạy theo giờ máy, kim giây nhích từng giây; rê chuột hiện giờ bằng số. Ba nút Ẩn, Cài đặt, Tắt hẳn xếp dọc bên phải đồng hồ.
- Cửa sổ (`#window`): cảnh = buổi × mùa × trời, tính thẳng từ giờ máy (`sceneAt` trong `app.js`), không lưu gì. Mỗi giờ là một ngày gồm 6 buổi, 10 phút một buổi (bình minh, sáng, trưa, chiều, hoàng hôn, đêm); mỗi giờ một mùa (xuân, hạ, thu, đông nối nhau); cứ 5 phút trời đổi một kiểu (nắng, mây, mưa, gió, bão, tuyết) theo kịch bản 12 nhịp của mùa đó (`SKIES` trong `art.js`). Mùa đông bão thành bão tuyết. Đổi nhịp: sửa `PHASE_MIN`, `SKY_MIN`.
- Sếp tưởng tượng: lúc ngồi không, sếp thỉnh thoảng hiện bong bóng suy nghĩ nhắm một người đang rảnh (nhóm lời `dream`) hoặc đang làm (`plot`), kèm hình món đồ. Mỗi tính cách một bộ câu, món phải nằm trên tường của chính sếp đó. Chỉ là nghĩ: không ra đòn, không gửi gì tới agent. Tắt cùng công tắc "Trò vui".
- Cài đặt: tấm trượt từ phải, phủ 94% cửa sổ (`.sheet`), có nền mờ; nằm đè lên trên nên không dồn bố cục văn phòng. Bấm "Đổi chỗ" thì tấm tự cất, lời nhắc nổi trên đầu sàn, chọn ghế xong tấm mở lại.
- Xếp theo dự án: nút trong Cài đặt, mục Nhân viên. Bấm một lần là người cùng dự án ngồi các ghế liền nhau (`Staff.arrange`): dự án đông ngồi trước, bằng nhau thì theo tên, người không có dự án ngồi cuối. Không tự xếp về sau: người mới vẫn vào ghế trống đầu tiên, vẫn đổi chỗ tay được.
- Icon: nút và tiêu đề ghi `data-ico="tên"` trong `index.html`, hình lấy từ `ICON` trong `art.js`.

Session mở ngoài Orca chỉ xem được trạng thái. Font Patrick Hand theo giấy phép OFL (`ui/fonts/OFL.txt`).

Giấy phép: MIT, xem `LICENSE`.
