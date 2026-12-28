const $=id=>document.getElementById(id), say=t=>$('msg').textContent=t;
const map=L.map('map',{zoomControl:false}).setView([36.19,44.01],12);
L.control.zoom({position:'bottomleft'}).addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · OSRM · Photon'}).addTo(map);
let a,b,am,bm,line,manual=false,watch=null,rev=0,loc=0,search=0,miss=0,last=0,busy=false;
const pad=()=>({paddingTopLeft:[25,innerWidth<=600?document.querySelector('main').offsetHeight+32:35],paddingBottomRight:[innerWidth<=600?25:430,55],maxZoom:16,animate:false});
function show(p){map.fitBounds([p,p],pad())}
function marker(p,start){return L.marker(p,{icon:L.divIcon({className:'',iconSize:[32,32],html:'<div class="marker" style="background:'+(start?'#225eca':'#bf4806')+'">'+(start?'١':'٢')+'</div>'})}).addTo(map)}
function stop(){loc++;if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;miss=0;$('watch').textContent='دەستپێکردنی گەشت'}
function reset(){stop();rev++;busy=false;line?.remove();line=null;$('trip').hidden=true;manual=false;$('start').classList.remove('active')}
function origin(p){a=p;am?.remove();am=marker(p,true)}
function target(p){reset();b=p;bm?.remove();bm=marker(p,false);$('results').replaceChildren();search++;say(a?'ئێستا ڕێگا بدۆزەوە.':'شوێنی خۆت یان خاڵی دەستپێک دیاری بکە.')}
map.on('click',e=>{if(manual){reset();origin(e.latlng);say(b?'ئێستا ڕێگا بدۆزەوە.':'مەبەست دیاری بکە.')}else target(e.latlng)});
$('start').onclick=()=>{manual=!manual;$('start').classList.toggle('active',manual);say(manual?'خاڵی دەستپێک لەسەر نەخشەکە دیاری بکە.':'مەبەست دیاری بکە.')};
$('clear').onclick=()=>{reset();search++;am?.remove();bm?.remove();a=b=null;$('q').value='';$('results').replaceChildren();say('مەبەست دیاری بکە.')};
async function json(url){const r=await fetch(url,{signal:AbortSignal.timeout(16000)});if(!r.ok)throw Error();return r.json()}
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault();const q=$('q').value.trim();if(!q)return;
 const id=++search;const box=$('results');box.replaceChildren();say('دەگەڕێم…');
 try{const data=await json('https://photon.komoot.io/api/?limit=5&q='+encodeURIComponent(q));if(id!==search)return;
 for(const f of data.features){const p=f.properties,el=document.createElement('button');el.textContent=[...new Set([p.name,p.city,p.state,p.country].filter(Boolean))].join('، ')||q;
 el.onclick=()=>{const [x,y]=f.geometry.coordinates;target(L.latLng(y,x));show(b)};box.append(el)}
 say(box.children.length?'شوێنەکە هەڵبژێرە.':'شوێن نەدۆزرایەوە. لەسەر نەخشە دیاری بکە.')}
 catch{if(id===search)say('گەڕان بەردەست نییە. لەسەر نەخشە دیاری بکە.')}
};
async function route(auto=false){
 if(!b)return say('سەرەتا مەبەست دیاری بکە.');
 if(!a)return gps(true);
 const id=++rev;busy=true;last=Date.now();miss=0;say('ڕێگا دەدۆزمەوە…');
 try{const pts=[a,b].map(p=>p.lng+','+p.lat).join(';');
 const d=await json('https://router.project-osrm.org/route/v1/driving/'+pts+'?overview=full&alternatives=true&geometries=geojson');
 if(id!==rev)return;
 if(!d.routes?.length||d.waypoints?.some(w=>w.distance>300))throw Error();
 const key=$('mode').value,r=d.routes.sort((x,y)=>x[key]-y[key])[0];
 const path=r.geometry.coordinates.map(([x,y])=>[y,x]);if(path.length<2)throw Error();
 line?.remove();line=L.polyline(path,{weight:6,color:'#006da8',interactive:false}).addTo(map);
 $('trip').hidden=false;$('summary').textContent=(r.distance/1000).toFixed(1)+' کم • نزیکەی '+Math.max(1,Math.round(r.duration/60))+' خولەک';
 say(auto?'ڕێگا نوێ کرایەوە.':'ڕێگا بۆ ئۆتۆمبێل ئامادەیە.');map.fitBounds(line.getBounds().extend(a).extend(b),pad())
 }catch{if(id===rev)say(line?'نوێکردنەوە سەرکەوتوو نەبوو. ڕێگای پێشوو ماوەتەوە.':'ڕێگا نەدۆزرایەوە. ئینتەرنێت و نزیکی خاڵەکان لە شەقام بپشکنە.')}
 finally{if(id===rev)busy=false}
}
const opts={enableHighAccuracy:true,maximumAge:0,timeout:18000};
function gps(run=false,track=false){
 if(!navigator.geolocation)return say('شوێن بە دەستی دیاری بکە.');
 stop();const token=loc;say('چاوەڕێی شوێنی ورد…');
 function ok(pos){if(token!==loc)return;
 const c=pos.coords;if(c.accuracy>60||Date.now()-pos.timestamp>20000){miss=0;return say('وردی شوێن بەس نییە. دووبارە هەوڵ بدە یان بە دەستی دیاری بکە.')}
 const p=L.latLng(c.latitude,c.longitude);
 if(!track){if(!run)reset();origin(p);if(run)route();else{say('وردی شوێن نزیکەی '+Math.round(c.accuracy)+' مەترە.');show(a)}return}
 origin(p);if(a.distanceTo(b)<35&&c.accuracy<30){stop();rev++;busy=false;return say('نزیکی مەبەستیت.')}
 if(!line||busy)return;
 const z=17,v=map.project(a,z),path=line.getLatLngs();let min=Infinity;
 for(let i=1;i<path.length;i++)min=Math.min(min,L.LineUtil.pointToSegmentDistance(v,map.project(path[i-1],z),map.project(path[i],z)));
 const meters=min*156543.034*Math.cos(a.lat*Math.PI/180)/2**z;
 miss=meters>Math.max(65,2*c.accuracy)?miss+1:0;
 if(miss>=2&&Date.now()-last>15000)route(true);
 else say('گەشت چالاکە • وردی '+Math.round(c.accuracy)+' مەتر')
 }
 function fail(){if(token===loc){stop();say('شوێن وەرنەگیرا. مۆڵەتی Location بپشکنە یان بە دەستی دیاری بکە.')}}
 if(track){$('watch').textContent='وەستاندنی گەشت';watch=navigator.geolocation.watchPosition(ok,fail,opts)}
 else navigator.geolocation.getCurrentPosition(ok,fail,opts)
}
$('gps').onclick=()=>gps();$('go').onclick=()=>route();$('lost').onclick=()=>gps(true);
$('mode').onchange=()=>{if(a&&b)route()};
$('watch').onclick=()=>{if(watch===null)gps(false,true);else{stop();rev++;busy=false;say('گەشت وەستا.')}};
