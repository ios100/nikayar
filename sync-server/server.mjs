import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scrypt as scryptCallback,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseWorkspace} from '../src/domain.ts';
const scrypt=promisify(scryptCallback);
const digest=token=>createHash('sha256').update(token).digest('hex');
export function createSyncServer({database=resolve(import.meta.dirname,'data/sync.sqlite3'),allowRegistration=true,rateLimit=20}={}){
 mkdirSync(dirname(database),{recursive:true});const db=new DatabaseSync(database);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,salt TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS workspaces(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,revision INTEGER NOT NULL,document TEXT NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS history(user_id TEXT NOT NULL,revision INTEGER NOT NULL,document TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,revision));`);
 const rates=new Map();
 const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",'Access-Control-Allow-Origin':'http://127.0.0.1:1420','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'});res.end(JSON.stringify(body));};
 const readBody=async req=>{let length=0;const chunks=[];for await(const chunk of req){length+=chunk.length;if(length>33*1024*1024){const error=new Error('Request too large');error.status=413;throw error;}chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{const error=new Error('Invalid JSON');error.status=400;throw error;}};
 const server=http.createServer(async(req,res)=>{try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method==='OPTIONS')return json(res,204,{});
  if(path==='/health'&&req.method==='GET')return json(res,200,{status:'ok',service:'nikayar-sync',version:1});
  if(['/v1/register','/v1/login'].includes(path)&&req.method==='POST'){
   const key=req.socket.remoteAddress||'unknown';const now=Date.now();let rate=rates.get(key);if(!rate||now-rate.start>60000)rate={start:now,count:0};rate.count++;rates.set(key,rate);if(rate.count>rateLimit)return json(res,429,{error:'Too many attempts. Try again in one minute.'});
   const body=await readBody(req);const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';const password=body.password;
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=='string'||password.length<10||password.length>1024)return json(res,400,{error:'Valid email and a password of 10–1024 characters are required.'});
   let user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
   if(path==='/v1/register'){
    if(!allowRegistration)return json(res,403,{error:'Registration is disabled.'});
    if(user)return json(res,409,{error:'An account with this email already exists.'});
    const salt=randomBytes(16).toString('hex');const passwordHash=(await scrypt(password,salt,64)).toString('hex');const id=randomBytes(16).toString('hex');
    try{db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,email,passwordHash,salt,now);}catch{return json(res,409,{error:'An account with this email already exists.'});}
    user={id,email};
   }else{
    const actual=await scrypt(password,user?.salt||'a-fixed-dummy-salt',64);const expected=user?Buffer.from(user.password,'hex'):Buffer.alloc(64);if(!user||!timingSafeEqual(actual,expected))return json(res,401,{error:'Email or password is incorrect.'});
   }
   const token=randomBytes(32).toString('base64url');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),user.id,now+30*86400000);return json(res,path==='/v1/register'?201:200,{email,token});
  }
  const token=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  const session=token?db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires_at>?').get(digest(token),Date.now()):null;
  if(!session)return json(res,401,{error:'Sign in required.'});
  if(path==='/v1/logout'&&req.method==='POST'){db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));return json(res,200,{ok:true});}
  if(path==='/v1/workspace'&&req.method==='GET'){const row=db.prepare('SELECT revision,document FROM workspaces WHERE user_id=?').get(session.user_id);return json(res,200,row?{revision:row.revision,document:JSON.parse(row.document)}:{revision:0,document:null});}
  if(path==='/v1/workspace'&&req.method==='PUT'){
   const body=await readBody(req);if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)return json(res,400,{error:'expectedRevision is required.'});
   let document;try{document=parseWorkspace(body.document);}catch(e){return json(res,400,{error:e.message});}
   db.exec('BEGIN IMMEDIATE');try{
    const row=db.prepare('SELECT revision,document FROM workspaces WHERE user_id=?').get(session.user_id);const revision=row?.revision||0;
    if(revision!==body.expectedRevision){db.exec('ROLLBACK');return json(res,409,{error:'Workspace changed on another device.',revision});}
    if(row)db.prepare('INSERT OR IGNORE INTO history VALUES(?,?,?,?)').run(session.user_id,revision,row.document,Date.now());
    db.prepare('INSERT INTO workspaces VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,document=excluded.document,updated_at=excluded.updated_at').run(session.user_id,revision+1,JSON.stringify(document),Date.now());
    db.prepare('DELETE FROM history WHERE user_id=? AND revision<?').run(session.user_id,revision-50);db.exec('COMMIT');return json(res,200,{revision:revision+1});
   }catch(e){db.exec('ROLLBACK');throw e;}
  }
  json(res,404,{error:'Not found.'});
 }catch(e){json(res,e.status||500,{error:e.status?e.message:'Server error.'});}});
 server.requestTimeout=30000;server.headersTimeout=10000;
 const cleanup=setInterval(()=>{rates.clear();db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());},60000);cleanup.unref();
 server.on('close',()=>{clearInterval(cleanup);db.close();});return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const host=process.env.NIKAYAR_SYNC_HOST||'127.0.0.1';const port=Number(process.env.NIKAYAR_SYNC_PORT||8787);const database=process.env.NIKAYAR_SYNC_DB||resolve(import.meta.dirname,'data/sync.sqlite3');
 const server=createSyncServer({database,allowRegistration:process.env.NIKAYAR_ALLOW_REGISTRATION!=='false'});server.listen(port,host,()=>console.log(`Nikayar sync listening at http://${host}:${port}`));
 process.on('SIGINT',()=>server.close());process.on('SIGTERM',()=>server.close());
}
