'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const N=require('../js/noise.js'),M=require('../js/model.js');
const rms=(x,a=0,b=x.length)=>{let s=0;for(let i=a;i<b;i++)s+=x[i]*x[i];return Math.sqrt(s/(b-a));};
const loops=Object.fromEntries(N.KINDS.map(k=>[k,N.make(k)]));
// Energy at one pitch over part of the loop.
const tone=(x,hz,a,n,rate)=>{let c=0,s=0;for(let i=0;i<n;i++){const w=2*Math.PI*hz*i/rate;c+=x[a+i]*Math.cos(w);s+=x[a+i]*Math.sin(w);}return Math.hypot(c,s)/n;};

test('every sound the app offers has a loop',()=>assert.deepEqual([...N.KINDS].sort(),[...M.SOUNDS].sort()));
for(const k of N.KINDS)test(k+': no jump at the seam, even loudness, no clipping',()=>{
  const {channels,rate}=loops[k];
  for(const x of channels){
    const n=x.length;let max=0,step=0;
    for(let i=0;i<n;i++){max=Math.max(max,Math.abs(x[i]));if(i)step=Math.max(step,Math.abs(x[i]-x[i-1]));}
    assert.ok(max<.95,'peak '+max);assert.ok(x.every(Number.isFinite));
    assert.ok(Math.abs(x[0]-x[n-1])<=step,'the step at the seam is no larger than inside');
    const w=Math.floor(rate*.25),end=rms(x,n-w),start=rms(x,0,w);
    let ratios=[];for(let i=0;i+2*w<n;i+=w)ratios.push(Math.abs(Math.log(rms(x,i,i+w)/rms(x,i+w,i+2*w))));
    assert.ok(Math.abs(Math.log(end/start))<=Math.max(...ratios)+.05,'loudness does not jump at the seam');
  }
  assert.ok(Math.abs(Math.hypot(rms(channels[0]),rms(channels[1]))/Math.SQRT2-.1)<.02);
});
test('the ocean swells, and lofi changes chords instead of humming',()=>{
  const o=loops.ocean.channels[0],r=loops.ocean.rate,l=[];for(let i=0;i<24;i++)l.push(rms(o,i*r,(i+1)*r));
  assert.ok(Math.max(...l)/Math.min(...l)>2);
  const x=loops.lofi.channels[0],q=loops.lofi.rate,a=tone(x,130.81,q,q,q),b=tone(x,130.81,9*q,q,q);assert.ok(a>5*b);
});
test('the forest has birds above its wind',()=>{
  const x=loops.forest.channels[0],w=800,l=[];
  for(let i=0;i+w<x.length;i+=w){let s=0;for(let j=i+1;j<i+w;j++)s+=(x[j]-x[j-1])**2;l.push(s);}
  l.sort((a,b)=>a-b);assert.ok(l.at(-1)>8*l[l.length>>1]);
});
test('pink noise falls about 3 dB for each octave',()=>{
  const x=loops.pink.channels[0],r=loops.pink.rate,p=f=>{let s=0;for(let k=0;k<150;k++)s+=tone(x,f*(1+k/600),k*2000,4000,r)**2;return s;};
  const db=10*Math.log10(p(500)/p(4000));assert.ok(db>6&&db<12,'3 octaves: '+db);
});
