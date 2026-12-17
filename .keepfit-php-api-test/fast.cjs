const http=require('node:http'), fs=require('node:fs'), crypto=require('node:crypto'), {spawn}=require('node:child_process')
process.chdir(__dirname)
const key=crypto.randomBytes(24).toString('base64url'),cookie=crypto.randomBytes(32).toString('hex')
let host, end, tunnel
const server=http.createServer((r,s)=>{
 s.setHeader('Cache-Control','private, no-store')
 s.setHeader('Referrer-Policy','no-referrer')
 function deny(){s.writeHead(403);s.end('Access denied')}
 if(!host||r.headers.host!==host||Date.now()>=end||!/^\/(?!\/)/.test(r.url))return deny()
 if(r.url==='/enter'&&r.method==='GET'){
 s.setHeader('Content-Type','text/html; charset=utf-8')
 return s.end(`<!doctype html><meta name="viewport" content="width=device-width"><p>Проверяем доступ…</p><script>const k=location.hash.slice(1);history.replaceState(null,'','/enter');fetch('/enter',{method:'POST',headers:{'X-Key':k}}).then(r=>{if(r.ok)location.replace('/');else document.querySelector('p').textContent='Откройте полную ссылку из QR-кода.'})</script>`)
 }
 if(r.url==='/enter'&&r.method==='POST'&&r.headers['x-key']===key){
 s.setHeader('Set-Cookie','__Host-gate='+cookie+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+Math.floor((end-Date.now())/1000))
 s.writeHead(204);return s.end()
 }
 const cookies=(r.headers.cookie||'').split(/;\s*/)
 if(!cookies.includes('__Host-gate='+cookie))return deny()
 const headers={host:'localhost:8080',cookie:cookies.filter(c=>c.startsWith('PHPSESSID=')).join('; ')}
 for(const k of ['content-length','content-type','accept','range','user-agent'])if(r.headers[k])headers[k]=r.headers[k]
 const q=http.request({hostname:'::1',port:8080,path:r.url,method:r.method,headers},p=>{
 for(const k of ['content-type','content-length','content-disposition','location','content-range'])if(p.headers[k])s.setHeader(k,p.headers[k])
 if(p.headers['set-cookie'])s.setHeader('set-cookie',p.headers['set-cookie'].map(c=>c+'; Secure; HttpOnly; SameSite=Lax'))
  const asset=r.url.startsWith('/assets/') && p.statusCode===200
 if(asset)s.setHeader('Cache-Control','private, max-age=1800')
 if(asset && /\.(css|js)(\?|$)/.test(r.url) && /\b(gzip|br)\b/.test(r.headers['accept-encoding']||'')){
 const z=require('node:zlib'),br=/\bbr\b/.test(r.headers['accept-encoding'])
 s.removeHeader('Content-Length');s.setHeader('Vary','Accept-Encoding');s.setHeader('Content-Encoding',br?'br':'gzip')
 p.pipe(br?z.createBrotliCompress({params:{[z.constants.BROTLI_PARAM_QUALITY]:6}}):z.createGzip()).pipe(s)
 }else{s.writeHead(p.statusCode);p.pipe(s)}
 })
 q.on('error',()=>{s.writeHead(502);s.end()});r.pipe(q)
})
server.listen(0,'127.0.0.1',()=>{
 tunnel=spawn('C:/Windows/System32/OpenSSH/ssh.exe',['-F','none','-T','-o','UserKnownHostsFile=lhr_known_hosts','-o','StrictHostKeyChecking=yes','-o','HostKeyAlgorithms=ssh-ed25519','-o','IdentityAgent=none','-o','IdentityFile=none','-o','PubkeyAuthentication=no','-o','BatchMode=yes','-o','ServerAliveInterval=15','-o','ExitOnForwardFailure=yes','-R','80:127.0.0.1:'+server.address().port,'nokey@localhost.run'],{windowsHide:true})
 end=Date.parse('2026-12-17T10:59:45Z')
 setTimeout(()=>{tunnel.kill();process.exit()},end-Date.now())
 for(const stream of [tunnel.stdout,tunnel.stderr])stream.on('data',b=>{
 fs.appendFileSync('fast.log',b)
 const m=String(b).match(/https:\/\/([a-z0-9-]+\.(?:app\.lhr\.life|lhr\.life|localhost\.run|localhost\.site|lhr\.rocks))/)
 if(m&&m[1]!==host&&!m[1].startsWith('admin.')){
 host=m[1]
 fs.writeFileSync('fast.json',JSON.stringify({url:m[0]+'/enter#'+key,end:new Date(end).toISOString(),pid:process.pid}))
 }
 })
 tunnel.on('exit',()=>process.exit())
})
process.on('exit',()=>{if(tunnel)tunnel.kill()})



