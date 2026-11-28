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

export const STAT_KEYS = ["hp","attack","defense","specialAttack","specialDefense","speed"];
export const STAT_LABEL = {hp:"HP",attack:"Atk",defense:"Def",specialAttack:"SpA",specialDefense:"SpD",speed:"Spe"};
// The 25 natures (from Pokémon Showdown data): +10% to one stat, -10% to another.
export const NATURES = {
 Hardy:[],Lonely:["attack","defense"],Brave:["attack","speed"],Adamant:["attack","specialAttack"],Naughty:["attack","specialDefense"],
 Bold:["defense","attack"],Docile:[],Relaxed:["defense","speed"],Impish:["defense","specialAttack"],Lax:["defense","specialDefense"],
 Timid:["speed","attack"],Hasty:["speed","defense"],Serious:[],Jolly:["speed","specialAttack"],Naive:["speed","specialDefense"],
 Modest:["specialAttack","attack"],Mild:["specialAttack","defense"],Quiet:["specialAttack","speed"],Bashful:[],Rash:["specialAttack","specialDefense"],
 Calm:["specialDefense","attack"],Gentle:["specialDefense","defense"],Sassy:["specialDefense","speed"],Careful:["specialDefense","specialAttack"],Quirky:[]
};
export function natureMult(nature,stat){const n=NATURES[nature]||[];return n[0]===stat?1.1:n[1]===stat?.9:1;}
// Standard stat formula with IVs (0-31), EVs (0-252) and nature. Without a mon, IVs are 31 and EVs 0.
export function calcStats(species, level, mon) {
 const b=species.base,iv=k=>mon&&mon.ivs?mon.ivs[k]:31,ev=k=>mon&&mon.evs?Math.floor((mon.evs[k]||0)/4):0,nat=mon&&mon.nature;
 const other=k=>Math.floor((Math.floor((2*b[k]+iv(k)+ev(k))*level/100)+5)*natureMult(nat,k));
 return {
  maxHp:Math.floor((2*b.hp+iv("hp")+ev("hp"))*level/100)+level+10,
  attack:other("attack"),defense:other("defense"),specialAttack:other("specialAttack"),specialDefense:other("specialDefense"),speed:other("speed")
 };
}
const usefulMove=(mv)=>mv&&(Number(mv.power)>0||mv.effect||EFFECTS[mv.name]);
// Four most recently learned level-up moves at this level, at most two of them non-damaging.
export function pickLoadout(species,level,data){
 const learned=[];
 for(const [lv,id] of species.learnset||[]){if(lv>level)continue;const mv=data.movesById.get(id);if(usefulMove(mv)&&!learned.includes(id))learned.push(id);}
 const out=[];let status=0;
 for(let i=learned.length-1;i>=0&&out.length<4;i--){const mv=data.movesById.get(learned[i]);const dmg=Number(mv.power)>0;if(!dmg&&status>=2)continue;if(!dmg)status++;out.unshift(learned[i]);}
 if(!out.some(id=>Number(data.movesById.get(id)?.power)>0)){const dmg=(species.learnset||[]).map(x=>x[1]).find(id=>Number(data.movesById.get(id)?.power)>0)||33;out.unshift(dmg);if(out.length>4)out.splice(1,1);}
 return out.length?out:(species.moves||[33]).slice(0,4);
}
export function rollAbility(species){
 const list=species.abilities||[];if(!list.length)return null;
 const normal=list.filter(a=>!a.hidden),hidden=list.filter(a=>a.hidden);
 const pool=hidden.length&&Math.random()<.1?hidden:normal.length?normal:list;
 return pool[Math.floor(Math.random()*pool.length)].name;
}
export function createCreature(id,level,data,team=0) {
 const p=data.pokemonById.get(Number(id)); if(!p) throw Error("Missing species "+id);
 const natureNames=Object.keys(NATURES),ivs={};STAT_KEYS.forEach(k=>{ivs[k]=Math.floor(Math.random()*32);});
 const traits={canEvolve:!!(p.evolutions&&p.evolutions.length),nature:natureNames[Math.floor(Math.random()*natureNames.length)],ivs,evs:{hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0},ability:rollAbility(p),item:null,gender:rollGender(p)};
 const st=calcStats(p,level,traits), moves=p.learnset?pickLoadout(p,level,data):p.moves.slice(0,4),pp={};
 for(const mid of moves){const m=data.movesById.get(mid);pp[mid]=m?m.pp:10;}
 return {uid:uid("mon"),speciesId:p.id,name:p.name,level,xp:0,hp:st.maxHp,maxHp:st.maxHp,
  attack:st.attack,defense:st.defense,specialAttack:st.specialAttack,specialDefense:st.specialDefense,speed:st.speed,
  types:p.types.slice(),moves,pp,stages:{attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0,accuracy:0},
  status:null,statusTurns:0,seeded:false,moveRange:movementRange(p.id),x:0,y:0,face:"down",nextTurn:1000/Math.max(1,st.speed),team,...traits};
}
function rollGender(p){const g=p.genderRatio||{};if(g.N)return null;const m=g.M==null?(g.F==null?.5:1-g.F):g.M;return m<=0?"F":m>=1?"M":Math.random()<m?"M":"F";}
export function recalcLevel(mon,data) {
 const p=data.pokemonById.get(mon.speciesId);if(!p)return;
 const ratio=mon.maxHp?mon.hp/mon.maxHp:1,st=calcStats(p,mon.level,mon);
 mon.maxHp=st.maxHp;mon.hp=mon.hp<=0?0:Math.max(1,Math.round(st.maxHp*ratio));
 Object.assign(mon,{attack:st.attack,defense:st.defense,specialAttack:st.specialAttack,specialDefense:st.specialDefense,speed:st.speed});
}
export function addExperience(mon,amount,data) {
 mon.xp=(mon.xp||0)+Math.max(0,amount|0);const messages=[];
 while(mon.level<50&&mon.xp>=mon.level*18){
  mon.xp-=mon.level*18;mon.level++;recalcLevel(mon,data);messages.push(mon.name+" reached Lv. "+mon.level+"!");
  learnMovesAt(mon,data).forEach(m=>messages.push(m));
  const evo=evolveIfReady(mon,data);if(evo)messages.push(evo);
 }
 return messages;
}
// New level-up moves fill a free slot, or replace the weakest damaging move when stronger.
export function learnMovesAt(mon,data){
 const p=data.pokemonById.get(mon.speciesId),out=[];if(!p||!p.learnset)return out;
 for(const [lv,id] of p.learnset){
  if(lv!==mon.level||mon.moves.includes(id))continue;
  const mv=data.movesById.get(id);if(!usefulMove(mv))continue;
  if(mon.moves.length<4){mon.moves.push(id);mon.pp[id]=mv.pp;out.push(mon.name+" learned "+mv.name+"!");continue;}
  if(!(Number(mv.power)>0))continue;
  let worst=-1,worstPow=Infinity;
  mon.moves.forEach((mid,i)=>{const m=data.movesById.get(mid);const pw=m&&Number(m.power)>0?m.power*(m.accuracy||100)/100:Infinity;if(pw<worstPow){worstPow=pw;worst=i;}});
  if(worst>=0&&mv.power*(mv.accuracy||100)/100>worstPow){const old=data.movesById.get(mon.moves[worst]);delete mon.pp[mon.moves[worst]];mon.moves[worst]=id;mon.pp[id]=mv.pp;out.push(mon.name+" forgot "+(old?old.name:"a move")+" and learned "+mv.name+"!");}
 }
 return out;
}
export function evolveIfReady(mon,data){
 const p=data.pokemonById.get(mon.speciesId);if(!p||!p.evolutions||!p.evolutions.length)return null;
 const ready=p.evolutions.filter(e=>mon.level>=e.level);if(!ready.length)return null;
 const evo=ready[Math.floor(Math.random()*ready.length)],to=data.pokemonById.get(evo.to);if(!to)return null;
 const from=mon.name;mon.speciesId=to.id;mon.name=to.name;mon.types=to.types.slice();
 if(mon.ability&&p.abilities){const i=p.abilities.findIndex(a=>a.name===mon.ability);const n=to.abilities&&(to.abilities[i]||to.abilities[0]);if(n)mon.ability=n.name;}
 mon.moveRange=movementRange(to.id);mon.canEvolve=!!(to.evolutions&&to.evolutions.length);recalcLevel(mon,data);
 return from+" evolved into "+to.name+"!";
}
export const stageMultiplier = s => {s=Math.max(-6,Math.min(6,Number(s)||0));return s>=0?(2+s)/2:2/(2-s);};
export function typeEffectiveness(type,defenderTypes) {
 const c=TYPE_CHART[type];if(!c)return 1;let m=1;
 for(const t of defenderTypes||[]){if((c.immune||[]).includes(t))return 0;if((c.strong||[]).includes(t))m*=2;if((c.weak||[]).includes(t))m*=.5;}
 return m;
}
// Abilities with an effect in this game. Others are shown on the Pokémon but do nothing yet.
export const ABILITY_EFFECTS = {
 Overgrow:"Grass moves x1.5 at 1/3 HP or less.",Blaze:"Fire moves x1.5 at 1/3 HP or less.",Torrent:"Water moves x1.5 at 1/3 HP or less.",Swarm:"Bug moves x1.5 at 1/3 HP or less.",
 "Huge Power":"Doubles Attack.","Pure Power":"Doubles Attack.",Guts:"Attack x1.5 while statused.",Hustle:"Attack x1.5, physical accuracy x0.8.",
 Technician:"Moves with 60 power or less x1.5.",Adaptability:"Same-type bonus is x2.","Iron Fist":"Punching moves x1.2.","Strong Jaw":"Biting moves x1.5.","Tough Claws":"Contact moves x1.3.",
 Sniper:"Critical hits x2.25.","Super Luck":"Higher critical-hit chance.",Levitate:"Immune to Ground moves.","Water Absorb":"Water moves heal 25% instead.","Volt Absorb":"Electric moves heal 25% instead.",
 "Flash Fire":"Immune to Fire moves.","Lightning Rod":"Immune to Electric moves.","Storm Drain":"Immune to Water moves.","Sap Sipper":"Immune to Grass moves.","Dry Skin":"Water moves heal 25%.",
 "Thick Fat":"Fire and Ice damage halved.","Filter":"Super-effective damage x0.75.","Solid Rock":"Super-effective damage x0.75.",Multiscale:"Half damage at full HP.","Marvel Scale":"Defense x1.5 while statused.",
 Sturdy:"Survives a hit from full HP with 1 HP.","Rock Head":"No recoil damage.","Shield Dust":"Blocks added effects of moves.","Inner Focus":"Cannot flinch.",
 Static:"30% to paralyze attackers on contact.","Poison Point":"30% to poison attackers on contact.","Flame Body":"30% to burn attackers on contact.","Effect Spore":"30% to poison, paralyze or sleep attackers on contact.",
 "Rough Skin":"Contact attackers lose 1/8 HP.","Iron Barbs":"Contact attackers lose 1/8 HP.",Intimidate:"Lowers foes' Attack at the start of battle.",
 Insomnia:"Cannot fall asleep.","Vital Spirit":"Cannot fall asleep.",Limber:"Cannot be paralyzed.",Immunity:"Cannot be poisoned.","Own Tempo":"Cannot be confused.","Magma Armor":"Cannot be frozen.","Water Veil":"Cannot be burned.",
 "Keen Eye":"Accuracy cannot be lowered.","Compound Eyes":"Accuracy x1.3.","No Guard":"All its moves hit, and moves against it hit.","Speed Boost":"Speed rises each turn.","Shed Skin":"30% to cure its status each turn.",
 "Natural Cure":"Status is cured after battle.","Rain Dish":"Heals 1/16 each turn.","Poison Heal":"Poison heals instead of hurting.","Clear Body":"Stats cannot be lowered by foes.","White Smoke":"Stats cannot be lowered by foes.",
 "Hyper Cutter":"Attack cannot be lowered by foes.","Big Pecks":"Defense cannot be lowered by foes.","Serene Grace":"Added effects twice as likely.","Skill Link":"Multi-hit moves hit 5 times.",
 "Magic Guard":"Only takes damage from attacks.","Synchronize":"Passes its status to the attacker.",Pressure:"Shown only.",
};
const TYPE_ITEM={Charcoal:"Fire","Mystic Water":"Water","Miracle Seed":"Grass",Magnet:"Electric","Never-Melt Ice":"Ice","Black Belt":"Fighting","Poison Barb":"Poison","Soft Sand":"Ground","Sharp Beak":"Flying","Twisted Spoon":"Psychic","Silver Powder":"Bug","Hard Stone":"Rock","Spell Tag":"Ghost","Dragon Fang":"Dragon","Silk Scarf":"Normal"};
export function abilityImmunity(defender,type){
 const a=defender.ability;
 if(type==="Ground"&&a==="Levitate")return "float";
 if(type==="Water"&&(a==="Water Absorb"||a==="Storm Drain"||a==="Dry Skin"))return "heal";
 if(type==="Electric"&&(a==="Volt Absorb"||a==="Lightning Rod"||a==="Motor Drive"))return a==="Volt Absorb"?"heal":"absorb";
 if(type==="Fire"&&a==="Flash Fire")return "absorb";
 if(type==="Grass"&&a==="Sap Sipper")return "absorb";
 return null;
}
export function calculateDamage(attacker,defender,mv,rng=Math.random) {
 const power0=Number(mv.power)||0;let eff=typeEffectiveness(mv.type,defender.types);
 if(power0<=0)return {damage:0,effectiveness:eff,critical:false};
 const imm=abilityImmunity(defender,mv.type);if(imm)return {damage:0,effectiveness:0,critical:false,immune:imm};
 const physical=mv.category==="physical",ak=physical?"attack":"specialAttack",dk=physical?"defense":"specialDefense";
 const A=attacker.ability,D=defender.ability,AI=attacker.item,DI=defender.item,flags=mv.flags||[];
 let power=power0;
 if(A==="Technician"&&power<=60)power*=1.5;
 if(A==="Iron Fist"&&flags.includes("punch"))power*=1.2;
 if(A==="Strong Jaw"&&flags.includes("bite"))power*=1.5;
 if(A==="Tough Claws"&&flags.includes("contact"))power*=1.3;
 const pinch={Overgrow:"Grass",Blaze:"Fire",Torrent:"Water",Swarm:"Bug"}[A];
 if(pinch===mv.type&&attacker.hp<=attacker.maxHp/3)power*=1.5;
 if(TYPE_ITEM[AI]===mv.type)power*=1.2;
 if(AI==="Muscle Band"&&physical)power*=1.1;
 if(AI==="Wise Glasses"&&!physical)power*=1.1;
 let atk=Math.max(1,attacker[ak]*stageMultiplier(attacker.stages?.[ak]||0));
 if(physical&&(A==="Huge Power"||A==="Pure Power"))atk*=2;
 if(physical&&A==="Hustle")atk*=1.5;
 if(physical&&A==="Guts"&&attacker.status)atk*=1.5;
 if(physical&&AI==="Choice Band")atk*=1.5;
 if(!physical&&AI==="Choice Specs")atk*=1.5;
 if(AI==="Light Ball"&&attacker.speciesId===25)atk*=2;
 if(physical&&AI==="Thick Club"&&(attacker.speciesId===104||attacker.speciesId===105))atk*=2;
 if(physical&&attacker.status==="burn"&&A!=="Guts")atk*=.5;
 let def=Math.max(1,defender[dk]*stageMultiplier(defender.stages?.[dk]||0));
 if(physical&&D==="Marvel Scale"&&defender.status)def*=1.5;
 if(DI==="Eviolite"&&defender.canEvolve)def*=1.5;
 if(!physical&&DI==="Assault Vest")def*=1.5;
 const base=Math.floor(Math.floor(((2*attacker.level/5+2)*power*atk/def)/50)+2);
 const critStage=(mv.critRatio?mv.critRatio-1:0)+(A==="Super Luck"?1:0)+(AI==="Scope Lens"?1:0);
 const critical=rng()<([1/24,1/8,1/2,1][Math.min(3,critStage)]),random=.85+rng()*.15;
 const stab=attacker.types.includes(mv.type)?(A==="Adaptability"?2:1.5):1;
 let mult=(critical?(A==="Sniper"?2.25:1.5):1)*random*stab*eff;
 if(D==="Thick Fat"&&(mv.type==="Fire"||mv.type==="Ice"))mult*=.5;
 if((D==="Filter"||D==="Solid Rock")&&eff>1)mult*=.75;
 if(D==="Multiscale"&&defender.hp>=defender.maxHp)mult*=.5;
 if(AI==="Life Orb")mult*=1.3;
 if(AI==="Expert Belt"&&eff>1)mult*=1.2;
 return {damage:eff===0?0:Math.max(1,Math.floor(base*mult)),effectiveness:eff,critical};
}
export const moveEffect = mv => EFFECTS[mv?.name]||mv?.effect||null;
export function isSelfMove(mv) {if(mv&&mv.shape&&!(Number(mv.power)>0))return mv.shape.kind==="self";const e=moveEffect(mv);return !!e&&(e.target==="self"||e.target==="all");}

const DIR={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
export function directionTo(a,x,y) {const dx=x-a.x,dy=y-a.y;return Math.abs(dx)>Math.abs(dy)?(dx>=0?"right":"left"):(dy>=0?"down":"up");}
export function affectedTiles(actor,mv,direction,map) {
 const [dx,dy]=DIR[direction]||DIR.right,sx=-dy,sy=dx,name=mv.name,out=[];
 const add=(f,side=0)=>{const x=actor.x+dx*f+sx*side,y=actor.y+dy*f+sy*side;if(x>=0&&y>=0&&x<map.cols&&y<map.rows)out.push([x,y]);};
 const ring=()=>{for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)if((x||y)&&Math.abs(x)+Math.abs(y)<=2&&actor.x+x>=0&&actor.x+x<map.cols&&actor.y+y>=0&&actor.y+y<map.rows)out.push([actor.x+x,actor.y+y]);};
 if(isSelfMove(mv))return [[actor.x,actor.y]];
 if(mv.shape)return shapeTiles(actor,mv.shape,direction,map);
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
// Tactical areas from move data. Lines and cones stop at obstacles (line of sight).
export function shapeTiles(actor,shape,direction,map){
 const [dx,dy]=DIR[direction]||DIR.right,sx=-dy,sy=dx,out=[],r=shape.range||1;
 const inside=(x,y)=>x>=0&&y>=0&&x<map.cols&&y<map.rows,blocked=(x,y)=>map.cells[y][x].blocked;
 if(shape.kind==="self")return [[actor.x,actor.y]];
 if(shape.kind==="burst"){for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++){const tx=actor.x+x,ty=actor.y+y;if((x||y)&&Math.abs(x)+Math.abs(y)<=r&&inside(tx,ty))out.push([tx,ty]);}return out;}
 const lanes=shape.kind==="cone"?[-1,0,1]:[0];
 for(const side of lanes){
  for(let f=1;f<=r;f++){
   if(side&&f<2)continue;
   const x=actor.x+dx*f+sx*side,y=actor.y+dy*f+sy*side;if(!inside(x,y))break;
   if(blocked(x,y))break;out.push([x,y]);
  }
 }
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
