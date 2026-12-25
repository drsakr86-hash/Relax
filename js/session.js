/* One session at a time, measured with the clock and not by counting timer calls.
   No DOM here: the page passes callbacks, and tests pass a fake clock. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory();
  else root.SMSession=factory();
})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  // Ticks come every second. A longer silence means the phone slept, so that time is not counted.
  var MAX_GAP=30000;

  /* ── Timelines: at(ms) gives the step and next(ms) the moment of the following one ── */
  function lines(list,seconds){
    var len=seconds*1000/list.length;
    return {
      at:function(ms){var i=Math.min(list.length-1,Math.floor(ms/len));return {key:i,index:i,item:list[i]};},
      next:function(ms){var i=Math.floor(ms/len);return i+1<list.length?(i+1)*len:Infinity;}
    };
  }
  function cycleSeconds(phases){return phases.reduce(function(a,p){return a+p.d;},0);}
  // The nearest whole number of rounds, so an exercise never ends in the middle of a breath.
  function wholeRounds(phases,seconds){var c=cycleSeconds(phases);return Math.max(1,Math.round(seconds/c))*c;}
  function phases(list){
    var cycle=cycleSeconds(list)*1000;
    function at(ms){
      var round=Math.floor(ms/cycle),t=ms-round*cycle,i=0,start=0;
      while(i<list.length-1&&t>=start+list[i].d*1000){start+=list[i].d*1000;i++;}
      return {key:round*list.length+i,index:i,round:round,item:list[i],from:round*cycle+start,to:round*cycle+start+list[i].d*1000};
    }
    return {at:at,next:function(ms){return at(ms).to;}};
  }

  function create(deps){
    var S=null,timer=null;
    function clear(){if(timer!==null)deps.clearTimer(timer);timer=null;}
    // Adds the time since the last tick. Returns false when the phone was asleep in between.
    function advance(){
      var n=deps.now(),gap=n-S.last;S.last=n;
      if(gap>MAX_GAP)return false;
      if(gap>0)S.ms=Math.min(S.total,S.ms+gap);
      return true;
    }
    function emitStep(resumed){
      var st=S.timeline.at(Math.min(S.ms,S.total-1));
      if(resumed||st.key!==S.key){var fresh=st.key!==S.key;S.key=st.key;S.on.step(st,S.ms,fresh);}
    }
    function plan(){
      var wait=Math.min(1000-S.ms%1000,S.timeline.next(S.ms)-S.ms,S.total-S.ms);
      timer=deps.setTimer(tick,Math.max(1,Math.ceil(wait)));
    }
    function tick(){
      timer=null;
      if(!S||S.status!=='running')return;
      if(!advance()){S.status='paused';S.on.pause('sleep');return;}
      if(S.ms>=S.total){finish(true);return;}
      emitStep();S.on.tick(info());plan();
    }
    function finish(completed){
      var s=S;clear();S=null;
      s.on.end({completed:completed,activeSeconds:s.ms/1000,startedAt:s.startedAt});
    }
    function info(){
      return S&&{status:S.status,ms:S.ms,total:S.total,remaining:Math.ceil((S.total-S.ms)/1000),startedAt:S.startedAt};
    }
    return {
      info:info,
      // Refuses when a session exists, also a paused one.
      start:function(timeline,seconds,on){
        if(S)return false;
        var n=deps.now();
        S={status:'running',timeline:timeline,total:seconds*1000,ms:0,last:n,startedAt:n,key:null,on:on};
        emitStep();on.tick(info());plan();
        return true;
      },
      pause:function(why){
        if(!S||S.status!=='running')return false;
        clear();advance();
        if(S.ms>=S.total){finish(true);return true;}
        S.status='paused';S.on.pause(why||'user');
        return true;
      },
      resume:function(){
        if(!S||S.status!=='paused')return false;
        S.status='running';S.last=deps.now();
        S.on.resume();emitStep(true);S.on.tick(info());plan();
        return true;
      },
      stop:function(){
        if(!S)return false;
        if(S.status==='running')advance();
        finish(S.ms>=S.total);
        return true;
      },
      // Calls the step callback again, for a page that was just drawn.
      show:function(){if(S){S.on.step(S.timeline.at(Math.min(S.ms,S.total-1)),S.ms,false);S.on.tick(info());}}
    };
  }
  return {create:create,lines:lines,phases:phases,wholeRounds:wholeRounds,MAX_GAP:MAX_GAP};
});
