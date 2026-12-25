/* The "نفسي" page: mood, written entries and small activities. All user text goes through esc(). */
var MIND={view:'hub'};   // {view:'hub'|'mood'|'entry'|'activity', kind, edit}
var FORM=null;           // what is being filled in now; also kept as a draft
var MOOD_RANGE=7;

function openMind(view,kind,edit){
  MIND={view:view||'hub',kind:kind,edit:edit||null};FORM=null;
  go('mind');
}
function draftKey(){return MIND.view==='entry'?MIND.kind:MIND.view;}
function newestFirst(list){return list.slice().sort(function(a,b){return a.at<b.at?1:-1;});}
function fmtWhen(v){return new Date(v).toLocaleString('ar',{day:'numeric',month:'long',hour:'numeric',minute:'2-digit'});}
function fmtDay(key){var p=key.split('-');return new Date(+p[0],p[1]-1,+p[2]).toLocaleDateString('ar',{weekday:'long',day:'numeric',month:'long'});}
function dayFrom(offset){var d=new Date();d.setDate(d.getDate()+offset);return SMModel.dayKey(d);}
function choice(attr,value,label,on,spoken){
  return '<button type="button" class="mbtn'+(on?' on':'')+'" aria-pressed="'+!!on+'"'+(spoken?' aria-label="'+spoken+'"':'')+' '+attr+'="'+value+'">'+label+'</button>';
}
function backBtn(){return '<button class="btn btn-s wide" data-open="hub">رجوع</button>';}
var HELP_LINE='<p class="hint">إن كنت تفكر في إيذاء نفسك أو كنت في خطر، فلا تكتفِ بالكتابة. <button class="linkbtn" data-help>اطلب المساعدة الآن</button></p>';

function pgMind(){
  if(MIND.view==='mood')return pgMood();
  if(MIND.view==='entry')return pgEntry();
  if(MIND.view==='activity')return pgActivity();
  var last=newestFirst(D.moods)[0],today=last&&SMModel.dayKey(last.at)===dayFrom(0);
  function tool(open,icon,name,sub){return '<button class="tool" '+open+'><span class="sicon">'+icon+'</span><span><b>'+name+'</b><small>'+sub+'</small></span></button>';}
  return '<div class="card"><span class="lbl">المزاج</span><p class="how">'+(today?'آخر تسجيل اليوم: '+MOOD_ICONS[last.mood]+' '+MOOD_NAMES[last.mood]+'.':'كيف حالك اليوم؟ التسجيل يأخذ لحظات.')+'</p>'
    +'<div class="mrow">'+[1,2,3,4,5].map(function(n){return '<button class="mbtn face" data-quick="'+n+'" aria-label="'+MOOD_NAMES[n]+'">'+MOOD_ICONS[n]+'</button>';}).join('')+'</div>'
    +'<button class="btn btn-s wide" data-open="mood">سجل المزاج والتغيرات</button></div>'
    +'<div class="card"><span class="lbl">أهدئ نفسي الآن</span>'
    +tool('data-calm="ground"','🖐️','التأريض بالحواس','انتبه لما حولك، من دقيقتين')
    +tool('data-calm="pmr"','💪','الاسترخاء العضلي','شد خفيف ثم إرخاء، 5 دقائق')
    +tool('data-calm="relax"','🍃','استرخاء موجّه','دون شد للعضلات')+'</div>'
    +'<div class="card"><span class="lbl">أكتب وأفهم</span>'
    +['daily','feel','worry','thought'].map(function(k){return tool('data-kind="'+k+'"',FORMS[k].icon,FORMS[k].name,{daily:'خمسة أسئلة قصيرة',feel:'الشعور وسببه وما تحتاجه',worry:'خطوة الآن أو وقت لاحق',thought:'انظر إلى فكرتك من أكثر من جهة'}[k]);}).join('')+'</div>'
    +'<div class="card"><span class="lbl">أتحرك بخطوة صغيرة</span>'+tool('data-open="activity"','🌱','أنشطتي','نشاط صغير لليوم أو الغد')+'</div>'
    +'<p class="hint">ما تكتبه محفوظ على هذا الهاتف فقط، ولا يقرؤه أحد من خلال التطبيق.</p>';
}

/* ── Mood ── */
function editing(store){return MIND.edit?D[store].find(function(r){return r.id===MIND.edit;}):null;}
function pgMood(){
  if(!FORM)FORM=Object.assign({mood:null,strength:null,feelings:[],triggers:[],note:''},MIND.edit?JSON.parse(JSON.stringify(editing('moods'))):SMStore.drafts().mood,MIND.kind?{mood:MIND.kind}:null);
  var f=FORM;
  return '<div class="card"><h2>'+(f.id?'تعديل السجل':'كيف تشعر الآن؟')+'</h2>'
    +'<div class="mrow">'+[1,2,3,4,5].map(function(n){return choice('data-m',n,MOOD_ICONS[n]+' '+MOOD_NAMES[n],f.mood===n);}).join('')+'</div>'
    +'<div class="field"><span>ما المشاعر الموجودة؟ (اختياري)</span><div class="mrow">'+SMModel.FEELINGS.map(function(k){return choice('data-f',k,FEELING_NAMES[k],f.feelings.indexOf(k)>=0);}).join('')+'</div></div>'
    +'<div class="field"><span>ما شدتها؟ (اختياري)</span><div class="mrow">'+STRENGTHS.map(function(s){return choice('data-s',s[0],s[1],f.strength===s[0]);}).join('')+'</div></div>'
    +'<div class="field"><span>ما الذي أثّر فيها؟ (اختياري)</span><div class="mrow">'+SMModel.TRIGGERS.map(function(k){return choice('data-t',k,TRIGGER_NAMES[k],f.triggers.indexOf(k)>=0);}).join('')+'</div></div>'
    +area('note','ملاحظة (اختياري)',f.note)+HELP_LINE
    +'<button class="btn btn-g wide" id="msave">حفظ</button>'+backBtn()+'</div>'
    +'<div id="mtrend">'+trendHtml()+'</div>'
    +listCard('سجلات المزاج','moods',newestFirst(D.moods),function(m){
      return '<b>'+MOOD_ICONS[m.mood]+' '+MOOD_NAMES[m.mood]+'</b>'
        +'<p>'+m.feelings.map(function(k){return FEELING_NAMES[k];}).concat(m.strength?[STRENGTHS[m.strength-1][1]]:[]).join('، ')+'</p>'
        +(m.triggers.length?'<p>المؤثرات: '+m.triggers.map(function(k){return TRIGGER_NAMES[k];}).join('، ')+'</p>':'')+(m.note?'<p class="txt">'+esc(m.note)+'</p>':'');
    })+evidenceHtml('mood');
}
function avgText(days){
  var got=days.filter(function(d){return d.mood!==null;});
  return got.length?{n:got.length,avg:Math.round(got.reduce(function(a,d){return a+d.mood;},0)/got.length*10)/10}:null;
}
function trendHtml(){
  var n=MOOD_RANGE,both=SMModel.moodDays(D.moods,n*2),days=both.slice(n),now=avgText(days),before=avgText(both.slice(0,n));
  var head='<div class="card"><span class="lbl">التغيرات</span><div class="mtabs" role="group">'+[[7,'آخر 7 أيام'],[30,'آخر 30 يوماً']].map(function(r){return '<button class="mtab'+(n===r[0]?' on':'')+'" aria-pressed="'+(n===r[0])+'" data-range="'+r[0]+'">'+r[1]+'</button>';}).join('')+'</div>';
  if(!now)return head+'<p class="hint">لا توجد سجلات في هذه المدة. ستظهر التغيرات هنا بعد أول تسجيل.</p></div>';
  var counts={};
  D.moods.forEach(function(m){if(SMModel.dayKey(m.at)>=days[0].day)m.triggers.forEach(function(t){counts[t]=(counts[t]||0)+1;});});
  var top=Object.keys(counts).sort(function(a,b){return counts[b]-counts[a];}).slice(0,3);
  return head+'<div class="chart" id="mchart"><div class="axis" aria-hidden="true"><span>5</span><span>3</span><span>1</span></div><div class="bars-m">'
    +days.map(function(d){
      var label=fmtDay(d.day)+': '+(d.mood===null?'لا تسجيل':Math.round(d.mood*10)/10+' من 5');
      return '<button class="bar" data-label="'+label+'" aria-label="'+label+'"><i style="height:'+(d.mood===null?0:d.mood*20)+'%"></i></button>';
    }).join('')+'</div></div><div class="ends" aria-hidden="true"><span>'+fmtDay(days[0].day)+'</span><span>اليوم</span></div><p class="hint" id="mbar" role="status">اضغط على أي يوم لترى قيمته.</p>'
    +'<p class="how">سجلت '+now.n+' من '+n+' يوماً، والمتوسط '+now.avg+' من 5.'+(before?' في المدة التي قبلها كان '+before.avg+'.':'')
    +(top.length?' أكثر ما سجلته من مؤثرات: '+top.map(function(t){return TRIGGER_NAMES[t];}).join('، ')+'.':'')+'</p>'
    +'<p class="hint">هذا وصف لما سجلته فقط. لا يعني تشخيصاً، ولا يثبت أن المؤثر هو السبب.</p></div>';
}

/* ── Written entries ── */
function area(key,label,value,hint){
  return '<label class="ta"><span>'+label+'</span><textarea data-k="'+key+'" rows="3" maxlength="'+SMModel.MAX_TEXT+'"'+(hint?' placeholder="'+hint+'"':'')+'>'+esc(value||'')+'</textarea></label>';
}
function strengthInput(key,label,v){
  var set=v!==null&&v!==undefined;
  return '<label class="ta"><span>'+label+': <b data-out="'+key+'">'+(set?v+' من 100':'لم تحدد بعد')+'</b></span><input type="range" min="0" max="100" step="5" value="'+(set?v:50)+'" data-r="'+key+'"></label>';
}
function pgEntry(){
  var k=MIND.kind,def=FORMS[k];
  if(!FORM){
    var e=editing('entries');
    FORM=e?JSON.parse(JSON.stringify(e)):Object.assign({kind:k,fields:{}},SMStore.drafts()[k]);
  }
  var parts=SMModel.ENTRY_FIELDS[k].map(function(f){
    return area(f,def.fields[f],FORM.fields[f],def.hints&&def.hints[f])+(def.before&&f==='emotions'?strengthInput('before',def.before,FORM.before):'');
  }).join('')+(def.after?strengthInput('after',def.after,FORM.after):'');
  return '<div class="card"><h2>'+def.icon+' '+def.name+'</h2><p class="how">'+def.intro+'</p>'
    +(def.example?'<details class="evid"><summary>مثال</summary><ul class="care">'+def.example.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul></details>':'')
    +parts+HELP_LINE+'<button class="btn btn-g wide" id="esave">'+(FORM.id?'حفظ التعديل':'حفظ')+'</button>'+backBtn()+'</div>'
    +listCard('ما كتبته سابقاً','entries',newestFirst(D.entries.filter(function(e){return e.kind===k;})),function(e){
      return SMModel.ENTRY_FIELDS[k].filter(function(f){return e.fields[f].trim();}).map(function(f){return '<p><small>'+def.fields[f]+'</small></p><p class="txt">'+esc(e.fields[f])+'</p>';}).join('')
        +(def.before&&(e.before!==null||e.after!==null)?'<p><small>الشدة</small> '+(e.before===null?'—':e.before)+' ثم '+(e.after===null?'—':e.after)+'</p>':'');
    })+evidenceHtml(k);
}

/* ── A list of saved records with edit and delete ── */
var SHOWN=10;
function listCard(title,store,list,body){
  if(!list.length)return '';
  return '<div class="card"><span class="lbl">'+title+'</span>'+list.slice(0,SHOWN).map(function(r){
    return '<div class="rec" data-id="'+esc(r.id)+'"><small>'+fmtWhen(r.at)+'</small>'+body(r)
      +'<div class="recbtns"><button class="btn btn-s" data-edit>تعديل</button><button class="btn btn-s" data-del="'+store+'">حذف</button></div></div>';
  }).join('')+(list.length>SHOWN?'<button class="btn btn-s wide" id="more">عرض الأقدم ('+(list.length-SHOWN)+')</button>':'')+'</div>';
}

/* ── Activities ── */
function pgActivity(){
  if(!FORM)FORM=Object.assign({kind:'enjoy',title:'',day:dayFrom(0)},SMStore.drafts().activity);
  if(FORM.day<dayFrom(0))FORM.day=dayFrom(0);
  var f=FORM,today=dayFrom(0),week=dayFrom(-6);
  var open=D.activities.filter(function(a){return !a.done;}).sort(function(a,b){return a.day<b.day?-1:1;});
  var done=D.activities.filter(function(a){return a.done&&a.day>=week;}).sort(function(a,b){return a.day<b.day?1:-1;});
  function row(a){
    var A=ACTIVITIES[a.kind];
    return '<div class="rec" data-id="'+esc(a.id)+'"><b>'+A.icon+' <span class="txt">'+esc(a.title)+'</span></b><small>'+A.name+' · '+(a.day===today?'اليوم':a.day===dayFrom(1)?'غداً':fmtDay(a.day))+'</small>'
      +(a.done?'<div class="mrow" role="group" aria-label="كيف كان؟"><small>كيف كان؟</small>'+[1,2,3,4,5].map(function(n){return choice('data-felt',n,MOOD_ICONS[n],a.felt===n,MOOD_NAMES[n]);}).join('')+'</div>':'')
      +'<div class="recbtns">'+(a.done?'<button class="btn btn-s" data-undo>لم يتم بعد</button>':'<button class="btn btn-g" data-done>تم</button>'+(a.day<today?'<button class="btn btn-s" data-move>نقل إلى اليوم</button>':''))
      +'<button class="btn btn-s" data-del="activities">حذف</button></div></div>';
  }
  return '<div class="card"><h2>🌱 نشاط صغير</h2><p class="how">اختر شيئاً صغيراً يمكنك فعله حتى في يوم صعب. إن لم يتم، فانقله أو احذفه. لا حساب على ذلك.</p>'
    +'<div class="mrow">'+SMModel.ACTIVITY_KINDS.map(function(k){return choice('data-ak',k,ACTIVITIES[k].icon+' '+ACTIVITIES[k].name,f.kind===k);}).join('')+'</div>'
    +'<div class="field"><span>أفكار</span><div class="mrow">'+ACTIVITIES[f.kind].ideas.map(function(x){return choice('data-idea',x,x,f.title===x);}).join('')+'</div></div>'
    +'<label class="ta"><span>النشاط</span><input type="text" id="atitle" maxlength="200" value="'+esc(f.title)+'" placeholder="أو اكتب نشاطك"></label>'
    +'<div class="mrow">'+[0,1].map(function(n){return choice('data-day',dayFrom(n),n?'غداً':'اليوم',f.day===dayFrom(n));}).join('')+'</div>'
    +'<button class="btn btn-g wide" id="asave">إضافة</button>'+backBtn()+'</div>'
    +(open.length?'<div class="card"><span class="lbl">أمامي</span>'+open.map(row).join('')+'</div>':'')
    +(done.length?'<div class="card"><span class="lbl">أنجزت خلال 7 أيام: '+done.length+'</span>'+done.map(row).join('')+'</div>':'')
    +evidenceHtml('activity');
}

/* ── Events ── */
function bindMind(){
  var root=document.getElementById('root');
  function each(sel,fn){root.querySelectorAll(sel).forEach(function(b){b.onclick=function(){fn(b);};});}
  function redrawMind(focus){
    root.innerHTML=pgMind();bindMind();
    var el=focus&&root.querySelector(focus);if(el)el.focus({preventScroll:true});
  }
  function keep(){if(!FORM.id)SMStore.keepDraft(draftKey(),FORM);}
  function pick(attr,fn){each('['+attr+']',function(b){var v=b.getAttribute(attr);fn(v);keep();redrawMind('['+attr+'="'+v+'"]');});}
  function toggle(list,v){var i=list.indexOf(v);if(i<0)list.push(v);else list.splice(i,1);}
  each('[data-help]',function(){go('help');});
  each('[data-open]',function(b){openMind(b.getAttribute('data-open'));});
  each('[data-kind]',function(b){openMind('entry',b.getAttribute('data-kind'));});
  each('[data-quick]',function(b){openMind('mood',+b.getAttribute('data-quick'));});
  each('[data-calm]',function(b){PICK.tab='calm';PICK.calm=b.getAttribute('data-calm');go('meditate');});
  if(MIND.view==='hub')return;

  pick('data-m',function(v){FORM.mood=+v;});
  pick('data-s',function(v){FORM.strength=FORM.strength===+v?null:+v;});
  pick('data-f',function(v){toggle(FORM.feelings,v);});
  pick('data-t',function(v){toggle(FORM.triggers,v);});
  pick('data-ak',function(v){FORM.kind=v;});
  pick('data-day',function(v){FORM.day=v;});
  pick('data-idea',function(v){FORM.title=v;});
  root.querySelectorAll('[data-k]').forEach(function(t){
    t.oninput=function(){var k=t.getAttribute('data-k');if(MIND.view==='mood')FORM[k]=t.value;else FORM.fields[k]=t.value;keep();};
  });
  root.querySelectorAll('[data-r]').forEach(function(r){
    // A tap on the middle changes no value, so a click also counts as an answer.
    r.oninput=r.onclick=function(){var k=r.getAttribute('data-r');FORM[k]=+r.value;root.querySelector('[data-out="'+k+'"]').textContent=r.value+' من 100';keep();};
  });
  function bindTrend(){
    each('[data-range]',function(b){MOOD_RANGE=+b.getAttribute('data-range');document.getElementById('mtrend').innerHTML=trendHtml();bindTrend();});
    each('.bar',function(b){
      root.querySelectorAll('.bar.on').forEach(function(x){x.classList.remove('on');});b.classList.add('on');
      document.getElementById('mbar').textContent=b.getAttribute('data-label');
    });
  }
  bindTrend();

  function saved(store,rec,texts,message){
    return SMStore.save(store,rec).then(function(){
      if(!rec.id)SMStore.keepDraft(draftKey(),null);
      if(PAGE!=='mind')return;
      openMind(MIND.view,MIND.view==='entry'?MIND.kind:null);
      if(SMModel.mentionsSelfHarm(texts.join('\n')))showSupport();else notice(message);
    }).catch(saveFailed);
  }
  var ms=document.getElementById('msave'),es=document.getElementById('esave'),as=document.getElementById('asave');
  if(ms)ms.onclick=function(){
    if(!FORM.mood){notice('اختر أولاً كيف تشعر الآن.');return;}
    ms.disabled=true;saved('moods',FORM,[FORM.note],'تم حفظ مزاجك.').then(function(){ms.disabled=false;});
  };
  if(es)es.onclick=function(){
    var t=Object.keys(FORM.fields).map(function(k){return FORM.fields[k];});
    if(!t.join('').trim()){notice('اكتب شيئاً في خانة واحدة على الأقل.');return;}
    es.disabled=true;saved('entries',FORM,t,'تم الحفظ.').then(function(){es.disabled=false;});
  };
  if(as){
    document.getElementById('atitle').oninput=function(){FORM.title=this.value;keep();};
    as.onclick=function(){
      if(!FORM.title.trim()){notice('اكتب النشاط أو اختر فكرة.');return;}
      as.disabled=true;saved('activities',FORM,[FORM.title],'أضفنا النشاط.').then(function(){as.disabled=false;});
    };
  }

  function idOf(b){return b.closest('.rec').getAttribute('data-id');}
  function change(patch){return function(b){
    var a=D.activities.find(function(x){return x.id===idOf(b);});
    SMStore.save('activities',Object.assign({},a,patch(b,a))).then(function(){redrawMind();}).catch(saveFailed);
  };}
  each('[data-done]',change(function(){return {done:true,day:dayFrom(0)};}));
  each('[data-undo]',change(function(){return {done:false,felt:null};}));
  each('[data-move]',change(function(){return {day:dayFrom(0)};}));
  each('[data-felt]',change(function(b,a){var n=+b.getAttribute('data-felt');return {felt:a.felt===n?null:n};}));
  each('[data-edit]',function(b){openMind(MIND.view,MIND.view==='entry'?MIND.kind:null,idOf(b));});
  // The first tap asks, the second deletes.
  each('[data-del]',function(b){
    if(!b.classList.contains('sure')){b.classList.add('sure');b.textContent='تأكيد الحذف';setTimeout(function(){b.classList.remove('sure');b.textContent='حذف';},4000);return;}
    var id=idOf(b);
    SMStore.remove(b.getAttribute('data-del'),id).then(function(){
      if(FORM&&FORM.id===id){MIND.edit=null;FORM=null;}
      redrawMind();
    }).catch(saveFailed);
  });
  var more=document.getElementById('more');
  if(more)more.onclick=function(){SHOWN+=20;redrawMind();};
}
// Shown after saving words about self-harm. The text is kept as written, and nothing else is recorded.
function showSupport(){
  var d=document.createElement('div');d.className='card help';d.id='support';
  d.innerHTML='<h2 tabindex="-1">نأخذ كلامك بجدية</h2><p>حفظنا ما كتبته على هاتفك فقط، ولم يصل إلى أحد. بعض كلماتك قد تعني أنك تفكر في إيذاء نفسك. قد لا يكون هذا قصدك، لكن إن كان كذلك فأنت تستحق المساعدة الآن.</p>'
    +'<p><b>اتصل بشخص تثق به وابقَ معه. وإن كنت في خطر فاتصل بالإسعاف أو توجه إلى أقرب مستشفى.</b></p>'
    +'<button class="btn btn-g wide">صفحة المساعدة</button>';
  var root=document.getElementById('root');root.insertBefore(d,root.firstChild);
  d.querySelector('button').onclick=function(){go('help');};
  d.querySelector('h2').focus({preventScroll:true});window.scrollTo(0,0);
}
