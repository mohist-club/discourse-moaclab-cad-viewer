#!/usr/bin/env python3
# 从 Matrix Zou 的键帽资料站（https://github.com/matrixzj/matrixzj.github.io ，CC BY-NC-ND 4.0）提取 GMK 套装色号，
# 生成 src/kb-render/gmk-matrix.json。只取每套 Info 里「Color Codes」表的字母 / 修饰 / 点缀三行，
# 色号能换算成颜色的才收：GMK 色号（Matrix ColorCodes 表）、RAL Classic、RAL Design（本身就是 CIE LCh）、#hex。
# 用法：python3 scripts/build-gmk-matrix.py <matrixzj.github.io 克隆目录>
import os,re,json,sys,math,collections
SRC=sys.argv[1];REPO=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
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
def code(v):
    v=v.strip().split(' or ')[0].strip()
    m=re.search(r'RAL\s*(\d{3})\s+(\d{2})\s+(\d{2})',v,re.I)   # RAL Design 色号本身就是 CIE LCh：色相 明度 彩度
    if m:return lch_hex(int(m.group(2)),int(m.group(3)),int(m.group(1)))
    v=re.sub(r'^GMK\s*','',v,flags=re.I).strip()
    if not v:return None
    if re.fullmatch(r'#?[0-9a-fA-F]{6}',v):return '#'+v.lstrip('#').lower()
    m=re.fullmatch(r'(?:RAL|Pantone)\s*(\d{4})(?:-P)?',v,re.I)   # Matrix 偶有把 RAL 写成 Pantone（如 NTD 的 7024）
    if m and m.group(1) in ral and (v.upper().startswith('RAL') or v.endswith('7024')):return 'RAL '+m.group(1)
    if v.upper() in GMK:return v.upper()
    return None
role=lambda n:('base' if re.match(r'(base|alpha)',n) else 'mod' if re.match(r'mod',n) else 'acc' if re.match(r'.*accent',n) else None)
out=[];skip=[]
for f,title,rows,designer in sets:
    if not rows:continue
    got={}
    for r in rows:
        k=role(r[0].lower())
        if not k or k in got:continue
        got[k]=(code(r[1]),code(r[2]),r)
    if 'base' not in got or 'mod' not in got:skip.append((title,'缺字母或修饰行'));continue
    need=[got['base'][0],got['base'][1],got['mod'][0],got['mod'][1]]
    if None in need:skip.append((title,'色号认不出：'+'/'.join(x for x in [got['base'][2][1],got['base'][2][2],got['mod'][2][1],got['mod'][2][2]])));continue
    acc=got.get('acc') if got.get('acc') and None not in got['acc'][:2] else None
    c={'baseBg':need[0],'baseLeg':need[1],'modBg':need[2],'modLeg':need[3],'accBg':acc[0] if acc else need[2],'accLeg':acc[1] if acc else need[3]}
    out.append({'type':'moaclab-keycaps','version':1,'name':'GMK '+title.strip(),'profile':'cherry','colors':c,'accent':'Esc, Enter' if acc else '','alpha':'','legend':'gmk','designer':designer,'source':'matrix'})
out.sort(key=lambda x:x['name'].lower())
json.dump({'source':'https://matrixzj.github.io/docs/gmk-keycaps/ (github.com/matrixzj/matrixzj.github.io)','license':'CC BY-NC-ND 4.0','copyright':'Copyright (c) Matrix Zou','note':'色号取自各套 Info 的 Color Codes 表；点缀键默认 Esc、Enter（资料没写哪些键是点缀）','sets':out},open(os.path.join(REPO,'src/kb-render/gmk-matrix.json'),'w'),ensure_ascii=False,separators=(',',':'))
print('收录',len(out),'套；跳过',len(skip),'套')
for t,why in skip:print('  跳过',t,'：',why)
