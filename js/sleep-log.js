/* Sleep log: what the user remembers of a night. Nothing is measured, scored or judged. */
var SLEEP_HABIT_NAMES={dim:'إضاءة خافتة مساءً',noscreen:'أبعدت الهاتف قبل النوم',nocaffeine:'بلا قهوة أو شاي بعد العصر',sametime:'موعد قريب من المعتاد',move:'تحركت خلال اليوم'};
var RESTED=['متعب جداً','متعب','متوسط','مرتاح','مرتاح جداً'];
var SLOG=null; // the night being filled in
function hours(min){var h=Math.floor(min/60),m=min%60;return h+' س'+(m?' و'+m+' د':'');}
function nightOf(day){
  var old=D.sleep.find(function(s){return s.id===day;});
  return old?JSON.parse(JSON.stringify(old)):{id:day,bed:'',wake:'',awake:0,rested:null,habits:[],note:''};
}
function sleepLogHtml(){
  if(!SLOG)SLOG=nightOf(SMModel.dayKey(new Date()));
  var f=SLOG,list=D.sleep.slice().sort(function(a,b){return a.id<b.id?1:-1;}),steps=D.settings.routines.evening;
  return (steps.length?'<div class="card"><span class="lbl">روتيني المسائي</span><ol class="care">'+steps.map(function(s){return '<li class="txt">'+esc(s)+'</li>';}).join('')+'</ol></div>':'')
    +'<div class="card"><span class="lbl">سجل النوم</span><p class="how">سجّل ما تتذكره عن ليلتك. التقدير يكفي.</p>'
    +'<label class="ta"><span>صباح يوم</span><input type="date" id="slday" value="'+f.id+'" max="'+SMModel.dayKey(new Date())+'"></label>'
    +'<div class="times"><label class="ta"><span>وقت النوم</span><input type="time" id="slbed" value="'+f.bed+'"></label><label class="ta"><span>وقت الاستيقاظ</span><input type="time" id="slwake" value="'+f.wake+'"></label></div>'
    +'<label class="ta"><span>دقائق بقيتها مستيقظاً خلال الليل (تقريباً)</span><input type="number" id="slawake" min="0" max="720" inputmode="numeric" value="'+(f.awake||'')+'" placeholder="0"></label>'
    +'<div class="field"><span>كيف شعرت عند الاستيقاظ؟ (اختياري)</span><div class="mrow">'+RESTED.map(function(n,i){return choice('data-rest',i+1,n,f.rested===i+1);}).join('')+'</div></div>'
    +'<div class="field"><span>عادات مساء أمس (اختياري)</span><div class="mrow">'+SMModel.SLEEP_HABITS.map(function(k){return choice('data-sh',k,SLEEP_HABIT_NAMES[k],f.habits.indexOf(k)>=0);}).join('')+'</div></div>'
    +'<label class="ta"><span>ملاحظة (اختياري)</span><textarea id="slnote" rows="2" maxlength="5000">'+esc(f.note)+'</textarea></label>'
    +'<button class="btn btn-g wide" id="slsave">حفظ الليلة</button></div>'
    +sleepTrendHtml()
    +(list.length?'<div class="card"><span class="lbl">الليالي الأخيرة</span>'+list.slice(0,14).map(function(s){
      return '<div class="rec" data-id="'+s.id+'"><b>'+fmtDay(s.id)+'</b><small>'+s.bed+' إلى '+s.wake+'، حوالي '+hours(SMModel.sleepMinutes(s))+(s.rested?'، '+RESTED[s.rested-1]:'')+'</small>'
        +(s.habits.length?'<small>'+s.habits.map(function(k){return SLEEP_HABIT_NAMES[k];}).join('، ')+'</small>':'')+(s.note?'<p class="txt">'+esc(s.note)+'</p>':'')
        +'<div class="recbtns"><button class="btn btn-s" data-sledit>تعديل</button><button class="btn btn-s" data-sldel>حذف</button></div></div>';
    }).join('')+'</div>':'')
    +evidenceHtml('sleeplog');
}
function sleepTrendHtml(){
  var days=[],got=0,byDay={};
  D.sleep.forEach(function(s){byDay[s.id]=s;});
  for(var i=13;i>=0;i--){var k=SMModel.dayKey(SMModel.addDays(new Date(),-i));days.push({day:k,min:byDay[k]?SMModel.sleepMinutes(byDay[k]):null});if(byDay[k])got++;}
  if(!got)return '';
  var avg=SMModel.period(D,14,new Date()).sleepMinutes;
  return '<div class="card"><span class="lbl">آخر 14 ليلة</span><div class="chart"><div class="axis" aria-hidden="true"><span>12</span><span style="top:33.3%">8</span><span style="top:66.7%">4</span></div><div class="bars-m">'
    +days.map(function(d){
      var label=fmtDay(d.day)+': '+(d.min===null?'لا تسجيل':'حوالي '+hours(d.min));
      return '<button class="bar" data-label="'+label+'" aria-label="'+label+'"><i style="height:'+(d.min===null?0:Math.min(100,d.min/7.2))+'%"></i></button>';
    }).join('')+'</div></div><div class="ends" aria-hidden="true"><span>'+fmtDay(days[0].day)+'</span><span>اليوم</span></div>'
    +'<p class="hint" id="slbar" role="status">الأعمدة بالساعات. اضغط على أي ليلة لترى قيمتها.</p>'
    +'<p class="how">سجلت '+got+' من 14 ليلة، والمتوسط حوالي '+hours(avg)+'.</p><p class="hint">هذا ما كتبته أنت، وليس قياساً لنومك ولا حكماً عليه.</p></div>';
}
function bindSleepLog(){
  var box=document.getElementById('sleeplog');
  function el(id){return document.getElementById(id);}
  function each(sel,fn){box.querySelectorAll(sel).forEach(function(b){b.onclick=function(){fn(b);};});}
  function again(focus){box.innerHTML=sleepLogHtml();bindSleepLog();var f=focus&&box.querySelector(focus);if(f)f.focus({preventScroll:true});}
  el('slday').onchange=function(){if(!this.value)return;SLOG=nightOf(this.value);again('#slday');};
  [['slbed','bed'],['slwake','wake'],['slnote','note']].forEach(function(x){el(x[0]).oninput=function(){SLOG[x[1]]=this.value;};});
  el('slawake').oninput=function(){SLOG.awake=Math.max(0,Math.min(720,Math.round(+this.value)||0));};
  each('[data-rest]',function(b){var n=+b.getAttribute('data-rest');SLOG.rested=SLOG.rested===n?null:n;again('[data-rest="'+n+'"]');});
  each('[data-sh]',function(b){var k=b.getAttribute('data-sh'),i=SLOG.habits.indexOf(k);if(i<0)SLOG.habits.push(k);else SLOG.habits.splice(i,1);again('[data-sh="'+k+'"]');});
  each('.bar',function(b){box.querySelectorAll('.bar.on').forEach(function(x){x.classList.remove('on');});b.classList.add('on');el('slbar').textContent=b.getAttribute('data-label');});
  el('slsave').onclick=function(){
    if(!SLOG.bed||!SLOG.wake){notice('اكتب وقت النوم ووقت الاستيقاظ.');return;}
    if(!SMModel.CLEANERS.sleep(SLOG)){notice('راجع الأوقات: مدة النوم يجب أن تكون أكبر من صفر.');return;}
    SMStore.save('sleep',SLOG).then(function(){SLOG=null;again();notice('حفظنا ليلتك.');},saveFailed);
  };
  function idOf(b){return b.closest('.rec').getAttribute('data-id');}
  each('[data-sledit]',function(b){SLOG=nightOf(idOf(b));again();el('slday').scrollIntoView({block:'center'});});
  each('[data-sldel]',function(b){
    var old=nightOf(idOf(b));
    SMStore.remove('sleep',old.id).then(function(){
      SLOG=null;again();
      notice('حذفنا سجل هذه الليلة.',false,{label:'تراجع',run:function(){SMStore.save('sleep',old).then(function(){SLOG=null;if(PAGE==='sleep')again();},saveFailed);}});
    },saveFailed);
  });
}
