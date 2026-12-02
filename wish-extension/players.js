const playerNames={cd:'珍珠银 CD',mp3:'方屏贴纸 MP3',tape:'透明磁带机'};
function playerMarkup(style='cd',percent=0){
 const p=Math.max(0,Math.min(100,percent));
 const common='<span class="hardware-brand">ASUWISH</span><span class="device-sticker">✳</span><span class="device-charm">☆</span>';
 if(style==='mp3')return `<div class="player mp3" style="--p:${p}">${common}<div class="mp3-screen"><span>NOW SAVING</span><div class="album-art">✳</div><b>${Math.round(p)}%</b><i class="equalizer">▂ ▅ ▃ ▆ ▂</i></div><div class="click-wheel"><span>MENU</span><span>◁</span><span>▷</span><span>Ⅱ</span><div>＋</div></div><span class="device-label">MY LITTLE WISH</span></div>`;
 if(style==='tape')return `<div class="player tape" style="--p:${p}">${common}<div class="tape-label"><span>SIDE A / MY WISH</span><b>GOOD THINGS TAKE TIME</b></div><div class="tape-window"><div class="reel left" style="--roll:${47-p*.21}px"><i>✦</i></div><div class="tape-path"></div><div class="reel right" style="--roll:${26+p*.21}px"><i>✦</i></div></div><div class="tape-controls">◁　Ⅱ　▷ <b>${Math.round(p)}%</b></div><span class="screw one"></span><span class="screw two"></span><span class="screw three"></span><span class="screw four"></span></div>`;
 return `<div class="player cd" style="--p:${p}">${common}<div class="disc"><div class="disc-center"></div></div><div class="cd-shell"></div><div class="lcd"><span>SAVING TRACK</span><b>${Math.round(p)}<small>%</small></b></div><div class="cd-controls"><span>◁</span><strong>＋</strong><span>▷</span></div><span class="device-label">PORTABLE WISH PLAYER</span></div>`;
}
