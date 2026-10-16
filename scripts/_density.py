import os, re, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIM = {'view','text','image','video','scroll-view','swiper','swiper-item','button',
        'navigator','block','icon','input','textarea','form','label','rich-text',
        'web-view','map','canvas','cover-view','cover-image','slot','template',
        'import','include','movable-view','movable-area','picker','picker-view'}
TAG = re.compile(r'<([a-zA-Z][\w-]*)')
TEXT = re.compile(r'<text\b')

rows=[]
for f in sorted(glob.glob(os.path.join(ROOT,'pages','**','index.wxml'),recursive=True)+
                glob.glob(os.path.join(ROOT,'package-specs','**','index.wxml'),recursive=True)):
    rel=os.path.relpath(f,ROOT).replace('\\','/')
    src=open(f,encoding='utf-8').read()
    tags=TAG.findall(src)
    custom=[t for t in tags if t not in PRIM and not t.startswith('wx:')]
    from collections import Counter
    cc=Counter(custom)
    paperrow=cc.get('paper-row',0)
    ntext=len(TEXT.findall(src))
    nl=src.count('\n')+1
    rows.append((rel,nl,len(tags),len(custom),paperrow,ntext,cc))

rows.sort()
print(f"{'page':38} {'ln':>4} {'tags':>5} {'cust':>5} {'prow':>5} {'text':>5}  custom components")
for rel,nl,nt,nc,pr,ntx,cc in rows:
    top=', '.join(f'{k}:{v}' for k,v in cc.most_common(8))
    print(f"{rel:38} {nl:4} {nt:5} {nc:5} {pr:5} {ntx:5}  {top}")
