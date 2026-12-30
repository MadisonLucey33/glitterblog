'use strict'
const fs=require('node:fs'),path=require('node:path'),hash=require('node:crypto')
const out='blog5-static'
const expected={
  "public/404.html": "cd45900cefe9ae0ddc09a9589a53cf73694d3b24ee593bdea9a4112a16c48635",
  "public/404/index.html": "cd45900cefe9ae0ddc09a9589a53cf73694d3b24ee593bdea9a4112a16c48635",
  "public/_next/data/diary-cfad658a0730c79c/category/seattle.json": "1ca574f1d418d8b5d9bb5115100002836116a48d3521f64c85938baecff8bf20",
  "public/_next/data/diary-cfad658a0730c79c/category/travel.json": "e37481885b900d699aa31f005a2ead3dd067c5b4a1eb6c4e49c268b6e6840690",
  "public/_next/data/diary-cfad658a0730c79c/index.json": "9485ccf1b3793fd0654b34c67f04deac48101a9ad2a54c15e53ee91a24582339",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-1.json": "1bc6cbdb7060d560b4b4e93f1b03d5568eb3ac007e805b09d5ccb1da9c18fdbf",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-10.json": "e806bbc2bc9aad59bb5ab3abe0def91e9962fb298de83b8fd18b255c3a3a3322",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-11.json": "8caca8b6744f673940bf06268b3da03b35af9da19949fde9f0228a904cf3fed1",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-12.json": "036000b5e0b6400fa24ff6f057148dc3c229fdab83969fdc293c0beb5f3319df",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-2.json": "4ae0c8214c0d3533e0e3ac0356702135e61835e5691811df575e12d4817cb5e9",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-3.json": "cc65dcd9abea842e7163444da89b51f5309432b6571875e7d2193c4593e2072d",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-4.json": "eae54a64e0f23ea15d7006e91f221cf2258735847533ddcb22079b7bfe613979",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-5.json": "f998ccbc70476de4fccbdd9f6032e9222eda800cd778f13d75cab844f8f5ee80",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-6.json": "a353d875fb342e6930803be1f277bebc743b1500c202071a57dc2ab7c24e56dc",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-7.json": "ecc822edb30f58ac5fc211191ebc657091c8cf34b807d680603a2a1ee55a0c90",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-8.json": "dd1715d53cf38922077dc2866bead355526b17397623b0fa9babae56cc585176",
  "public/_next/data/diary-cfad658a0730c79c/post/blog-9.json": "96e90d20f0d5207fcf361c8fbf3fbb6444a6527e154fdd5107f2540fb287ffe5",
  "public/_next/static/chunks/243-cfad658a0730c79c.js": "8242969dcf35dcad0c58ce9e733f759dd4a19de2392e1f9efab6c4a2443010ea",
  "public/_next/static/chunks/diary-nav-bcb2572938abb20a89d7.js": "bcb2572938abb20a89d7af855ddd70f47508ab04ff912a604d62a40acdd56d26",
  "public/_next/static/diary-cfad658a0730c79c/_diary-0d44c59004e695015a55.js": "0d44c59004e695015a5559d0861f6f81f74a55236a1503b334352deebb1bca6a",
  "public/analytics-notice.html": "f3f131406682e22302b1508cc8f248ce3c273a02b34841f4d37307603b18050d",
  "public/app.js": "c9792d2996fa7b37ad42e7ec47071821a850797c51b2ae7c0e00d2d6eea34734",
  "public/category/seattle/index.html": "e07f2c35655b6b1905816eb84457824459974c2a2a9f3577befea6da5063c5e5",
  "public/category/travel/index.html": "6e464ce61604f803de069ed8f659905b56ac210dd2ab48ebe84a55dc472dfce3",
  "public/diary-031e908814e1dee89b6b.css": "031e908814e1dee89b6b4425115023cdee9765e84ed06abf571a1ad12ebdd6b8",
  "public/diary-49adb484be5505cab1ea.js": "73ec4eafc5ebdaa007085ab262ead1f77ea9d1a409861582b99b27eb90e90443",
  "public/diary-pages.xml": "3c727dc9e8f7aac9211d8d2ae4b3d07985698b890b8b48305ac1aa8d817dfbb3",
  "public/diary-version.json": "6b3c685678e1a4a80d589f4a08939b56f575ad81bf558015b2616cedcf33b907",
  "public/index.html": "ccbecdf1c5c035b43410917e1067d24de71800aa0a405e5bd2c34b2fee110eb5",
  "public/journal.js": "0a0d13ef77ce4515d6e09d70475c02a3454cee7d0d9f749815beb502cb71065c",
  "public/post/blog-1/index.html": "bb60b02a634bd30ed0bd5cac63a0ead6e848e7a7beb9d85821b7c0f751923a11",
  "public/post/blog-10/index.html": "bd52a3d325ebf824d4d2496a8bbd764a2448dcadcbb37464660d2990f1c2b954",
  "public/post/blog-11/index.html": "8654bd9cca4a4122a8dc0a7d1d360ad3d74c03ef50d0b3b7ae6cb142ac414bdb",
  "public/post/blog-12/index.html": "fba2d8a0c65812e5517f76260421591ab98dcdd2a89f6e5deec7cdde5e503b15",
  "public/post/blog-2/index.html": "fba353c57e3e0eff231c0ee38724bf14b84ebf38804d5cb71fbd8655e8552563",
  "public/post/blog-3/index.html": "ed7cf8941326425d4ba315d55f05c499ea1834c654bdff2074e37a10bc3cbd94",
  "public/post/blog-4/index.html": "ab9d4afd9e2281992414f1fcdc2ddf9207eb0d7f463cf1d4fb6fa2d9d9fc4e9c",
  "public/post/blog-5/index.html": "6fc399fb9d67340fc7c33982824706accb594f60daae09b160b5ab7aa4d4179c",
  "public/post/blog-6/index.html": "aada5eee5b12defee10e5d7ba2ff9a975225dfe1e28a208c2ac29e73dc560fe7",
  "public/post/blog-7/index.html": "d8b69d849cdf826ed4ff58f87b8ed0b78920e038f51d78b47b59c02eb331151e",
  "public/post/blog-8/index.html": "e254af5c17013afea65ea44ba8235778bd8136ecfcaf297a19ea85c3eafcfa66",
  "public/post/blog-9/index.html": "2e504d8d8f05764761fe2a66ccf4273875f709726a129d1f8440dcf91be3b8be",
  "public/robots.txt": "d020d004061cffc329716b08351dcdc264937836ff5aa1d8f7644f79e688a879",
  "public/sitemap.xml": "5d01a17bb62bbf1d923e3b5f89317f34233c94268586e09bb5d809c714169532"
}
const skip=new Set(['public','api','vercel.json','diary.mjs'])
for(const [key,digest] of Object.entries(expected)){
  const src=path.join('public',key)
  if(!fs.existsSync(src)||hash.createHash('sha256').update(fs.readFileSync(src)).digest('hex')!==digest)throw Error('Blog5 expected the preview branch Blog4 copy at '+src+'. Check the branch and project root.')
}
for(const [key,digest] of Object.entries({"api/journal.js": "7ab2e27200abc8e488cd9f823285e24a7df5a67e388d6493f67c17d4366e3b3d", "api/post-map.js": "f195f1de981403be9d3978a9d976df1088e42c205f55a2a72737a108fc3350cb"})){
  if(hash.createHash('sha256').update(fs.readFileSync(key)).digest('hex')!==digest)throw Error('Missing Blog5 root API update at '+key)
}
fs.mkdirSync(out,{recursive:true})
for(const name of fs.readdirSync('public'))if(!skip.has(name))fs.cpSync(path.join('public',name),path.join(out,name),{recursive:true})
for(const key of Object.keys(expected)){
  const dst=path.join(out,path.relative('public',key))
  fs.mkdirSync(path.dirname(dst),{recursive:true})
  fs.copyFileSync(path.join('public',key),dst)
}
console.log('Blog5 compiled overlay verified',Object.keys(expected).length,'assets',JSON.parse(fs.readFileSync(out+'/diary-version.json')).version)
