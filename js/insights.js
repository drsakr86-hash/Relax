/* The local assistant: fixed rules over what the user recorded. Pure functions, nothing leaves the phone.
   Every suggestion says which records it comes from. None of them names an illness, judges the user,
   or suggests holding the breath. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory(require('./model.js'));
  else root.SMInsights=factory(root.SMModel);
})(typeof self!=='undefined'?self:this,function(M){
  'use strict';
  var QUESTIONS=['ما الشيء الذي خفف عنك هذا الأسبوع؟','ما الذي تحتاجه اليوم أكثر: راحة أم حركة أم حديث؟','من الشخص الذي ترتاح للحديث معه؟','ما الشيء الصغير الذي أنجزته ولم تنتبه له؟',
    'ما الذي يستهلك طاقتك هذه الأيام؟','ما الشيء المهم لك الذي تريد أن تعطيه وقتاً؟','ما الذي تود أن تفعله بشكل مختلف غداً؟'];
  function plural(n,one,two,few,many){return n===1?one:n===2?two:n<=10?n+' '+few:n+' '+many;}
  function days(n){return plural(n,'يوم واحد','يومين','أيام','يوماً');}

  // Returns up to three {id,because,text,action:{label,go}}, most relevant first.
  function suggest(data,now){
    var out=[],today=M.dayKey(now),hour=now.getHours();
    var week=M.period(data,7,now),before=M.period(data,7,M.addDays(now,-7)),all=M.moodDays(data.moods,14,now);
    var recent=data.moods.filter(function(m){return M.dayKey(m.at)===today;}).sort(function(a,b){return a.at<b.at?1:-1;})[0];
    function add(id,because,text,label,go){out.push({id:id,because:because,text:text,action:{label:label,go:go}});}
    function has(m,list){return list.some(function(f){return m.feelings.indexOf(f)>=0;});}

    var hard=all.filter(function(d){return d.mood!==null&&d.mood<=2;}).length;
    if(hard>=10)add('talk','سجلت مزاجاً صعباً في '+days(hard)+' من آخر 14 يوماً','لا يعني هذا تشخيصاً. لكن عندما تطول الأيام الصعبة، قد يفيدك الحديث مع طبيب أو معالج.','متى أطلب المساعدة؟','help');
    if(recent&&has(recent,['anxious','stressed','angry'])&&(recent.strength===3||recent.mood<=2))
      add('ground','سجلت اليوم توتراً أو قلقاً أو غضباً قوياً','يمكنك تجربة التأريض بالحواس لدقيقتين.','ابدأ التأريض','calm:ground');
    else if(recent&&recent.mood<=2)
      add('gentle','سجلت اليوم مزاجاً صعباً','اختر شيئاً صغيراً ولطيفاً، أو تواصل مع شخص تثق به.','اختر نشاطاً صغيراً','mind:activity');
    else if(recent&&has(recent,['anxious','stressed']))
      add('breathe','سجلت اليوم قلقاً أو توتراً','قد يناسبك تنفس هادئ بلا حبس للنفس.','افتح التنفس الهادئ','b:basic');

    var from=M.dayKey(M.addDays(now,-13));
    var sleepy=new Set(data.moods.filter(function(m){return M.dayKey(m.at)>=from&&m.triggers.indexOf('sleep')>=0;}).map(function(m){return M.dayKey(m.at);}));
    data.sleep.forEach(function(s){if(s.id>=from&&s.rested!==null&&s.rested<=2)sleepy.add(s.id);});
    if(sleepy.size>=3)add('sleep','سجلت صعوبة في النوم في '+days(sleepy.size)+' من آخر 14 يوماً','قد يساعد موعد استيقاظ ثابت ومساء أهدأ. إن استمرت الصعوبة أسابيع فاستشر مختصاً.','افتح النوم','sleep');

    var open=data.activities.filter(function(a){return !a.done&&a.day===today;})[0];
    if(open)add('activity','اخترت لليوم: '+open.title,'خذ وقتك. جزء صغير منه يكفي.','افتح أنشطتي','mind:activity');
    else if(before.activities>=2&&week.activities<before.activities/2)
      add('smaller','أنشطتك هذا الأسبوع أقل من الذي قبله','هذا يحدث. قد يناسبك هدف أصغر لليوم.','اختر نشاطاً صغيراً','mind:activity');

    if(hour>=21||hour<3)add('night','الوقت متأخر','يمكنك إنهاء يومك بجلسة قبل النوم، بلا نغمات.','جلسة قبل النوم','g:presleep');
    if(!week.sessions&&data.sessions.length)add('return','لم تسجل جلسة مكتملة في آخر 7 أيام','لا ضغط. إن أردت العودة فدقيقتان تكفيان.','تنفس طبيعي','b:natural');
    if(!recent)add('mood','لم تسجل مزاجك اليوم','تسجيل سريع قد يساعدك على ملاحظة يومك.','سجّل مزاجك','mind:mood');
    if(out.length<3){
      var n=Math.floor(new Date(now.getFullYear(),now.getMonth(),now.getDate(),12)/864e5)%QUESTIONS.length;
      add('question','سؤال اليوم',QUESTIONS[n],'اكتب في يومياتك','mind:daily');
    }
    return out.slice(0,3);
  }

  // Plain sentences about this week beside the week before. Describes, never grades.
  function weekly(data,now){
    var a=M.period(data,7,now),b=M.period(data,7,M.addDays(now,-7)),out=[];
    function compare(x,y){return x>y?'، أكثر من الأسبوع السابق':x<y?'، أقل من الأسبوع السابق':'، مثل الأسبوع السابق';}
    if(a.seconds||b.seconds)out.push('تدربت '+Math.round(a.seconds/60)+' دقيقة، وعدد الجلسات المكتملة '+a.sessions+(b.seconds?compare(a.seconds,b.seconds):'')+'.');
    if(a.moodDays)out.push('سجلت مزاجك في '+days(a.moodDays)+'، ومتوسطه '+a.mood+' من 5'+(b.mood!==null?' (كان '+b.mood+')':'')+'.');
    if(a.activities)out.push('الأنشطة التي أتممتها: '+a.activities+'.');
    if(a.habitTicks)out.push('مرات إتمام العادات: '+a.habitTicks+(b.habitTicks?compare(a.habitTicks,b.habitTicks):'')+'.');
    if(a.sleepNights)out.push('متوسط نومك المسجل '+Math.floor(a.sleepMinutes/60)+' س و'+a.sleepMinutes%60+' د، من '+plural(a.sleepNights,'ليلة واحدة','ليلتين','ليالٍ','ليلة')+'.');
    return out;
  }
  return {suggest:suggest,weekly:weekly,QUESTIONS:QUESTIONS};
});
