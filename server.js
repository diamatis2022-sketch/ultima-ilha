// Última Ilha online. Rodar: node server.js  (sem dependências, Node 18+)
const http=require('http'),fs=require('fs'),crypto=require('crypto'),path=require('path');
const PORTA=process.env.PORT||3000,MAX=+process.env.MAX||30,ESPERA=+process.env.ESPERA||15,TOTAL=30;
const salas=new Set();let proxId=1;
const frame=s=>{const b=Buffer.from(s),n=b.length;let h;if(n<126)h=Buffer.from([129,n]);else if(n<65536){h=Buffer.from([129,126,0,0]);h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=129;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}return Buffer.concat([h,b])};
const manda=(c,m)=>{if(!c.s.destroyed)c.s.write(frame(JSON.stringify(m)))},todos=(sala,m,menos)=>sala.j.forEach(c=>c&&c!==menos&&manda(c,m));
function entrar(c,time){time=[4,5].includes(time)?time:1;
 if(c.sala)return;
 let s=[...salas].find(s=>!s.comecou&&s.time===time&&s.j.length<MAX);
 if(!s){s={id:proxId++,j:[],comecou:false,seg:ESPERA,time};salas.add(s);console.log('sala',s.id,'criada')}
 c.sala=s;c.vivo=true;s.j.push(c);if(s.j.length>=MAX)comeca(s);else todos(s,{t:'espera',sala:s.id,n:s.j.length,seg:s.seg})}
function comeca(s){s.comecou=true;s.host=0;const seed=crypto.randomInt(1e9);
 s.j.forEach((c,i)=>{c.nid=i;manda(c,{t:'inicio',sala:s.id,seed,time:s.time,eu:i,humanos:s.j.length,total:TOTAL,host:0})});console.log('sala',s.id,'começou com',s.j.length)}
setInterval(()=>{for(const s of salas)if(!s.comecou){if(--s.seg<=0)comeca(s);else todos(s,{t:'espera',sala:s.id,n:s.j.length,seg:s.seg})}},1000);
function trocaHost(s){const h=s.j.find(c=>c&&c.vivo);if(h&&h.nid!==s.host){s.host=h.nid;todos(s,{t:'host',host:s.host})}}
function sair(c){const s=c.sala;if(!s)return;c.sala=null;
 if(!s.comecou)s.j.splice(s.j.indexOf(c),1);
 else{s.j[c.nid]=null;todos(s,{t:'saiu',nid:c.nid});if(s.host===c.nid)trocaHost(s)}
 if(!s.j.some(Boolean)){salas.delete(s);console.log('sala',s.id,'encerrada')}}
function recebe(c,m){
 if(m.t==='entrar')return entrar(c,m.time);if(m.t==='sair')return sair(c);
 const s=c.sala;if(!s||!s.comecou)return;
 if(m.t==='estado'&&Array.isArray(m.e))todos(s,{t:'estado',e:m.e.filter(e=>e[0]===c.nid||(c.nid===s.host&&e[0]>=s.j.length))},c);
 else if(m.t==='dano'){const d=Math.max(0,Math.min(100,+m.d||0)),dono=s.j[m.alvo<s.j.length?m.alvo:s.host];if(dono)manda(dono,{t:'dano',alvo:m.alvo,d,de:c.nid===s.host?m.de:c.nid})}
 else if(m.t==='fora'){c.vivo=false;if(s.host===c.nid)trocaHost(s)}}
const srv=http.createServer((q,r)=>{if(q.url.split('?')[0]!=='/'){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(__dirname,'index.html')).on('error',()=>r.end('falta public/index.html')).pipe(r)});
srv.on('upgrade',(q,sock)=>{const k=q.headers['sec-websocket-key'];if(!k)return sock.destroy();
 sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
 const c={s:sock,sala:null};let buf=Buffer.alloc(0);
 sock.on('data',d=>{buf=Buffer.concat([buf,d]);while(buf.length>=6){const op=buf[0]&15;let n=buf[1]&127,i=2;
  if(n===126){n=buf.readUInt16BE(2);i=4}else if(n===127)return sock.destroy();
  if(!(buf[1]&128))return sock.destroy();if(buf.length<i+4+n)return;
  const mk=buf.subarray(i,i+4),p=Buffer.from(buf.subarray(i+4,i+4+n));for(let j=0;j<n;j++)p[j]^=mk[j%4];buf=buf.subarray(i+4+n);
  if(op===8)return sock.end();if(op===1)try{recebe(c,JSON.parse(p))}catch(e){console.error(e.message)}}});
 sock.on('close',()=>sair(c));sock.on('error',()=>sock.destroy())});
srv.listen(PORTA,()=>console.log('Abra http://localhost:'+PORTA));
