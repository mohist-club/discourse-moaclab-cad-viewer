#!/usr/bin/env python3
# 从 Matrix Zou 的键帽资料站（https://github.com/matrixzj/matrixzj.github.io ，CC BY-NC-ND 4.0）提取 GMK 套装色号，
# 生成 src/kb-render/gmk-matrix.json。只取每套 Info 里「Color Codes」表的字母 / 修饰 / 点缀三行，
# 色号能换算成颜色的才收：GMK 色号（Matrix ColorCodes 表）、RAL Classic、RAL Design（本身就是 CIE LCh）、#hex。
# Pantone 色号按 Pantone 官网 color finder 公布的 sRGB 换算（社区整理：gist.github.com/jonmchan/5919468a189eaf036f134f963137ccb2；
# TCX 用 npm pantone-tcx（ISC））。两边都查不到的少数色号和 Matrix 表外的 GMK 色号写在下面 EXTRA 里，注明出处。
# 用法：python3 scripts/build-gmk-matrix.py <matrixzj.github.io 克隆目录> [<zz_all-books-all-colors.json> <pantone-tcx.cjs>]
import os,re,json,sys,math,collections
SRC=sys.argv[1];PJ=sys.argv[2] if len(sys.argv)>2 else None;PT=sys.argv[3] if len(sys.argv)>3 else None;REPO=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
D=os.path.join(SRC,'docs/gmk-keycaps')
sets=[];vals=collections.Counter();rowsN=collections.Counter();nocc=0
for f in sorted(os.listdir(D)):
    if not f.endswith('.md'):continue
    t=open(os.path.join(D,f),encoding='utf-8',errors='ignore').read()
    i=t.find('Color Codes')
    if i<0:nocc+=1;continue
    seg=t[i:i+3000].split('\n')
    rows=[]
    for l in seg[1:]:
        if l.startswith('##'):break
        if l.strip().startswith('|'):
            c=[x.strip() for x in l.strip().strip('|').split('|')]
            if len(c)>=3 and c[0] and not set(c[0])<=set(':- '):rows.append(c[:3])
    title=re.search(r'^title:\s*(.*)$',t,re.M).group(1).strip()
    dm=re.search(r'Designer:\s*(.*?)\s*$',t,re.M)
    sets.append((f,title,rows,dm.group(1).strip() if dm else ''))
    for r in rows:
        rowsN[r[0].lower()]+=1
        for v in r[1:3]:vals[v]+=1
R=REPO
ral=json.load(open(R+'/src/kb-render/ral-classic.json'))
GMK={c:h for c,h in (x.split(',') for x in "GE1,#ebd400 CV,#f8c200 N6,#e5a100 V2,#ee6900 MG1,#cb3d6e 3C,#c87e74 RO2,#dd1126 V1,#d02f1c P3,#bc251e RO1,#8d242f DY,#5d437e TU2,#00a4a9 TU1,#00627a N5,#0084c2 V4,#00589f 3A,#7fa580 3B,#768e72 AE,#689b34 N7,#00773a BR1,#653c25 WS4,#eee2d0 WS1,#f7f2ea CP,#e1dbd1 GR1,#c5c7ca 2M,#c6c9c7 3K,#ccc6c0 T9,#c3c3ba L9,#d8d2c3 U9,#aca693 CB,#9b9284 BJ,#91867a 2B,#727474 CC,#67635b N9,#393b3b CR,#171718".split())}
import math
def lch_hex(L,C,H):
    a=C*math.cos(math.radians(H));b=C*math.sin(math.radians(H))
    fy=(L+16)/116;fx=fy+a/500;fz=fy-b/200
    f=lambda t:t**3 if t**3>0.008856 else (t-16/116)/7.787
    X,Y,Z=0.95047*f(fx),1.0*f(fy),1.08883*f(fz)
    r=3.2406*X-1.5372*Y-0.4986*Z;g=-0.9689*X+1.8758*Y+0.0415*Z;bb=0.0557*X-0.2040*Y+1.0570*Z
    gam=lambda u:max(0,min(1,12.92*u if u<=0.0031308 else 1.055*u**(1/2.4)-0.055))
    return '#'+''.join('%02x'%round(gam(u)*255) for u in (r,g,bb))
PAN={}
if PJ:   # Pantone 官网 color finder 数据：先收 Coated，同号缺 C 时用 U 兜底
    t=open(PJ).read()
    for k,r,g,b in re.findall(r'"code": "([^"]+)",\s*"name": [^,]*,\s*"rgb": \{\s*"r": (\d+),\s*"g": (\d+),\s*"b": (\d+)',t):
        PAN[k.upper()]='#%02x%02x%02x'%(int(r),int(g),int(b))
if PT:
    for h,c in re.findall(r'hex:"(#[0-9A-Fa-f]{6})",tcx:"([\d-]+)"',open(PT).read()):PAN[c+' TCX']=h.lower()
# 补充色值：Pantone 查 colorxs.com（Pantone 近似 sRGB），其余由各套 Matrix 资料图（色卡/渲染图）取样，均为近似
EXTRA={
 'P 4019 C':'#c2a84d','P 4280 C':'#252a36','P 4160 C':'#014860','P 4230 C':'#59534c','P 802 C':'#44d62c','P GREEN 0921 C':'#9de7d7',
 # 以下由资料图取样（文件名为 Matrix 仓库 assets/images/gmk-keycaps/ 下的路径）
 'P 4140 C':'#393d47',        # apollo/color.png 色卡
 'P 4191 C':'#94a59e',        # November-Fog/0.png 色卡
 'P 9481 C':'#cfeef0',        # rainyday/color.jpg 实物色卡照片，按纸白校正
 'WS2':'#f1f1ee',             # Monochrome-R2 kits_pics/base.png 色块为纯白，取中性亮白
 'GR4':'#5f686c',             # honeywell&co./kits_pics/honeywell.png
 'GR11':'#a8a6a2','GR9':'#636e6f','TUS':'#79c5af',   # hyperfuseoriginsr2/kits_pics/base.png（资料写 TUS，图上是 TU5）
 'BL2':'#abc6dc','BL3':'#293649','OR2':'#ea4221',    # Yuri-R2/kits_pics/base.png
 'BV':'#1c1a17',              # Norse/kits_pics/base.png
 'UN0001':'#f4f4f2',          # electricbluegaloomod&escapepack 白字
 'SP ABS VV':'#234830',       # nucleardata/kits_pics/base.png（SP 色号，GMK 代做）
 'CUSTOM PANTONE':'#55ccbe',  # Electric/kits_pics/base.jpg
 'SP COLORCODES VBV':'#63d0bc','RAL ?':'#161616',     # delta/kits_pics/base.jpg
 '19-03272':'#e47376',        # bentor2/kits_pics/revival-base.jpg
 'RAL 3029':'RAL 3028',       # Slasher/0.png 色卡写的是 RAL 3028，资料表笔误
}
def _d(h,l,c):return lch_hex(l,c,h)
# 资料表和渲染图对不上、或格子留空的套装，按 kits_pics 渲染图整套指定（近似）
OVR={
 'Civilizations':{'baseBg':'WS1','baseLeg':'#aa8245','modBg':'WS1','modLeg':'#aa8245','accBg':'#aa8245','accLeg':'WS1'},
 'Fuyu':{'baseBg':'WS1','baseLeg':_d(250,70,20),'modBg':'WS1','modLeg':_d(250,70,20),'accBg':_d(250,70,20),'accLeg':'WS1'},
 'Finer Things':{'baseBg':'#74c9b8','baseLeg':'#f1f1ee','modBg':'#74c9b8','modLeg':'#f1f1ee','accBg':'#f1f1ee','accLeg':'#74c9b8'},
 'Tiramisu':{'baseBg':_d(75,90,10),'baseLeg':'#7e5343','modBg':'#7e5343','modLeg':_d(75,90,10),'accBg':'#cc9c6e','accLeg':_d(75,90,10)},
}
def pantone(v):
    v=re.sub(r'^(?:PANTONE|Pantone)\s*','',v.strip());v=re.sub(r'^PQ-','',v,flags=re.I).strip()
    v=re.sub(r'<.*$','',v).strip()
    m=re.fullmatch(r'(\d{2}-\d{4})\s*(?:TCX|TPX|TPG)?',v,re.I)
    if m:return PAN.get(m.group(1)+' TCX') or EXTRA.get('P '+m.group(1))
    v=re.sub(r'([A-Za-z])(\d)',r'\1 \2',v)
    v=re.sub(r'[\s-]*([CcUu])$',lambda x:' '+x.group(1).upper(),v)
    if not re.search(r' [CU]$',v):v+=' C'
    v=re.sub(r'(?i)^cool gray\s*(\d+)',r'COOL GRAY \1',v).upper()
    return EXTRA.get('P '+v) or PAN.get(v) or PAN.get(v[:-2]+' U')
def code1(v):
    v=v.strip().strip('*').strip()
    m=re.search(r'RAL\s*(\d{3})\s+(\d{2})\s+(\d{2})',v,re.I)   # RAL Design 色号本身就是 CIE LCh：色相 明度 彩度
    if m:return lch_hex(int(m.group(2)),int(m.group(3)),int(m.group(1)))
    if re.match(r'(?i)pantone|PQ-',v) or re.fullmatch(r'\d{3,4}\s*-?[CcUu]',v):
        m=re.fullmatch(r'(?i)(?:pantone\s*)?(\d{4})(?:-P)?',v)
        if m and m.group(1)=='7024':return 'RAL 7024'   # Matrix 把 NTD 的 RAL 7024 写成了 Pantone
        return pantone(v)
    v=re.sub(r'^GMK\s*','',v,flags=re.I).strip()
    if not v:return None
    if re.fullmatch(r'#?[0-9a-fA-F]{6}',v):return '#'+v.lstrip('#').lower()
    m=re.match(r'RAL\s*(\d{4})\b',v,re.I)
    if v.upper() in EXTRA:return EXTRA[v.upper()]
    if m and m.group(1) in ral:return 'RAL '+m.group(1)
    if m and 'RAL '+m.group(1) in EXTRA:return EXTRA['RAL '+m.group(1)]
    if v.upper() in GMK:return v.upper()
    if v.upper() in EXTRA:return EXTRA[v.upper()]
    if re.fullmatch(r'\d{2}-\d{4}\w*',v):return pantone(v)
    return None
def code(v):   # 一格写了多个色号（A/B、A or B）时取第一个能认出的
    for part in re.split(r'\s*(?:/| or |、|,)\s*',v.replace('(',' ').replace(')',' / ')):
        if part.strip():
            c=code1(part)
            if c:return c
    return None
def role(n):
    n=n.lower()
    if re.match(r'mod',n):return 'mod'
    if re.search(r'accent|novelt|highlight',n):return 'acc'
    if re.search(r'mod',n):return 'mod'
    if re.search(r'alpha|base|main|letter|shell|light',n):return 'base'
    return None
out=[];skip=[];unk=collections.Counter()
for f,title,rows,designer in sets:
    if len(title.strip())<2:skip.append((title,'标题不完整'));continue   # a.md 是没写完的页面
    key=re.sub(r'\s+[^\x00-\x7f].*$','',title.strip())
    if key in OVR:
        out.append({'type':'moaclab-keycaps','version':1,'name':'GMK '+re.sub(r'\s+',' ',title.strip()),'profile':'cherry','colors':OVR[key],'accent':'Esc, Enter','alpha':'','legend':'gmk','designer':designer,'source':'matrix'});continue
    if not rows:skip.append((title,'没有色号表'));continue
    got={}
    for r in rows:
        k=role(r[0])
        if not k or k in got:continue
        got[k]=(code(r[1]),code(r[2]),r)
    if 'base' not in got:   # 第一行就是主色（如 Shadow 只写 Base/Accents，或行名是套件名）
        r=rows[0];got['base']=(code(r[1]),code(r[2]),r)
    if 'mod' not in got:got['mod']=got['base']   # 没写修饰行：修饰和字母同色
    need=[got['base'][0],got['base'][1],got['mod'][0],got['mod'][1]]
    if None in need:
        raw=[got['base'][2][1],got['base'][2][2],got['mod'][2][1],got['mod'][2][2]]
        for x,c in zip(raw,need):
            if c is None:unk[x]+=1
        skip.append((title,'色号认不出：'+' | '.join(raw)));continue
    acc=got.get('acc') if got.get('acc') and None not in got['acc'][:2] else None
    c={'baseBg':need[0],'baseLeg':need[1],'modBg':need[2],'modLeg':need[3],'accBg':acc[0] if acc else need[2],'accLeg':acc[1] if acc else need[3]}
    out.append({'type':'moaclab-keycaps','version':1,'name':'GMK '+re.sub(r'\s+',' ',title.strip()),'profile':'cherry','colors':c,'accent':'Esc, Enter' if acc else '','alpha':'','legend':'gmk','designer':designer,'source':'matrix'})
out.sort(key=lambda x:x['name'].lower())
json.dump({'source':'https://matrixzj.github.io/docs/gmk-keycaps/ (github.com/matrixzj/matrixzj.github.io)','license':'CC BY-NC-ND 4.0','copyright':'Copyright (c) Matrix Zou','note':'色号取自各套 Info 的 Color Codes 表；点缀键默认 Esc、Enter（资料没写哪些键是点缀）','sets':out},open(os.path.join(REPO,'src/kb-render/gmk-matrix.json'),'w'),ensure_ascii=False,separators=(',',':'))
print('收录',len(out),'套；跳过',len(skip),'套')
for t,why in skip:print('  跳过',t,'：',why)
print('认不出的色号：',unk.most_common())
