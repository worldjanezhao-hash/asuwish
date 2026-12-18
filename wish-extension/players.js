const playerNames={cd:'珍珠银 CD',mp3:'银白方屏 MP3',tape:'透明磁带机'};
const starSticker='<img src="star-sticker.svg?v=f61a9e9019f1" alt="" draggable="false">';

// Unlocks follow the highest balance in the current ledger, including day zero.
function peakProgress(wish, rows=wish?.entries||[]){
  if (!wish?.goal) return 0;
  let balance=wish.initial||0, peak=balance;
  for (const row of rows) {
    balance+=row.amount;
    peak=Math.max(peak,balance);
  }
  return peak/wish.goal;
}

function playerMarkup(style='cd',percent=0){
 const p=Math.max(0,Math.min(100,percent));
 const common='<span class="hardware-brand">ASUWISH</span><span class="device-sticker">'+starSticker+'</span>';
 if(style==='mp3')return '<img class="mp3-preview" src="mp3-preview.webp?v=b9472ec41a6d" alt="" draggable="false">';
 if(style==='tape')return `<div class="player tape" style="--p:${p}">${common}<div class="tape-label"><span>SIDE A / MY WISH</span><b>GOOD THINGS TAKE TIME</b></div><div class="tape-window"><div class="reel left" style="--roll:${47-p*.21}px"><i>✦</i></div><div class="tape-path"></div><div class="reel right" style="--roll:${26+p*.21}px"><i>✦</i></div></div><div class="tape-controls">◁　Ⅱ　▷ <b>${Math.round(p)}%</b></div><span class="screw one"></span><span class="screw two"></span><span class="screw three"></span><span class="screw four"></span></div>`;
 return '<img class="cd-preview" src="cd-preview.webp?v=e9bbdd3bb04c" alt="" draggable="false">';
}
