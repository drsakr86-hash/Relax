/* Drawings used inside sessions: mandala, body outline and the four imagined scenes. */
function mandalaSvg(){
  return '<svg viewBox="0 0 220 220" width="200" height="200" xmlns="http://www.w3.org/2000/svg"><style>@keyframes spinSlow{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}</style>'
    +'<defs><filter id="mg"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>'
    +'<g style="transform-origin:110px 110px;animation:spinSlow 30s linear infinite"><circle cx="110" cy="110" r="90" fill="none" stroke="rgba(126,207,207,0.07)" stroke-width="1"/><circle cx="110" cy="110" r="74" fill="none" stroke="rgba(126,207,207,0.04)" stroke-width=".5" stroke-dasharray="4 7"/></g>'
    +'<g style="transform-origin:110px 110px;animation:spinSlow 20s linear infinite reverse"><circle cx="110" cy="110" r="55" fill="none" stroke="rgba(168,230,207,0.09)" stroke-width="1"/></g>'
    +'<g style="transform-origin:110px 110px;animation:spinSlow 45s linear infinite"><circle cx="110" cy="110" r="30" fill="none" stroke="rgba(126,207,207,0.14)" stroke-width="1"/></g>'
    +'<g id="mpetals"></g>'
    +'<circle cx="110" cy="110" r="7" fill="rgba(168,230,207,0.65)" filter="url(#mg)"/>'
    +'<circle cx="110" cy="110" r="3" fill="rgba(255,255,255,0.85)"/>'
    +'</svg>';
}
function bodySvg(){
  return '<svg viewBox="0 0 80 160" width="70" height="140" fill="none" xmlns="http://www.w3.org/2000/svg">'
    +'<ellipse id="bsh" class="bhl" cx="40" cy="14" rx="13" ry="13" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsn" class="bhl" x="35" y="26" width="10" height="10" rx="4" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsla" class="bhl" x="4" y="36" width="10" height="50" rx="5" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsra" class="bhl" x="66" y="36" width="10" height="50" rx="5" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsc" class="bhl" x="18" y="35" width="44" height="30" rx="8" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsab" class="bhl" x="20" y="63" width="40" height="26" rx="7" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsll" class="bhl" x="17" y="87" width="18" height="55" rx="7" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<rect id="bsrl" class="bhl" x="45" y="87" width="18" height="55" rx="7" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<ellipse id="bslf" class="bhl" cx="26" cy="148" rx="9" ry="6" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'<ellipse id="bsrf" class="bhl" cx="54" cy="148" rx="9" ry="6" fill="rgba(126,207,207,0.1)" stroke="rgba(126,207,207,0.18)" stroke-width="1"/>'
    +'</svg>';
}
// MANDALA PETALS
function buildPetals(){
  var g=document.getElementById('mpetals');if(!g)return;g.innerHTML='';
  [[82,12,'rgba(126,207,207,0.18)'],[52,8,'rgba(168,230,207,0.15)'],[28,6,'rgba(200,240,210,0.2)']].forEach(function(r){
    for(var i=0;i<r[1];i++){
      var a=(i/r[1])*Math.PI*2,x=110+Math.cos(a)*r[0],y=110+Math.sin(a)*r[0];
      var el=document.createElementNS('http://www.w3.org/2000/svg','ellipse');
      el.setAttribute('cx',x);el.setAttribute('cy',y);el.setAttribute('rx',4);el.setAttribute('ry',9);
      el.setAttribute('transform','rotate('+(((a*180/Math.PI)+90))+','+x+','+y+')');
      el.setAttribute('fill',r[2]);g.appendChild(el);
    }
  });
}

var visT=0;
function dBeach(ctx,W,H){var sk=ctx.createLinearGradient(0,0,0,H*.65);sk.addColorStop(0,'#1a3a5c');sk.addColorStop(1,'#e07040');ctx.fillStyle=sk;ctx.fillRect(0,0,W,H*.65);ctx.beginPath();ctx.arc(W*.72,H*.22+Math.sin(visT)*2,15,0,Math.PI*2);ctx.fillStyle='rgba(255,195,60,.9)';ctx.fill();var wa=ctx.createLinearGradient(0,H*.65,0,H*.83);wa.addColorStop(0,'#2a70a8');wa.addColorStop(1,'#183870');ctx.fillStyle=wa;ctx.fillRect(0,H*.65,W,H*.18);for(var i=0;i<3;i++){ctx.beginPath();for(var x=0;x<=W;x+=4){var y=H*.67+i*10+Math.sin((x/60)+visT*1.5+i)*4;x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.strokeStyle='rgba(255,255,255,'+(0.15-i*.04)+')';ctx.lineWidth=1.5;ctx.stroke();}var sa=ctx.createLinearGradient(0,H*.83,0,H);sa.addColorStop(0,'#d4a843');sa.addColorStop(1,'#b88830');ctx.fillStyle=sa;ctx.fillRect(0,H*.83,W,H*.17);}
function dForest(ctx,W,H){ctx.fillStyle='#060e04';ctx.fillRect(0,0,W,H);ctx.beginPath();ctx.arc(W*.8,H*.18,11,0,Math.PI*2);ctx.fillStyle='rgba(200,230,180,.5)';ctx.fill();for(var i=0;i<25;i++){var sx=(Math.sin(i*127.3)*.5+.5)*W,sy=(Math.sin(i*91.7)*.5+.5)*H*.5;ctx.beginPath();ctx.arc(sx,sy,.8,0,Math.PI*2);ctx.fillStyle='rgba(180,240,150,'+(0.2+.4*Math.abs(Math.sin(visT+i)))+')';ctx.fill();}for(var i=0;i<8;i++){var tx=(i/7)*W+Math.sin(visT*.3+i)*3,th=45+(i%4)*18;ctx.beginPath();ctx.moveTo(tx,H);ctx.lineTo(tx-18,H-th);ctx.lineTo(tx+18,H-th);ctx.fillStyle='rgba('+(15+i*4)+','+(45+i*7)+','+(12+i*3)+',.9)';ctx.fill();}for(var i=0;i<8;i++){var fx=(Math.sin(visT*.6+i*1.4)*.4+.5)*W,fy=H*.25+(Math.cos(visT*.4+i)*.35)*H*.5;ctx.beginPath();ctx.arc(fx,fy,1.8,0,Math.PI*2);ctx.fillStyle='rgba(160,255,100,'+(0.3+.5*Math.abs(Math.sin(visT*2+i)))+')';ctx.fill();}}
function dMtn(ctx,W,H){var sk=ctx.createLinearGradient(0,0,0,H);sk.addColorStop(0,'#08001a');sk.addColorStop(.5,'#180840');sk.addColorStop(1,'#300e50');ctx.fillStyle=sk;ctx.fillRect(0,0,W,H);for(var i=0;i<60;i++){var sx=(Math.sin(i*137.5)*.5+.5)*W,sy=(Math.sin(i*71.3)*.5+.5)*H*.65;ctx.beginPath();ctx.arc(sx,sy,.7,0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,'+(0.25+.5*Math.abs(Math.sin(visT*1.2+i)))+')';ctx.fill();}[['#140828',W*.1,H,W*.45,H*.28],['#1e1040',W*.35,H,W*.7,H*.32],['#100820',-W*.05,H,W*.55,H*.22]].forEach(function(r){ctx.beginPath();ctx.moveTo(r[1],r[2]);ctx.lineTo(r[3],r[4]);ctx.lineTo(r[1]+(r[3]-r[1])*2,r[2]);ctx.closePath();ctx.fillStyle=r[0];ctx.fill();});ctx.beginPath();ctx.moveTo(W*.38,H*.22);ctx.lineTo(W*.33,H*.36);ctx.lineTo(W*.43,H*.36);ctx.closePath();ctx.fillStyle='rgba(255,255,255,.18)';ctx.fill();}
function dCosmos(ctx,W,H){ctx.fillStyle='#01000a';ctx.fillRect(0,0,W,H);var nb=ctx.createRadialGradient(W*.4,H*.5,0,W*.4,H*.5,W*.45);nb.addColorStop(0,'rgba(80,20,140,.18)');nb.addColorStop(.5,'rgba(20,60,140,.09)');nb.addColorStop(1,'transparent');ctx.fillStyle=nb;ctx.fillRect(0,0,W,H);for(var i=0;i<90;i++){var sx=(Math.sin(i*137.5)*.5+.5)*W,sy=(Math.sin(i*73.1)*.5+.5)*H;ctx.beginPath();ctx.arc(sx,sy,.5+Math.abs(Math.sin(i))*.5,0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,'+(0.2+.45*Math.abs(Math.sin(visT+i*.3)))+')';ctx.fill();}var px=W*.74,py=H*.3+Math.sin(visT*.25)*4;var pl=ctx.createRadialGradient(px-5,py-5,0,px,py,18);pl.addColorStop(0,'rgba(90,130,200,.95)');pl.addColorStop(1,'rgba(30,50,110,.95)');ctx.beginPath();ctx.arc(px,py,18,0,Math.PI*2);ctx.fillStyle=pl;ctx.fill();ctx.beginPath();ctx.ellipse(px,py,30,7,.25,0,Math.PI*2);ctx.strokeStyle='rgba(140,170,220,.28)';ctx.lineWidth=3;ctx.stroke();}
