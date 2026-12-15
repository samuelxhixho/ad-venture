const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2],port=+process.argv[3]||8790,base='/ad-venture/';
const types={'.html':'text/html','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(!u.startsWith(base)){r.writeHead(404);return r.end('nf');}
let f=u.slice(base.length)||'index.html';if(f.endsWith('/'))f+='index.html';const p=path.join(root,f);
fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});r.end(d);});}).listen(port,()=>console.log('up',port));
