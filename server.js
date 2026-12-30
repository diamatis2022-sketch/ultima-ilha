// Última Ilha online. Rodar: node server.js  (sem dependências, Node 18+)
const http=require('http'),fs=require('fs'),crypto=require('crypto'),path=require('path');
const PORTA=process.env.PORT||3000,MAX=+process.env.MAX||30,ESPERA=+process.env.ESPERA||15,TOTAL=30;
const salas=new Set();let proxId=1;
const ARQ=path.join(__dirname,'contas.json');
let contas={},tokens={};
try{const d=JSON.parse(fs.readFileSync(ARQ,'utf8'));contas=d.contas||{};tokens=d.tokens||{}}catch(_){}
let salvTimer=null;
function salvaContas(){clearTimeout(salvTimer);salvTimer=setTimeout(()=>{try{fs.writeFileSync(ARQ,JSON.stringify({contas,tokens}))}catch(e){console.error('contas.json',e.message)}},300)}
const online=new Map();
function novoId(){let id;do{id=String(1e9+Math.floor(Math.random()*9e9))}while(contas[id]);return id}
const limpoNome=n=>String(n||'Jogador').trim().slice(0,14)||'Jogador';
function listaDe(id){const c=contas[id];if(!c)return null;
 const amigos=[],pedidos=[],enviados=[];
 for(const a of c.quer){if(contas[a])(contas[a].quer.includes(id)?amigos:enviados).push(a)}
 for(const a in contas)if(a!==id&&contas[a].quer.includes(id)&&!c.quer.includes(a)&&!c.nao.includes(a))pedidos.push(a);
 const info=a=>({id:a,nome:contas[a]?contas[a].nome:'Jogador',online:online.has(a)});
 return{meuId:id,nome:c.nome,amigos:amigos.map(info),pedidos:pedidos.map(info),enviados:enviados.map(info)};
}
function manda1(id,m){const c=online.get(id);if(c)manda(c,m)}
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
function sair(c){if(c.id&&online.get(c.id)===c)online.delete(c.id);const s=c.sala;if(!s)return;c.sala=null;
 if(!s.comecou)s.j.splice(s.j.indexOf(c),1);
 else{s.j[c.nid]=null;todos(s,{t:'saiu',nid:c.nid});if(s.host===c.nid)trocaHost(s)}
 if(!s.j.some(Boolean)){salas.delete(s);console.log('sala',s.id,'encerrada')}}
function recebe(c,m){
 if(m.t==='login'){
  let tok=typeof m.token==='string'&&/^[a-f0-9]{32}$/.test(m.token)?m.token:null;
  let id=tok&&tokens[tok];
  if(!id||!contas[id]){tok=crypto.randomBytes(16).toString('hex');id=novoId();contas[id]={nome:limpoNome(m.nome),quer:[],nao:[]};tokens[tok]=id;salvaContas()}
  c.id=id;online.set(id,c);
  return manda(c,{t:'perfil',token:tok,...listaDe(id)});
 }
 if(m.t==='nome'){if(!c.id)return;contas[c.id].nome=limpoNome(m.nome);salvaContas();return manda(c,{t:'perfil',...listaDe(c.id)})}
 if(m.t==='buscarAmigo'){if(!c.id)return;
  const alvo=String(m.id||'').replace(/\D/g,'');
  if(!/^\d{10}$/.test(alvo))return manda(c,{t:'amigoErro',msg:'O ID tem 10 números.'});
  if(alvo===c.id)return manda(c,{t:'amigoErro',msg:'Esse é o seu próprio ID.'});
  if(!contas[alvo])return manda(c,{t:'amigoErro',msg:'Nenhum jogador com esse ID. Ele precisa ter aberto o jogo pelo menos uma vez.'});
  const q=contas[c.id].quer;if(!q.includes(alvo))q.push(alvo);
  contas[c.id].nao=contas[c.id].nao.filter(x=>x!==alvo);salvaContas();
  manda(c,{t:'perfil',...listaDe(c.id)});manda1(alvo,{t:'perfil',...listaDe(alvo)});return;
 }
 if(m.t==='responder'){if(!c.id)return;const alvo=String(m.id||'');if(!contas[alvo])return;
  if(m.aceita){if(!contas[c.id].quer.includes(alvo))contas[c.id].quer.push(alvo);contas[c.id].nao=contas[c.id].nao.filter(x=>x!==alvo)}
  else{if(!contas[c.id].nao.includes(alvo))contas[c.id].nao.push(alvo);contas[c.id].quer=contas[c.id].quer.filter(x=>x!==alvo)}
  salvaContas();manda(c,{t:'perfil',...listaDe(c.id)});manda1(alvo,{t:'perfil',...listaDe(alvo)});return;
 }
 if(m.t==='removerAmigo'){if(!c.id)return;const alvo=String(m.id||'');
  contas[c.id].quer=contas[c.id].quer.filter(x=>x!==alvo);
  if(!contas[c.id].nao.includes(alvo))contas[c.id].nao.push(alvo);
  salvaContas();manda(c,{t:'perfil',...listaDe(c.id)});manda1(alvo,{t:'perfil',...listaDe(alvo)});return;
 }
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
