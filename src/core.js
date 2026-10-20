export const COLS = 12, ROWS = 9, TILE = 52;

export const TYPE_CHART = {
 Normal:{weak:["Rock","Steel"],immune:["Ghost"]},
 Fire:{strong:["Grass","Ice","Bug","Steel"],weak:["Fire","Water","Rock","Dragon"]},
 Water:{strong:["Fire","Ground","Rock"],weak:["Water","Grass","Dragon"]},
 Electric:{strong:["Water","Flying"],weak:["Electric","Grass","Dragon"],immune:["Ground"]},
 Grass:{strong:["Water","Ground","Rock"],weak:["Fire","Grass","Poison","Flying","Bug","Dragon","Steel"]},
 Ice:{strong:["Grass","Ground","Flying","Dragon"],weak:["Fire","Water","Ice","Steel"]},
 Fighting:{strong:["Normal","Ice","Rock","Dark","Steel"],weak:["Poison","Flying","Psychic","Bug","Fairy"],immune:["Ghost"]},
 Poison:{strong:["Grass","Fairy"],weak:["Poison","Ground","Rock","Ghost"],immune:["Steel"]},
 Ground:{strong:["Fire","Electric","Poison","Rock","Steel"],weak:["Grass","Bug"],immune:["Flying"]},
 Flying:{strong:["Grass","Fighting","Bug"],weak:["Electric","Rock","Steel"]},
 Psychic:{strong:["Fighting","Poison"],weak:["Psychic","Steel"],immune:["Dark"]},
 Bug:{strong:["Grass","Psychic","Dark"],weak:["Fire","Fighting","Poison","Flying","Ghost","Steel","Fairy"]},
 Rock:{strong:["Fire","Ice","Flying","Bug"],weak:["Fighting","Ground","Steel"]},
 Ghost:{strong:["Psychic","Ghost"],weak:["Dark"],immune:["Normal"]},
 Dragon:{strong:["Dragon"],weak:["Steel"],immune:["Fairy"]},
 Dark:{strong:["Psychic","Ghost"],weak:["Fighting","Dark","Fairy"]},
 Steel:{strong:["Ice","Rock","Fairy"],weak:["Fire","Water","Electric","Steel"]},
 Fairy:{strong:["Fighting","Dragon","Dark"],weak:["Fire","Poison","Steel"]}
};

export const EFFECTS = {
 "Growl":{target:"opponent",stat:"attack",delta:-1},
 "Tail Whip":{target:"opponent",stat:"defense",delta:-1},
 "Leer":{target:"opponent",stat:"defense",delta:-1},
 "Screech":{target:"opponent",stat:"defense",delta:-2},
 "String Shot":{target:"opponent",stat:"speed",delta:-1},
 "Sand Attack":{target:"opponent",stat:"accuracy",delta:-1},
 "Smokescreen":{target:"opponent",stat:"accuracy",delta:-1,smoke:true},
 "Flash":{target:"opponent",stat:"accuracy",delta:-1},
 "Kinesis":{target:"opponent",stat:"accuracy",delta:-1},
 "Harden":{target:"self",stat:"defense",delta:1},
 "Withdraw":{target:"self",stat:"defense",delta:1},
 "Defense Curl":{target:"self",stat:"defense",delta:1},
 "Barrier":{target:"self",stat:"defense",delta:2},
 "Acid Armor":{target:"self",stat:"defense",delta:2},
 "Swords Dance":{target:"self",stat:"attack",delta:2},
 "Meditate":{target:"self",stat:"attack",delta:1},
 "Sharpen":{target:"self",stat:"attack",delta:1},
 "Growth":{target:"self",stat:"specialAttack",delta:1},
 "Agility":{target:"self",stat:"speed",delta:2},
 "Amnesia":{target:"self",stat:"specialDefense",delta:2},
 "Light Screen":{target:"self",stat:"specialDefense",delta:1,screen:true},
 "Reflect":{target:"self",stat:"defense",delta:1,screen:true},
 "Recover":{target:"self",heal:.5},
 "Soft-Boiled":{target:"self",heal:.5},
 "Rest":{target:"self",heal:1,cure:true},
 "Sleep Powder":{target:"opponent",status:"sleep"},
 "Spore":{target:"opponent",status:"sleep"},
 "Hypnosis":{target:"opponent",status:"sleep"},
 "Sing":{target:"opponent",status:"sleep"},
 "Lovely Kiss":{target:"opponent",status:"sleep"},
 "Poison Powder":{target:"opponent",status:"poison"},
 "Poison Gas":{target:"opponent",status:"poison"},
 "Toxic":{target:"opponent",status:"poison"},
 "Thunder Wave":{target:"opponent",status:"paralysis"},
 "Stun Spore":{target:"opponent",status:"paralysis"},
 "Glare":{target:"opponent",status:"paralysis"},
 "Confuse Ray":{target:"opponent",status:"confusion"},
 "Supersonic":{target:"opponent",status:"confusion"},
 "Leech Seed":{target:"opponent",status:"seeded"},
 "Double Team":{target:"self",stat:"accuracy",delta:1},
 "Haze":{target:"all",reset:true},
 "Mist":{target:"self",stat:"defense",delta:1},
 "Roar":{target:"opponent",skip:true}
};

export const uid = (prefix="id") => prefix+"-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);
export const capacityForBadges = n => n>=6?6:n>=4?5:n>=2?4:3;
export const movementRange = id => id===16?5:(id===25||id===133)?4:3;

export function calcStats(species, level) {
 const b=species.base;
 return {
  maxHp:Math.floor((2*b.hp+31)*level/100)+level+10,
  attack:Math.floor((2*b.attack+31)*level/100)+5,
  defense:Math.floor((2*b.defense+31)*level/100)+5,
  specialAttack:Math.floor((2*b.specialAttack+31)*level/100)+5,
  specialDefense:Math.floor((2*b.specialDefense+31)*level/100)+5,
  speed:Math.floor((2*b.speed+31)*level/100)+5
 };
}
export function createCreature(id,level,data,team=0) {
 const p=data.pokemonById.get(Number(id)); if(!p) throw Error("Missing species "+id);
 const st=calcStats(p,level), moves=p.moves.slice(0,4),pp={};
 for(const mid of moves){const m=data.movesById.get(mid);pp[mid]=m?m.pp:10;}
 return {uid:uid("mon"),speciesId:p.id,name:p.name,level,xp:0,hp:st.maxHp,maxHp:st.maxHp,
  attack:st.attack,defense:st.defense,specialAttack:st.specialAttack,specialDefense:st.specialDefense,speed:st.speed,
  types:p.types.slice(),moves,pp,stages:{attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0,accuracy:0},
  status:null,statusTurns:0,seeded:false,moveRange:movementRange(p.id),x:0,y:0,face:"down",nextTurn:1000/Math.max(1,st.speed),team};
}
export function recalcLevel(mon,data) {
 const p=data.pokemonById.get(mon.speciesId);if(!p)return;
 const ratio=mon.maxHp?mon.hp/mon.maxHp:1,st=calcStats(p,mon.level);
 mon.maxHp=st.maxHp;mon.hp=mon.hp<=0?0:Math.max(1,Math.round(st.maxHp*ratio));
 Object.assign(mon,{attack:st.attack,defense:st.defense,specialAttack:st.specialAttack,specialDefense:st.specialDefense,speed:st.speed});
}
export function addExperience(mon,amount,data) {
 mon.xp=(mon.xp||0)+Math.max(0,amount|0);const messages=[];
 while(mon.level<50&&mon.xp>=mon.level*18){mon.xp-=mon.level*18;mon.level++;recalcLevel(mon,data);messages.push(mon.name+" reached Lv. "+mon.level+"!");}
 return messages;
}
export const stageMultiplier = s => {s=Math.max(-6,Math.min(6,Number(s)||0));return s>=0?(2+s)/2:2/(2-s);};
export function typeEffectiveness(type,defenderTypes) {
 const c=TYPE_CHART[type];if(!c)return 1;let m=1;
 for(const t of defenderTypes||[]){if((c.immune||[]).includes(t))return 0;if((c.strong||[]).includes(t))m*=2;if((c.weak||[]).includes(t))m*=.5;}
 return m;
}
export function calculateDamage(attacker,defender,mv,rng=Math.random) {
 const power=Number(mv.power)||0,eff=typeEffectiveness(mv.type,defender.types);
 if(power<=0)return {damage:0,effectiveness:eff,critical:false};
 const physical=mv.category==="physical",ak=physical?"attack":"specialAttack",dk=physical?"defense":"specialDefense";
 const atk=Math.max(1,attacker[ak]*stageMultiplier(attacker.stages?.[ak]||0));
 const def=Math.max(1,defender[dk]*stageMultiplier(defender.stages?.[dk]||0));
 const base=Math.floor(Math.floor(((2*attacker.level/5+2)*power*atk/def)/50)+2);
 const critical=rng()<1/24,random=.85+rng()*.15,stab=attacker.types.includes(mv.type)?1.5:1;
 return {damage:eff===0?0:Math.max(1,Math.floor(base*(critical?1.5:1)*random*stab*eff)),effectiveness:eff,critical};
}
export const moveEffect = mv => EFFECTS[mv?.name]||null;
export function isSelfMove(mv) {const e=moveEffect(mv);return !!e&&(e.target==="self"||e.target==="all");}

const DIR={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
export function directionTo(a,x,y) {const dx=x-a.x,dy=y-a.y;return Math.abs(dx)>Math.abs(dy)?(dx>=0?"right":"left"):(dy>=0?"down":"up");}
export function affectedTiles(actor,mv,direction,map) {
 const [dx,dy]=DIR[direction]||DIR.right,sx=-dy,sy=dx,name=mv.name,out=[];
 const add=(f,side=0)=>{const x=actor.x+dx*f+sx*side,y=actor.y+dy*f+sy*side;if(x>=0&&y>=0&&x<map.cols&&y<map.rows)out.push([x,y]);};
 const ring=()=>{for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)if((x||y)&&Math.abs(x)+Math.abs(y)<=2&&actor.x+x>=0&&actor.x+x<map.cols&&actor.y+y>=0&&actor.y+y<map.rows)out.push([actor.x+x,actor.y+y]);};
 if(isSelfMove(mv))return [[actor.x,actor.y]];
 if(["Tail Whip","Earthquake","Explosion","Self-Destruct"].includes(name)){ring();return out;}
 if(["Thunder Shock","Thunderbolt","Thunder"].includes(name)){add(1);add(2);add(3,-1);add(3);add(3,1);return out;}
 if(["Ember","Flamethrower","Fire Blast"].includes(name)){add(1);add(2,-1);add(2);add(2,1);add(3);return out;}
 if(["Water Gun","Bubble","Ice Beam","Psybeam","Psychic","Hydro Pump"].includes(name)){for(let f=1;f<=3;f++)add(f);return out;}
 if(["Gust","Razor Leaf","Bubble Beam","Quick Attack"].includes(name)){add(1,-1);add(1);add(1,1);if(name==="Quick Attack")add(2);return out;}
 if(name==="Vine Whip"){add(1);add(2,-1);add(2);add(2,1);return out;}
 if(["Smokescreen","Poison Gas","Sleep Powder","Stun Spore"].includes(name)){for(let f=1;f<=3;f++)for(let s=-1;s<=1;s++)add(f,s);return out;}
 if(["Hyper Voice","Petal Dance"].includes(name)){ring();return out;}
 const e=moveEffect(mv);
 if(e&&e.target==="opponent"&&mv.category==="status"){
  const range=["Growl","Leer","String Shot"].includes(name)?2:3;
  for(let f=1;f<=range;f++){if(f===range){add(f,-1);add(f);add(f,1);}else add(f);}return out;
 }
 const range=mv.category==="special"||(mv.power||0)>=70?3:2;
 for(let f=1;f<=range;f++)add(f);
 return out;
}
function seeded(seed) {
 let a=(Number(seed)||1)>>>0;
 return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
}
export function createMap(area,seed) {
 const rnd=seeded(seed),theme=area.theme||"meadow",cells=Array.from({length:ROWS},(_,y)=>Array.from({length:COLS},(_,x)=>({x,y,terrain:"ground",blocked:false,decor:rnd()<.06?"flower":""})));
 const cave=theme.includes("cave")||theme==="ruins",water=theme.includes("water")||theme.includes("bridge")||theme.includes("marsh"),road=theme.includes("road")||theme.includes("bridge");
 const woods=["forest","garden","meadow","grass","poison","graveyard"].some(s=>theme.includes(s));
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const c=cells[y][x];
  if(cave)c.terrain="stone";
  if(road&&y>=3&&y<=5)c.terrain="path";
  if(water&&((theme.includes("water")&&(x===6||x===7)&&y>0&&y<ROWS-1)||(theme.includes("bridge")&&x===6&&y>0&&y<ROWS-1)||(theme.includes("marsh")&&((x===4&&y===2)||(x===5&&y===2)||(x===8&&y===6)||(x===9&&y===6)))))c.terrain="water";
  if(woods&&rnd()<.18&&c.terrain==="ground")c.terrain="tall";
  if(theme.includes("volcanic")&&rnd()<.08&&c.terrain==="ground")c.terrain="hot";
  if(rnd()<(cave?.09:.05))c.decor=cave?"crystal":"flower";
 }
 if(water)for(let y=3;y<=5;y++){cells[y][6].terrain="path";if(theme.includes("water"))cells[y][7].terrain="path";}
 if(road)for(let x=0;x<COLS;x++)cells[4][x].terrain="path";
 const obstacleChance=cave?.11:theme.includes("gym")?.04:.06;
 for(let y=1;y<ROWS-1;y++)for(let x=2;x<COLS-2;x++){
  const c=cells[y][x];if(c.terrain==="water"||c.terrain==="hot"||c.terrain==="path")continue;
  if(rnd()<obstacleChance){c.blocked=true;c.decor=cave?"crystal":"rock";}
 }
 for(let y=1;y<ROWS-1;y++)for(let x of [0,1,2,COLS-3,COLS-2,COLS-1]){cells[y][x].blocked=false;if(["water","hot"].includes(cells[y][x].terrain))cells[y][x].terrain="ground";}
 return {cols:COLS,rows:ROWS,cells,areaId:area.id,seed};
}
export function canStand(cell,mon) {
 if(!cell||cell.blocked||cell.terrain==="hot")return false;
 if(cell.terrain==="water"&&!mon.types.some(t=>["Water","Flying"].includes(t)))return false;
 return true;
}
export function occupied(mons,x,y,uidToIgnore) {return mons.some(m=>m.uid!==uidToIgnore&&m.hp>0&&m.x===x&&m.y===y);}
export function reachableMap(map,mons,mon) {
 const key=(x,y)=>x+","+y,result={},queue=[[mon.x,mon.y]];
 result[key(mon.x,mon.y)]={x:mon.x,y:mon.y,d:0,path:[]};
 while(queue.length){
  const [x,y]=queue.shift(),here=result[key(x,y)];
  if(here.d>=mon.moveRange)continue;
  for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
   const nx=x+dx,ny=y+dy,k=key(nx,ny);
   if(nx<0||ny<0||nx>=map.cols||ny>=map.rows||result[k]||occupied(mons,nx,ny,mon.uid)||!canStand(map.cells[ny][nx],mon))continue;
   result[k]={x:nx,y:ny,d:here.d+1,path:here.path.concat([[nx,ny]])};queue.push([nx,ny]);
  }
 }
 return result;
}
export function applyStage(mon,key,delta) {
 const old=mon.stages[key]||0;mon.stages[key]=Math.max(-6,Math.min(6,old+delta));return mon.stages[key]!==old;
}
