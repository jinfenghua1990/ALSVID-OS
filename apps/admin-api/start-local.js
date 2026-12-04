'use strict';
const {spawn}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
try {
  const file=path.join(__dirname,'.env.test.local');
  if (!process.env.TEST_DATABASE_URL && fs.existsSync(file)) process.loadEnvFile(file);
  const url=process.env.TEST_DATABASE_URL;
  process.env.ALSVID_TEST_MODE='1';
  require('./db-pool').assertApplicationDatabase(url);
  const distIndex = ['../admin-web/dist/index.html', '../client/dist/index.html'].find(rel => fs.existsSync(path.join(__dirname, rel)));
  if (!distIndex) throw new Error('请先构建管理后台');
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|HOME|USERPROFILE|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|LANG|LC_ALL)$/i.test(k)));
  const port=process.env.PORT||'18089';
  const storefrontOrigin=process.env.ALSVID_STOREFRONT_ORIGIN||'http://127.0.0.1:18091';
  Object.assign(env,{NODE_ENV:'test',ALSVID_TEST_MODE:'1',DATABASE_URL:url,TEST_DATABASE_URL:url,PORT:port,ALSVID_BIND_HOST:'127.0.0.1',ALSVID_STOREFRONT_ORIGIN:storefrontOrigin,ALSVID_STOREFRONT_PUBLIC_ORIGIN:process.env.ALSVID_STOREFRONT_PUBLIC_ORIGIN||storefrontOrigin,ALSVID_PREVIEW_SECRET:process.env.ALSVID_PREVIEW_SECRET||randomBytes(32).toString('hex'),ALSVID_REVALIDATE_TOKEN:process.env.ALSVID_REVALIDATE_TOKEN||randomBytes(32).toString('hex')});
  if (process.env.ALSVID_TEST_MEDIA_CONFIG) {
    const media=JSON.parse(fs.readFileSync(process.env.ALSVID_TEST_MEDIA_CONFIG,'utf8'));
    const origin = new URL(media.OBJECT_STORAGE_ENDPOINT);
    if (origin.protocol !== 'https:' || origin.hostname !== '127.0.0.1' || origin.pathname !== '/' || origin.username || origin.password || origin.search || origin.hash || media.OBJECT_STORAGE_BUCKET !== 'alsvid-test-media') {
      throw new Error('Test media must use a local HTTPS endpoint and the dedicated test bucket');
    }
    for (const key of ['OBJECT_STORAGE_ENDPOINT','OBJECT_STORAGE_BUCKET','OBJECT_STORAGE_ACCESS_KEY','OBJECT_STORAGE_SECRET_KEY','OBJECT_STORAGE_REGION','NODE_EXTRA_CA_CERTS']) {
      if (typeof media[key] !== 'string' || !media[key]) throw new Error('Test media configuration incomplete');
      env[key]=media[key];
    }
  }
  const child=spawn(process.execPath,['index.js'],{cwd:__dirname,env,stdio:'inherit'});
  for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>child.kill(sig));
  child.on('error',e=>{console.error(e.message);process.exitCode=1});
  child.on('exit',code=>{process.exitCode=code??1});
} catch(e){console.error(e.message);process.exitCode=1}
