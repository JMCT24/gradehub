/* Grade bridge: runs inside your signed-in Aspen tab, reads your classes, and sends them to the dashboard on this Mac.
   It never reads your password or cookies and only talks to 127.0.0.1. Click the pill in the corner to stop it. */
(function(){
  var API='http://127.0.0.1:__PORT__/api/ingest', EVERY=5*60*1000;
  if(window.__gradeBridge)window.__gradeBridge.stop();
  var clean=function(s){return String(s||'').replace(/\s+/g,' ').trim()};
  var txt=function(c){return clean(c&&(c.innerText||c.textContent))};
  function parse(docs){
    var hc=null;
    docs.forEach(function(d){[].slice.call(d.querySelectorAll('th,td')).forEach(function(c){if(!hc&&/^\s*Term\s*Performance/i.test(txt(c)))hc=c})});
    if(!hc)return null;
    var hrow=hc.parentNode,table=hrow.closest('table'),head=[].map.call(hrow.cells,txt);
    var ix=function(re){for(var i=0;i<head.length;i++)if(re.test(head[i]))return i;return -1};
    var I={d:ix(/^Description/i),c:ix(/^Course/i),t:ix(/^Term$/i),te:ix(/^Teacher/i),r:ix(/^Cl.*rm/i),p:ix(/^Term\s*Performance/i),a:ix(/^Abs/i),ty:ix(/^Tdy/i),ds:ix(/^Dsm/i)};
    var tx=function(r,i){return i<0||!r.cells[i]?'':txt(r.cells[i])};
    var rows=[].slice.call(table.rows,hrow.rowIndex+1).map(function(r){
      var m=tx(r,I.p).match(/([\d.]+)\s*([A-F][+-]?)?/);
      return{name:tx(r,I.d),course:tx(r,I.c),term:tx(r,I.t),teacher:tx(r,I.te),room:tx(r,I.r),pct:m?parseFloat(m[1]):null,letter:m&&m[2]?m[2]:'',abs:tx(r,I.a),tdy:tx(r,I.ty),dsm:tx(r,I.ds)};
    }).filter(function(c){return c.name});
    if(!rows.length)return null;
    var doc=hrow.ownerDocument,student=null,past=false;
    [].slice.call(doc.querySelectorAll('th,td')).some(function(c){if(txt(c)==='Student'){var s=c.parentNode.querySelector('select');if(s&&s.selectedIndex>=0){student=clean(s.options[s.selectedIndex].text);return true}}return false});
    [].slice.call(doc.querySelectorAll('select')).forEach(function(s){
      if([].some.call(s.options,function(o){return /^Current (Year|Term)/i.test(o.text)})&&s.selectedIndex>=0&&!/^Current/i.test(s.options[s.selectedIndex].text))past=true});
    return{rows:rows,student:student,past:past};
  }
  var liveDocs=function(){return [document].concat([].slice.call(document.querySelectorAll('iframe,frame')).map(function(f){try{return f.contentDocument}catch(e){return null}}).filter(Boolean))};
  var pill=document.createElement('div');
  pill.style.cssText='position:fixed;right:14px;bottom:14px;z-index:2147483647;padding:8px 14px;border-radius:999px;font:600 12px system-ui;color:#fff;background:linear-gradient(90deg,#7c3aed,#ec4899);box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer';
  document.body.appendChild(pill);
  var say=function(t){pill.textContent='⚡ grade bridge · '+t};
  function send(res,why){
    if(res.past){say('a past term/year is showing — not sent (pick Current Year/Term)');return}
    var payload={classes:res.rows,student:res.student};
    fetch(API,{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(payload)})
      .then(function(r){
        if(r.status===409)return r.json().then(function(j){say(j.error)});
        if(!r.ok)throw 0;
        say(why+' · sent '+new Date().toLocaleTimeString()+' · click to stop')})
      .catch(function(){var j=JSON.stringify(payload);try{window.copy&&copy(j)}catch(e){}
        say('dashboard unreachable — JSON copied, paste it in the dashboard (click to stop)')});
  }
  function tick(first){
    var live=parse(liveDocs());
    if(first&&live){send(live,'live page');return}
    fetch(location.href,{credentials:'same-origin'}).then(function(r){return r.text()}).then(function(h){
      var rows=parse([new DOMParser().parseFromString(h,'text/html')]);
      if(rows)send(rows,'refreshed');
      else if(live)send(live,'page as shown (reload Classes to refresh)');
      else say('open Academics > Classes, then click to restart');
    }).catch(function(){if(live)send(live,'page as shown');else say('refresh failed')});
  }
  say('starting…');tick(true);
  var timer=setInterval(function(){tick(false)},EVERY);
  var stop=function(){clearInterval(timer);pill.remove();delete window.__gradeBridge};
  pill.onclick=stop;window.__gradeBridge={stop:stop};
})();
