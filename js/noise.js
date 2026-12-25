/* Makes the sound loops as plain samples: no audio files, no network. Pure, so tests can measure it.
   Every loop is seamless: noise is cross-faded over its own end, slow swells use whole cycles,
   and single events (drops, crackles, birds) wrap round from the end to the start. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory();
  else root.SMNoise=factory();
})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  var TAU=2*Math.PI,LEVEL=0.1; // LEVEL: average loudness (RMS) of every loop
  // Samples per second. Sounds without high tones use fewer, so a phone makes them faster.
  var RATE=32000,RATES={ocean:16000,wind:16000,lofi:12000};
  var SECONDS={rain:12,ocean:24,forest:20,fire:14,wind:18,night:12,white:10,pink:12,brown:12,lofi:32};

  // One sample at a time from a noise source.
  var SOURCES={
    white:function(){return Math.random()*2-1;},
    pink:function(s){ // Paul Kellet's filter
      var w=Math.random()*2-1;
      s[0]=.99886*s[0]+w*.0555179;s[1]=.99332*s[1]+w*.0750759;s[2]=.969*s[2]+w*.153852;
      s[3]=.8665*s[3]+w*.3104856;s[4]=.55*s[4]+w*.5329522;s[5]=-.7616*s[5]-w*.016898;
      var out=(s[0]+s[1]+s[2]+s[3]+s[4]+s[5]+s[6]+w*.5362)*.11;s[6]=w*.115926;return out;
    },
    brown:function(s){s[0]=(s[0]+(Math.random()*2-1)*.06)*.996;return s[0];}
  };
  function noise(kind,n){
    var f=Math.min(RATE,n>>2),out=new Float32Array(n),s=[0,0,0,0,0,0,0],next=SOURCES[kind],i;
    for(i=0;i<RATE/4;i++)next(s); // let the filter settle
    for(i=0;i<n;i++)out[i]=next(s);
    for(i=0;i<f;i++){var a=i/f*Math.PI/2;out[i]=out[i]*Math.sin(a)+next(s)*Math.cos(a);}
    return out;
  }
  // One-pole filter, run twice round so that its state also matches at the seam.
  function low(x,hz){
    var k=1-Math.exp(-TAU*hz/RATE),y=0,out=new Float32Array(x.length);
    for(var r=0;r<2;r++)for(var i=0;i<x.length;i++){y+=k*(x[i]-y);out[i]=y;}
    return out;
  }
  function high(x,hz){var l=low(x,hz);return x.map(function(v,i){return v-l[i];});}
  function shape(x,f){var n=x.length;for(var i=0;i<n;i++)x[i]*=f(i/n);return x;} // f gets 0..1 of the loop
  function mix(a,b,g){for(var i=0;i<a.length;i++)a[i]+=b[i]*g;return a;}
  function level(x,rms){
    var sum=0,i;for(i=0;i<x.length;i++)sum+=x[i]*x[i];
    var g=rms/Math.sqrt(sum/x.length||1);for(i=0;i<x.length;i++)x[i]*=g;return x;
  }
  // Adds one event to both channels, wrapping at the end. pan: 0 left, 1 right. f gets seconds.
  function event(ch,at,secs,pan,f){
    var n=ch[0].length,len=Math.floor(secs*RATE),start=Math.floor(at*RATE);
    for(var i=0;i<len;i++){var v=f(i/RATE),j=(start+i)%n;ch[0][j]+=v*Math.sqrt(1-pan);ch[1][j]+=v*Math.sqrt(pan);}
  }
  function rnd(a,b){return a+Math.random()*(b-a);}
  function both(f){return [f(0),f(1)];}

  var MAKE={
    white:function(n){return both(function(){return noise('white',n);});},
    pink:function(n){return both(function(){return noise('pink',n);});},
    brown:function(n){return both(function(){return noise('brown',n);});},
    rain:function(n,secs){
      var ch=both(function(){return level(mix(high(noise('pink',n),500),low(noise('white',n),6000),.12),.09);});
      for(var i=0;i<secs*22;i++)(function(f,a){
        event(ch,rnd(0,secs),.03,Math.random(),function(t){return a*Math.sin(TAU*f*t)*Math.exp(-t*220)*Math.min(1,t*3000);});
      })(rnd(1800,5200),rnd(.03,.16));
      return ch;
    },
    ocean:function(n){
      // Three waves of different size in each loop. Foam is brightest at the top of a wave.
      var size=[1,.7,.85];
      function wave(p){var q=p*3,k=Math.floor(q)%3,u=q%1;return size[k]*Math.pow(u<.4?Math.sin(u/.4*Math.PI/2):Math.cos((u-.4)/.6*Math.PI/2),2);}
      return both(function(c){
        function at(p){return wave((p+c*.008)%1);}
        var deep=shape(level(low(noise('brown',n),500),.1),function(p){return .35+.65*at(p);});
        return mix(deep,shape(level(low(high(noise('pink',n),700),5000),.1),function(p){return .06+at(p)*at(p);}),.8);
      });
    },
    wind:function(n){
      return both(function(c){
        var x=level(low(noise('pink',n),420),.1),y=level(low(high(noise('pink',n),400),1100),.1);
        function gust(p){return .5+.25*Math.sin(TAU*(2*p+c*.05))+.2*Math.sin(TAU*(5*p+.3+c*.08));}
        return mix(shape(x,function(p){return .4+.6*gust(p);}),shape(y,function(p){var g=gust(p);return g*g;}),.7);
      });
    },
    forest:function(n,secs){
      var ch=both(function(c){return shape(level(low(high(noise('pink',n),250),2600),.05),function(p){return .7+.3*Math.sin(TAU*(3*p+c*.1));});});
      // A few birds, each repeating its own short call.
      for(var b=0;b<7;b++)(function(at,base,pan,notes,a){
        for(var k=0;k<notes;k++)event(ch,at+k*.19,.13,pan,function(t){
          var e=Math.sin(Math.PI*t/.13);return a*e*e*Math.sin(TAU*(base*t+base*.9*t*t));
        });
      })(b*secs/7+rnd(0,1.6),rnd(2100,3600),rnd(.15,.85),3+Math.floor(rnd(0,4)),rnd(.12,.22));
      return ch;
    },
    fire:function(n,secs){
      var ch=both(function(c){return shape(level(low(noise('brown',n),300),.08),function(p){return .8+.2*Math.sin(TAU*(6*p+c*.2));});});
      for(var i=0;i<secs*9;i++)(function(a,d){
        event(ch,rnd(0,secs),d*5,rnd(.2,.8),function(t){return a*(Math.random()*2-1)*Math.exp(-t/d);});
      })(.05+.5*Math.pow(Math.random(),3),rnd(.001,.007));
      return ch;
    },
    night:function(n,secs){
      var ch=both(function(){return level(low(noise('pink',n),900),.02);});
      [[4100,.2,1.5,.05],[4550,.8,2,.035],[3700,.5,3,.02]].forEach(function(c){ // pitch, side, seconds between calls, level
        for(var at=c[2]*.3;at<secs;at+=c[2])for(var k=0;k<4;k++)event(ch,at+k*.06,.045,c[1],function(t){
          return c[3]*Math.sin(Math.PI*t/.045)*Math.sin(TAU*c[0]*t);
        });
      });
      return ch;
    },
    lofi:function(n,secs){
      // Four soft chords. Each fades out before the next, so the loop has no seam.
      var ch=both(function(){return level(low(noise('pink',n),1500),.008);});
      [[130.81,164.81,196,246.94],[110,164.81,196,261.63],[146.83,174.61,220,261.63],[98,146.83,174.61,246.94]].forEach(function(chord,k){
        var len=secs/4;
        chord.forEach(function(f,j){
          event(ch,k*len+j*.09,len*.98,.3+.13*j,function(t){
            var e=Math.min(1,t/.6)*Math.pow(Math.max(0,1-t/(len*.98)),1.3);
            var s=Math.sin(TAU*f*t),d=Math.exp(-t);
            return .06*e*(s+.5*s*Math.cos(TAU*f*t)*d+.08*(3*s-4*s*s*s)*d*d); // the note with its 2nd and 3rd overtones
          });
        });
      });
      return ch;
    }
  };
  // Returns {rate, channels:[left,right]}. All loops get the same loudness, and peaks are rounded off softly.
  function make(kind){
    RATE=RATES[kind]||32000;
    var secs=SECONDS[kind],ch=MAKE[kind](secs*RATE,secs),sum=0,n=ch[0].length,i;
    ch.forEach(function(x){for(i=0;i<n;i++)sum+=x[i]*x[i];});
    var g=LEVEL/Math.sqrt(sum/(2*n));
    ch.forEach(function(x){for(i=0;i<n;i++){var v=x[i]*g;x[i]=v>.5||v<-.5?(v>0?1:-1)*(.5+.4*Math.tanh((Math.abs(v)-.5)/.4)):v;}});
    return {rate:RATE,channels:ch};
  }
  return {make:make,KINDS:Object.keys(SECONDS)};
});
