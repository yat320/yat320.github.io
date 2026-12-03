'use strict';
// Dragonaria extras: sonidos, música y el jefe Rey Escarcha.
// Se carga después de game.js y envuelve sus funciones sin cambiarlas.
(()=>{
const wrap=(name,after)=>{const old=globalThis[name];if(typeof old!=='function')return;globalThis[name]=function(...a){const r=old.apply(this,a);try{after(a,r)}catch{}return r}};
const isSim=()=>!globalThis.net?.online||net.isHost;

// ---------- Sonido ----------
let ac=null,master=null,musicGain=null;
function ctxA(){if(!sound)return null;try{if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=.5;master.connect(ac.destination);musicGain=ac.createGain();musicGain.gain.value=.22;musicGain.connect(master)}if(ac.state!=='running')ac.resume();return ac}catch{return null}}
function tone(f,d=.12,type='sine',vol=.08,slide=1,when=0,out){const a=ctxA();if(!a)return;const t=a.currentTime+when,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(slide!==1)o.frequency.exponentialRampToValueAtTime(Math.max(20,f*slide),t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(g);g.connect(out||master);o.start(t);o.stop(t+d+.02)}
function noise(d=.1,vol=.08,freq=1200,when=0,q=1){const a=ctxA();if(!a)return;const t=a.currentTime+when,len=Math.ceil(a.sampleRate*d),buf=a.createBuffer(1,len,a.sampleRate),ch=buf.getChannelData(0);for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len);const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=buf;f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.value=vol;s.connect(f);f.connect(g);g.connect(master);s.start(t)}
const sfx={
 chop:()=>{noise(.07,.18,900,0,2);tone(160,.08,'triangle',.06,.6)},
 rock:()=>{noise(.06,.16,2600,0,3);tone(300,.05,'square',.02,.5)},
 pick:()=>{tone(700,.07,'sine',.05,1.4)},
 hit:()=>{noise(.08,.16,700,0,1.5);tone(220,.09,'sawtooth',.03,.5)},
 hurt:()=>{tone(180,.18,'sawtooth',.05,.5);noise(.1,.08,400)},
 pop:()=>{tone(520,.08,'triangle',.07,1.8);tone(780,.1,'triangle',.05,1.5,.06)},
 craft:()=>{[660,880,1320].forEach((f,i)=>tone(f,.12,'triangle',.05,1,i*.07))},
 build:()=>{noise(.09,.2,300,0,1);tone(110,.12,'triangle',.08,.7)},
 eat:()=>{for(let i=0;i<3;i++)noise(.04,.1,1800,i*.09,4)},
 twang:()=>{tone(420,.18,'triangle',.06,.55);noise(.05,.07,3000)},
 whoosh:()=>{noise(.35,.14,600,0,.7);tone(140,.3,'sawtooth',.03,.6)},
 swish:()=>{noise(.18,.1,1500,0,.8)},
 sad:()=>{[392,330,262].forEach((f,i)=>tone(f,.25,'sine',.05,1,i*.16))},
 fanfare:()=>{[523,659,784,1047].forEach((f,i)=>tone(f,.22,'square',.035,1,i*.11));tone(1047,.6,'triangle',.05,1,.44)},
 quest:()=>{[784,988,1175].forEach((f,i)=>tone(f,.2,'triangle',.05,1,i*.1))},
 roar:()=>{const a=ctxA();if(!a)return;tone(90,1.1,'sawtooth',.09,.55);tone(135,1,'sawtooth',.05,.6);noise(1,.12,350,0,.6)},
 ice:()=>{tone(1400,.25,'sine',.04,.5);noise(.2,.08,4000,0,2)}
};
globalThis.dragonSfx=sfx;

wrap('harvestResource',([r,fb])=>{if(fb===false||!r)return;r.type==='tree'?sfx.chop():['rock','iron','coal','crystal','pebble'].some(k=>String(r.type).includes(k))?sfx.rock():sfx.pick()});
wrap('hitTarget',([e,,kind])=>{if(e&&e.hp>0)sfx.hit()});
wrap('killEnemy',([e])=>{if(e?.type==='boss')return;sfx.pop()});
wrap('harm',()=>{if(p.invuln>=.44)sfx.hurt()});
wrap('craft',()=>sfx.craft());
wrap('placeBuild',()=>sfx.build());
wrap('consumeFood',()=>sfx.eat());
wrap('eat',()=>sfx.eat());
wrap('fireRanged',()=>sfx.twang());
wrap('ability',([manual])=>{if(manual!==false)sfx.whoosh()});
wrap('tryNet',()=>sfx.swish());
wrap('killDragon',()=>sfx.sad());
wrap('mount',()=>sfx.pick());

// Música: arpegio suave que cambia con el bioma y la noche.
const scales={plains:[0,2,4,7,9],mountain:[0,3,5,7,10],arid:[0,1,4,5,7],winter:[0,2,3,7,8],ocean:[0,2,4,7,11]};
let musicT=0,step=0,lastBiome='plains';
function music(dt){if(!sound||!started||paused)return;const a=ctxA();if(!a)return;const t=tile(p.x,p.y),b=biome(t.x,t.y),night=clock>=260||clock<25;lastBiome=b;const boss=bossNear();musicT-=dt;if(musicT>0)return;const beat=boss?.22:night?.62:.44;musicT=beat;const sc=scales[b]||scales.plains,root=boss?110:night?196:262;const pat=boss?[0,0,3,0,1,0,4,2]:[0,2,1,3,2,4,3,1,0,2,4,3];const n=sc[pat[step%pat.length]%sc.length]+(boss?0:(Math.floor(step/pat.length)%2)*12);const f=root*Math.pow(2,n/12);tone(f,beat*1.6,boss?'sawtooth':'triangle',boss?.05:.07,1,0,musicGain);if(step%4===0)tone(root/2*(boss?1:Math.pow(2,sc[0]/12)),beat*3,'sine',.08,1,0,musicGain);step++}

// ---------- Jefe: Rey Escarcha ----------
const BOSS_HP=1200,BOSS_HOME={x:26*T+24,y:20*T+24};
function bossSpot(){for(let r=0;r<20;r++)for(let i=0;i<16;i++){const x=BOSS_HOME.x+Math.cos(i/16*TAU)*r*T,y=BOSS_HOME.y+Math.sin(i/16*TAU)*r*T,t=tile(x,y);if(biome(t.x,t.y)==='winter'&&!blocked(x,y,'enemy'))return{x,y}}const s=randomSpot('winter');return s}
function theBoss(){return enemies.find(e=>e.type==='boss')}
function bossNear(){const b=theBoss();return b&&dist(b,p)<520?b:null}
let bossTimer=null,warned=false,lastQuest='',lastAdopted=-1,roared=0,breathCD=2,stompCD=5;
function ensureBoss(){if(!isSim()||theBoss())return;stats.bossRespawn=stats.bossRespawn??0;if(stats.bossRespawn>0)return;const s=bossSpot();if(!s)return;enemies.push({id:nextId++,...s,type:'boss',hp:BOSS_HP,maxHp:BOSS_HP,attack:1,slow:0,t:0,hit:0,homeX:s.x,homeY:s.y})}
function updateBoss(dt){if(!started)return;if(isSim()){if((stats.bossRespawn||0)>0)stats.bossRespawn=Math.max(0,stats.bossRespawn-dt);ensureBoss()}
 const b=theBoss();const t=tile(p.x,p.y);
 if(biome(t.x,t.y)==='winter'&&!warned&&b){warned=true;toast('❄ Cuidado: el Rey Escarcha vive en el invierno. Vencelo para ganar su tesoro.')}
 if(!b)return;const near=dist(b,p);
 if(near<520&&performance.now()-roared>25000){roared=performance.now();sfx.roar();toast('👑 ¡El Rey Escarcha te vio!')}
 if(!isSim())return;
 // La IA genérica lo mueve y muerde; acá suma aliento y pisotón, y lo ata a su cueva.
 if(dist(b,{x:b.homeX,y:b.homeY})>520){const dx=b.homeX-b.x,dy=b.homeY-b.y,l=Math.hypot(dx,dy);move(b,dx/l*90*dt,dy/l*90*dt,'enemy')}
 if(b.hp<b.maxHp&&near>700)b.hp=Math.min(b.maxHp,b.hp+30*dt);
 const victim=globalThis.net?.online?net.nearest(b):p;if(!victim)return;const vd=dist(b,victim);
 const angry=b.hp<b.maxHp/2;breathCD-=dt;stompCD-=dt;
 if(vd<430&&breathCD<=0&&(b.frozen||0)<=0){breathCD=angry?1.5:2.6;const spread=angry?[-.25,0,.25]:[0];const ang=Math.atan2(victim.y-b.y,victim.x-b.x);for(const s of spread)shoot(b,{x:b.x+Math.cos(ang+s)*300,y:b.y+Math.sin(ang+s)*300},'ice','wild',angry?14:16);sfx.ice()}
 if(vd<110&&stompCD<=0){stompCD=angry?4:6;burst(b.x,b.y+20,'#e6f4f6',30);sfx.roar();if(!isPlayerFlying(victim)){if(globalThis.net?.online)net.damage(victim,20);else harm(20)}}
}
wrap('update',([dt])=>{updateBoss(dt);music(dt);
 const q=$('#qtitle')?.textContent||'';if(lastQuest&&q!==lastQuest)sfx.quest();lastQuest=q;
 const ad=dragons.filter(d=>d.adopted).length;if(lastAdopted>=0&&ad>lastAdopted)sfx.fanfare();lastAdopted=ad;});

// Recompensa
const oldKill=globalThis.killEnemy;
globalThis.killEnemy=function(e){if(e?.type!=='boss')return oldKill.apply(this,arguments);
 enemies=enemies.filter(a=>a!==e);stats.kills++;stats.bossKills=(stats.bossKills||0)+1;stats.bossRespawn=600;
 const loot={crystal:15,iron:12,coal:10,cooked:6,arrows:20};for(const [k,v]of Object.entries(loot))inv[k]=(inv[k]||0)+v;
 burst(e.x,e.y,'#dff6ff',60);burst(e.x,e.y,'#f3dc7a',40);float(e.x,e.y-40,'👑 ¡Rey Escarcha vencido!');sfx.fanfare();
 toast('👑 ¡Venciste al Rey Escarcha! Tesoro: 15 💎, 12 ▰, 10 ◼, 6 ♨ y 20 flechas. Vuelve en 10 minutos.');try{save()}catch{}};

// Dibujo: dragón gigante de hielo con corona y barra de vida.
const oldDraw=globalThis.drawEnemy;
globalThis.drawEnemy=function(c,e,time){if(e.type!=='boss')return oldDraw.apply(this,arguments);
 const x=e.x,y=e.y,face=p.x>x?1:-1,s=2.3;
 oval(c,x,y+34,70,20,'#0b2a3a44');
 c.save();if(e.hit>0)c.filter='brightness(1.8)';drawDragon(c,x,y,'frost',s,time,face,false);c.restore();
 c.save();c.translate(x+face*40,y-62);c.fillStyle='#f3d36b';c.strokeStyle='#8a6a1c';c.lineWidth=2;c.beginPath();c.moveTo(-16,8);c.lineTo(-16,-6);c.lineTo(-8,2);c.lineTo(0,-12);c.lineTo(8,2);c.lineTo(16,-6);c.lineTo(16,8);c.closePath();c.fill();c.stroke();c.restore();
 const max=e.maxHp||BOSS_HP,w=120;rr(c,x-w/2,y-95,w,9,4,'#0f2026cc');rr(c,x-w/2+1,y-94,(w-2)*Math.max(0,e.hp)/max,7,3,e.hp<max/2?'#e8796a':'#9fe0f0');
 c.font='bold 13px Outfit,system-ui';c.textAlign='center';c.fillStyle='#eaf8ff';c.fillText('👑 Rey Escarcha',x,y-102)};

// Golpes cuerpo a cuerpo: el jefe es grande, que se pueda pegar desde un poco más lejos.
const oldNearestHostile=globalThis.nearestHostile;
globalThis.nearestHostile=function(from,r=260){const res=oldNearestHostile.apply(this,arguments);const b=theBoss();if(!b)return res;const d=dist(from,b)-40;if(d<r&&(!res||d<dist(from,res)))return b;return res};

// Sonido prendido de entrada (antes arrancaba apagado).
sound=true;const sb=$('#sound');if(sb)sb.textContent='♫';

// ---------- Qué probar ----------
const qp=document.createElement('button');qp.id='queProbar';qp.textContent='🧪 Qué probar';qp.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:8px;z-index:30;padding:6px 12px;font-size:12px;background:#233b30ee;border-radius:12px';
qp.onclick=()=>{openModal('<div class="panelhead"><div><div class="eyebrow">Novedades</div><h2>Qué probar</h2></div><button class="close" aria-label="Cerrar">×</button></div><ul style="line-height:1.7"><li>🔊 <b>Sonidos:</b> cortar árboles, picar piedra, pegar, comer, construir, fabricar, disparar y adoptar dragones.</li><li>🎵 <b>Música:</b> cambia en cada bioma, de noche se pone lenta y cerca del jefe se acelera. El botón ♫ de arriba la apaga.</li><li>👑 <b>Jefe:</b> el <b>Rey Escarcha</b> vive arriba a la izquierda, en el invierno. Tira hielo; cuando le queda poca vida tira tres a la vez y pisa fuerte si te acercás.</li><li>💎 <b>Premio:</b> si lo vencés te da cristales, hierro, carbón, comida y flechas. Vuelve a aparecer a los 10 minutos.</li><li>📱 En el celular acostado, los botones de Armas y Montar ya no tapan el mapa.</li></ul><p style="color:var(--muted)">Consejo: andá con abrigo, armadura y un dragón. Para probar rápido: Admin → <code>/tp winter</code>.</p>')};
document.body.appendChild(qp);
})();
