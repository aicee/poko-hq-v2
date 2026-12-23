// Poko HQ • Office routines. Coordinates are whole pixels on a 320 × 112 grid.
// The room is cached once. Only sprites and the props in front of them are redrawn.
export const duration = 52000;

export function createOffice(canvas,night=false) {
  const width = canvas.width = 320, height = canvas.height = 112;
  const room = document.createElement('canvas');
  room.width = width;
  room.height = height;
  let ctx = room.getContext('2d', {alpha:false});
  const paper='#fff5dc', warm='#eee3ca', gold='#d7b57a', sun='#f5d99d', honey='#feedba';
  const oak='#a38360', edge='#88745c', wood='#bd9e74', light='#e1cfaa', trim='#c4ad89';
  const umber='#6b5745', tan='#d0a77d', fur='#b48862', cocoa='#906c50', cream='#eccdac';
  const leaf='#788d62', lime='#a4b383', fir='#526247', moss='#6b7951', pale='#bdc4a5';
  const mint='#c5d3b3', cheek='#d8ab8a', face='#eee9c4', aqua='#92a994', sky='#c8d8cc';
  const terra='#bd8e69', rust='#b9845e', peach='#d2a27c', tea='#596e5b', blue='#8b9e98';
  const rect=(x,y,w,h,c)=>{
    ctx.fillStyle=c;
    ctx.fillRect(x,y,w,h);
  };
  const dot=(x,y,c)=>rect(x,y,1,1,c);
  function box(x,y,w,h,c,n=1) {
    rect(x+n,y,w-2*n,h,c);
    rect(x,y+n,w,h-2*n,c);
  }
  function shade(x,y,w,h=3) { box(x,y,w,h,'#bca584',1); }
  function sprite(x,y,rows,key,flip=false) {
    rows.forEach((row,j)=>{
      for(let i=0;i<row.length;i++) {
        const ink=key[row[i]];
        if(ink) dot(x+(flip?row.length-1-i:i),y+j,ink);
      }
    });
  }
  function diamond(x,y,r,c){
    for(let i=-r;i<=r;i++){
      const d=r-Math.abs(i);
      rect(x-d,y+i,d*2+1,1,c);
    }
  }
  function carpet(x,y,w,h,base,band,accent) {
    for(let j=2;j<h-1;j+=3) {
      rect(x-2,y+j,2,1,base);
      rect(x+w,y+j,2,1,base);
    }
    rect(x,y,w,h,band);
    rect(x+1,y+1,w-2,h-2,base);
    rect(x+3,y+3,w-6,h-6,band);
    rect(x+4,y+4,w-8,h-8,base);
    for(const i of [x+4,x+w-5])for(const j of [y+4,y+h-5]){
      diamond(i,j,2,band);
      dot(i,j,accent);
    }
    for(const j of [y+3,y+h-4]){
      for(let i=x+w/2-8;i<=x+w/2+8;i+=8){
        diamond(i,j,2,base);
        diamond(i,j,1,accent);
      }
    }
  }
  // Back wall, stepped cutaway at each side and a staggered oak floor.
  function shell(){
    rect(0,0,width,height,warm);
    rect(0,0,width,2,oak);
    rect(0,2,width,2,trim);
    rect(0,4,width,1,light);
    for(let x=10;x<width;x+=50){
      rect(x,5,1,23,'#e4d6b8');
      rect(x+1,5,1,23,'#f6e8c7');
    }
    rect(0,26,width,2,light);
    rect(0,28,width,2,'#a38e70');
    rect(0,30,width,2,trim);
    rect(0,32,width,80,'#d7c5a6');
    for(let j=0;j<10;j++){
      const y=32+j*8;
      rect(0,y+7,width,1,'#c9b99b');
      for(let x=(j%2)*16-32;x<width;x+=32){
        rect(x,y,1,7,'#c9b99b');
        rect(x+1,y,31,1,'#e1cfaa');
        const k=((x+64)/16*7+j*3)%13;
        if(k%3===0)rect(x+k+4,y+3,5,1,'#c9b99b');
        if(k%4===0)rect(x+18-k,y+5,8,1,'#e1cfaa');
      }
    }
    rect(0,32,width,2,'#c5b494');
    for(let side=0;side<2;side++){
      ctx.save();
      if(side){ctx.translate(width,0);ctx.scale(-1,1);}
      for(let i=0;i<6;i++){
        rect(i*2,0,2,44-2*i,'#e4d6b8');
        rect(i*2,10-2*i,2,3,oak);
        rect(i*2,13-2*i,2,2,trim);
        rect(i*2,38-2*i,2,2,oak);
        rect(i*2,40-2*i,2,2,wood);
        rect(i*2,42-2*i,2,2,'#c5b494');
      }
      rect(0,14,3,98,'#a38e70');
      rect(3,40,2,70,trim);
      rect(5,43,2,66,'#c5b494');
      rect(0,107,136,5,oak);
      rect(1,107,134,2,light);
      rect(1,109,134,1,wood);
      for(let i=0;i<4;i++){
        rect(3+2*i,99+2*i,2,10-2*i,oak);
        rect(4+2*i,99+2*i,2,2,light);
      }
      rect(132,104,5,8,edge);rect(133,105,3,4,trim);
      ctx.restore();
    }
    carpet(139,96,42,15,'#d2a27c',rust,'#f6eace');
    rect(137,109,46,3,trim);rect(137,109,46,1,edge);
    // A window-shaped patch of afternoon light on the floor.
    ctx.save();ctx.globalAlpha=night ? .09 : .36;
    for(let j=0;j<24;j++){
      if(j===10||j===11)continue;
      const x=46+Math.floor(j/3);
      const beam=night?'#abcfff':honey;
      rect(x,34+j,16,1,beam);rect(x+19,34+j,16,1,beam);
    }
    ctx.restore();
  }
  function windowView(x){
    rect(x-3,5,52,2,edge);
    rect(x,6,46,22,oak);
    rect(x+1,7,44,20,paper);
    rect(x+3,8,40,18,night?'#283655':sky);
    if(!night){
      box(x+30,10,7,7,'#f3deb0',2);
      rect(x+8,12,8,1,'#f6e8c7');rect(x+10,11,4,1,'#f6e8c7');
    }
    for(let i=0;i<40;i+=2){
      const h=[5,7,8,8,7,7,6,6,5,4,4,5,6,8,8,9,9,8,6,6][i/2];
      rect(x+3+i,26-h,2,h,'#9caf97');
      rect(x+3+i,26-Math.max(2,h-3),2,Math.max(2,h-3),'#809c86');
    }
    rect(x+22,7,2,20,paper);rect(x+2,16,42,1,paper);
    for(const i of [x-2,x+42]){
      rect(i,6,6,20,'#97aa89');
      rect(i+1,6,4,19,'#b8c0a1');
      rect(i+3,8,1,16,'#a3ad8c');
      rect(i,18,6,2,leaf);
    }
    rect(x-3,27,52,2,'#ad9676');rect(x-3,26,52,1,light);
  }
  function plant(x,y,small=false) {
    ctx.save();
    ctx.translate(x,y);
    if(small){
      box(-4,-5,8,5,terra);rect(-3,-3,4,2,peach);rect(-5,-6,10,2,rust);
      rect(-1,-12,2,6,moss);box(-6,-12,5,4,leaf);
      box(1,-11,5,4,lime);box(-2,-15,4,5,'#97aa89');
    }else{
      shade(-9,-2,18,4);
      box(-6,-9,12,9,cocoa,2);box(-5,-9,10,8,terra,1);rect(-4,-7,3,5,peach);
      rect(-7,-11,14,3,rust);rect(-6,-11,11,1,'#d2a27c');
      rect(-1,-23,2,12,moss);
      for(const [xx,yy,w,h,c] of [[-9,-20,7,6,moss],[2,-21,7,7,leaf],[-4,-27,7,9,leaf],[-8,-24,6,5,lime],[2,-25,6,6,'#94a374'],[-5,-20,9,6,'#94a374'],[-10,-16,7,4,leaf],[1,-17,8,5,moss],[-3,-22,6,5,lime]]){
        box(xx,yy,w,h,c);
        rect(xx+1,yy,w-3,1,'#b8c0a1');
      }
    }
    ctx.restore();
  }
  function frame(x,y){
    rect(x,y,16,15,edge);rect(x+1,y+1,14,13,wood);rect(x+2,y+2,12,11,paper);
    rect(x+7,y+7,2,4,leaf);rect(x+4,y+6,4,3,lime);rect(x+8,y+4,4,4,leaf);dot(x+8,y+4,paper);
  }
  function bookcase(x,y,w){
    shade(x-1,y+31,w+3,4);
    rect(x,y,w,33,edge);rect(x+1,y+1,w-2,30,wood);
    rect(x-1,y-1,w+2,3,oak);rect(x,y-1,w,1,light);
    for(let row=0;row<2;row++){
      const b=y+15+row*14;
      rect(x+3,b-12,w-6,12,'#91745a');
      rect(x+3,b-10,w-6,10,'#b99a76');
      const colors=[leaf,terra,blue,'#f6e8c7',gold,aqua];
      for(let i=0;i<6;i++){
        const xx=x+4+i*4+row*14,hh=7+(i*3+row)%4;
        rect(xx,b-hh,3,hh,colors[(i+row*2)%6]);
        rect(xx,b-hh+2,2,1,light);
      }
      const bx=x+(row===0?30:4);
      rect(bx,b-8,12,8,light);rect(bx,b-8,12,2,trim);rect(bx+4,b-5,4,1,edge);
      rect(x+1,b,w-2,1,'#d5b88a');rect(x+1,b+1,w-2,2,oak);
    }
  }
  function lamp(){
    rect(159,0,2,10,edge);rect(154,9,12,3,'#b89563');
    rect(151,12,18,4,gold);rect(149,15,22,2,gold);
    rect(151,17,18,2,sun);rect(157,19,6,2,paper);
    ctx.save();ctx.globalAlpha=.41;
    for(let j=0;j<29;j++){
      const d=9+Math.floor(j*.52);
      rect(160-d,19+j,d*2,1,honey);
    }
    ctx.restore();
  }
  function couch(x,y) {
    carpet(x-8,y+15,60,22,'#bdc4a5','#9daa87',paper);
    shade(x,y+22,45,4);
    for(const xx of [x+4,x+37])rect(xx,y+20,4,5,edge);
    box(x,y,45,22,cocoa,3);
    box(x+1,y+1,43,20,'#c79574',2);
    for(const xx of [x+5,x+23]){
      box(xx,y+2,17,9,cheek);
      rect(xx+2,y+2,13,1,cream);
      box(xx,y+12,17,6,'#e2c6a8');
      rect(xx+1,y+17,15,1,peach);
    }
    for(const xx of [x,x+40]){
      box(xx,y+7,5,14,rust);
      rect(xx+1,y+8,3,9,cheek);
    }
    box(x+8,y+6,9,9,leaf);box(x+9,y+6,7,8,pale);diamond(x+12,y+10,2,face);
    rect(x+30,y+7,7,13,'#f6e6bc');
    rect(x+32,y+7,1,13,wood);rect(x+35,y+7,1,13,wood);
    for(let i=30;i<37;i+=2)rect(x+i,y+20,1,2,'#f6e6bc');
    // Low tea table and open book.
    shade(x+16,y+31,18,4);rect(x+23,y+25,4,8,edge);
    box(x+14,y+21,22,10,oak,3);box(x+14,y+19,22,10,wood,3);
    box(x+15,y+19,20,8,light,2);
    rect(x+18,y+21,12,6,oak);rect(x+18,y+20,12,6,paper);
    rect(x+24,y+20,1,6,trim);
    for(let i=0;i<2;i++){rect(x+19,y+22+i*2,4,1,trim);rect(x+26,y+22+i*2,3,1,trim);}
  }
  function bed(x,y){
    shade(x-18,y-2,36,5);
    box(x-19,y-15,38,16,'#b9a087',4);
    box(x-18,y-15,36,14,'#d2b59b',3);
    box(x-16,y-14,32,12,'#f6e8c7',3);
    box(x-14,y-13,28,10,'#e2c6a8',3);
    for(const k of [-16,12])rect(x+k,y-6,4,2,'#f6e8c7');
    const bx=x-13;
    shade(bx-6,y-22,12,4);
    box(bx-6,y-27,12,7,leaf,2);box(bx-5,y-27,10,5,mint);
    box(bx-4,y-26,8,3,blue);rect(bx-3,y-26,3,1,sky);
  }
  function letterCabinet(x,y) {
    shade(x,y+18,28,4);
    rect(x,y+5,28,15,edge);
    for(let j=0;j<2;j++){
      rect(x+1,y+8+j*6,26,5,wood);rect(x+11,y+9+j*6,6,1,edge);
    }
    rect(x-1,y,30,8,oak);rect(x-1,y,30,6,light);
    plant(x+6,y+4,true);
    rect(x+14,y,11,5,terra);rect(x+15,y-2,11,6,paper);
    for(let i=0;i<4;i++){dot(x+15+i,y-2+i,trim);dot(x+25-i,y-2+i,trim);}
    rect(x+19,y+1,3,2,terra);
  }
  function furnishings(){
    windowView(43);plant(23,48);
    rect(104,10,13,14,trim);rect(105,12,11,11,paper);rect(104,10,13,3,terra);
    for(let j=0;j<2;j++)for(let i=0;i<3;i++)rect(106+i*3,15+j*4,2,2,i===1&&j===1?terra:lime);
    frame(200,8);
    bookcase(235,12,46);
    plant(299,47);
    // Pair of books stacked on the high shelf, and a trailing vine.
    rect(264,8,12,3,moss);rect(264,9,11,1,paper);rect(262,6,13,2,terra);
    box(239,6,8,5,terra);rect(238,6,10,2,rust);
    for(const [x,y] of [[239,4],[243,3],[247,5],[247,8],[249,11],[248,14],[250,17]]){
      box(x,y,4,4,leaf);rect(x,y,3,2,lime);
    }
    carpet(116,36,88,39,pale,'#9daa87',face);
    lamp();
    bed(64,93);
    letterCabinet(12,72);
    couch(241,62);
    plant(301,98);
    // Poko's chair, tucked behind the writing desk.
    box(145,32,16,15,edge,2);box(146,33,14,10,terra,2);
    box(147,34,12,7,cheek);rect(146,44,14,4,wood);
    rect(151,49,4,12,edge);rect(146,60,14,2,edge);
    rect(142,49,22,3,edge);
  }
  function desk(t) {
    // Draw over the seated sprite so the character can walk out from behind it.
    rect(130,65,60,3,'#9daa87');
    for(const x of [130,177]){
      rect(x,53,13,13,edge);
      for(let j=0;j<2;j++){
        rect(x+1,55+j*5,11,4,wood);
        rect(x+5,56+j*5,3,1,edge);
      }
      rect(x,66,3,1,edge);rect(x+10,66,3,1,edge);
    }
    rect(128,47,64,10,oak);rect(128,46,64,8,gold);
    rect(128,46,64,1,light);rect(128,54,64,1,'#e7d5ac');
    rect(128,56,64,1,edge);rect(132,49,11,4,oak);
    rect(132,47,11,5,'#f6eace');rect(132,45,11,3,terra);
    rect(134,45,1,3,cream);rect(137,46,4,1,light);
    if(night ? t<2000||t>=49000 : t<1667||(t>=16833&&t<20000)||t>=48667) {
      // Typing paws just over the desk edge.
      const key=Math.floor(t/250)%2;
      rect(146,47,12,3,'#758774');rect(147,47,10,2,sky);
      for(const [x,dy] of [[146,key],[155,1-key]]){
        box(x,44+dy,4,4,leaf);rect(x+1,45+dy,2,2,lime);
      }
    }
    // Open laptop, reflecting the green walls.
    rect(159,39,18,12,tea);rect(160,40,16,10,aqua);
    rect(162,42,9,1,mint);rect(162,44,12,1,mint);rect(162,46,6,1,mint);
    if(t%1000<600)rect(169,46,2,1,'#f4ebbf');
    rect(157,51,22,2,'#758774');rect(165,51,6,1,pale);
    rect(182,47,6,5,wood);rect(181,46,6,5,paper);rect(187,47,2,3,paper);
    rect(182,46,4,1,cocoa);
    for(let i=0;i<2;i++){
      const k=Math.floor((t+i*800)%1800/450);
      if(k<3)rect(182+i*3+k%2,43-k*2,1,2,paper);
    }
  }
  shell();
  furnishings();
  ctx=canvas.getContext('2d',{alpha:false});
  ctx.imageSmoothingEnabled=false;
  const greens={o:leaf,g:lime,f:face,p:cheek,s:moss,h:'#aab989',d:fir,k:'#7c8056'};
  const front=[
    '..ooo........ooo..',
    '..ogo........ogo..',
    '..ogoooooooooogo..',
    '.oohhhhhhhhhhggoo.',
    '.ohgggggggggggggo.',
    'ooggffffffffffggoo',
    'oggffffffffffffggo',
    'oggfffdffffdfffggo',
    'oggfffdffffdfffggo',
    'oggppffffffffppggo',
    'ooggffffkkffffggoo',
    '.ooggffffffffggoo.',
    '...ooggggggggoo...',
    '.....oooooooo.....'
  ];
  const side=[
    '....ooo.....oo....',
    '....ogo.....og....',
    '...oogoogoooogo...',
    '..ohhhhhhhgggggo..',
    '.ohggggggggggggo..',
    '.ogggggggfffffggo.',
    '.oggggggffffffffo.',
    '.oggggggfffdffffo.',
    '.oggggggfffdffffo.',
    '.ogggggggppfffffo.',
    '..ogggggggfffkkgo.',
    '..oogggggggfffgo..',
    '....ooggggggggo...',
    '......oooooooo....'
  ];
  const back=[
    '..ooo........ooo..',
    '..ogo........ogo..',
    '..ogoooooooooogo..',
    '.oohhhhhhhhhhggoo.',
    '.ohgggggggggggggo.',
    'ooggggggggggggggoo',
    'oggggggggggggggggo',
    'oggggggggggggggggo',
    'oggggggggggggggggo',
    'oggggggggggggggggo',
    'ooggggggggggggggoo',
    '.ooggggggggggggoo.',
    '...ooggggggggoo...',
    '.....oooooooo.....'
  ];
  function poko(t,{x,y,dir,step,walking}){
    const profile=dir==='left'||dir==='right',flip=dir==='left';
    const bounce=walking?step%2:0;
    const blink=t%3700<120 && t>200;
    const happy=night ? t>=13500&&t<16000 : (t>=5600&&t<6600)||(t>=34500&&t<35500);
    const stride=walking?[0,1,0,-1][step]:0;
    if(y>50)box(x-7,y-2,14,3,x>119&&x<201&&y<76?'#9daa87':'#bca584');
    ctx.save();ctx.translate(x,y);
    if(flip)ctx.scale(-1,1);
    for(const sign of [-1,1]){
      const xx=sign*(profile?2+stride*2:3);
      const yy=stride===sign?-1:0;
      rect(xx-2,yy-4,4,4,moss);rect(xx-1,yy-4,3,3,lime);
    }
    ctx.translate(0,-bounce);
    box(-5,-10,10,8,leaf);
    if(dir!=='up')rect(profile?1:-3,-8,profile?3:6,5,'#e7d5ac');
    if(profile){
      box(-3+stride,-8,4,5,leaf);
      rect(-2+stride,-7,2,3,lime);
    }else{
      for(const sign of [-1,1]){
        const yy=-7+sign*stride;
        box(sign*5-2,yy,4,4,leaf);
        rect(sign*5-1,yy,2,3,lime);
      }
    }
    sprite(-9,-21,profile?side:dir==='up'?back:front,greens);
    if(dir!=='up' && (blink||happy)){
      for(const e of profile?[2]:[-3,2]){
        rect(e,-14,1,2,face);
        rect(e-1,-13,3,1,fir);
        if(happy){rect(e,-14,1,1,fir);dot(e,-13,face);}
      }
    }
    ctx.restore();
  }
  const browns={o:cocoa,b:fur,t:tan,c:cream,n:umber,r:rust,p:cheek,h:'#e2c6a8',f:'#f6eace'};
  const pup=[
    '...........oooooo...',
    '..........obttttto..',
    '.........oobbbttto..',
    '.........obbbbttcto.',
    '..oooooooobbbbttnto.',
    '.obttttttobbbottcccn',
    '.ottttttttobbottccnn',
    '.ottttttttocccccccon',
    '.ottttttttorrrroooo.',
    '.obtttttttccccco....',
    '..obbbcccccccco.....',
    '...ooooooooooo......'
  ];
  const listening=[
    '.....oooooooo.....',
    '...oobttttttboo...',
    '..obbbttttttbbbo..',
    '.obbbttttttttbbbo.',
    '.obbbttttttttbbbo.',
    '.obbtnnttttnntbbo.',
    '.obbtnnccccnntbbo.',
    '..oothhcnncchtoo..',
    '...oocccnncccoo...',
    '.....occcccco.....',
    '.....orrrrrro.....',
    '.....otccccto.....',
    '.....otcoocto.....',
    '.....occoocco.....',
    '.....oooooooo.....'
  ];
  const nap=[
    '.....oooooooo.......',
    '...oobttttttboooo...',
    '..obtttttttobtttto..',
    '.obtttttttobbbttto..',
    '.obtttttttobbbtccco.',
    '.ottttttttobboonnccn',
    '.ottttccctobboccccno',
    '..obbbcccbocccccccco',
    '...oooooooooooooooo.'
  ];
  function dog(t,{x,y,walking,step,dir}){
    const asleep=night ? t<6500||t>=27000 : t<1700||(t>=16900&&t<22000)||t>=46000;
    const wag=Math.floor(t/(walking?120:190))%4;
    const stride=walking?[0,1,0,-1][step]:0;
    const shake=walking?step%2:0;
    const jump=!night&&t>5550&&t<6050?[0,2,3,2,0][Math.floor((t-5550)/100)]:0;
    ctx.save();ctx.translate(x,y);
    if(dir==='left')ctx.scale(-1,1);
    if(x>81||y<78)shade(-9,-2,18,3);
    if(asleep){
      const breath=Math.floor(t/800)%2;
      sprite(-10,-9-breath,nap,browns);
      rect(-8,-1,16,1,cocoa);
      rect(-11,-5,4,3,fur);rect(-11,-6,2,2,cream);
      const rise=Math.floor(t%1800/450);
      if(rise<3)sprite(7,-15-rise,['oooo','..o.','.o..','oooo'],{o:'#a38e70'});
    }else if(night ? t>=18750&&t<24500 : (t>=11667&&t<12417)||(t>=42250&&t<44167)){
      const xx=wag===2?-1:0;
      rect(-8+xx,-5,5,3,fur);rect(-9+xx,-6,2,3,cream);
      sprite(-9,-15,listening,browns);
    }else{
      ctx.translate(0,-jump);
      for(const i of [-7,-3,1,4]){
        const offset=(i===-7||i===1)?stride:-stride;
        const lift=offset===1?1:0;
        rect(i+offset,-5-lift,3,5,cocoa);
        rect(i+offset,-4-lift,2,3,i===-3||i===4?cream:fur);
      }
      ctx.translate(0,-shake);
      const tail=[-9,-11,-12,-11][wag];
      rect(-11,-9,3,2,cocoa);rect(-12,tail,3,-7-tail,fur);
      rect(-13,tail-2,3,3,cream);
      if(night&&t>=8000&&t<13000){
        // Keep the paws planted while the muzzle dips into the bowl.
        const dip=[0,2,3,3,2,0][Math.floor(t/160)%6];
        box(-9,-11,13,8,fur,2);box(-8,-11,11,5,tan,2);
        sprite(-1,-12+dip,['..oooooo...', '.obttttto..','obbbtttto..','obbbtttcto.','obbbtttnto.','obbbottcccn','obbbottccnn','..occcccon.','..orrrroo..'],browns);
      }else sprite(-10,-15,pup,browns);
      if(!walking&&t%2700<160)rect(5,-11,3,1,umber);
      if(!night&&t>=5200&&t<6650)rect(7,-7,2,2,peach);
    }
    ctx.restore();
  }
  // Each destination sets a facing direction. A repeated tile is a deliberate pause.
  const round=[
    [0,153,50,'down'],[1667,153,50,'down'],[1917,153,50,'left'],
    [3500,109,50,'left'],[3750,109,50,'down'],[5083,109,86,'down'],
    [5333,109,86,'left'],[6750,109,86,'left'],[6917,109,86,'down'],
    [7167,109,86,'right'],[8833,157,86,'right'],[9167,157,86,'right'],
    [11167,213,86,'right'],[11500,213,86,'left'],[12333,213,86,'left'],
    [12500,213,86,'up'],[13833,213,50,'up'],[14167,213,50,'up'],
    [14417,213,50,'left'],[16583,153,50,'left'],[16833,153,50,'down'],
    // Pick up a ball from the bookcase, then throw it down the aisle.
    [20000,153,50,'down'],[22333,217,50,'right'],[22667,217,57,'down'],
    [24000,254,57,'right'],[25333,254,57,'up'],[25750,254,57,'down'],
    [27083,217,57,'left'],[28167,217,86,'down'],[30333,217,86,'left'],
    [31833,177,86,'left'],[35500,177,86,'left'],[36250,177,86,'down'],
    // Stop at the sunny window on the way back to the desk.
    [36667,177,86,'left'],[39167,108,86,'left'],[40500,108,50,'up'],
    [42000,68,50,'left'],[45000,68,50,'up'],[45417,68,50,'down'],
    [48667,153,50,'right'],[duration,153,50,'down']
  ];
  const stroll=[
    [0,64,90,'right'],[3417,64,90,'right'],[4583,90,90,'right'],
    [7833,90,90,'right'],[9583,138,90,'right'],[9917,138,90,'right'],
    [11167,181,90,'right'],[12583,181,90,'right'],[12833,181,90,'left'],
    [14417,122,90,'left'],[14667,122,90,'left'],[16250,64,90,'left'],
    [16583,64,90,'left'],[16833,64,90,'right'],
    [22000,64,90,'right'],[22667,64,90,'right'],[25833,183,90,'right'],
    [29750,183,90,'right'],[30250,183,90,'left'],[32000,103,90,'left'],
    [32500,103,90,'left'],[33917,157,90,'right'],[35500,157,90,'right'],
    [35750,157,90,'left'],[38333,71,90,'left'],[39250,71,90,'left'],
    [39917,71,74,'left'],[41250,71,74,'left'],[42083,87,74,'right'],
    [44167,87,74,'right'],[45167,64,90,'left'],[45667,64,90,'right'],
    [duration,64,90,'right']
  ];
  const evening=[
    [0,153,50,'down'],[2000,153,50,'down'],[5400,62,50,'left'],
    [5800,62,59,'down'],[7000,62,59,'left'],[7900,82,59,'right'],
    [8500,82,72,'down'],[13500,82,72,'left'],[13800,77,72,'left'],
    [16000,77,72,'left'],[17000,77,48,'up'],[17500,65,48,'left'],
    [24000,65,48,'up'],[25750,107,48,'right'],[27250,107,86,'down'],
    [31500,224,86,'right'],[32000,224,78,'up'],[33750,265,78,'right'],
    [42000,265,78,'down'],[44100,214,78,'left'],[45300,214,50,'up'],
    [47750,153,50,'left'],[duration,153,50,'down']
  ];
  const supper=[
    [0,64,90,'right'],[7000,64,90,'right'],[8000,62,72,'left'],
    [13000,62,72,'left'],[16000,62,72,'right'],[17400,92,72,'right'],
    [18500,92,56,'left'],[24500,92,56,'left'],[26250,64,90,'left'],
    [duration,64,90,'right']
  ];
  function pose(route,t) {
    const i=route.findIndex(point=>point[0]>t);
    const [at,x0,y0]=route[i-1];
    const [end,x1,y1,dir]=route[i];
    const fraction=(t-at)/(end-at);
    return {x:Math.round(x0+(x1-x0)*fraction),y:Math.round(y0+(y1-y0)*fraction),dir,
      walking:x0!==x1||y0!==y1, step:Math.floor((t-at)/125)%4};
  }
  function fetchBall(t,cat,pup) {
    if(t<24750||t>=35417)return;
    let x,y;
    if(t<25333){
      // A glint as Poko takes the ball from the shelf.
      const dx=t<25000?0:1;
      rect(264+dx,34,1,5,paper);rect(262+dx,36,5,1,paper);
      return;
    }else if(t<29417){
      x=cat.x-(cat.dir==='left'?7:4);
      y=cat.y-6-(cat.walking?cat.step%2:0);
    }else if(t<32000){
      // A long throw and a shorter bounce, with the shadow on the floor.
      const k=(t-29417)/(32000-29417);
      x=Math.round(210-118*k);
      const h=k<0.65?18*Math.sin(Math.PI*k/0.65):6*Math.sin(Math.PI*(k-0.65)/0.35);
      y=Math.round(80+7*k-h);
      shade(x-3,89,7,2);
    }else if(t<34500){
      x=pup.x+(pup.dir==='right'?11:-11);
      y=pup.y-7-(pup.walking?pup.step%2:0)+Math.max(0,4-Math.floor((t-32000)/60));
    }else{
      const k=Math.min(1,(t-34500)/500);
      x=Math.round(168+5*k);y=Math.round(83-5*k);
    }
    sprite(x-3,y-3,['..ooo..','.orhro.','orfhhro','orrhhro','orhhbro','.orbro.','..ooo..'],{o:cocoa,r:rust,f:paper,h:honey,b:terra});
  }
  function butterfly(t) {
    if(t<41167||t>=45333)return;
    const k=(t-41167)/4166;
    const x=Math.round(53+30*k+5*Math.sin(k*Math.PI*3));
    const y=Math.round(8+10*Math.sin(k*Math.PI)+2*Math.sin(k*Math.PI*6));
    const folded=Math.floor(t/125)%2;
    const wing=folded?['..r.r..','..ror..','..sos..','...o...']:['rr...rr','rsrorsr','.ssoss.','.rr.rr.'];
    sprite(x-3,y-2,wing,{r:rust,s:sun,o:cocoa});
  }
  // Cache the pool of lamplight, then shade the moving sprites with the room.
  const shadow=night&&ctx.createRadialGradient(160,40,5,160,40,147);
  if(night){
    shadow.addColorStop(0,'#ffb75020');
    shadow.addColorStop(.29,'#b1cfcf52');
    shadow.addColorStop(.68,'#29484fba');
    shadow.addColorStop(1,'#17282ed6');
  }
  function nightLight(t){
    ctx.save();
    ctx.globalCompositeOperation='multiply';
    rect(0,0,width,height,shadow);
    ctx.restore();
    sprite(73,9,['.ooo.','oo...','o....','o....','oo..o','.ooo.'],{o:'#ffedae'});
    for(const [x,y] of [[48,11],[55,9],[62,14],[69,11],[82,14],[52,15]]){
      dot(x,y,(t+x*500)%2400<600?paper:'#a1b9df');
    }
    for(const start of [18900,21700]){
      const step=Math.floor((t-start)/85);
      if(step<0||step>15)continue;
      for(let j=0;j<4;j++){
        const x=48+2*(step-j),y=9+Math.floor((step-j)/3);
        if(x>=48&&(x<64||x>66))rect(x,y,2,1,[paper,honey,blue,tea][j]);
      }
    }
  }
  function bedtime(t,cat){
    // Tip the scoop and let each piece fall into the bowl beside the bed.
    if(t>=5800&&t<7000){
      rect(54,52,6,2,wood);box(50,50,6,5,terra);rect(50,50,6,1,cream);
    }
    for(let i=0;i<6;i++){
      const k=(t-5920-i*125)/420;
      if(k<0||t>=13000-i*720)continue;
      const x=48+(i%4)*2,y=67-Math.floor(i/4)*2;
      rect(k<1?Math.round(52+(x-52)*k):x,k<1?54+Math.round((y-54)*k*k):y,2,2,i%2?cocoa:gold);
    }
    if(t>=13800&&t<16000){
      const pat=Math.round(Math.sin(t/160));
      rect(70,62,5,3,leaf);box(66,56+pat,4,9,leaf);
      box(64,55+pat,6,3,lime);
    }
    if(t>=33750&&t<42000){
      const x=cat.x,y=cat.y-7;
      box(x-8,y,17,8,rust);rect(x-7,y,15,6,paper);rect(x,y,1,6,trim);
      for(const dx of [-6,2])for(const dy of [1,3])rect(x+dx,y+dy,5,1,trim);
      const turn=Math.floor((t-33750)%2600/100);
      if(turn<6)rect(x+5-turn*2,y-1,2,7,light);
      for(const dx of [-9,7])box(x+dx,y+2,4,4,lime);
    }
    nightLight(t);
  }
  return function draw(ms){
    const t=Math.round(ms)%duration;
    const cat=pose(night?evening:round,t),pup=pose(night?supper:stroll,t);
    ctx.drawImage(room,0,0);
    if(!night)butterfly(t);
    if(cat.y<=60)poko(t,cat);
    desk(t);
    if(cat.y>60)poko(t,cat);
    dog(t,pup);
    if(night)bedtime(t,cat);
    else fetchBall(t,cat,pup);
    const start=night?14100:t<20000?5350:34333;
    if(t>start && t<start+1200){
      const rise=Math.min(4,Math.floor((t-start)/140));
      sprite(night?66:t<20000?95:162,(night?44:62)-rise,['.rrr.rrr.','rppprpppr','rfppppppr','rpppppppr','.rpppppr.','..rpppr..','...rpr...','....r....'],browns);
    }
  };
}
