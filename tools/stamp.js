/* Writes the list of app files and a version made from their contents into sw.js.
   node tools/stamp.js          update sw.js
   node tools/stamp.js --check  fail if sw.js is out of date */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),file=path.join(root,'sw.js');
const list=['index.html','manifest.webmanifest'];
for(const [dir,ok] of [['css',/\.css$/],['fonts',/\.(css|woff2)$/],['icons',/\.(png|svg)$/],['js',/\.js$/]])
  list.push(...fs.readdirSync(path.join(root,dir)).filter(f=>ok.test(f)).sort().map(f=>dir+'/'+f));
const old=fs.readFileSync(file,'utf8'),hash=crypto.createHash('sha256');
for(const f of list)hash.update(f+'\0').update(fs.readFileSync(path.join(root,f)));
hash.update(old.replace(/^var (VERSION|FILES)=.*$/gm,'')); // a change to sw.js itself is a new version too
const files=['./',...list.filter(f=>f!=='index.html')];
const next=old.replace(/^var VERSION=.*$/m,`var VERSION='${hash.digest('hex').slice(0,12)}';`).replace(/^var FILES=.*$/m,'var FILES='+JSON.stringify(files)+';');
if(process.argv.includes('--check')){if(next!==old){console.error('sw.js is out of date: run node tools/stamp.js');process.exit(1);}}
else fs.writeFileSync(file,next);
