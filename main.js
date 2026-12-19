import {createUniverse} from './universe.js';

const crew=[
  {
    name:'Марсик',role:'Капитан экипажа',id:'marsik',route:'Маршрут Марсика',file:'mars',world:'Марс',
    lead:'Уверен, что Марс — это огромный клубок пряжи. Летит туда, чтобы проверить.',
    story:'Марсик вырос в коробке от телескопа. Однажды он посмотрел в сам телескоп и увидел рыжую точку. С тех пор каждую ночь он сидел у окна с мотком ниток и сверял цвета. А потом собрал команду.',
    cargo:'Красная нитка',trick:'Сажает корабль на лапы',
    note:'На краю самого длинного каньона Марсик ищет кончик красной нитки. Если найдёт, обещал связать экипажу шарфы.'
  },{
    name:'Луна',role:'Звёздный штурман',id:'luna',route:'Маршрут Луны',file:'moon',world:'Луна',
    lead:'Знает небо наизусть. Мечтает оставить первый след лапки на своей тёзке.',
    story:'В первую ночь на корабле погасли все экраны. Луна забралась на приборную панель и по трём звёздам за окном вывела экипаж на курс. Никто так и не узнал, кто сел на выключатель.',
    cargo:'Атлас ночного неба',trick:'Видит путь в темноте',
    note:'В Море Спокойствия Луна нашла кратер точно по размеру своей лежанки. На карте экипажа он теперь называется «Тихий час».'
  },{
    name:'Пиксель',role:'Бортинженер',id:'pixel',route:'Маршрут Пикселя',file:'neptune',world:'Нептун',
    lead:'Чинит всё, что мигает. Летит к Нептуну, чтобы записать, как поёт ветер.',
    story:'Пиксель научился паять раньше, чем точить когти. Из сломанного радио, пружинки и пары усов он собрал прибор, который превращает порывы ветра в музыку. Осталось найти самый громкий оркестр.',
    cargo:'Запасной ус',trick:'Слышит сбой в моторе',
    note:'Над синими вихрями Пиксель выпустил зонд с микрофоном. Первые ноты из облаков подозрительно похожи на мурчание.'
  }
];
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const root=$('#flight'),panel=$('#panel'),menu=$('#menu'),touch=$('#globe-touch');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const suits=all('.suit'), portraits=all('.porthole');
const openDialog=()=>!!document.querySelector('dialog[open]');
const travel=createUniverse(root,touch,reduced);
let active=0, map=false;
const sound=makeAudio();

function play(node,frames,duration,delay=0){
  if(reduced.matches)return;
  node.getAnimations().forEach(a=>a.cancel());
  node.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.18,.75,.22,1)'});
}
function show(index,isMap=map,direction=1){
  const next=(index+crew.length)%crew.length;
  if(active===next&&map===isMap)return;
  const person=crew[next],change=active!==next;
  const old=active;active=next;map=isMap;
  const label=map?'пункт маршрута':'герой';
  root.dataset.scene=document.body.dataset.scene=String(active);
  root.dataset.view=map?'map':'crew';
  touch.hidden=!map;
  for(const item of all('[data-go]')){
    if(item.dataset.go===root.dataset.view)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  $('.hint').lastChild.textContent=person.file==='moon'?'Вращай Луну':'Вращай планету';
  $('#rank').textContent=map?person.route:person.role;
  $('.intro use').setAttribute('href',map?'#orbit':'#wings');
  $('h1').textContent=map?person.world:person.name;
  $('#lead').textContent=map?person.note:person.lead;
  $('#primary span').textContent=map?'К экипажу':'Познакомиться';
  $('#number').textContent='0'+(active+1);
  $('#prev').setAttribute('aria-label','Предыдущий '+label);
  $('#next').setAttribute('aria-label','Следующий '+label);
  $('#chooser').setAttribute('aria-label',map?'Выбрать пункт маршрута':'Выбрать героя');
  $('footer').setAttribute('aria-label',map?'Навигация по карте':'Навигация по экипажу');
  portraits.forEach((b,i)=>{
    const hero=crew[i];
    b.setAttribute('aria-pressed',String(i===active));
    b.setAttribute('aria-label',map?hero.world:hero.name);
    b.querySelector('img').src='images/'+(map?hero.file:hero.id+'-sm')+'.webp';
    suits[i].classList.toggle('current',i===active);
    suits[i].setAttribute('aria-hidden',String(i!==active||map));
  });
  if(change&&!map){
    play(suits[old],[{opacity:1,transform:'none',visibility:'visible'},{opacity:0,transform:'translate3d('+(-direction*32)+'%,8%,-390px) rotate('+(-18*direction)+'deg)',visibility:'hidden'}],470);
    play(suits[active],[{opacity:0,transform:'translate3d('+(38*direction)+'%,-10%,-410px) rotate('+(direction*20)+'deg)'},{opacity:1,transform:'none'}],850,75);
  }
  all('.intro>*').forEach((el,i)=>play(el,[{opacity:0,transform:'translateY('+(direction*24)+'px)'},{opacity:1,transform:'none'}],510,i*40));
  travel(active,map);sound.chime(active);
}
function advance(step){show(active+step,map,step)}
$('#next').onclick=()=>advance(1);
$('#prev').onclick=()=>advance(-1);
portraits.forEach((button,i)=>button.onclick=()=>show(i,map,i<active?-1:1));
$('.brand').onclick=e=>{e.preventDefault();show(0,false)};
function dialogContent(info){
  const hero=crew[active];
  panel.querySelector('.eyebrow span').textContent=info?'О проекте':hero.role;
  $('#panel-title').textContent=info?'Котмос':hero.name;
  const art=$('.panel-art');
  art.classList.toggle('group',info);
  art.replaceChildren(...(info?[crew[1],crew[0],crew[2]]:[hero]).map(person=>{
    const img=new Image();img.src='images/'+person.id+'-sm.webp';img.alt='';return img
  }));
  const c=$('#content');c.replaceChildren();
  function add(tag,copy,parent=c){
    const elem=document.createElement(tag);elem.textContent=copy;parent.append(elem);return elem
  }
  if(info){
    add('p','Три кота переоборудовали коробку от телескопа в звездолёт. У каждого своя причина лететь к звёздам.');
    add('p','Листай экипаж свайпом, колёсиком или стрелками. На карте полёта выбери мир и вращай его пальцем или мышью. С включённым звуком у каждого героя своя мелодия.');
  }else{
    add('p',hero.story);
    const list=add('dl','');
    add('dt','В багаже',list);add('dd',hero.cargo,list);
    add('dt','Талант',list);add('dd',hero.trick,list);
  }
  $('#panel-action span').textContent=info?'К экипажу':'Карта полёта';
  $('#panel-action use').setAttribute('href',info?'#paw':'#orbit');
  $('#panel-action').onclick=()=>{panel.close();show(active,!info)};
  panel.showModal();panel.scrollTop=0;sound.chime(active);
}
$('#primary').onclick=()=>map?show(active,false):dialogContent(false);
$('#menu-button').onclick=()=>menu.showModal();
all('[data-go]').forEach(button=>button.onclick=()=>{
  if(menu.open)menu.close();
  if(button.dataset.go==='info')dialogContent(true);
  else show(active,button.dataset.go==='map')
});
for(const dialog of [panel,menu]){
  dialog.querySelector('.dismiss').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
}

let gesture=null;
root.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('button,a,#globe-touch'))return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,cat:e.target.closest('#actor')};
});
root.addEventListener('pointercancel',()=>gesture=null);
window.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return;
  const start=gesture;gesture=null;
  const x=e.clientX-start.x,y=e.clientY-start.y;
  if(openDialog())return;
  if(Math.abs(x)>42&&Math.abs(x)>Math.abs(y)*1.3)advance(x>0?-1:1);
  else if(start.cat&&!map&&Math.hypot(x,y)<9)dialogContent(false);
});
let lastWheel=-1000,delta=0,lastEvent=0;
root.addEventListener('wheel',e=>{
  if(e.ctrlKey||openDialog()||root.clientHeight>innerHeight+2)return;
  const t=performance.now();
  if(t-lastEvent>160)delta=0;
  if(t-lastWheel<850||(t-lastEvent<85&&delta===Infinity)){lastEvent=t;return}
  lastEvent=t;
  delta+=(Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX)*(e.deltaMode?22:1);
  if(Math.abs(delta)>42){advance(Math.sign(delta));delta=Infinity;lastWheel=t}
},{passive:true});
document.addEventListener('keydown',e=>{
  if(openDialog()||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();advance(e.key==='ArrowRight'?1:-1);
  }else if(e.key==='Escape'&&map)show(active,false);
});

// A slow three-voice pad and a separate phrase for each member of the crew.
function makeAudio(){
  const button=$('#sound');
  let ctx,bus,enabled=false,timer,step=0;
  const tones=[[293.66,440,554.37,659.26],[329.63,493.88,587.33,739.99],[220,329.63,440,554.37]];
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)button.hidden=true;
  function note(f,offset,length,volume,attack){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+offset;
    osc.frequency.value=f;
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(volume,t+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(gain);gain.connect(bus);
    osc.start(t);osc.stop(t+length+.03);
  }
  function chord(){
    if(!enabled)return;
    const seq=tones[active];
    if(step%4===0){
      note(seq[0]/2,0,9,.087,1.8);
      note(seq[1]/2,.22,8,.066,2);
      note(seq[2]/2,.54,8.5,.04,2.1);
    }
    note(seq[[0,2,1,3,2,1,3,1][step%8]],0,3.8,.031,.13);
    step++;timer=setTimeout(chord,1640);
  }
  function chime(i){
    if(!enabled)return;
    tones[i].slice(0,3).forEach((f,j)=>note(f,j*.175,2.3,.049,.043))
  }
  button.onclick=async()=>{
    if(!ctx){ctx=new AC();bus=ctx.createGain();bus.gain.value=0;bus.connect(ctx.destination)}
    if(ctx.state!=='running')await ctx.resume();
    enabled=!enabled;clearTimeout(timer);
    bus.gain.setTargetAtTime(enabled?.85:0,ctx.currentTime,.065);
    if(enabled){step=0;chord();chime(active)}
    button.setAttribute('aria-pressed',String(enabled));
    button.setAttribute('aria-label',enabled?'Выключить звук':'Включить звук');
    $('#sound-label').textContent=enabled?'Звук вкл':'Звук выкл'
  };
  document.addEventListener('visibilitychange',()=>{
    if(!enabled)return;
    if(document.hidden){clearTimeout(timer);ctx.suspend()}
    else {ctx.resume();chord()}
  });
  return {chime}
}
