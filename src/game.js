import {
  COLS, ROWS, TILE, uid, capacityForBadges, createCreature, addExperience,
  typeEffectiveness, calculateDamage, moveEffect, isSelfMove, affectedTiles,
  createMap, canStand, occupied, reachableMap, directionTo, applyStage, stageMultiplier,
  NATURES, STAT_KEYS, STAT_LABEL, natureMult, rollAbility, recalcLevel, ABILITY_EFFECTS, abilityImmunity
} from "./core.js";
import { TILE_ART, TILE_ATLAS } from "./tilesets.js";
import { drawBattle as drawIsoBattle, pickTile, terrainInfo, ensureHeights } from "./iso.js";

const SAVE_KEY = "kanto-tactics-save-v1";
const SETTINGS_KEY = "kanto-tactics-settings-v1";
const DEFAULT_SETTINGS = {showGrid:true, animations:true, uiScale:100};
let settings = loadSettings(), settingsOpen = false, pauseOpen = false;
const TILE_IMAGES = {};
const TILE_IMAGES_READY = Promise.all(Object.entries(TILE_ART).map(([name,src])=>new Promise(resolve=>{const im=new Image();TILE_IMAGES[name]=im;im.onload=()=>resolve();im.onerror=()=>resolve();im.src=src;})));
const STARTER_IDS = [1,4,7,25,133,16,37,43,74,66,63,129,39,52,58,60,69,81,92,129,133,147];
const BOSS = {
  10:{kind:"gym",name:"Brock",role:"Pewter Gym Leader",badge:"Boulder",type:"Rock",area:"brock-gym",team:[74,95,111],rule:"Stonewall · boulders and tight lanes reward careful positioning."},
  20:{kind:"gym",name:"Misty",role:"Cerulean Gym Leader",badge:"Cascade",type:"Water",area:"misty-gym",team:[120,116,121],rule:"Tidal lanes · Water and Flying Pokémon cross water tiles freely."},
  30:{kind:"gym",name:"Lt. Surge",role:"Vermilion Gym Leader",badge:"Thunder",type:"Electric",area:"surge-gym",team:[100,25,26],rule:"Fast pressure · Ground attacks punish Electric types."},
  40:{kind:"gym",name:"Erika",role:"Celadon Gym Leader",badge:"Rainbow",type:"Grass",area:"erika-gym",team:[114,70,45,71],rule:"Tall grass · Grass Pokémon ignore tall-grass accuracy penalties."},
  50:{kind:"gym",name:"Koga",role:"Fuchsia Gym Leader",badge:"Soul",type:"Poison",area:"koga-gym",team:[109,89,110,24,42],rule:"Toxic field · status and accuracy control can turn the tide."},
  60:{kind:"gym",name:"Sabrina",role:"Saffron Gym Leader",badge:"Marsh",type:"Psychic",area:"celadon-garden",team:[64,122,65,63,96],rule:"Mind games · stat stages and status moves matter here."},
  70:{kind:"gym",name:"Blaine",role:"Cinnabar Gym Leader",badge:"Volcano",type:"Fire",area:"cinnabar-coast",team:[58,77,78,59,126,136],rule:"Hot ground blocks movement. Keep an escape lane open."},
  80:{kind:"gym",name:"Giovanni",role:"Viridian Gym Leader",badge:"Earth",type:"Ground",area:"pewter-outskirts",team:[111,51,34,31,112,28],rule:"Ground control · protect your team from heavy physical attacks."},
  90:{kind:"elite",name:"Lorelei",role:"Elite Four · I",type:"Ice",area:"seafoam-cavern",team:[87,91,80,124,131,144],rule:"The League begins. Team limits are now six."},
  100:{kind:"elite",name:"Bruno",role:"Elite Four · II",type:"Fighting",area:"mt-moon-cavern",team:[95,106,107,68,95,57],rule:"Heavy hitters punish careless clustering."},
  110:{kind:"elite",name:"Agatha",role:"Elite Four · III",type:"Ghost",area:"lavender-path",team:[94,42,93,24,94,109],rule:"Status and long-range attacks test your remaining resources."},
  120:{kind:"elite",name:"Lance",role:"Elite Four · IV",type:"Dragon",area:"seafoam-shore",team:[130,148,148,142,149,149],rule:"The final League leader. Prepare a balanced six-Pokémon squad."},
  130:{kind:"champion",name:"Blue",role:"Pokémon League Champion",type:"Mixed",area:"pokemon-mansion",team:[18,65,112,59,103,9],rule:"The final battle. Victory completes the run."}
};
const BADGES = [["Boulder","Rock"],["Cascade","Water"],["Thunder","Electric"],["Rainbow","Grass"],["Soul","Poison"],["Marsh","Psychic"],["Volcano","Fire"],["Earth","Ground"]];
const app=document.getElementById("app"),toastEl=document.getElementById("toast");
let isoCam=null,isoHover=null,battlePanel="",isoLoop=0;
let data=null,screen="menu",store=loadStore(),run=store.run,starterIds=[1,4,7],starterQuery="",dexQuery="",toastTimer=0,aiToken=0,settingsReturnToPause=false;

function loadSettings(){
  try{return {...DEFAULT_SETTINGS,...JSON.parse(localStorage.getItem(SETTINGS_KEY)||"{}")};}catch(_){return {...DEFAULT_SETTINGS};}
}
function saveSettings(){
  try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch(_){}
  document.documentElement.style.setProperty("--hud-scale",String(Math.max(80,Math.min(120,settings.uiScale))/100));
  document.documentElement.classList.toggle("reduced-motion",!settings.animations);
}
function renderSettings(){
  return '<div class="game-modal-veil"><section class="game-modal settings-modal" role="dialog" aria-modal="true" aria-label="Settings">'+
   '<div class="game-modal-header"><div><span class="game-eyebrow">SYSTEM OPTIONS</span><h2>SETTINGS</h2></div><button class="game-icon-button" data-action="close-settings" aria-label="Close settings">✕</button></div>'+
   '<div class="settings-body"><div class="settings-group-title">DISPLAY</div>'+
   '<label class="setting-row"><span><b>Tile grid</b><small>Show outlines on walkable and blocked tiles</small></span><input type="checkbox" data-setting="showGrid" '+(settings.showGrid?"checked":"")+'></label>'+
   '<label class="setting-row"><span><b>Screen animations</b><small>Enable animated menu details and transitions</small></span><input type="checkbox" data-setting="animations" '+(settings.animations?"checked":"")+'></label>'+
   '<label class="setting-range"><span><b>HUD scale</b><small>Adjust the size of in-game interface panels</small><strong>'+settings.uiScale+'%</strong></span><input type="range" min="80" max="120" step="5" data-setting="uiScale" value="'+settings.uiScale+'"></label>'+
   '<div class="settings-group-title">WINDOW</div><div class="setting-row"><span><b>Fullscreen</b><small>Fill the display with the game window</small></span><button class="game-button" data-action="fullscreen">TOGGLE ⛶</button></div>'+
   '<p class="settings-footnote">Progress saves automatically in this browser. Display settings are stored locally.</p></div>'+
   '<div class="game-modal-footer"><button class="game-button game-button-primary" data-action="close-settings">DONE</button></div>'+
  '</section></div>';
}
function renderPause(){
 return '<div class="game-modal-veil"><section class="game-modal pause-modal" role="dialog" aria-modal="true" aria-label="Paused"><div class="game-eyebrow">KANTO TACTICS</div><h2>PAUSED</h2><div class="pause-menu"><button class="game-button game-button-primary" data-action="resume-game">RESUME <kbd>ESC</kbd></button><button class="game-button" data-action="toggle-settings">SETTINGS</button><button class="game-button" data-action="save-menu">SAVE & TITLE SCREEN</button></div><p class="settings-footnote">Your progress is autosaved.</p></section></div>';
}
function toggleFullscreen(){
 if(document.fullscreenElement){document.exitFullscreen?.().catch(()=>{});return;}
 const p=document.documentElement.requestFullscreen?.();if(p&&p.catch)p.catch(()=>notify("Fullscreen was blocked by the browser."));
}

function loadStore(){
  try{const x=JSON.parse(localStorage.getItem(SAVE_KEY)||"null");if(x&&x.version===1){x.profile=x.profile||{};x.profile.runs=x.profile.runs||0;x.profile.wins=x.profile.wins||0;x.profile.bestEncounter=x.profile.bestEncounter||0;x.profile.caught=x.profile.caught||{};x.profile.seen=x.profile.seen||{};x.profile.unlocked=x.profile.unlocked||{1:true,4:true,7:true};x.profile.unlocked[1]=true;x.profile.unlocked[4]=true;x.profile.unlocked[7]=true;return x;}}catch(e){console.warn("Save load failed",e);}
  return {version:1,profile:{runs:0,wins:0,bestEncounter:0,caught:{},seen:{},unlocked:{1:true,4:true,7:true}},run:null};
}
function save(){
  store.run=run;
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(store));}catch(e){console.error(e);notify("Could not save. Browser storage may be full.");}
}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function number3(id){return String(id).padStart(3,"0");}
function species(id){return data.pokemonById.get(Number(id));}
function isSpeciesUnlocked(id){id=Number(id);return [1,4,7].includes(id)||Boolean(store.profile.unlocked&&store.profile.unlocked[id]);}
function spriteUrl(id,dir="down"){const p=species(id);if(!p)return "";return "https://raw.githubusercontent.com/teobz/pkmn-hgss-animated-overworld-sprites/main/APNG/by-variant/regular/"+p.spriteFolder+"/"+dir+".png";}
function move(id){return data.movesById.get(Number(id));}
function area(id){return data.areasById.get(id);}
function curEncounter(){return run&&run.currentEncounter;}
function battle(){return run&&run.battle;}
function activeMon(){const b=battle();return b&&b.mons.find(m=>m.uid===b.activeId&&m.hp>0);}
function cap(){return capacityForBadges(run?run.badges.length:0);}
function avgLevel(){const p=run?run.party.filter(m=>m.level>0):[];return p.length?Math.round(p.reduce((s,m)=>s+m.level,0)/p.length):5;}
function currentArea(){const e=curEncounter();return e?(area(e.areaId)||data.areas[0]):data.areas[0];}
function showSprite(id,dir,cls){
  const p=species(id);if(!p)return "";
  return '<img class="'+(cls||"mon-art")+'" src="https://raw.githubusercontent.com/teobz/pkmn-hgss-animated-overworld-sprites/main/APNG/by-variant/regular/'+esc(p.spriteFolder)+'/'+esc(dir||"down")+'.png" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
}
function pills(types){return '<div class="type-row">'+types.map(t=>'<span class="type type-'+esc(t)+'">'+esc(t)+'</span>').join("")+'</div>';}
function notify(s){toastEl.textContent=s;toastEl.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove("show"),2500);}
function wait(ms){return new Promise(r=>setTimeout(r,ms));}
function rand(a){return a[Math.floor(Math.random()*a.length)];}
function maxSpeciesFor(no){return Math.max(24,Math.min(151,24+Math.floor(no*1.12)));}
function randomSpecies(max){return Math.floor(Math.random()*Math.max(1,Math.min(151,max)))+1;}
function uniqueSpecies(n,max){const out=[];while(out.length<n){const id=randomSpecies(max);if(!out.includes(id))out.push(id);}return out;}
function withPanel(title,body){return '<section class="panel"><div class="panel-head"><h2>'+title+'</h2></div><div class="panel-body">'+body+'</div></section>';}
function makeRun(starters){
  const party=starters.map(id=>createCreature(id,5,data,0));
  starters.forEach(id=>{store.profile.caught[id]=true;store.profile.seen[id]=true;});
  store.profile.runs++;
  return {id:uid("run"),seed:Math.floor(Math.random()*2147483647),status:"active",encounterCount:0,badges:[],leagueWins:[],party,reserve:[],money:180,items:{potion:3,revive:1},relics:[],currentEncounter:null,battle:null,summary:{wins:0,captures:0,wild:0,trainers:0,specials:0,coinsEarned:0}};
}
function bossAt(n){return BOSS[n]||null;}
function encounterLabel(n){
  if(n===130)return "CHAMPION";
  if(n>=90&&n<=120&&n%10===0)return "ELITE FOUR";
  if(n<=80&&n%10===0)return "GYM LEADER";
  return "ENCOUNTER "+n;
}
function nextArea(no,boss){return boss&&area(boss.area)?area(boss.area):data.areas[(no-1)%data.areas.length];}
function uniqueItems(n){const pool=data.items.slice(),out=[];while(out.length<n&&pool.length)out.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);return out;}
function genEvent(no){
  const roll=Math.random(),type=roll<.34?"shop":roll<.67?"trader":"capture",max=maxSpeciesFor(no),event={type};
  if(type==="capture")event.offers=uniqueSpecies(3,max);
  if(type==="trader")event.offers=uniqueSpecies(2,max);
  if(type==="shop")event.stock=[
    {id:"potion",name:"Potion",price:30,desc:"Heal the active Pokémon by 40% of maximum HP during its turn."},
    {id:"revive",name:"Revive",price:65,desc:"Revive a fainted party Pokémon at 35% HP between encounters."},
    {id:"relic",name:"Tactical Charm",price:95,desc:"A permanent run relic that adds 8% damage to attacks."},
    ...uniqueItems(2).map(it=>({id:"held:"+it.name,name:it.name,price:it.berry?40:110,desc:it.desc+" Held item: give it to a Pokémon from your roster."}))
  ];
  return event;
}
function createNextEncounter(){
  if(!run||run.status!=="active")return;
  if(!run.party.some(m=>m.hp>0)){
    if(run.reserve.some(m=>m.hp>0)){notify("Your active party is down. Swap a healthy reserve Pokémon in first.");render();return;}
    run.status="dead";save();screen="run";render();return;
  }
  const no=run.encounterCount+1;
  if(no>130){run.status="won";save();render();return;}
  const boss=bossAt(no),max=maxSpeciesFor(no);
  let kind,event=null;
  if(boss)kind=boss.kind;
  else{
    const r=Math.random();
    kind=r<.53?"wild":r<.83?"trainer":"special";
    if(kind==="special")event=genEvent(no);
  }
  const chosenArea=nextArea(no,boss);
  run.encounterCount=no;
  run.currentEncounter={number:no,kind,areaId:chosenArea.id,boss:boss?boss.name:null,event,stage:kind==="special"?"event":"battle",resolved:false};
  if(kind==="special"){
    run.summary.specials++;
    event.offers?.forEach(id=>{store.profile.seen[id]=true;});
    save();screen="run";render();
  }else{
    run.battle=createBattle(run.currentEncounter,boss);
    if(!run.battle){run.status="dead";save();render();return;}
    startOfBattleAbilities(run.battle);
    run.battle.mons.forEach(m=>{store.profile.seen[m.speciesId]=true;});save();screen="run";render();resumeBattle();
  }
}
function randomSpawn(map,side,mons,mon){
  const list=[];
  for(let y=1;y<ROWS-1;y++)for(let x=0;x<COLS;x++){
    if(side==="left"&&x<3||side==="right"&&x>=COLS-3){
      if(!occupied(mons,x,y,null)&&canStand(map.cells[y][x],mon))list.push([x,y]);
    }
  }
  return list.length?rand(list):[side==="left"?1:COLS-2,Math.max(1,Math.min(ROWS-2,Math.floor(ROWS/2)+(mons.length%3)-1))];
}
function enemyLevel(no,boss){return Math.max(4,Math.min(48,avgLevel()+(boss?2:Math.floor(no/15))+(no>=90?3:0)));}
function createEnemy(id,level){
  const m=createCreature(id,level,data,1);m.uid=uid("enemy");return m;
}
function createBattle(enc,boss){
  const areaDef=area(enc.areaId)||data.areas[0],map=createMap(areaDef,(run.seed+enc.number*971)>>>0);
  const active=run.party.filter(m=>m.hp>0).slice(0,cap());
  if(!active.length)return null;
  const playerMons=active.map(original=>{
    const m=JSON.parse(JSON.stringify(original));m.uid=uid("field");m.ownerUid=original.uid;m.team=0;m.face="right";m.nextTurn=(1000/Math.max(1,m.speed))*(.8+Math.random()*.4);m.status=null;m.statusTurns=0;m.seeded=false;return m;
  });
  let ids=[],level=enemyLevel(enc.number,boss);
  if(boss)ids=boss.team.slice(0,cap());
  else if(enc.kind==="wild"){
    const n=1+Math.floor(Math.random()*Math.min(4,1+Math.floor(enc.number/8)));
    if(n>1&&Math.random()<.22){const id=randomSpecies(maxSpeciesFor(enc.number));ids=Array.from({length:n},()=>id);}
    else ids=Array.from({length:n},()=>randomSpecies(maxSpeciesFor(enc.number)));
    run.summary.wild++;
  }else{
    const n=1+Math.floor(Math.random()*cap());
    ids=Array.from({length:Math.min(cap(),n)},()=>randomSpecies(maxSpeciesFor(enc.number)));
    run.summary.trainers++;
  }
  const enemies=ids.map(id=>createEnemy(id,Math.max(3,level-Math.floor(Math.random()*3))));
  const placed=[];
  playerMons.forEach(m=>{const p=randomSpawn(map,"left",placed,m);m.x=p[0];m.y=p[1];m.face="right";placed.push(m);});
  enemies.forEach(m=>{const p=randomSpawn(map,"right",placed,m);m.x=p[0];m.y=p[1];m.face="left";placed.push(m);});
  enemies.forEach(m=>{if(boss||enc.kind!=="wild"){if(Math.random()<(boss?.8:.3))m.item=rand(data.items).name;}else if(Math.random()<.15)m.item="Oran Berry";});
  const bossLine=boss?[boss.name+" steps forward. "+boss.rule]:enc.kind==="wild"?"Wild Pokémon approach. You can recruit the last surviving wild Pokémon.":"A Trainer challenges you!";
  return {id:uid("battle"),number:enc.number,type:enc.kind,areaId:enc.areaId,mons:playerMons.concat(enemies),map,phase:"idle",activeId:null,clock:0,moved:false,selectedMoveId:null,direction:"right",smoke:[],smokeOwner:null,screens:{},log:[bossLine],result:null,busy:false,boss:boss?JSON.parse(JSON.stringify(boss)):null,enemyTeamSize:enemies.length,quick:false};
}
function addLog(s){
  const b=battle();if(!b)return;b.log.push(s);if(b.log.length>10)b.log.splice(0,b.log.length-10);
}
function alive(list){return list.filter(m=>m.hp>0);}
// ---- natures, abilities, held items ----
function ensureTraits(m){
  if(!m||m.nature)return;
  const sp=species(m.speciesId);
  m.nature="Hardy";m.ivs={hp:31,attack:31,defense:31,specialAttack:31,specialDefense:31,speed:31};m.evs={hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0};
  m.ability=sp?rollAbility(sp):null;m.item=m.item||null;m.canEvolve=!!(sp&&sp.evolutions&&sp.evolutions.length);
}
function migrateRun(){
  if(!run)return;
  run.items=run.items||{};run.items.held=run.items.held||{};
  [...(run.party||[]),...(run.reserve||[]),...((run.battle&&run.battle.mons)||[])].forEach(ensureTraits);
}
const has=(m,ab)=>m&&m.ability===ab;
const holds=(m,it)=>m&&m.item===it;
function abilityLine(m){const d=ABILITY_EFFECTS[m.ability]||data.abilitiesByName?.get(m.ability)?.desc||"";return m.ability?m.ability+(ABILITY_EFFECTS[m.ability]?"":" (no battle effect yet)"):"";}
function natureLine(m){const n=NATURES[m.nature]||[];return m.nature?(m.nature+(n.length?" (+"+STAT_LABEL[n[0]]+" −"+STAT_LABEL[n[1]]+")":" (neutral)")):"";}
function lowerStat(target,stat,delta,source){
  if(delta<0&&source&&source.team!==target.team){
    if(has(target,"Clear Body")||has(target,"White Smoke")){addLog(target.name+"'s "+target.ability+" prevents stat loss!");return false;}
    if(stat==="attack"&&has(target,"Hyper Cutter")){addLog(target.name+"'s Hyper Cutter prevents Attack loss!");return false;}
    if(stat==="defense"&&has(target,"Big Pecks")){addLog(target.name+"'s Big Pecks prevents Defense loss!");return false;}
    if(stat==="accuracy"&&has(target,"Keen Eye")){addLog(target.name+"'s Keen Eye prevents accuracy loss!");return false;}
  }
  return applyStage(target,stat,delta);
}
const STAT_NAMES={attack:"Attack",defense:"Defense",specialAttack:"Sp. Atk",specialDefense:"Sp. Def",speed:"Speed",accuracy:"accuracy",evasion:"evasion"};
function applyBoosts(target,boosts,source){
  for(const [k,v] of Object.entries(boosts||{})){
    if(!STAT_NAMES[k]||!v)continue;
    if(k==="evasion"){if(lowerStat(target,"accuracy",-v,source))addLog(target.name+"'s evasion "+(v>0?"rose!":"fell!"));continue;}
    if(lowerStat(target,k,v,source))addLog(target.name+"'s "+STAT_NAMES[k]+(v>=2?" rose sharply!":v>0?" rose!":v<=-2?" harshly fell!":" fell!"));
  }
}
function hurt(m,amount,why){
  if(m.hp<=0||amount<=0)return 0;
  const d=Math.min(m.hp,Math.max(1,Math.floor(amount)));m.hp-=d;addLog(m.name+" lost "+d+" HP"+(why?" ("+why+")":"")+".");
  if(m.hp<=0)addLog(m.name+" fainted!");else checkBerry(m);
  return d;
}
function heal(m,amount,why){
  if(m.hp<=0)return 0;const g=Math.min(m.maxHp-m.hp,Math.max(1,Math.floor(amount)));if(g<=0)return 0;m.hp+=g;addLog(m.name+" restored "+g+" HP"+(why?" ("+why+")":"")+".");return g;
}
function checkBerry(m){
  if(m.hp<=0||m.hp>m.maxHp/2)return;
  if(holds(m,"Oran Berry")){m.item=null;heal(m,10,"Oran Berry");}
  else if(holds(m,"Sitrus Berry")){m.item=null;heal(m,m.maxHp/4,"Sitrus Berry");}
}
function startOfBattleAbilities(b){
  b.mons.filter(m=>has(m,"Intimidate")).forEach(m=>{
    addLog(m.name+"'s Intimidate!");
    b.mons.filter(o=>o.team!==m.team&&o.hp>0).forEach(o=>{if(lowerStat(o,"attack",-1,m))addLog(o.name+"'s Attack fell!");});
  });
}
function foesOf(actor,b=battle()){return b?b.mons.filter(m=>m.team!==actor.team&&m.hp>0):[];}
function winner(b){
  if(!alive(b.mons.filter(m=>m.team===0)).length)return "loss";
  if(!alive(b.mons.filter(m=>m.team===1)).length)return "win";
  return null;
}
function captureAvailable(){
  const b=battle(),a=activeMon();
  return !!(b&&a&&b.type==="wild"&&a.team===0&&foesOf(a,b).length===1&&!b.result);
}
function syncPartyFromBattle(b){
  for(const m of b.mons.filter(x=>x.team===0)){
    const own=run.party.find(x=>x.uid===m.ownerUid);
    if(!own)continue;
    own.hp=Math.max(0,Math.min(own.maxHp,m.hp));own.pp=Object.assign({},m.pp);own.level=m.level;own.xp=m.xp;
    own.stages={attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0,accuracy:0};own.status=null;own.statusTurns=0;own.seeded=false;
  }
}
function addOwned(mon){
  const newMon=JSON.parse(JSON.stringify(mon));newMon.uid=uid("mon");newMon.team=0;newMon.ownerUid=undefined;newMon.x=0;newMon.y=0;newMon.status=null;newMon.statusTurns=0;newMon.seeded=false;
  if(run.party.length<cap()){run.party.push(newMon);return "party";}
  run.reserve.push(newMon);return "reserve";
}
function healAfterWin(isBoss){
  run.party.forEach(m=>{
    if(m.hp>0)m.hp=Math.min(m.maxHp,m.hp+Math.max(1,Math.round(m.maxHp*(isBoss?.25:.08))));
    m.status=null;m.statusTurns=0;m.seeded=false;
    m.moves.forEach(id=>{const mv=move(id);if(mv)m.pp[id]=Math.min(mv.pp,(m.pp[id]||0)+(isBoss?3:1));});
  });
}
function finishBattle(outcome,captured){
  const b=battle();if(!b||b.result)return;
  syncPartyFromBattle(b);b.result=outcome;b.phase="over";b.activeId=null;b.busy=false;
  const enc=curEncounter(),boss=b.boss;
  if(outcome==="win"||outcome==="capture"){
    const isBoss=!!boss;
    const enemyCoins=b.type==="wild"?12:18;
    const coins=Math.floor((isBoss?90+b.number:enemyCoins+b.number*2)*(outcome==="capture"?.45:1));
    run.money+=coins;run.summary.coinsEarned+=coins;run.summary.wins++;
    const xp=(isBoss?42:14)+Math.floor(b.number*.65)+b.enemyTeamSize*4;
    // Effort values: each defeated foe gives 4 EVs in its highest base stat (max 252 per stat, 510 total).
    const foes=b.mons.filter(m=>m.team===1&&m.hp<=0);
    run.party.forEach(m=>{
      ensureTraits(m);
      foes.forEach(f=>{const sp=species(f.speciesId);if(!sp)return;const k=STAT_KEYS.reduce((a,c)=>sp.base[c]>sp.base[a]?c:a,"hp");
        const total=STAT_KEYS.reduce((t,c)=>t+(m.evs[c]||0),0);const add=Math.min(4,252-(m.evs[k]||0),510-total);if(add>0)m.evs[k]=(m.evs[k]||0)+add;});
      recalcLevel(m,data);
    });
    run.party.forEach(m=>addExperience(m,xp,data).forEach(addLog));
    healAfterWin(isBoss);
    if(captured){
      const where=addOwned(captured);
      store.profile.caught[captured.speciesId]=true;store.profile.seen[captured.speciesId]=true;store.profile.unlocked[captured.speciesId]=true;
      run.summary.captures++;addLog(captured.name+" joined your "+where+".");
    }
    if(boss&&boss.kind==="gym"){
      if(!run.badges.includes(boss.badge))run.badges.push(boss.badge);
      addLog("Badge earned: "+boss.badge+" Badge.");
      const old=capacityForBadges(run.badges.length-1),now=capacityForBadges(run.badges.length);
      if(now>old)addLog("Party capacity increased to "+now+" Pokémon.");
    }else if(boss&&boss.kind==="elite"){
      if(!run.leagueWins.includes(b.number))run.leagueWins.push(b.number);
    }else if(boss&&boss.kind==="champion"){
      run.status="won";store.profile.wins++;
      addLog("CHAMPION DEFEATED. Kanto is yours!");
    }
    run.summary.bestEncounter=Math.max(run.summary.bestEncounter||0,run.encounterCount);
    store.profile.bestEncounter=Math.max(store.profile.bestEncounter||0,run.encounterCount);
    enc.stage="reward";enc.resolved=true;enc.reward={coins,captured:captured?captured.speciesId:null};
  }else{
    run.status="dead";store.profile.bestEncounter=Math.max(store.profile.bestEncounter||0,run.encounterCount);
    addLog("Your active party was defeated. This run has ended.");
    enc.stage="defeat";enc.resolved=true;
  }
  save();render();
}
function endTurn(quick){
  const b=battle();if(!b||b.result)return;
  const a=activeMon();
  if(a){a.nextTurn=b.clock+(1000/Math.max(1,a.speed))*(quick?.8:1);}
  if(b.screens&&a&&b.screens[a.team+":defense"]>0)b.screens[a.team+":defense"]--;
  if(b.smokeOwner&&a&&b.smokeOwner===a.uid){b.smoke=[];b.smokeOwner=null;addLog("The smoke clears.");}
  b.activeId=null;b.phase="idle";b.selectedMoveId=null;b.moved=false;b.busy=false;b.reach=null;
  save();render();
  setTimeout(beginNextTurn,180);
}
const STATUS_BLOCK={sleep:["Insomnia","Vital Spirit"],paralysis:["Limber"],poison:["Immunity"],confusion:["Own Tempo"],freeze:["Magma Armor"],burn:["Water Veil"]};
const STATUS_TYPE_BLOCK={paralysis:["Electric"],poison:["Poison","Steel"],burn:["Fire"],freeze:["Ice"],seeded:["Grass"]};
function applyStatus(target,status,source){
  if(!target||target.hp<=0)return false;
  if((STATUS_TYPE_BLOCK[status]||[]).some(t=>target.types.includes(t)))return false;
  if((STATUS_BLOCK[status]||[]).includes(target.ability)){addLog(target.name+"'s "+target.ability+" prevents it!");return false;}
  if(status==="seeded"){if(target.seeded)return false;target.seeded=true;return true;}
  if(status==="confusion"){if(target.confused)return false;target.confused=2+Math.floor(Math.random()*3);return true;}
  if(target.status&&target.status!=="focus")return false;
  target.status=status;target.statusTurns=status==="sleep"?2+Math.floor(Math.random()*2):0;
  if(holds(target,"Lum Berry")){target.item=null;target.status=null;addLog(target.name+"'s Lum Berry cured it!");return false;}
  if(has(target,"Synchronize")&&source&&source!==target&&["poison","paralysis","burn"].includes(status)&&!source.status){source.status=status;addLog(target.name+"'s Synchronize passed "+status+" to "+source.name+"!");}
  return true;
}
function accuracyChance(actor,target,mv,b){
  if(has(actor,"No Guard")||has(target,"No Guard"))return 1;
  let acc=mv.accuracy==null?1:mv.accuracy/100;
  if(has(actor,"Compound Eyes"))acc*=1.3;
  if(has(actor,"Hustle")&&mv.category==="physical")acc*=.8;
  if(holds(target,"Bright Powder"))acc*=.9;
  acc*=stageMultiplier(actor.stages.accuracy||0);
  if(b.map.cells[actor.y][actor.x].terrain==="tall"&&!actor.types.includes("Grass"))acc*=.9;
  if(b.map.cells[target.y][target.x].terrain==="tall"&&!target.types.includes("Grass"))acc*=.9;
  if(b.smoke.some(t=>t[0]===target.x&&t[1]===target.y))acc*=.75;
  acc/=stageMultiplier(target.stages.accuracy||0);
  if(target.status==="paralysis"&&mv.name==="Body Slam")acc*=1;
  return Math.max(.15,Math.min(1,acc));
}
function runMoveEffect(actor,target,mv,effect,b){
  if(!effect)return false;
  if(effect.reset){
    b.mons.forEach(m=>{m.stages={attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0,accuracy:0};});
    addLog("Haze reset all stat stages.");return true;
  }
  if(effect.boosts){
    const targets=effect.target==="self"?[actor]:effect.target==="all"?alive(b.mons):[target].filter(Boolean);
    if(!targets.length){addLog("No target was in range.");return true;}
    targets.forEach(t=>{
      if(t!==actor&&effect.target==="opponent"&&Math.random()>accuracyChance(actor,t,mv,b)){addLog(mv.name+" missed "+t.name+"!");return;}
      applyBoosts(t,effect.boosts,actor);
    });
    if(effect.status&&target&&applyStatus(target,effect.status,actor))addLog(target.name+" is afflicted with "+effect.status+"!");
    return true;
  }
  if(effect.heal){
    if(effect.cure){actor.status=null;actor.statusTurns=0;actor.seeded=false;}
    if(effect.selfSleep){actor.status="sleep";actor.statusTurns=2;}
    const amount=effect.heal>=1?actor.maxHp:Math.max(1,Math.floor(actor.maxHp*effect.heal));
    const gained=Math.min(amount,actor.maxHp-actor.hp);actor.hp+=gained;
    addLog(gained?actor.name+" recovered "+gained+" HP.":actor.name+" is already at full HP.");return true;
  }
  if(effect.stat&&effect.delta){
    const targets=effect.target==="self"?[actor]:effect.target==="all"?alive(b.mons):[target].filter(Boolean);
    let changed=false;
    targets.forEach(t=>{changed=applyStage(t,effect.stat,effect.delta)||changed;});
    if(effect.screen)b.screens[actor.team+":"+effect.stat]=2;
    addLog(changed?(effect.target==="self"?actor.name+"'s "+effect.stat+" rose!":targets.length>1?"Stat stages changed.":targets[0].name+"'s "+effect.stat+" "+(effect.delta>0?"rose!":"fell!")):"It had no further effect.");
    if(effect.smoke){
      b.smoke=affectedTiles(actor,mv,b.direction,b.map);b.smokeOwner=actor.uid;
      addLog("A smoke screen fills the target area.");
    }
    return true;
  }
  if(effect.status){
    if(!target){addLog("No target was in range.");return true;}
    if(Math.random()<accuracyChance(actor,target,mv,b)){
      if(applyStatus(target,effect.status,actor))addLog(target.name+(effect.status==="seeded"?" was seeded!":effect.status==="confusion"?" became confused!":" is afflicted with "+effect.status+"!"));
      else addLog("It had no further effect.");
    }else addLog(mv.name+" missed "+target.name+"!");
    return true;
  }
  if(effect.skip&&target){target.status="sleep";target.statusTurns=1;addLog(target.name+" was forced to pause!");return true;}
  return false;
}
function resolveMove(actor,id,direction){
  const b=battle(),mv=move(id);if(!b||!mv||!actor||actor.hp<=0)return;
  if(!(actor.pp[id]>0)){notify("No PP left for "+mv.name+".");return;}
  actor.pp[id]--;b.direction=direction||actor.face||"right";actor.face=b.direction;
  const tiles=affectedTiles(actor,mv,b.direction,b.map),tileSet=new Set(tiles.map(t=>t[0]+","+t[1]));
  const hits=foesOf(actor,b).filter(t=>tileSet.has(t.x+","+t.y));
  const effect=moveEffect(mv);
  addLog(actor.name+" used "+mv.name+"!");
  if(mv.category==="status"||effect){
    if(isSelfMove(mv))runMoveEffect(actor,null,mv,effect||{target:"self",stat:"defense",delta:1},b);
    else if(effect&&(effect.target==="opponent"&&(effect.status||effect.stat||effect.skip||effect.boosts))){
      if(!hits.length)addLog("…but nothing was in range.");
      hits.forEach(t=>runMoveEffect(actor,t,mv,effect,b));
    }else if(effect&&effect.target==="self")runMoveEffect(actor,null,mv,effect,b);
    else if(effect&&effect.target==="all")runMoveEffect(actor,null,mv,effect,b);
    else if(!effect){
      addLog("But nothing happened. ("+mv.name+" has no effect in this game yet.)");
    }
  }else{
    if(!hits.length)addLog("…but nothing was in range.");
    let dealt=0;
    hits.forEach(target=>{
      if(target.hp<=0||actor.hp<=0)return;
      if(Math.random()>accuracyChance(actor,target,mv,b)){addLog(mv.name+" missed "+target.name+".");return;}
      if(mv.ohko){
        if(target.level>actor.level||has(target,"Sturdy")){addLog(target.name+" is unaffected!");return;}
        target.hp=0;addLog("It's a one-hit KO! "+target.name+" fainted!");return;
      }
      const hitsN=mv.multihit?(has(actor,"Skill Link")?mv.multihit[1]:mv.multihit[0]+Math.floor(Math.random()*(mv.multihit[1]-mv.multihit[0]+1))):1;
      let total=0,landed=0,lastR=null;
      for(let h=0;h<hitsN&&target.hp>0;h++){
        const r=calculateDamage(actor,target,mv);lastR=r;
        if(r.immune){
          if(r.immune==="heal"){addLog(target.name+"'s "+target.ability+" absorbs the attack!");heal(target,target.maxHp/4);}
          else addLog(target.name+"'s "+target.ability+" makes it immune!");
          return;
        }
        if(r.effectiveness===0){addLog("It had no effect on "+target.name+".");return;}
        const boost=1+(run.relics||[]).reduce((s2,x)=>s2+(x.damage||0),0);
        const screen=target.team===0&&b.screens[target.team+":defense"]>0?.5:1;
        let dmg=Math.min(target.hp,Math.max(0,Math.floor(r.damage*boost*screen)));
        if(dmg>=target.hp&&target.hp===target.maxHp&&(has(target,"Sturdy")||holds(target,"Focus Sash"))){
          dmg=target.hp-1;addLog(target.name+" endured the hit with "+(has(target,"Sturdy")?"Sturdy":"its Focus Sash")+"!");if(holds(target,"Focus Sash"))target.item=null;
        }
        target.hp=Math.max(0,target.hp-dmg);total+=dmg;landed++;
        if(r.critical)addLog("Critical hit!");
        // contact punishments
        if((mv.flags||[]).includes("contact")&&actor.hp>0){
          const roll=Math.random();
          if(has(target,"Static")&&roll<.3&&applyStatus(actor,"paralysis",target))addLog(target.name+"'s Static paralyzed "+actor.name+"!");
          if(has(target,"Poison Point")&&roll<.3&&applyStatus(actor,"poison",target))addLog(target.name+"'s Poison Point poisoned "+actor.name+"!");
          if(has(target,"Flame Body")&&roll<.3&&applyStatus(actor,"burn",target))addLog(target.name+"'s Flame Body burned "+actor.name+"!");
          if(has(target,"Effect Spore")&&roll<.3){const st=rand(["poison","paralysis","sleep"]);if(applyStatus(actor,st,target))addLog(target.name+"'s Effect Spore: "+actor.name+" is afflicted with "+st+"!");}
          if((has(target,"Rough Skin")||has(target,"Iron Barbs"))&&!has(actor,"Magic Guard"))hurt(actor,actor.maxHp/8,target.ability);
          if(holds(target,"Rocky Helmet")&&!has(actor,"Magic Guard"))hurt(actor,actor.maxHp/6,"Rocky Helmet");
        }
      }
      if(!landed)return;
      dealt+=total;
      addLog(target.name+" took "+total+" damage"+(hitsN>1?" ("+landed+" hits)":"")+".");
      if(lastR&&lastR.effectiveness>1)addLog("It's super effective!");
      else if(lastR&&lastR.effectiveness<1)addLog("It's not very effective…");
      if(target.hp<=0)addLog(target.name+" fainted!");
      else{
        checkBerry(target);
        // added effects (secondary chances)
        if(!has(target,"Shield Dust"))for(const sec of mv.secondary||[]){
          const chance=Math.min(100,sec.chance*(has(actor,"Serene Grace")?2:1));
          if(Math.random()*100>=chance)continue;
          if(sec.status&&applyStatus(target,sec.status,actor))addLog(target.name+(sec.status==="confusion"?" became confused!":" is afflicted with "+sec.status+"!"));
          if(sec.boosts)applyBoosts(target,sec.boosts,actor);
        }
      }
      for(const sec of mv.secondary||[])if(sec.selfBoosts&&Math.random()*100<sec.chance)applyBoosts(actor,sec.selfBoosts,actor);
      if(mv.drain&&actor.hp>0)heal(actor,total*mv.drain,"drain");
      if(mv.recoil&&!has(actor,"Rock Head")&&!has(actor,"Magic Guard"))hurt(actor,total*mv.recoil,"recoil");
    });
    if(dealt>0&&actor.hp>0){
      if(mv.selfBoosts)applyBoosts(actor,mv.selfBoosts,actor);
      if(holds(actor,"Life Orb")&&!has(actor,"Magic Guard"))hurt(actor,actor.maxHp/10,"Life Orb");
      if(holds(actor,"Shell Bell"))heal(actor,dealt/8,"Shell Bell");
    }
  }
  if(actor.seeded&&actor.hp>0){const drain=Math.min(actor.hp,Math.max(1,Math.ceil(actor.maxHp*.05)));actor.hp-=drain;addLog(actor.name+" lost "+drain+" HP to Leech Seed.");}
  const w=winner(b);
  if(w){finishBattle(w);return;}
  endTurn(mv.name==="Quick Attack");
}
function playerCapture(){
  const b=battle(),a=activeMon();if(!b||!a||!captureAvailable()||b.busy)return;
  const target=foesOf(a,b)[0],hpFactor=1-target.hp/target.maxHp;
  const legendary=[144,145,146,150,151].includes(target.speciesId);
  const chance=Math.min(.9,(legendary?.05:.18)+hpFactor*.62+(target.status?.12:0));
  addLog("You attempt to recruit "+target.name+"…");
  if(Math.random()<chance){
    const caught=JSON.parse(JSON.stringify(target));caught.hp=Math.max(1,Math.floor(caught.maxHp*.35));caught.status=null;
    b.mons=b.mons.filter(m=>m.uid!==target.uid);
    finishBattle("capture",caught);
  }else{addLog(target.name+" resisted recruitment!");endTurn(false);}
}
function usePotion(){
  const b=battle(),a=activeMon();if(!b||!a||b.busy||b.phase==="aim"&&b.selectedMoveId)return;
  if(!(run.items.potion>0)||a.hp>=a.maxHp){notify("No Potion available or HP is already full.");return;}
  run.items.potion--;const gained=Math.min(a.maxHp-a.hp,Math.ceil(a.maxHp*.4));a.hp+=gained;
  addLog("Potion restored "+gained+" HP to "+a.name+".");endTurn(false);
}
function doWait(){const a=activeMon(),b=battle();if(!a||!b||a.team!==0||b.busy)return;addLog(a.name+" waits.");endTurn(false);}
function playerMoveTo(x,y){
  const b=battle(),a=activeMon();if(!b||!a||a.team!==0||b.phase!=="move"||b.busy)return;
  const reach=reachableMap(b.map,b.mons,a),route=reach[x+","+y];if(!route||route.d<=0)return;
  b.busy=true;save();render();
  (async()=>{
    for(const step of route.path){
      const nx=step[0],ny=step[1],dx=nx-a.x,dy=ny-a.y;
      a.face=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");
      a.x=nx;a.y=ny;syncTokenPositions();await wait(65);
    }
    b.moved=true;b.phase="act";b.busy=false;addLog(a.name+" moved.");
    save();render();
  })();
}
function selectMove(id){
  const b=battle(),a=activeMon(),mv=move(id);
  if(!b||!a||a.team!==0||b.busy||!["move","act"].includes(b.phase)||!mv||!(a.pp[id]>0))return;
  b.selectedMoveId=id;b.phase="aim";b.direction=a.face||"right";save();render();
}
function confirmMove(){
  const b=battle(),a=activeMon();if(!b||!a||a.team!==0||b.phase!=="aim"||b.busy||!b.selectedMoveId)return;
  resolveMove(a,b.selectedMoveId,b.direction);
}
function cancelAim(){const b=battle();if(!b||b.busy||b.phase!=="aim")return;b.phase=b.moved?"act":"move";b.selectedMoveId=null;save();render();}
function skipBadStatus(a,b){
  // start-of-turn abilities and held items
  if(has(a,"Speed Boost")&&applyStage(a,"speed",1))addLog(a.name+"'s Speed Boost raised its Speed!");
  if(has(a,"Shed Skin")&&a.status&&Math.random()<.3){addLog(a.name+" shed its skin and cured its "+a.status+"!");a.status=null;}
  if(holds(a,"Leftovers")&&a.hp<a.maxHp)heal(a,a.maxHp/16,"Leftovers");
  if(holds(a,"Black Sludge")){if(a.types.includes("Poison")){if(a.hp<a.maxHp)heal(a,a.maxHp/16,"Black Sludge");}else hurt(a,a.maxHp/8,"Black Sludge");}
  if(a.status==="freeze"){
    if(Math.random()<.2){a.status=null;addLog(a.name+" thawed out!");}
    else{addLog(a.name+" is frozen solid!");return true;}
  }
  if(a.status==="burn"&&!has(a,"Magic Guard"))hurt(a,a.maxHp/16,"burn");
  if(a.hp<=0)return true;
  if(a.confused){
    a.confused--;
    if(a.confused<=0){addLog(a.name+" snapped out of confusion!");}
    else if(Math.random()<1/3){hurt(a,a.maxHp*.08,"confusion");return true;}
  }
  if(a.status==="sleep"){
    a.statusTurns=(a.statusTurns||1)-1;
    if(a.statusTurns<=0){a.status=null;addLog(a.name+" woke up!");}
    else{addLog(a.name+" is asleep.");return true;}
  }
  if(a.status==="paralysis"&&Math.random()<.25){addLog(a.name+" is paralyzed and cannot move!");return true;}
  if(a.status==="confusion"&&Math.random()<.25){
    const loss=Math.min(a.hp,Math.max(1,Math.floor(a.maxHp*.08)));a.hp-=loss;addLog(a.name+" hurt itself in confusion ("+loss+" HP).");return true;
  }else if(a.status==="confusion"&&Math.random()<.25)a.status=null;
  if(a.status==="poison"){
    if(has(a,"Poison Heal")){if(a.hp<a.maxHp)heal(a,a.maxHp/8,"Poison Heal");}
    else if(!has(a,"Magic Guard")){const d=Math.min(a.hp,Math.max(1,Math.ceil(a.maxHp/16)));a.hp-=d;addLog(a.name+" takes "+d+" poison damage.");}
  }
  if(a.seeded){const d=Math.min(a.hp,Math.max(1,Math.ceil(a.maxHp*.05)));a.hp-=d;addLog(a.name+" loses "+d+" HP to Leech Seed.");}
  return false;
}
function beginNextTurn(){
  const b=battle();if(!b||b.result||b.busy||run.status!=="active"||pauseOpen||settingsOpen)return;
  const w=winner(b);if(w){finishBattle(w);return;}
  if(b.activeId)return;
  const list=alive(b.mons).sort((a,c)=>a.nextTurn-c.nextTurn||c.speed-a.speed),a=list[0];
  if(!a)return;
  b.clock=a.nextTurn;b.activeId=a.uid;b.turnCount=(b.turnCount||0)+1;battlePanel="";b.selectedMoveId=null;b.moved=false;b.direction=a.face||"right";
  if(b.smokeOwner===a.uid){b.smoke=[];b.smokeOwner=null;addLog("The smoke clears.");}
  if(skipBadStatus(a,b)){
    if(a.hp<=0)addLog(a.name+" fainted!");
    if(winner(b)){finishBattle(winner(b));return;}
    a.nextTurn=b.clock+1000/Math.max(1,a.speed);b.activeId=null;save();setTimeout(beginNextTurn,100);return;
  }
  if(a.hp<=0){a.nextTurn=b.clock+1000/Math.max(1,a.speed);b.activeId=null;save();setTimeout(beginNextTurn,100);return;}
  if(a.team===0){b.phase="move";b.busy=false;save();render();}
  else{b.phase="ai";b.busy=true;save();render();const token=++aiToken;setTimeout(()=>{if(token===aiToken)runAITurn(b.id,a.uid);},350);}
}
function chooseAI(actor,b){
  const foes=foesOf(actor,b),reach=reachableMap(b.map,b.mons,actor);let best=null;
  for(const key of Object.keys(reach)){
    const pos=reach[key],candidate=Object.assign({},actor,{x:pos.x,y:pos.y});
    for(const id of actor.moves){
      if(!(actor.pp[id]>0))continue;
      const mv=move(id);if(!mv)continue;
      const eff=moveEffect(mv);
      for(const d of ["up","right","down","left"]){
        const cells=affectedTiles(candidate,mv,d,b.map),set=new Set(cells.map(t=>t[0]+","+t[1]));let score=0;
        for(const foe of foes){
          if(!set.has(foe.x+","+foe.y))continue;
          if(mv.power)score+=(mv.power||0)*typeEffectiveness(mv.type,foe.types)*(actor.types.includes(mv.type)?1.5:1);
          else if(eff&&eff.heal)score+=actor.hp/actor.maxHp<.45?24:0;
          else if(eff&&eff.status)score+=foe.status?0:17;
          else if(eff&&eff.stat)score+=eff.delta<0?12:0;
          else score+=5;
        }
        if(pos.d>0)score*=.98;
        if(score>0&&(!best||score>best.score))best={score,pos,id,d};
      }
    }
  }
  if(best)return best;
  let bestPos=null;
  for(const key of Object.keys(reach)){
    const pos=reach[key],dist=Math.min(...foes.map(f=>Math.abs(f.x-pos.x)+Math.abs(f.y-pos.y)));
    if(!bestPos||dist<bestPos.dist)bestPos={pos,dist};
  }
  return bestPos?{score:0,pos:bestPos.pos,id:null,d:directionTo({x:bestPos.pos.x,y:bestPos.pos.y},foes[0].x,foes[0].y)}:null;
}
async function runAITurn(battleId,actorUid){
  const b=battle();if(!b||b.id!==battleId||b.result)return;
  while(pauseOpen||settingsOpen){await wait(100);if(!battle()||battle().id!==battleId||b.result)return;}
  const a=b.mons.find(m=>m.uid===actorUid&&m.hp>0);
  if(!a){b.busy=false;b.activeId=null;beginNextTurn();return;}
  const plan=chooseAI(a,b);
  if(!plan){b.busy=false;endTurn(false);return;}
  if(plan.pos&&plan.pos.d>0){
    const reach=reachableMap(b.map,b.mons,a),path=(reach[plan.pos.x+","+plan.pos.y]||{}).path||[];
    for(const step of path){
      while(pauseOpen||settingsOpen){await wait(100);if(battle()!==b||b.result)return;}
      if(battle()!==b||b.result)return;
      const nx=step[0],ny=step[1],dx=nx-a.x,dy=ny-a.y;
      a.face=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");
      a.x=nx;a.y=ny;syncTokenPositions();await wait(70);
    }
  }
  while(pauseOpen||settingsOpen){await wait(100);if(!battle()||battle().id!==battleId||b.result)return;}
  if(!battle()||battle().id!==battleId||b.result)return;
  b.busy=false;
  if(plan.id)resolveMove(a,plan.id,plan.d);
  else{addLog(a.name+" waits.");endTurn(false);}
}
function resumeBattle(){
  const b=battle();if(!b||b.result)return;
  if(b.activeId){
    const a=b.mons.find(m=>m.uid===b.activeId&&m.hp>0);
    if(a&&a.team===1){b.phase="ai";b.busy=true;render();const token=++aiToken;setTimeout(()=>{if(token===aiToken)runAITurn(b.id,a.uid);},300);}
    else{b.busy=false;render();}
  }else beginNextTurn();
}
function closeReward(){
  if(!run)return;
  run.battle=null;
  if(run.status==="won"){save();screen="run";render();return;}
  if(run.status==="dead"){save();screen="run";render();return;}
  const e=curEncounter();if(e)e.stage="complete";
  save();render();
}
function endSpecial(){
  const e=curEncounter();if(!e)return;e.stage="complete";e.resolved=true;save();render();
}
function recruit(id,level){
  const mon=createCreature(id,Math.max(4,Math.min(35,level||avgLevel())),data,0);
  const dest=addOwned(mon);store.profile.caught[id]=true;store.profile.seen[id]=true;store.profile.unlocked[id]=true;
  notify(mon.name+" joined your "+dest+".");
}
function buy(itemId){
  const e=curEncounter(),item=e&&e.event&&e.event.stock&&e.event.stock.find(x=>x.id===itemId);
  if(!item||run.money<item.price)return;
  run.money-=item.price;
  if(itemId==="potion")run.items.potion++;
  else if(itemId==="revive")run.items.revive++;
  else if(itemId==="relic")run.relics.push({id:uid("relic"),name:"Tactical Charm",damage:.08});
  else if(itemId.startsWith("held:")){run.items.held=run.items.held||{};const n=itemId.slice(5);run.items.held[n]=(run.items.held[n]||0)+1;}
  save();render();notify(item.name+" purchased.");
}
function chooseTrade(id){
  const e=curEncounter();if(!e||!e.event)return;
  e.event.selectedSpecies=id;save();render();
}
function confirmTrade(){
  const e=curEncounter(),event=e&&e.event;if(!event||!event.selectedSpecies)return;
  const targetUid=event.tradeTargetUid||run.party[0]?.uid,index=run.party.findIndex(m=>m.uid===targetUid);
  if(index<0){notify("Choose a Pokémon from your party to trade.");return;}
  const old=run.party[index],incoming=createCreature(event.selectedSpecies,Math.max(4,Math.min(35,avgLevel())),data,0);
  run.party[index]=incoming;old.uid=uid("reserve");old.x=0;old.y=0;old.status=null;run.reserve.push(old);
  store.profile.caught[incoming.speciesId]=true;store.profile.seen[incoming.speciesId]=true;store.profile.unlocked[incoming.speciesId]=true;
  addLog("Traded "+old.name+" for "+incoming.name+".");notify("Trade complete: "+incoming.name+" joins the party.");endSpecial();
}
function swapReserve(reserveUid,replaceUid){
  const ri=run.reserve.findIndex(m=>m.uid===reserveUid);if(ri<0)return;
  if(curEncounter()&&curEncounter().stage==="battle"){notify("You can swap Pokémon between encounters.");return;}
  if(run.party.length<cap()){
    run.party.push(run.reserve.splice(ri,1)[0]);save();render();notify("Pokémon added to party.");return;
  }
  const pi=run.party.findIndex(m=>m.uid===replaceUid);if(pi<0){notify("Choose which party Pokémon to replace.");return;}
  const arriving=run.reserve.splice(ri,1)[0],leaving=run.party[pi];run.party[pi]=arriving;run.reserve.push(leaving);
  save();render();notify("Party swapped.");
}
function revive(monUid){
  if(run.items.revive<=0){notify("No Revives left.");return;}
  const mon=run.party.concat(run.reserve).find(m=>m.uid===monUid);
  if(!mon||mon.hp>0)return;
  run.items.revive--;mon.hp=Math.ceil(mon.maxHp*.35);mon.status=null;save();render();notify(mon.name+" was revived.");
}
function fmtBadgeRow(){
  return '<div class="badge-row">'+BADGES.map((b,i)=>'<span class="badge '+(run.badges.includes(b[0])?"earned":"")+'" title="'+b[0]+' Badge">'+(i+1)+'</span>').join("")+'</div>';
}
function hpbar(mon){
  const r=Math.max(0,Math.min(1,mon.hp/Math.max(1,mon.maxHp)));
  return '<div class="hp"><span class="'+(r<.25?"critical":r<.5?"low":"")+'" style="width:'+(r*100)+'%"></span></div>';
}
function giveItem(monUid,name){
  const m=[...run.party,...run.reserve].find(x=>x.uid===monUid);if(!m)return;
  run.items.held=run.items.held||{};
  if(m.item){run.items.held[m.item]=(run.items.held[m.item]||0)+1;}
  m.item=null;
  if(name&&run.items.held[name]>0){run.items.held[name]--;if(!run.items.held[name])delete run.items.held[name];m.item=name;}
  save();render();notify(name?m.name+" is now holding "+name+".":m.name+"'s item was returned to the bag.");
}
function monTraits(m){
  ensureTraits(m);
  const ab=m.ability?'<span title="'+esc(ABILITY_EFFECTS[m.ability]||data.abilitiesByName.get(m.ability)?.desc||"")+'">'+esc(m.ability)+(ABILITY_EFFECTS[m.ability]?"":"*")+'</span>':"";
  return '<small class="mon-traits">'+esc(natureLine(m))+' · '+ab+(m.item?' · @ '+esc(m.item):'')+'</small>';
}
function itemControl(m,can){
  const bag=Object.entries(run.items.held||{}).filter(([,n])=>n>0);
  if(!can||(!bag.length&&!m.item))return "";
  return '<div class="item-control"><select class="search" data-role="item-select" data-uid="'+m.uid+'"><option value="">'+(m.item?"Take "+esc(m.item):"No item")+'</option>'+bag.map(([n,c])=>'<option value="'+esc(n)+'">'+esc(n)+' ×'+c+'</option>').join("")+'</select><button class="btn small" data-action="give-item" data-uid="'+m.uid+'">Give</button></div>';
}
function renderRoster(){
  if(!run)return "";
  const can=!(curEncounter()&&curEncounter().stage==="battle");
  let html='<section class="panel"><div class="panel-head"><h2>Party & reserve</h2><span class="tag">'+run.party.length+'/'+cap()+' PARTY</span></div><div class="panel-body"><p class="note">Party capacity grows after badges 2, 4, and 6. Extra recruits wait in reserve. Swap between encounters.</p><div class="team-list">';
  html+=run.party.map(m=>'<div class="team-item">'+showSprite(m.speciesId,"down","mon-art")+'<div class="team-info"><strong>'+esc(m.name)+' · Lv.'+m.level+'</strong><small>'+m.hp+'/'+m.maxHp+' HP · '+m.types.join("/")+'</small>'+monTraits(m)+hpbar(m)+itemControl(m,can)+'</div>'+(m.hp<=0&&run.items.revive>0&&can?'<button class="btn small" data-action="revive" data-uid="'+m.uid+'">Revive</button>':"")+'</div>').join("");
  html+='</div>';
  if(run.reserve.length){
    html+='<div style="margin-top:16px"><div class="row-between"><h3 style="font-size:12px">Reserve</h3><span class="tag">'+run.reserve.length+' STORED</span></div><div class="team-list">';
    html+=run.reserve.map(m=>{
      const replaceOptions=run.party.map(p=>'<option value="'+p.uid+'">'+esc(p.name)+'</option>').join("");
      const action=run.party.length<cap()?'<button class="btn small" data-action="add-reserve" data-uid="'+m.uid+'" '+(!can?"disabled":"")+'>Add</button>':'<div style="display:flex;gap:4px;align-items:center"><select class="search" style="width:125px;min-height:30px;padding:4px;font-size:10px" data-role="swap-select" data-reserve="'+m.uid+'" '+(!can?"disabled":"")+'>'+replaceOptions+'</select><button class="btn small" data-action="swap-reserve" data-uid="'+m.uid+'" '+(!can?"disabled":"")+'>Swap</button></div>';
      return '<div class="team-item">'+showSprite(m.speciesId,"down","mon-art")+'<div class="team-info"><strong>'+esc(m.name)+' · Lv.'+m.level+'</strong><small>'+m.hp+'/'+m.maxHp+' HP</small>'+monTraits(m)+hpbar(m)+itemControl(m,can)+'</div>'+action+(m.hp<=0&&run.items.revive>0&&can?'<button class="btn small" data-action="revive" data-uid="'+m.uid+'">Revive</button>':"")+'</div>';
    }).join("");
    html+='</div></div>';
  }
  const held=Object.entries(run.items.held||{}).filter(([,n])=>n>0).map(([n,c])=>n+" ×"+c).join(", ");
  html+='<p class="note" style="margin-bottom:0">Items: '+run.items.potion+' Potions · '+run.items.revive+' Revives · '+run.relics.length+' relics'+(held?' · Held items in bag: '+esc(held):'')+'. Abilities marked * have no battle effect yet.</p></div></section>';
  return html;
}
function topMetrics(){
  const no=curEncounter()?curEncounter().number:run.encounterCount;
  return '<header class="game-topbar"><div class="game-top-left"><span class="game-logo-mark">KT</span><div class="game-location"><span class="game-eyebrow">KANTO FIELD OPERATIONS</span><b>KANTO TACTICS</b></div></div><div class="game-top-center"><span class="hud-chip">ENCOUNTER <b>'+no+'</b> / 130</span><span class="hud-chip">'+run.badges.length+'/8 BADGES</span><span class="hud-chip">'+run.money+' COINS</span></div><div class="game-top-right"><button class="game-icon-button" data-action="pause-game" title="Pause (Esc)">Ⅱ</button><button class="game-icon-button" data-action="toggle-settings" title="Settings">⚙</button><button class="game-icon-button" data-action="fullscreen" title="Fullscreen">⛶</button></div></header>';
}
function progressStats(){
  const no=curEncounter()?curEncounter().number:run.encounterCount;
  return '<div class="kv-grid"><div class="kv"><span>Progress</span><b>'+no+' / 130</b></div><div class="kv"><span>Active team</span><b>'+run.party.length+' / '+cap()+'</b></div><div class="kv"><span>Badges</span><b>'+run.badges.length+' / 8</b></div><div class="kv"><span>Elite Four</span><b>'+run.leagueWins.length+' / 4</b></div></div><div class="track"><span style="width:'+Math.min(100,no/130*100)+'%"></span></div>';
}
function renderMenu(){
  const can=run&&run.status==="active";
  const caught=Object.keys(store.profile.caught).filter(k=>store.profile.caught[k]).length;
  return '<section class="title-screen">'+
    '<div class="title-terrain"></div><canvas id="title-world-canvas" class="title-world-canvas" aria-hidden="true"></canvas><div class="title-vignette"></div>'+
    '<div class="title-forest" aria-hidden="true">'+
      '<span class="title-tree tree-tall"></span><span class="title-tree tree-round"></span><span class="title-tree tree-pine"></span>'+
      '<span class="title-tree tree-round tree-right"></span><span class="title-tree tree-tall tree-right-2"></span><span class="title-bush"></span><span class="title-rock"></span>'+
      '<span class="title-grass title-grass-a"></span><span class="title-grass title-grass-b"></span>'+
    '</div>'+
    '<div class="title-topline"><span class="game-logo-mark">KT</span><span>KANTO TACTICS</span><span class="title-build">KANTO REGION · FIELD TACTICS</span></div>'+
    '<div class="title-content">'+
      '<div class="title-copy"><div class="title-eyebrow"><span class="live-dot"></span> A POKÉMON TACTICAL ADVENTURE</div>'+
      '<h1>KANTO<br><span>TACTICS</span></h1><p class="title-description">Build your team. Read the field. Take the League.</p>'+
      '<div class="title-facts"><span>151 POKÉMON</span><i></i><span>130 ENCOUNTERS</span><i></i><span>ONE RUN</span></div></div>'+
      '<nav class="title-menu" aria-label="Main menu">'+
        '<button class="title-menu-item title-menu-primary" data-action="new-run"><span class="menu-caret">▶</span><span>NEW GAME</span><kbd>ENTER</kbd></button>'+
        (can?'<button class="title-menu-item" data-action="continue-run"><span class="menu-caret">▶</span><span>CONTINUE</span><small>ENCOUNTER '+run.encounterCount+'/130</small></button>':'')+
        '<button class="title-menu-item" data-action="dex"><span class="menu-caret">▶</span><span>POKÉDEX</span></button>'+
        '<button class="title-menu-item" data-action="toggle-settings"><span class="menu-caret">▶</span><span>SETTINGS</span><kbd>⚙</kbd></button>'+
        '<button class="title-menu-item" data-action="fullscreen"><span class="menu-caret">▶</span><span>FULLSCREEN</span><kbd>⛶</kbd></button>'+
      '</nav>'+
    '</div>'+
    '<div class="title-squad" aria-hidden="true"><div class="title-squad-mon title-squad-bulba">'+showSprite(1,"down","title-mon-sprite")+'</div><div class="title-squad-mon title-squad-char">'+showSprite(4,"down","title-mon-sprite")+'</div><div class="title-squad-mon title-squad-squirtle">'+showSprite(7,"down","title-mon-sprite")+'</div></div>'+
    '<div class="title-bottom"><span>▲ PEWTER CITY · KANTO REGION</span><span>PROFILE · '+caught+'/151 REGISTERED</span><span>V 0.2 · FAN PROJECT</span></div>'+
  '</section>';
}
function renderStarter(){
  const chosen=new Set(starterIds),query=starterQuery.trim().toLowerCase();
  const list=data.pokemon.filter(p=>!query||p.name.toLowerCase().includes(query)||String(p.id).includes(query)||p.types.some(t=>t.toLowerCase().includes(query)));
  const unlockedCount=data.pokemon.filter(p=>isSpeciesUnlocked(p.id)).length;
  const grid=list.map(p=>{
    const unlocked=isSpeciesUnlocked(p.id),selected=chosen.has(p.id),cls="mon-card "+(selected?"selected ":"")+(unlocked?"":"locked");
    if(!unlocked)return '<button type="button" class="'+cls+'" disabled aria-label="'+esc(p.name)+' locked"><span class="num">#'+number3(p.id)+' · LOCKED</span>'+showSprite(p.id,"down","mon-art")+'<strong>'+esc(p.name)+'</strong><span class="starter-lock">▣ LOCKED</span><small class="unlock-hint">Catch or recruit to unlock</small>'+pills(p.types)+'</button>';
    return '<button type="button" class="'+cls+'" data-action="toggle-starter" data-id="'+p.id+'"><span class="num">#'+number3(p.id)+(selected?" · SELECTED":"")+'</span>'+showSprite(p.id,"down","mon-art")+'<strong>'+esc(p.name)+'</strong>'+pills(p.types)+'</button>';
  }).join("");
  return '<section class="subscreen-screen">'+
    '<div class="subscreen-topbar"><button class="game-button" data-action="menu">← BACK</button><div class="subscreen-heading"><span>NEW RUN</span><b>CHOOSE YOUR TEAM</b></div><div class="subscreen-right"><span class="hud-chip">'+starterIds.length+'/3 SELECTED</span><button class="game-icon-button" data-action="toggle-settings" aria-label="Settings">⚙</button><button class="game-icon-button" data-action="fullscreen" aria-label="Fullscreen">⛶</button></div></div>'+
    '<div class="subscreen-content"><div class="subscreen-intro"><div><div class="game-eyebrow">TEAM PREPARATION</div><h1>Choose your opening trio.</h1><p>Only Bulbasaur, Charmander, and Squirtle are available at first. Catch or recruit other Pokémon during a run to unlock them for future new runs.</p></div><div class="team-count"><b>'+starterIds.length+'<small>/3</small></b><span>PARTY SLOTS</span></div></div>'+
    (run&&run.status==="active"?'<div class="game-warning">Starting a new run replaces the current autosave. Your Pokédex profile remains.</div>':"")+
    '<div class="dex-controls game-search-row"><input class="search" id="starter-search" type="search" placeholder="Search species, number, or type…" value="'+esc(starterQuery)+'"><span class="hud-chip">'+unlockedCount+'/151 UNLOCKED · '+list.length+' SHOWN</span></div><div class="starter-grid game-starter-grid">'+grid+'</div>'+
    '<div class="subscreen-footer"><span class="game-hint">Locked Pokémon must be caught or recruited before they can start a future run.</span><button class="game-button game-button-primary" data-action="begin-run" '+(starterIds.length!==3?"disabled":"")+'>START ADVENTURE <span>▶</span></button></div></div>'+
  '</section>';
}
function renderDex(){
  const caught=Object.keys(store.profile.caught).filter(k=>store.profile.caught[k]).length,query=dexQuery.trim().toLowerCase();
  const list=data.pokemon.filter(p=>!query||p.name.toLowerCase().includes(query)||String(p.id).includes(query)||p.types.some(t=>t.toLowerCase().includes(query)));
  return '<section class="subscreen-screen dex-screen">'+
    '<div class="subscreen-topbar"><button class="game-button" data-action="menu">← BACK</button><div class="subscreen-heading"><span>FIELD GUIDE</span><b>POKÉDEX</b></div><div class="subscreen-right"><span class="hud-chip">'+caught+'/151 REGISTERED</span><button class="game-icon-button" data-action="toggle-settings" aria-label="Settings">⚙</button><button class="game-icon-button" data-action="fullscreen" aria-label="Fullscreen">⛶</button></div></div>'+
    '<div class="dex-subscreen-content"><div class="dex-controls game-search-row"><input class="search" id="dex-search" type="search" placeholder="Search Pokémon, number, or type…" value="'+esc(dexQuery)+'"><span class="hud-chip">'+list.length+' ENTRIES</span></div>'+
    '<div class="dex-grid game-dex-grid">'+list.map(p=>'<div class="dex-card '+(store.profile.caught[p.id]?"caught":"unknown")+'">'+showSprite(p.id,"down","mon-art")+'<small>#'+number3(p.id)+(store.profile.caught[p.id]?" · CAUGHT":store.profile.seen[p.id]?" · SEEN":" · UNKNOWN")+'</small><strong>'+esc(p.name)+'</strong>'+pills(p.types)+'</div>').join("")+'</div></div>'+
    '<div class="dex-footer"><span>LOCAL TRAINER PROFILE</span><span>CAPTURED <b>'+caught+'</b> / 151</span></div></section>';
}
function encounterHeading(enc,b){
  const boss=b&&b.boss,areaDef=currentArea();
  const label=boss?boss.role:(b&&b.type==="wild"?"Wild encounter":"Trainer battle");
  return '<div class="heading"><div><div class="kicker">Encounter '+enc.number+' of 130 · '+esc(encounterLabel(enc.number))+'</div><h1>'+esc(boss?boss.name:label)+'</h1><p class="muted">'+esc(boss?boss.rule:areaDef.description)+'</p></div><span class="tag">'+esc(areaDef.name.toUpperCase())+'</span></div>';
}
function renderTokens(b){
  return '<div class="token-layer">'+b.mons.map(m=>{
    const opacity=m.hp<=0?".20":"1",cls=m.uid===b.activeId?"token active":"token";
    return '<div class="'+cls+'" data-token="'+m.uid+'" style="left:'+(m.x/COLS*100)+'%;top:'+(m.y/ROWS*100)+'%;width:'+(100/COLS)+'%;height:'+(100/ROWS)+'%;z-index:'+(10+m.y)+';opacity:'+opacity+'"><img src="'+esc(spriteUrl(m.speciesId,m.face||"down"))+'" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span class="token-hp"><i style="width:'+Math.max(0,Math.min(100,m.hp/Math.max(1,m.maxHp)*100))+'%;background:'+(m.hp/m.maxHp<.25?"#ed6e70":m.hp/m.maxHp<.5?"#e7b458":"#7ad39b")+'"></i></span>'+(m.status?'<span class="status-dot '+esc(m.status)+'"></span>':"")+'</div>';
  }).join("")+'</div>';
}
function tileMapHash(seed,x,y,n){
  let v=(Math.imul((x+1)^seed,374761393)+Math.imul((y+7),668265263))|0;
  v=Math.imul(v^(v>>>13),1274126177);
  return Math.abs((v^(v>>>16))|0)%n;
}
function drawAtlasSprite(ctx,name,x,y,wOverride,hOverride,clipTop=0,alpha=1){
  const img=TILE_IMAGES.atlas,frame=TILE_ATLAS[name];
  if(!img||!img.complete||!img.naturalWidth||!frame)return;
  const [sx,sy,sw,sh]=frame,scale=TILE/32,w=wOverride||sw*scale,h=hOverride||sh*scale;
  ctx.save();ctx.globalAlpha=alpha;ctx.imageSmoothingEnabled=false;
  if(clipTop>0){
    const ch=Math.max(1,sh-clipTop);
    ctx.drawImage(img,sx,sy+clipTop,sw,ch,x,y,w,h*(ch/sh));
  }else ctx.drawImage(img,sx,sy,sw,sh,x,y,w,h);
  ctx.restore();
}
function drawAutoTerrain(ctx,setName,kind,b,x,y){
  const img=TILE_IMAGES[setName];if(!img||!img.complete||!img.naturalWidth)return;
  const same=(cx,cy)=>cx<0||cy<0||cx>=COLS||cy>=ROWS||b.map.cells[cy][cx].terrain===kind;
  const half=TILE/2;
  for(let qy=0;qy<2;qy++)for(let qx=0;qx<2;qx++){
    const hx=qx?1:-1,vy=qy?1:-1,h=same(x+hx,y),v=same(x,y+vy),d=same(x+hx,y+vy);let sx,sy;
    if(h&&v){if(d){sx=1;sy=1;}else{[sx,sy]=[[4,2],[3,2],[4,1],[3,1]][qy*2+qx];}}
    else if(h){sx=1;sy=qy?2:0;}
    else if(v){sy=1;sx=qx?2:0;}
    else{sx=qx?2:0;sy=qy?2:0;}
    ctx.drawImage(img,sx*16,sy*16,16,16,x*TILE+qx*half,y*TILE+qy*half,half,half);
  }
}
const SPRITE_CACHE=new Map();
function monSprite(m){
  const src=spriteUrl(m.speciesId,m.face||"down");if(!src)return null;
  let im=SPRITE_CACHE.get(src);if(!im){im=new Image();im.src=src;SPRITE_CACHE.set(src,im);}
  return im;
}
function battleInsets(){
  const w=window.innerWidth,narrow=w<760;
  return narrow?{top:150,bottom:300,left:8,right:8}:{top:96,bottom:210,left:Math.min(250,w*.2),right:20};
}
function drawBattleMap(){
  const canvas=document.getElementById("map-canvas"),b=battle();if(!canvas||!b)return;
  const a=activeMon(),areaDef=currentArea(),theme=areaDef.theme||"meadow";
  let reach=[],attack=[],effectiveness=null;
  if(a&&a.team===0&&b.phase==="move"&&!b.busy&&!battlePanel){
    const r=reachableMap(b.map,b.mons,a);reach=Object.values(r).filter(p=>p.d>0);
  }
  if(a&&a.team===0&&b.phase==="aim"&&b.selectedMoveId){
    const mv=move(b.selectedMoveId);attack=affectedTiles(a,mv,b.direction,b.map);
    const set=new Set(attack.map(p=>p[0]+","+p[1]));effectiveness={};
    foesOf(a,b).filter(m=>set.has(m.x+","+m.y)).forEach(t=>{effectiveness[t.uid]=typeEffectiveness(mv.type,t.types);});
  }
  isoCam=drawIsoBattle(canvas,b,{atlas:TILE_IMAGES.atlas,frames:TILE_ATLAS,sprite:monSprite,
    wooded:/forest|meadow|garden|grass|poison|graveyard|route|outskirts/i.test(theme),
    activeId:b.activeId,reach,attack,effectiveness,hover:isoHover,smoke:b.smoke||[],
    insets:battleInsets(),time:performance.now(),animate:settings.animations});
}
function startIsoLoop(){
  if(isoLoop)return;
  const tick=()=>{
    if(!document.getElementById("map-canvas")){isoLoop=0;return;}
    drawBattleMap();isoLoop=requestAnimationFrame(tick);
  };
  isoLoop=requestAnimationFrame(tick);
}
function updateTerrainPanel(){
  const el=document.getElementById("terrain-panel"),b=battle();if(!el||!b)return;
  const a=activeMon(),spot=isoHover||(a?{x:a.x,y:a.y}:null),info=spot&&terrainInfo(b.map,spot.x,spot.y);
  if(!info){el.hidden=true;return;}
  el.hidden=false;
  el.innerHTML='<span class="terrain-swatch terrain-'+info.kind+'"></span><div><b>'+esc(info.name)+'</b><p>'+esc(info.desc)+'</p></div>';
}
function drawTitleWorld(){
  const canvas=document.getElementById("title-world-canvas");if(!canvas)return;
  const W=Math.max(320,canvas.clientWidth||window.innerWidth),H=Math.max(500,canvas.clientHeight||window.innerHeight);
  if(canvas.width!==Math.round(W)||canvas.height!==Math.round(H)){canvas.width=Math.round(W);canvas.height=Math.round(H);}
  const ctx=canvas.getContext("2d");ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=false;
  const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,"#72ace4");sky.addColorStop(.35,"#b5d9ef");sky.addColorStop(.56,"#d7e5d5");sky.addColorStop(1,"#326447");
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  // Soft pixel-cloud banks and distant green ridges establish a scene before the foreground loads.
  const cloud=(x,y,scale,alpha)=>{
    ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle="#fff5e6";
    [[0,9,34,13],[20,0,44,22],[47,6,38,17],[76,11,28,10]].forEach(([dx,dy,w,h])=>ctx.fillRect(x+dx*scale,y+dy*scale,w*scale,h*scale));
    ctx.restore();
  };
  cloud(W*.05,H*.12,.75,.38);cloud(W*.46,H*.16,.62,.35);cloud(W*.73,H*.10,.85,.30);
  ctx.fillStyle="#749d91";ctx.beginPath();ctx.moveTo(0,H*.42);ctx.lineTo(W*.09,H*.34);ctx.lineTo(W*.17,H*.40);ctx.lineTo(W*.28,H*.31);ctx.lineTo(W*.39,H*.39);ctx.lineTo(W*.49,H*.34);ctx.lineTo(W*.58,H*.41);ctx.lineTo(W*.73,H*.32);ctx.lineTo(W*.86,H*.40);ctx.lineTo(W,H*.36);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();ctx.fill();
  ctx.fillStyle="#61926d";ctx.beginPath();ctx.moveTo(0,H*.48);ctx.lineTo(W*.13,H*.40);ctx.lineTo(W*.25,H*.48);ctx.lineTo(W*.4,H*.39);ctx.lineTo(W*.54,H*.47);ctx.lineTo(W*.72,H*.41);ctx.lineTo(W*.87,H*.49);ctx.lineTo(W,H*.44);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();ctx.fill();
  const t=Math.max(34,Math.min(50,Math.round(W/34))),cols=Math.ceil(W/t)+1,rows=Math.ceil(H/t)+1;
  const grass=TILE_IMAGES.grass;
  const groundLine=Array.from({length:cols},(_,x)=>Math.floor(rows*.44+Math.sin(x*.27)*.7+Math.sin(x*.11)*.7));
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const px=x*t,py=y*t;
    if(y>=groundLine[x]){
      if(grass&&grass.complete&&grass.naturalWidth)ctx.drawImage(grass,px,py,t,t);
      else{ctx.fillStyle="#72b269";ctx.fillRect(px,py,t,t);}
      const n=tileMapHash(471,x,y,17);
      if(n<3){ctx.fillStyle="rgba(20,54,32,.14)";ctx.fillRect(px+8+(n%3)*7,py+12+(n%2)*14,3,2);}
    }
  }
  // A raised grassy ledge with layered rock bands, inspired by the original prototype scene.
  const wallLeft=W*.02,wallRight=W*.69,wallTop=H*.36,wallBottom=H*.72;
  ctx.save();ctx.beginPath();
  ctx.moveTo(0,H*.46);ctx.lineTo(W*.10,H*.44);ctx.lineTo(W*.19,H*.47);ctx.lineTo(W*.28,H*.37);
  ctx.lineTo(W*.41,H*.365);ctx.lineTo(W*.49,H*.40);ctx.lineTo(W*.61,H*.38);ctx.lineTo(wallRight,H*.43);
  ctx.lineTo(W*.70,H*.58);ctx.lineTo(W*.735,H*.68);ctx.lineTo(W*.78,H*.78);ctx.lineTo(W*.80,H);ctx.lineTo(0,H);ctx.closePath();ctx.clip();
  const rockGrad=ctx.createLinearGradient(0,wallTop,0,H);rockGrad.addColorStop(0,"#b9a27a");rockGrad.addColorStop(.45,"#98836a");rockGrad.addColorStop(.5,"#b6a181");rockGrad.addColorStop(.8,"#8b806c");rockGrad.addColorStop(1,"#685f51");
  ctx.fillStyle=rockGrad;ctx.fillRect(0,wallTop,W,H-wallTop);
  for(let y=wallTop;y<H;y+=Math.max(18,t*.48)){
    ctx.fillStyle=y%3?"rgba(58,65,49,.19)":"rgba(246,220,166,.22)";ctx.fillRect(0,y,W,3);
    const offset=(Math.floor(y/t)%2)*t*.5;
    for(let x=-t;x<W;x+=t*1.2){
      const bx=x+offset,by=y+4+(tileMapHash(99,Math.floor(x/t),Math.floor(y/t),7));
      ctx.fillStyle=(Math.floor(x/t)+Math.floor(y/t))%3===0?"rgba(255,233,184,.18)":"rgba(47,57,49,.12)";
      ctx.fillRect(bx,by,t*.72,t*.32);
      ctx.fillStyle="rgba(36,52,44,.10)";ctx.fillRect(bx,by+t*.32,t*.72,2);
    }
  }
  ctx.restore();
  // Green sod caps the ledge; little atlas rocks sit against the exposed face.
  ctx.strokeStyle="#4d8b4e";ctx.lineWidth=Math.max(8,t*.22);ctx.beginPath();
  ctx.moveTo(0,H*.46);ctx.lineTo(W*.10,H*.44);ctx.lineTo(W*.19,H*.47);ctx.lineTo(W*.28,H*.37);ctx.lineTo(W*.41,H*.365);ctx.lineTo(W*.49,H*.40);ctx.lineTo(W*.61,H*.38);ctx.lineTo(wallRight,H*.43);ctx.stroke();
  ctx.strokeStyle="#a0c96b";ctx.lineWidth=Math.max(2,t*.055);ctx.beginPath();
  ctx.moveTo(0,H*.45);ctx.lineTo(W*.10,H*.43);ctx.lineTo(W*.19,H*.46);ctx.lineTo(W*.28,H*.36);ctx.lineTo(W*.41,H*.355);ctx.lineTo(W*.49,H*.39);ctx.lineTo(W*.61,H*.37);ctx.lineTo(wallRight,H*.42);ctx.stroke();
  const maskWater=Array.from({length:rows},()=>Array(cols).fill(false));
  const maskSand=Array.from({length:rows},()=>Array(cols).fill(false));
  const maskPath=Array.from({length:rows},()=>Array(cols).fill(false));
  const lakeX=cols*.59,lakeY=rows*.80,rx=cols*.18,ry=rows*.135;
  const waterfallX=Math.round(cols*.66),fallStart=Math.round(rows*.40),fallEnd=Math.round(rows*.72);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const dx=(x+.5-lakeX)/rx,dy=(y+.5-lakeY)/ry,d=dx*dx+dy*dy;
    if(d<1.0)maskWater[y][x]=true;
    else if(d<1.43&&y>rows*.60)maskSand[y][x]=true;
    if(x>=waterfallX-1&&x<=waterfallX&&y>=fallStart&&y<=fallEnd)maskWater[y][x]=true;
    const bend=rows*(.78+.035*Math.sin(x*.24));
    if(x<lakeX-rx-1&&y>rows*.64&&Math.abs(y+.5-bend)<.72)maskPath[y][x]=true;
  }
  const drawMask=(img,mask)=>{
    if(!img||!img.complete||!img.naturalWidth)return;
    const same=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&mask[y][x];
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(mask[y][x]){
      for(let qy=0;qy<2;qy++)for(let qx=0;qx<2;qx++){
        const hx=qx?1:-1,vy=qy?1:-1,h=same(x+hx,y),v=same(x,y+vy),d=same(x+hx,y+vy);let sx,sy;
        if(h&&v){if(d){sx=1;sy=1;}else{[sx,sy]=[[4,2],[3,2],[4,1],[3,1]][qy*2+qx];}}
        else if(h){sx=1;sy=qy?2:0;}
        else if(v){sy=1;sx=qx?2:0;}
        else{sx=qx?2:0;sy=qy?2:0;}
        ctx.drawImage(img,sx*16,sy*16,16,16,x*t+qx*t/2,y*t+qy*t/2,t/2,t/2);
      }
    }
  };
  drawMask(TILE_IMAGES.sand_set,maskSand);drawMask(TILE_IMAGES.sand_set,maskPath);drawMask(TILE_IMAGES.water_set,maskWater);
  // Waterfall from the plateau into the pool, with hard pixel highlights.
  const fw=t*1.55,fx=waterfallX*t+t*.05,fy=H*.40,fh=Math.max(30,H*.33);
  ctx.save();ctx.beginPath();ctx.moveTo(fx,fy);ctx.lineTo(fx+fw,fy);ctx.lineTo(fx+fw*.78,fy+fh*.74);ctx.lineTo(fx+fw*1.3,fy+fh);ctx.lineTo(fx-fw*.22,fy+fh);ctx.lineTo(fx+fw*.18,fy+fh*.70);ctx.closePath();ctx.clip();
  const falls=ctx.createLinearGradient(fx,0,fx+fw,0);falls.addColorStop(0,"rgba(255,255,255,.78)");falls.addColorStop(.25,"rgba(114,207,241,.88)");falls.addColorStop(.5,"rgba(247,255,255,.95)");falls.addColorStop(.68,"rgba(91,181,223,.88)");falls.addColorStop(1,"rgba(226,250,255,.86)");
  ctx.fillStyle=falls;ctx.fillRect(fx-fw,fy,fw*2,fh+10);
  for(let n=0;n<10;n++){const xx=fx+tileMapHash(101,n,4,Math.max(1,Math.floor(fw-5)));ctx.fillStyle=n%2?"rgba(255,255,255,.72)":"rgba(65,168,215,.45)";ctx.fillRect(xx,fy+8+n*fh/10,Math.max(1,t*.035),fh/8);}
  ctx.restore();
  // Atlas props are placed in foot order, so foreground bushes and trees overlap naturally.
  const props=[];
  const add=(name,cx,bottom,scale=1,kind="tree")=>{const frame=TILE_ATLAS[name];if(!frame)return;const w=frame[2]*scale,h=frame[3]*scale;props.push({name,cx,bottom,w,h,kind});};
  const plateauY=H*.38;
  [
    ["tree_tall",.045,.49,.95],["tree_round",.13,.47,.95],["tree_pine",.22,.45,.82],
    ["tree_round",.30,.405,.76],["tree_pine",.39,.405,.82],["tree_tall",.51,.42,.90],
    ["tree_round",.61,.435,.86],["tree_pine",.73,.48,.83],["tree_round",.86,.49,.95],["tree_tall",.96,.51,.78]
  ].forEach(([n,x,y,s])=>add(n,W*x,H*y,(t/32)*s));
  [
    ["tree_pine",.04,.91,.94],["tree_round",.18,.98,.95],["tree_small",.29,.97,.95],
    ["tree_pine",.88,.96,1.0],["tree_round",.99,.93,.88],
    ["bush3",.26,.89,.98],["bush1",.39,.97,1.05],["bush4",.54,.98,1.0],
    ["sun3",.09,.94,.95],["sun3",.36,.92,.72],["sun4",.48,.92,1.0],["fl_tall_b",.64,.94,1.6],
    ["bush2",.75,.98,1.0],["bush5",.81,.95,.96],["rock_m1",.69,.89,1.25],["rock_g1",.25,.92,1.1]
  ].forEach(([n,x,y,s])=>add(n,W*x,H*y,(t/32)*s,n.startsWith("tree")?"tree":"ground"));
  props.sort((a,b)=>a.bottom-b.bottom).forEach(p=>{
    const frame=TILE_ATLAS[p.name],img=TILE_IMAGES.atlas;if(!frame||!img||!img.complete)return;
    ctx.save();ctx.imageSmoothingEnabled=false;
    const x=p.cx-p.w/2,y=p.bottom-p.h;
    if(p.kind==="tree"){
      ctx.fillStyle="rgba(18,48,30,.30)";ctx.beginPath();ctx.ellipse(p.cx,p.bottom-2,p.w*.28,Math.max(3,t*.09),0,0,Math.PI*2);ctx.fill();
      ctx.drawImage(img,frame[0],frame[1],frame[2],frame[3],x,y,p.w,p.h);
    }else{
      if(p.name.startsWith("rock_")){ctx.fillStyle="rgba(18,48,30,.24)";ctx.beginPath();ctx.ellipse(p.cx,p.bottom-1,p.w*.35,Math.max(2,t*.055),0,0,Math.PI*2);ctx.fill();}
      ctx.drawImage(img,frame[0],frame[1],frame[2],frame[3],x,y,p.w,p.h);
    }
    ctx.restore();
  });
}
function syncTokenPositions(){
  const b=battle();if(!b)return;
  if(document.getElementById("map-canvas"))return; // canvas battle view redraws itself every frame
  b.mons.forEach(m=>{
    const el=document.querySelector('[data-token="'+m.uid+'"]');if(!el)return;
    el.style.left=(m.x/COLS*100)+"%";el.style.top=(m.y/ROWS*100)+"%";el.style.zIndex=10+m.y;
    const img=el.querySelector("img");if(img){const src=spriteUrl(m.speciesId,m.face||"down");if(!img.src.endsWith(src))img.src=src;}
  });
}
function turnBar(b){
  const list=alive(b.mons).slice().sort((a,c)=>a.nextTurn-c.nextTurn||c.speed-a.speed).slice(0,8);
  return '<div class="turn-order">'+list.map(m=>'<div class="turn-chip '+(m.uid===b.activeId?"active":"")+'"><span class="dot '+(m.team===1?"enemy":"")+'"></span>'+esc(m.name)+' <span class="muted">Lv.'+m.level+'</span></div>').join("")+'</div>';
}
function renderMoveList(b,a){
  if(!a)return '<p class="note">Waiting for the next turn…</p>';
  const allowed=a.team===0&&!b.busy&&["move","act","aim"].includes(b.phase);
  let html='<p class="note">'+(b.phase==="move"?"Movement is optional. Move first, then attack.":b.phase==="act"?"Choose a move to attack.":b.phase==="aim"?"Point a direction, then confirm the selected move.":b.phase==="ai"?"Opponent is acting…":"Resolving action…")+'</p><div class="move-list">';
  html+=a.moves.map(id=>{
    const mv=move(id);if(!mv)return "";
    const pp=a.pp[id]||0,disabled=!allowed||pp<=0||b.phase==="aim"&&b.selectedMoveId!==id;
    return '<button class="move '+(b.selectedMoveId===id?"selected":"")+'" data-action="select-move" data-id="'+id+'" '+(disabled?"disabled":"")+'><strong>'+esc(mv.name)+'</strong><em>'+pp+'/'+mv.pp+' PP</em><small>'+esc(mv.type)+' · '+(mv.category==="status"?"STATUS":(mv.power||"—")+" PWR")+(mv.accuracy?" · "+mv.accuracy+"% ACC":"")+'</small></button>';
  }).join("");
  html+='</div><div class="actions compact">';
  if(b.phase==="aim"&&allowed)html+='<button class="btn primary" data-action="confirm-move">Use '+esc(move(b.selectedMoveId)?.name||"move")+'</button><button class="btn small" data-action="cancel-aim">Cancel</button>';
  if(allowed&&b.phase!=="aim")html+='<button class="btn small" data-action="wait">Wait</button>';
  if(allowed&&b.phase!=="aim"&&captureAvailable())html+='<button class="btn small" data-action="capture">Recruit last wild Pokémon</button>';
  if(allowed&&b.phase!=="aim"&&run.items.potion>0&&a.hp<a.maxHp)html+='<button class="btn small" data-action="potion">Potion ×'+run.items.potion+'</button>';
  html+='</div><p class="note">Move range '+a.moveRange+' tiles. Use one move per turn. Friendly fire is off.</p>';
  return html;
}
function renderOneTeamItem(m){
  return '<div class="team-item">'+showSprite(m.speciesId,"down","mon-art")+'<div class="team-info"><strong>'+esc(m.name)+' · Lv.'+m.level+'</strong><small>'+m.hp+'/'+m.maxHp+' HP</small>'+hpbar(m)+'</div>'+(m.hp<=0?'<span class="tag">FAINTED</span>':"")+'</div>';
}
const TYPE_ICON={Normal:"●",Fire:"🔥",Water:"💧",Electric:"⚡",Grass:"🍃",Ice:"❄",Fighting:"✊",Poison:"☠",Ground:"⛰",Flying:"🪶",Psychic:"🔮",Bug:"🐛",Rock:"🪨",Ghost:"👻",Dragon:"🐉",Dark:"🌑",Steel:"⚙",Fairy:"✨"};
function typeIcon(t){return '<span class="type-icon type-'+esc(t)+'">'+(TYPE_ICON[t]||"●")+'</span>';}
function victoryText(b){
  const boss=b.boss;
  if(boss)return "Defeat "+esc(boss.name)+"'s team."+(boss.rule?'<small>'+esc(boss.rule)+'</small>':"");
  if(b.type==="wild")return "Defeat all opposing Pokémon."+(captureAvailable()?'<small>The last wild Pokémon can be recruited with a Poké Ball.</small>':'<small>Recruit the last wild Pokémon standing.</small>');
  return "Defeat all opposing Pokémon.";
}
function battleOrderBar(b){
  const list=alive(b.mons).slice().sort((a,c)=>a.nextTurn-c.nextTurn||c.speed-a.speed).slice(0,8);
  return list.map(m=>{
    const pct=Math.max(0,Math.min(100,m.hp/Math.max(1,m.maxHp)*100));
    return '<div class="order-slot '+(m.uid===b.activeId?"current ":"")+(m.team?"foe":"ally")+'" title="'+esc(m.name)+' Lv.'+m.level+'">'+showSprite(m.speciesId,"down","order-sprite")+'<i><b style="width:'+pct+'%"></b></i></div>';
  }).join("");
}
function battleCommandMenu(b,a){
  const mine=a&&a.team===0&&!b.busy&&["move","act","aim"].includes(b.phase);
  const itemOk=mine&&b.phase!=="aim"&&((run.items.potion>0&&a.hp<a.maxHp)||captureAvailable());
  const cmd=(id,icon,label,on,sel)=>'<button class="cmd'+(sel?" sel":"")+'" data-action="'+id+'" '+(on?"":"disabled")+'><span class="cmd-icon">'+icon+'</span>'+label+'</button>';
  return cmd("cmd-move","➤","Move",mine&&b.phase==="move",mine&&b.phase==="move"&&!battlePanel)+
    cmd("cmd-attack","⚔","Attack",mine,mine&&(b.phase==="aim"||b.phase==="act")&&!battlePanel)+
    cmd("cmd-party","◉","Pokémon",true,battlePanel==="party")+
    cmd("cmd-item","✚","Item",itemOk,battlePanel==="item")+
    cmd("wait","↻","Wait",mine&&b.phase!=="aim",false);
}
function battleMoveList(b,a){
  if(!a)return '<p class="bm-note">Waiting for the next turn…</p>';
  const mine=a.team===0&&!b.busy&&["move","act","aim"].includes(b.phase);
  const rows=a.moves.map(id=>{
    const mv=move(id);if(!mv)return "";
    const pp=a.pp[id]||0,dis=!mine||pp<=0;
    return '<button class="bmove'+(b.selectedMoveId===id?" sel":"")+'" data-action="select-move" data-id="'+id+'" '+(dis?"disabled":"")+' title="'+esc(mv.type+" · "+(mv.category==="status"?"Status":(mv.power||"—")+" power")+(mv.accuracy?" · "+mv.accuracy+"% acc":"")+(mv.shape?" · "+mv.shape.kind+(mv.shape.range?" "+mv.shape.range:""):"")+(mv.desc?"\n"+mv.desc:""))+'">'+typeIcon(mv.type)+'<span class="bm-name">'+esc(mv.name)+'</span><span class="bm-pp">PP '+pp+'/'+mv.pp+'</span></button>';
  }).join("");
  let foot="";
  if(b.phase==="aim"&&mine)foot='<div class="bm-actions"><button class="bm-btn primary" data-action="confirm-move">Use '+esc(move(b.selectedMoveId)?.name||"move")+'</button><button class="bm-btn" data-action="cancel-aim">Cancel</button><span>Click a tile or use WASD to aim.</span></div>';
  else if(a.team!==0)foot='<p class="bm-note">'+esc(a.name)+' is thinking…</p>';
  return rows+foot;
}
function battlePanelHtml(b,a){
  if(battlePanel==="party"){
    return '<div class="battle-popup"><div class="bp-title">Your Pokémon<button data-action="cmd-close">✕</button></div>'+b.mons.filter(m=>m.team===0).map(m=>'<div class="bp-row'+(m.hp<=0?" fainted":"")+'">'+showSprite(m.speciesId,"down","bp-sprite")+'<div><b>'+esc(m.name)+' <small>Lv.'+m.level+'</small></b>'+pills(m.types)+hpbar(m)+'<small>'+m.hp+' / '+m.maxHp+' HP'+(m.status?' · '+esc(m.status.toUpperCase()):"")+'</small>'+monTraits(m)+'</div></div>').join("")+'</div>';
  }
  if(battlePanel==="item"){
    const potion=run.items.potion>0&&a&&a.hp<a.maxHp,ball=captureAvailable();
    return '<div class="battle-popup"><div class="bp-title">Items<button data-action="cmd-close">✕</button></div>'+
      '<button class="bp-item" data-action="potion" '+(potion?"":"disabled")+'><b>Potion ×'+(run.items.potion||0)+'</b><small>Heal the active Pokémon. Uses the turn.</small></button>'+
      '<button class="bp-item" data-action="capture" '+(ball?"":"disabled")+'><b>Poké Ball</b><small>'+(ball?"Try to recruit the last wild Pokémon. Uses the turn.":"Only when one wild Pokémon remains.")+'</small></button></div>';
  }
  return "";
}
function renderBattle(){
  const enc=curEncounter(),b=battle(),a=activeMon(),areaDef=currentArea();
  const turnName=a?(a.team===0?esc(a.name)+"'s turn":"Opponent: "+esc(a.name)):"…";
  const card=a?'<div class="bcard-sprite">'+showSprite(a.speciesId,"down","bcard-img")+'</div><div class="bcard-info"><div class="bcard-name">'+esc(a.name)+(a.team?' <em>FOE</em>':'')+'</div><div class="bcard-lv">Lv. '+a.level+'</div><div class="bcard-hp"><span>HP</span>'+hpbar(a)+'</div><div class="bcard-hpnum">'+a.hp+' / '+a.maxHp+'</div><div class="bcard-types">'+a.types.map(t=>'<span class="type type-'+esc(t)+'">'+esc(t)+'</span>').join("")+'</div>'+(a.ability?'<div class="bcard-extra" title="'+esc(ABILITY_EFFECTS[a.ability]||"")+'">'+esc(a.ability)+(a.item?' · '+esc(a.item):'')+'</div>':'')+'</div>':'';
  return '<section class="iso-battle">'+
    '<canvas id="map-canvas" aria-label="Battlefield"></canvas>'+
    '<div class="bpanel turn-box"><b>Turn '+(b.turnCount||1)+'</b><span>'+turnName+'</span></div>'+
    '<div class="bpanel order-bar">'+battleOrderBar(b)+'</div>'+
    '<div class="bpanel victory-box"><div class="vb-title">Victory Condition</div><div class="vb-body">'+victoryText(b)+'</div></div>'+
    '<div class="battle-sys"><span class="hud-chip">'+esc(areaDef.name)+' · '+enc.number+'/130</span><button class="game-icon-button" data-action="pause-game" title="Pause (Esc)">Ⅱ</button><button class="game-icon-button" data-action="toggle-settings" title="Settings">⚙</button></div>'+
    '<nav class="bpanel cmd-menu">'+battleCommandMenu(b,a)+'</nav>'+
    battlePanelHtml(b,a)+
    '<div class="battle-log-line" id="battle-logs">'+esc(b.log.slice(-1)[0]||"")+'</div>'+
    '<div class="bpanel bcard">'+card+'</div>'+
    '<div class="bpanel bmoves">'+battleMoveList(b,a)+'</div>'+
    '<div class="bpanel terrain-box" id="terrain-panel" hidden></div>'+
  '</section>';
}
function renderSpecial(){
  const enc=curEncounter(),event=enc.event,areaDef=currentArea();let body="";
  if(event.type==="capture"){
    body='<div class="game-eyebrow">FIELD ENCOUNTER · CHOOSE ONE</div><h1>A Pokémon wants to join you.</h1><p>Choose one of three Pokémon to recruit. Recruits join your party when a slot is free; otherwise they wait in reserve.</p><div class="event-grid game-event-grid">'+event.offers.map(id=>{
      const p=species(id);store.profile.seen[id]=true;
      return '<article class="event-card game-event-card">'+showSprite(id,"down","reward-art")+'<span class="game-event-type">'+p.types.join(" / ")+'</span><h3>'+esc(p.name)+'</h3><p>HP '+p.base.hp+' · ATK '+p.base.attack+' · DEF '+p.base.defense+'</p><button class="game-button game-button-primary" data-action="recruit-offer" data-id="'+id+'">RECRUIT <span>▶</span></button></article>';
    }).join("")+'</div><div class="field-dialog-actions"><button class="game-button" data-action="leave-event">LEAVE WITHOUT RECRUITING</button></div>';
  }else if(event.type==="trader"){
    if(event.selectedSpecies){
      const p=species(event.selectedSpecies);
      body='<div class="game-eyebrow">FIELD TRADER</div><h1>Trade for '+esc(p.name)+'.</h1><div class="trade-preview">'+showSprite(p.id,"down","reward-art")+'<p>Choose a party Pokémon to send to reserve in exchange.</p></div><label class="settings-group-title" for="trade-target">TRADE AWAY</label><select class="search" id="trade-target">'+run.party.map(m=>'<option value="'+m.uid+'" '+(event.tradeTargetUid===m.uid?"selected":"")+'>'+esc(m.name)+' · Lv.'+m.level+'</option>').join("")+'</select><div class="field-dialog-actions"><button class="game-button game-button-primary" data-action="confirm-trade">CONFIRM TRADE</button><button class="game-button" data-action="cancel-trade">BACK</button></div>';
    }else{
      body='<div class="game-eyebrow">FIELD TRADER</div><h1>Exchange one teammate.</h1><p>Choose an offer. Your outgoing Pokémon moves to reserve, so you never lose a team member permanently.</p><div class="event-grid game-event-grid">'+event.offers.map(id=>{const p=species(id);store.profile.seen[id]=true;return '<article class="event-card game-event-card">'+showSprite(id,"down","reward-art")+'<span class="game-event-type">'+p.types.join(" / ")+'</span><h3>'+esc(p.name)+'</h3><p>Level '+Math.max(4,avgLevel())+' · permanent recruit</p><button class="game-button game-button-primary" data-action="choose-trade" data-id="'+id+'">CHOOSE TRADE</button></article>';}).join("")+'</div><div class="field-dialog-actions"><button class="game-button" data-action="leave-event">LEAVE TRADER</button></div>';
    }
  }else{
    body='<div class="game-eyebrow">POKÉ MART · '+run.money+' COINS</div><h1>Prepare for the next fight.</h1><p>Buy field supplies or a tactical charm. Coins and inventory persist for this run.</p><div class="event-grid game-event-grid shop-grid">'+event.stock.map(it=>'<article class="event-card game-event-card"><span class="game-event-type">'+(it.id==="relic"?"RUN RELIC":"SUPPLY")+'</span><h3>'+esc(it.name)+'</h3><strong class="shop-price">'+it.price+' <small>COINS</small></strong><p>'+esc(it.desc)+'</p><button class="game-button game-button-primary" data-action="buy" data-id="'+it.id+'" '+(run.money<it.price?"disabled":"")+'>'+(run.money<it.price?"NOT ENOUGH COINS":"BUY ITEM")+'</button></article>').join("")+'</div><p class="game-hint shop-inventory">INVENTORY · '+run.items.potion+' POTIONS · '+run.items.revive+' REVIVES · '+run.relics.length+' RELICS</p><div class="field-dialog-actions"><button class="game-button" data-action="leave-event">CONTINUE JOURNEY ▶</button></div>';
  }
  return '<div class="game-eyebrow">ROUTE '+enc.number+' · '+esc(areaDef.name.toUpperCase())+'</div>'+body+'<details class="party-details"><summary>PARTY & RESERVE · '+run.party.length+'/'+cap()+' ACTIVE SLOTS</summary>'+renderRoster()+'</details>';
}
function renderReward(){
  const enc=curEncounter(),b=battle(),boss=b&&b.boss,r=enc.reward||{},captured=r.captured?species(r.captured):null;
  const title=boss&&boss.kind==="gym"?"BADGE EARNED":boss&&boss.kind==="elite"?"ELITE FOUR DEFEATED":boss&&boss.kind==="champion"?"CHAMPION DEFEATED":captured?"POKÉMON RECRUITED":"ENCOUNTER CLEARED";
  const desc=boss&&boss.kind==="gym"?"You earned the "+boss.badge+" Badge.":boss&&boss.kind==="elite"?"One step closer to the Champion.":boss&&boss.kind==="champion"?"The run is complete.":captured?"Your new teammate joined the run.":"Your squad survived. Check HP and PP before the next fight.";
  return '<div class="result-emblem">'+(boss&&boss.kind==="gym"?"✦":captured?"✚":"✓")+'</div><div class="game-eyebrow">RESULTS · ENCOUNTER '+enc.number+'/130</div><h1>'+title+'</h1><p>'+esc(desc)+'</p>'+
    '<div class="result-stats"><div><span>COINS EARNED</span><b>+'+(r.coins||0)+'</b></div><div><span>TOTAL COINS</span><b>'+run.money+'</b></div><div><span>PARTY CAPACITY</span><b>'+cap()+'</b></div><div><span>GYM BADGES</span><b>'+run.badges.length+'/8</b></div></div>'+
    (captured?'<div class="captured-reward">'+showSprite(captured.id,"down","reward-art")+'<div><b>'+esc(captured.name)+' joined your roster.</b><small>Added to party or reserve depending on your open slots.</small></div></div>':"")+
    '<div class="field-dialog-actions"><button class="game-button game-button-primary" data-action="close-reward">CONTINUE JOURNEY ▶</button><button class="game-button" data-action="dex">POKÉDEX</button></div>'+
    '<details class="party-details"><summary>PARTY & RESERVE · MANAGE TEAM</summary>'+renderRoster()+'</details>'+
    '<div class="result-log"><span class="game-eyebrow">BATTLE RECAP</span>'+((b?b.log.slice(-5):[]).map(esc).join("<br>"))+'</div>';
}
function renderComplete(){
  const enc=curEncounter(),next=Math.min(130,run.encounterCount+1);
  return '<div class="game-eyebrow">ROUTE CLEARED · '+(enc?enc.number:run.encounterCount)+'/130</div><h1>Catch your breath.</h1><p>Your run is saved. Recover your formation, inspect your party, then choose when to travel onward.</p><div class="result-stats"><div><span>NEXT ENCOUNTER</span><b>'+next+'/130</b></div><div><span>COINS</span><b>'+run.money+'</b></div><div><span>BADGES</span><b>'+run.badges.length+'/8</b></div><div><span>ACTIVE TEAM</span><b>'+run.party.length+'/'+cap()+'</b></div></div><div class="field-dialog-actions"><button class="game-button game-button-primary" data-action="next-encounter">TRAVEL TO ENCOUNTER '+next+' ▶</button><button class="game-button" data-action="dex">POKÉDEX</button><button class="game-button" data-action="toggle-settings">SETTINGS</button></div><details class="party-details" open><summary>PARTY & RESERVE · MANAGE TEAM</summary>'+renderRoster()+'</details>';
}
function renderDefeat(){
  return '<section class="panel"><div class="panel-body"><div class="kicker">Run ended · Encounter '+run.encounterCount+'/130</div><h1 style="font-size:clamp(38px,7vw,72px);letter-spacing:-.07em;margin:12px 0">Your run ends here.</h1><p class="muted">Your active team was defeated. Your Pokédex, run statistics, and best encounter are saved; this run cannot continue.</p><div class="kv-grid"><div class="kv"><span>Encounters</span><b>'+run.encounterCount+'</b></div><div class="kv"><span>Badges</span><b>'+run.badges.length+'</b></div><div class="kv"><span>Captures</span><b>'+run.summary.captures+'</b></div><div class="kv"><span>Coins earned</span><b>'+run.summary.coinsEarned+'</b></div></div><div class="actions"><button class="btn primary" data-action="new-run">Start another run</button><button class="btn" data-action="menu">Main menu</button></div></div></section>';
}
function renderVictory(){
  return '<section class="panel"><div class="panel-body"><div class="kicker">Run complete · Encounter 130</div><h1 style="font-size:clamp(42px,8vw,88px);letter-spacing:-.08em;margin:12px 0">KANTO<br><span style="color:var(--gold)">CHAMPION.</span></h1><p class="muted">You cleared 130 encounters, earned eight Gym badges, defeated the Elite Four, and beat the Champion.</p><div class="kv-grid"><div class="kv"><span>Encounters</span><b>130 / 130</b></div><div class="kv"><span>Badges</span><b>8 / 8</b></div><div class="kv"><span>League</span><b>4 / 4</b></div><div class="kv"><span>Captures</span><b>'+run.summary.captures+'</b></div></div><div class="actions"><button class="btn primary" data-action="finish-run">Return to title</button><button class="btn" data-action="dex">Pokédex</button></div></div></section>';
}
function renderRun(){
  if(!run)return renderMenu();
  if(run.status==="dead")return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog"><div class="game-eyebrow">RUN ENDED · ENCOUNTER '+run.encounterCount+'/130</div><h1>Your adventure ends here.</h1><p>The active team was defeated. Your Pokédex profile and lifetime statistics remain saved.</p><div class="field-dialog-actions"><button class="game-button game-button-primary" data-action="new-run">START NEW RUN</button><button class="game-button" data-action="menu">MAIN MENU</button><button class="game-button" data-action="toggle-settings">SETTINGS</button></div></div></section>';
  if(run.status==="won")return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog field-dialog-champion"><div class="game-eyebrow">KANTO LEAGUE · CHAMPION</div><h1>YOU ARE THE<br><span>CHAMPION.</span></h1><p>You cleared all 130 encounters and earned all eight Gym badges.</p><div class="field-dialog-actions"><button class="game-button game-button-primary" data-action="finish-run">RETURN TO TITLE</button><button class="game-button" data-action="dex">POKÉDEX</button></div></div></section>';
  const enc=curEncounter();
  if(enc&&enc.stage==="battle")return renderBattle();
  if(!enc)return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog"><div class="game-eyebrow">RUN STARTED</div><h1>Ready, Trainer?</h1><p>Your opening team is assembled. Enter the first encounter when ready.</p>'+renderRoster()+'<div class="field-dialog-actions"><button class="game-button game-button-primary" data-action="next-encounter">ENTER ENCOUNTER 1 ▶</button></div></div></section>';
  if(enc.stage==="event")return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog field-dialog-wide"><div class="game-eyebrow">SPECIAL ENCOUNTER · '+enc.number+'/130</div>'+renderSpecial()+'</div></section>';
  if(enc.stage==="reward")return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog field-dialog-wide">'+renderReward()+'</div></section>';
  if(enc.stage==="complete")return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog field-dialog-wide">'+renderComplete()+'</div></section>';
  return '<section class="field-overlay-screen">'+topMetrics()+'<div class="field-dialog">'+renderDefeat()+'</div></section>';
}
function render(){
  if(!data)return;
  if(screen==="menu")app.innerHTML=renderMenu();
  else if(screen==="starter")app.innerHTML=renderStarter();
  else if(screen==="dex")app.innerHTML=renderDex();
  else app.innerHTML=renderRun();
  saveSettings();
  if(settingsOpen)app.insertAdjacentHTML("beforeend",renderSettings());
  else if(pauseOpen)app.insertAdjacentHTML("beforeend",renderPause());
  drawBattleMap();
  if(document.getElementById("map-canvas")){startIsoLoop();updateTerrainPanel();}
  if(screen==="menu")drawTitleWorld();
}
function startNewRun(){
  if(starterIds.length!==3||new Set(starterIds).size!==3){notify("Choose exactly three different Pokémon.");return;}
  const locked=starterIds.filter(id=>!isSpeciesUnlocked(id));
  if(locked.length){notify("That Pokémon is locked. Catch or recruit it in a run first.");starterIds=[1,4,7];render();return;}
  if(run&&run.status==="active"&&!confirm("Start a new run? This replaces your current run save."))return;
  run=makeRun(starterIds);store.run=run;screen="run";save();render();
}
function currentSwapUid(){
  const sel=document.querySelector('[data-role="swap-select"]:focus');return sel?sel.value:"";
}
function handleAction(btn){
  const act=btn.dataset.action,id=Number(btn.dataset.id);
  if(act==="toggle-settings"){settingsReturnToPause=pauseOpen;pauseOpen=false;settingsOpen=true;render();}
  else if(act==="close-settings"){settingsOpen=false;pauseOpen=settingsReturnToPause;settingsReturnToPause=false;render();const b=battle();if(screen==="run"&&!pauseOpen&&b&&!b.activeId)beginNextTurn();}
  else if(act==="pause-game"){settingsOpen=false;settingsReturnToPause=false;pauseOpen=!pauseOpen;render();}
  else if(act==="resume-game"){pauseOpen=false;render();const b=battle();if(b&&!b.activeId)beginNextTurn();}
  else if(act==="fullscreen"){toggleFullscreen();}
  else if(act==="new-run"){starterIds=[1,4,7];starterQuery="";settingsOpen=false;pauseOpen=false;screen="starter";render();}
  else if(act==="menu"){save();settingsOpen=false;pauseOpen=false;screen="menu";render();}
  else if(act==="save-menu"){save();settingsOpen=false;pauseOpen=false;screen="menu";render();notify("Run saved in this browser.");}
  else if(act==="continue-run"){screen="run";settingsOpen=false;pauseOpen=false;render();resumeBattle();}
  else if(act==="dex"){dexQuery="";screen="dex";settingsOpen=false;pauseOpen=false;render();}
  else if(act==="toggle-starter"){
    if(!isSpeciesUnlocked(id)){notify("Locked! Catch or recruit this Pokémon during a run to unlock it.");return;}
    if(starterIds.includes(id))starterIds=starterIds.filter(x=>x!==id);
    else if(starterIds.length<3)starterIds.push(id);else notify("Choose exactly three Pokémon.");
    render();
  }
  else if(act==="begin-run")startNewRun();
  else if(act==="next-encounter")createNextEncounter();
  else if(act==="cmd-move"){battlePanel="";const b=battle();if(b&&b.phase==="aim")cancelAim();else render();}
  else if(act==="cmd-attack"){battlePanel="";const a=activeMon(),b=battle();if(a&&b&&b.phase!=="aim"){const first=a.moves.find(m=>(a.pp[m]||0)>0);if(first)selectMove(first);else render();}else render();}
  else if(act==="cmd-party"){battlePanel=battlePanel==="party"?"":"party";render();}
  else if(act==="cmd-item"){battlePanel=battlePanel==="item"?"":"item";render();}
  else if(act==="cmd-close"){battlePanel="";render();}
  else if(act==="select-move"){battlePanel="";selectMove(id);}
  else if(act==="confirm-move")confirmMove();
  else if(act==="cancel-aim")cancelAim();
  else if(act==="wait")doWait();
  else if(act==="capture"){battlePanel="";playerCapture();}
  else if(act==="potion"){battlePanel="";usePotion();}
  else if(act==="recruit-offer"){recruit(id,avgLevel());endSpecial();}
  else if(act==="choose-trade")chooseTrade(id);
  else if(act==="confirm-trade")confirmTrade();
  else if(act==="cancel-trade"){const e=curEncounter();if(e&&e.event){delete e.event.selectedSpecies;delete e.event.tradeTargetUid;}render();}
  else if(act==="buy")buy(btn.dataset.id);
  else if(act==="leave-event")endSpecial();
  else if(act==="close-reward")closeReward();
  else if(act==="finish-run"){run=null;store.run=null;save();screen="menu";render();}
  else if(act==="add-reserve")swapReserve(btn.dataset.uid,"");
  else if(act==="swap-reserve"){
    const selector=document.querySelector('[data-role="swap-select"][data-reserve="'+btn.dataset.uid+'"]');
    swapReserve(btn.dataset.uid,selector?selector.value:"");
  }
  else if(act==="revive")revive(btn.dataset.uid);
  else if(act==="give-item"){
    const sel=document.querySelector('[data-role="item-select"][data-uid="'+btn.dataset.uid+'"]');giveItem(btn.dataset.uid,sel?sel.value:"");
  }
}
app.addEventListener("click",e=>{
  const btn=e.target.closest("[data-action]");
  if(btn){handleAction(btn);return;}
  const canvas=e.target.closest("#map-canvas");
  if(!canvas)return;
  const b=battle(),a=activeMon();if(!b||!a||a.team!==0||b.busy)return;
  if(battlePanel){battlePanel="";render();return;}
  const rect=canvas.getBoundingClientRect(),hit=isoCam&&pickTile(b.map,isoCam,e.clientX-rect.left,e.clientY-rect.top);
  if(!hit)return;const {x,y}=hit;
  if(b.phase==="move"){playerMoveTo(x,y);return;}
  if(b.phase==="aim"&&b.selectedMoveId&&!isSelfMove(move(b.selectedMoveId))){
    if(x===a.x&&y===a.y)return;
    const dir=directionTo(a,x,y);
    // clicking inside the already-aimed red area confirms the attack
    if(dir===b.direction&&affectedTiles(a,move(b.selectedMoveId),dir,b.map).some(p=>p[0]===x&&p[1]===y)){confirmMove();return;}
    b.direction=dir;a.face=dir;drawBattleMap();
  }
});
app.addEventListener("change",e=>{
  if(e.target.dataset.setting){
    const key=e.target.dataset.setting;
    settings[key]=e.target.type==="checkbox"?e.target.checked:Number(e.target.value);
    saveSettings();render();return;
  }
  if(e.target.id==="dex-search"){dexQuery=e.target.value;const pos=e.target.selectionStart;render();const q=document.getElementById("dex-search");if(q){q.focus();q.setSelectionRange(pos,pos);}}
  if(e.target.id==="starter-search"){starterQuery=e.target.value;const pos=e.target.selectionStart;render();const q=document.getElementById("starter-search");if(q){q.focus();q.setSelectionRange(pos,pos);}}
  if(e.target.id==="trade-target"){const ev=curEncounter()?.event;if(ev){ev.tradeTargetUid=e.target.value;save();}}
});
app.addEventListener("input",e=>{
  if(e.target.dataset.setting){
    const key=e.target.dataset.setting;
    settings[key]=e.target.type==="checkbox"?e.target.checked:Number(e.target.value);
    saveSettings();
    const label=e.target.closest(".setting-range")?.querySelector("strong");if(label)label.textContent=settings[key]+"%";
    if(key==="uiScale")document.documentElement.style.setProperty("--hud-scale",String(settings.uiScale/100));
    return;
  }
  if(e.target.id==="dex-search"){dexQuery=e.target.value;const pos=e.target.selectionStart;const top=window.scrollY;render();const q=document.getElementById("dex-search");if(q){q.focus();q.setSelectionRange(pos,pos);}window.scrollTo(0,top);}
  if(e.target.id==="starter-search"){starterQuery=e.target.value;const pos=e.target.selectionStart;const top=window.scrollY;render();const q=document.getElementById("starter-search");if(q){q.focus();q.setSelectionRange(pos,pos);}window.scrollTo(0,top);}
});
app.addEventListener("mousemove",e=>{
  const cv=e.target.closest("#map-canvas"),b=battle(),a=activeMon();
  if(!cv||!b)return;
  const rect=cv.getBoundingClientRect(),hit=isoCam&&pickTile(b.map,isoCam,e.clientX-rect.left,e.clientY-rect.top);
  if((hit&&(!isoHover||hit.x!==isoHover.x||hit.y!==isoHover.y))||(!hit&&isoHover)){isoHover=hit;updateTerrainPanel();}
  if(!hit||!a||a.team!==0||b.phase!=="aim"||!b.selectedMoveId||isSelfMove(move(b.selectedMoveId))||b.busy)return;
  const {x,y}=hit;if(x===a.x&&y===a.y)return;
  const dir=directionTo(a,x,y);
  if(dir!==b.direction){b.direction=dir;a.face=dir;drawBattleMap();syncTokenPositions();}
});
window.addEventListener("resize",()=>{if(screen==="menu")drawTitleWorld();});
window.addEventListener("keydown",e=>{
  if(e.key==="Escape"){
    if(settingsOpen){settingsOpen=false;pauseOpen=settingsReturnToPause;settingsReturnToPause=false;render();const b=battle();if(screen==="run"&&!pauseOpen&&b&&!b.activeId)beginNextTurn();return;}
    if(pauseOpen){pauseOpen=false;render();const b=battle();if(b&&!b.activeId)beginNextTurn();return;}
    const b=battle();
    if(screen==="run"&&b&&b.phase==="aim"){cancelAim();return;}
    if(screen==="run"){pauseOpen=true;render();return;}
    if(screen==="starter"||screen==="dex"){screen="menu";render();return;}
  }
  if(screen==="menu"&&e.key==="Enter"&&!settingsOpen){starterIds=[1,4,7];screen="starter";render();return;}
  const b=battle(),a=activeMon();if(!b||!a||a.team!==0||b.phase!=="aim"||!b.selectedMoveId)return;
  const key=e.key.toLowerCase(),keys={arrowup:"up",w:"up",arrowdown:"down",s:"down",arrowleft:"left",a:"left",arrowright:"right",d:"right"};
  if(keys[key]){e.preventDefault();b.direction=keys[key];a.face=keys[key];drawBattleMap();syncTokenPositions();}
});
async function boot(){
  try{
    await TILE_IMAGES_READY;
    const atlas=TILE_IMAGES.atlas;
    document.documentElement.style.setProperty("--tile-grass",'url("'+TILE_ART.grass+'")');
    document.documentElement.style.setProperty("--tile-atlas",'url("'+TILE_ART.atlas+'")');
    document.documentElement.style.setProperty("--tile-atlas-size",(atlas.naturalWidth||512)+'px '+(atlas.naturalHeight||160)+'px');
    document.documentElement.style.setProperty("--tile-atlas-size-3x",((atlas.naturalWidth||512)*3)+'px '+((atlas.naturalHeight||160)*3)+'px');
    document.documentElement.style.setProperty("--tile-tall-back",'url("'+TILE_ART.tgb+'")');
    document.documentElement.style.setProperty("--tile-tall-front",'url("'+TILE_ART.tgf+'")');
    const [pRes,mRes,aRes,abRes,itRes]=await Promise.all(["pokemon","moves","areas","abilities","items"].map(f=>fetch("./data/"+f+".json")));
    if(!pRes.ok||!mRes.ok||!aRes.ok)throw Error("Could not load data JSON.");
    const pJson=await pRes.json(),mJson=await mRes.json(),aJson=await aRes.json(),abJson=abRes.ok?await abRes.json():{abilities:[]},itJson=itRes.ok?await itRes.json():{items:[]};
    data={pokemon:pJson.pokemon,moves:mJson.moves,areas:aJson.areas,pokemonById:new Map(pJson.pokemon.map(p=>[p.id,p])),movesById:new Map(mJson.moves.map(m=>[m.id,m])),areasById:new Map(aJson.areas.map(a=>[a.id,a])),
      abilitiesByName:new Map(abJson.abilities.map(a=>[a.name,a])),items:itJson.items,itemsByName:new Map(itJson.items.map(i=>[i.name,i]))};
    migrateRun();
    if(run&&run.status==="active")screen="menu";
    render();
  }catch(error){
    console.error(error);
    app.innerHTML='<div class="page"><section class="panel"><div class="panel-body"><h1>Could not load Kanto Tactics.</h1><p class="muted">Use a local web server to open the game so the JSON files can load.</p><p class="note">'+esc(error.message)+'</p></div></section></div>';
  }
}
boot();
// Debug/testing hook for automated playtests.
window.__kt={get run(){return run;},battle:()=>battle(),activeMon:()=>activeMon(),runAITurn:(...a)=>runAITurn(...a),closeReward:()=>closeReward(),next:()=>createNextEncounter(),data:()=>data};
