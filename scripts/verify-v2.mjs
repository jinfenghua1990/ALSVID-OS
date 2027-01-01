import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const npm=process.platform==='win32'?'npm.cmd':'npm';
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|HOME|USERPROFILE|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|LANG|LC_ALL|CI|APPDATA|LOCALAPPDATA|NPM_CONFIG_CACHE)$/i.test(k)));
Object.assign(env,{ALSVID_API_ORIGIN:'http://127.0.0.1:18089',SITE_ORIGINS:'http://127.0.0.1:18091',SITE_URL:'http://127.0.0.1:18091',NEXT_TELEMETRY_DISABLED:'1'});
function run(label,cmd,args,cwd){
 console.log('=== '+label+' ===');
 const p=spawnSync(cmd,args,{cwd,env,stdio:'inherit',shell:process.platform==='win32'&&cmd===npm});
 if(p.error||p.status!==0){console.error('FAIL '+label);process.exit(1)}
 console.log('PASS '+label);
}
// 兼容两种目录布局：本地工作区用 server/client/storefront，云端 monorepo 用 apps/*
const exists=(p)=>{try{readdirSync(path.join(root,p));return true}catch{return false}};
const api=path.join(root,exists('server')?'server':'apps/admin-api');
const web=path.join(root,exists('client')?'client':'apps/admin-web');
const shop=path.join(root,exists('storefront')?'storefront':'apps/storefront');
if(process.argv.includes('--install')) for(const dir of [api,web,shop]) run('安装 '+path.basename(dir),npm,['ci','--no-audit','--no-fund'],dir);
for(const f of readdirSync(api).filter(f=>f.endsWith('.js')).sort()) run('语法 '+f,process.execPath,['--check',f],api);
run('CX23 备份配置语法',process.execPath,['--check',path.join(root,'scripts/cx23/preflight-config.js')],root);
for(const f of readdirSync(path.join(root,'scripts/cx23')).filter(f=>f.endsWith('.sh')).sort()) {
 run('Shell 语法 '+f,'bash',['-n',path.join('scripts','cx23',f)],root);
}
run('备份状态 Python 语法','python3',['-c',`import pathlib; p=pathlib.Path(r'${path.join(root,'scripts/cx23/record-backup-state.py')}'); compile(p.read_text(encoding='utf-8'), str(p), 'exec')`],root);
run('备份状态版本与历史保护测试','bash',['scripts/cx23/test-backup-state.sh'],root);
run('磁盘防满工具测试','bash',['scripts/cx23/test-disk-tools.sh'],root);
run('管理后台构建',npm,['run','build'],web);
run('管理后台单测',process.execPath,['--test',...readdirSync(path.join(web,'test')).filter(f=>f.endsWith('.test.js')).map(f=>path.join('test',f))],web);
run('商城 TypeScript',process.execPath,['node_modules/typescript/bin/tsc','--noEmit'],shop);
run('商城构建',npm,['run','build'],shop);
const storefrontTests=path.join(shop,'test');
if(exists(path.relative(root,storefrontTests)) && readdirSync(storefrontTests).some(f=>f.endsWith('.test.mjs'))) run('商城单测',process.execPath,['--experimental-strip-types','--test',...readdirSync(storefrontTests).filter(f=>f.endsWith('.test.mjs')).map(f=>path.join('test',f))],shop);
// WEB-017 validates actual build artifacts; build before running the acceptance suite.
run('API 无数据库单测',npm,['test'],api);
console.log('静态/单元/构建检查通过；数据库单测按配置跳过；未执行真实页面验收。');
