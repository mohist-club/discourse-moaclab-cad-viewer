// 把示例键盘图纸（STEP）转成键盘渲染页内置的示例网格 src/kb-render/sample-kb.json。
// 用法：node scripts/build-kb-sample.cjs <图纸.step> <occt-import-js.js> [名字]
// occt-import-js 用 tools 插件运行时里那份（v055），不进本仓库依赖。
// 只保留显示需要的：去掉三角面很多、厚 2 mm 左右的 PCB（被键帽和轴体挡住），其余零件原样保留，
// 坐标存 float32（量化成 int16 会让轴孔识别少认孔，见 PR 说明）、法线量化成 int8、索引按零件选 uint16 / uint32，base64 内嵌。
const fs=require('fs'),path=require('path');
const [step,occtJs,name]=process.argv.slice(2);
if(!step||!occtJs){console.error('用法：node scripts/build-kb-sample.cjs <图纸.step> <occt-import-js.js> [名字]');process.exit(1);}
const occt=require(path.resolve(occtJs));
function colourNames(buf){const t=buf.toString('latin1');const out=[];const re=/COLOUR_RGB\s*\(\s*'((?:[^']|'')*)'\s*,\s*([-\d.eE+]+)\s*,\s*([-\d.eE+]+)\s*,\s*([-\d.eE+]+)\s*\)/g;let m;
  const dec=x=>x.replace(/''/g,"'").replace(/\\X2\\((?:[0-9A-F]{4})+)\\X0\\/gi,(_,h)=>String.fromCharCode(...h.match(/.{4}/g).map(v=>parseInt(v,16)))).replace(/\\X\\([0-9A-F]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
  const lin=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
  while((m=re.exec(t)))out.push({name:dec(m[1]).trim(),c:[lin(+m[2]),lin(+m[3]),lin(+m[4])]});return out;}
const nameFor=(list,c)=>{let best=null,bd=.0004;for(const e of list){const d=(e.c[0]-c[0])**2+(e.c[1]-c[1])**2+(e.c[2]-c[2])**2;if(d<bd){bd=d;best=e.name;}}return best;};
occt({locateFile:f=>path.join(path.dirname(path.resolve(occtJs)),path.basename(occtJs).replace(/\.js$/,'.wasm'))}).then(oc=>{
  const buf=fs.readFileSync(step);const r=oc.ReadStepFile(new Uint8Array(buf),{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.0006,angularDeflection:.25});
  if(!r.success)throw new Error('STEP 转换失败');const cn=colourNames(buf);
  let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const m of r.meshes){const p=m.attributes.position.array;for(let j=0;j<p.length;j+=3)for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],p[j+a]);mx[a]=Math.max(mx[a],p[j+a]);}}
  const ctr=mn.map((v,a)=>(v+mx[a])/2);
  const chunks=[];let off=0;const parts=[];let dropped=0;
  const add=b=>{const pad=(4-(off%4))%4;if(pad){chunks.push(Buffer.alloc(pad));off+=pad;}const o=off;chunks.push(Buffer.from(b.buffer,b.byteOffset,b.byteLength));off+=b.byteLength;return o;};
  r.meshes.forEach((m,i)=>{const p=m.attributes.position.array,nt=m.index.array.length/3;
    let a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let j=0;j<p.length;j+=3)for(let k=0;k<3;k++){a[k]=Math.min(a[k],p[j+k]);b[k]=Math.max(b[k],p[j+k]);}const sz=b.map((v,k)=>v-a[k]).sort((x,y)=>x-y);
    if(!m.color&&nt>20000&&sz[0]<3){dropped+=nt;return;} // PCB
    const nv=p.length/3,q=Float32Array.from(p,(v,j)=>v-ctr[j%3]);
    const n=m.attributes.normal?m.attributes.normal.array:null,qn=new Int8Array(nv*3);if(n)for(let j=0;j<nv*3;j++)qn[j]=Math.round(n[j]*127);
    const ix=nv<65536?Uint16Array.from(m.index.array):Uint32Array.from(m.index.array);
    parts.push({name:m.name||('零件 '+(i+1)),color:m.color||null,mat:m.color?nameFor(cn,m.color):null,nv,nt,i32:ix instanceof Uint32Array,p:add(q),n:n?add(qn):-1,i:add(ix)});});
  const bin=Buffer.concat(chunks);const out={name:name||path.basename(step).replace(/\.[^.]+$/,''),parts,_bin:bin.toString('base64')};
  fs.writeFileSync(path.join(__dirname,'../src/kb-render/sample-kb.json'),JSON.stringify(out));
  console.log('零件',parts.length,'三角面',parts.reduce((s,p)=>s+p.nt,0),'去掉 PCB 三角面',dropped,'二进制',(bin.length/1024).toFixed(0)+' KB');});
