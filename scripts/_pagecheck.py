import os, re, glob, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TABPAGES = {'s01':0,'s03':1,'s04':2,'s06':3}

pages=[]
for f in sorted(glob.glob(os.path.join(ROOT,'pages','**','index.wxml'),recursive=True)+
                glob.glob(os.path.join(ROOT,'package-specs','**','index.wxml'),recursive=True)):
    rel=os.path.relpath(f,ROOT).replace('\\','/')
    sid=rel.split('/')[-2]
    d=os.path.dirname(f)
    wxml=open(f,encoding='utf-8').read()
    wx=os.path.join(d,'index.wxss')
    wxss=open(wx,encoding='utf-8').read() if os.path.exists(wx) else ''
    issues=[]

    # 1) 纸页根节点是否有撑满高度（100vh / fill-page）
    if 'bg-paper' in wxml:
        root=re.search(r'class="([^"]*bg-paper[^"]*)"',wxml)
        rootcls=root.group(1) if root else ''
        full = ('fill-page' in rootcls) or ('height: 100vh' in wxss) or ('height:100vh' in wxss)
        if not full:
            issues.append('纸页根未撑满(需 fill-page/100vh)')

    # 2) tab 页底部让位 tabBar（自定义 tabBar 约 111rpx + 安全区）
    if sid in TABPAGES:
        ok = ('130rpx' in wxss) or ('140rpx' in wxss) or ('150rpx' in wxss)
        if not ok:
            issues.append('tab页底部未让位 tabBar(缺 ~130rpx)')

    # 3) 纸页误用 dark 标题（白字浮奶油纸，看不清）
    if 'bg-paper' in wxml and re.search(r'dark\s*=\s*"\{\{?true',wxml):
        issues.append('纸页误用 dark 标题')

    # 4) 纸页仍用等权药丸 tab（应改 tabline 下划线型）
    #    此处只提示，不判错
    pages.append((rel,sid,issues))

print(f"{'page':40} verdict")
for rel,sid,issues in pages:
    v = '✅ OK' if not issues else '⚠ ' + '; '.join(issues)
    print(f"{rel:40} {v}")

tot=sum(1 for _,_,i in pages if i)
print(f"\n共 {len(pages)} 页，需注意 {tot} 页")
