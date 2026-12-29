#!/bin/bash
# click.sh <x> <y>           click thật (Clutter virtual pointer) tại toạ độ màn hình ảo 1600x1000
# click.sh -p <x> <y>        toạ độ trong trang (CSS px, gốc là góc trên trái của trang)
# click.sh -s '<selector>'   cuộn tới rồi click giữa phần tử
# click.sh tray              click icon lobby trên thanh trên cùng
# NOCLICK=1 click.sh ...     chỉ rê chuột tới đó (để thử :hover)
T=/tmp/lobbytest
case "$1" in
  tray)
    XY="let k=Object.keys(Main.panel.statusArea).find(k=>k.startsWith('appindicator')); let b=Main.panel.statusArea[k]; let [x,y]=b.get_transformed_position(); x+=b.width/2; y+=b.height/2;" ;;
  -p|-s)
    if [ "$1" = -s ]; then
      sel=$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$2")
      pt=$($T/js.sh "(()=>{const n=document.querySelector($sel); if(!n) return null; n.scrollIntoView({block:'nearest'}); const r=n.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2, innerWidth, innerHeight]})()") || { echo "$pt" >&2; exit 1; }
    else
      pt=$($T/js.sh "[$2, $3, innerWidth, innerHeight]") || { echo "$pt" >&2; exit 1; }
    fi
    [ "$pt" = null ] && { echo "ERROR: không thấy phần tử $2" >&2; exit 1; }
    read -r px py iw ih <<<"$(echo "$pt" | tr -d '[]' | tr ',' ' ')"
    # trang nằm dưới thanh tiêu đề của cửa sổ: lệch dọc = cao khung - cao trang
    XY="let r=global.get_window_actors().map(a=>a.meta_window).find(w=>w.title=='Agent Lobby').get_frame_rect(); let x=r.x+(r.width-$iw)/2+$px, y=r.y+(r.height-$ih)+$py;" ;;
  *)
    XY="let x=${1:?click.sh <x> <y>},y=${2:?click.sh <x> <y>};" ;;
esac
VD="if(!global._vd) global._vd=imports.gi.Clutter.get_default_backend().get_default_seat().create_virtual_device(imports.gi.Clutter.InputDeviceType.POINTER_DEVICE); let t=imports.gi.GLib.get_monotonic_time();"
# rê chuột trước, chờ một nhịp cho compositor nhận con trỏ, rồi mới bấm: bấm chung một lượt thì cú đầu hay trượt
at=$($T/ev.sh "$XY $VD global._vd.notify_absolute_motion(t,x,y); [Math.round(x),Math.round(y)].join()") || exit 1
sleep 0.12
[ -n "$NOCLICK" ] || $T/ev.sh "$VD global._vd.notify_button(t,1,1); global._vd.notify_button(t+60000,1,0); 1" >/dev/null
echo "$at" | sed -nE "s/.*'\"?([0-9,-]+)\"?'.*/\1/p"
