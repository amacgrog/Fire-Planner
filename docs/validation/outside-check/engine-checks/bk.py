import os,json,re,random
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../../src/shared/core/projection/historical-data.js')).read()
H=[tuple(float(v) for v in m.split(',')) for m in re.findall(r'^\s*\[(\d{4}, [^\]]+)\]',src,re.M)]
o=json.load(open('bk.json'))
def run(path,W,N,timing='end',B0=1e6):
    # independent bucket strategy written from the method card
    bond=min(B0,sum(W*1.025**q for q in range(N)));st=B0-bond;w=W;ok=True;inv=[]
    f={'end':0,'mid':.5,'start':1}[timing];infl=1
    for _,s,c,b,*_r in path:
        s/=100;b/=100;c/=100
        g=st*(1+s);h=bond*(1+b);need=w;ds=db=0
        if s<0:
            db=min(h,need);need-=db;ds=min(g,need);need-=ds
        else:
            ds=min(g,need);need-=ds;db=min(h,need);need-=db
        st=g-ds;bond=h-db
        if s>=0:
            m=min(max(0,N*w-bond),w,st);st-=m;bond+=m
        st=max(0,st-ds*s*f);bond=max(0,bond-db*b*f)
        if need>1: ok=False
        inv.append(st+bond);w*=1+c
    return ok,inv
for k,cy in o.items():
    if k in('mc','seeds'):continue
    by,sp,t=k.split('_');by=int(by);sp=float(sp);dis=[];mx=0;n=p=0
    for z in cy:
        i=int(z['s'])-1928;ok,inv=run(H[i:i+30],sp,by,t);pk=z['dep'] is None
        n+=ok;p+=pk
        if ok!=pk:dis.append(z['s'])
        if ok and pk: mx=max(mx,max(abs(a-b)/1e6 for a,b in zip(inv,z['inv'])))
    print(k,'mine',n,'planner',p,'of',len(cy),'disagree',dis,'max |diff|/1M',round(mx,4))
rng=random.Random(5)
def boot(L,mode):
    s=[]
    while len(s)<L:
        i=rng.randrange(94 if mode=='plan' else 98)
        s+=[H[(i+j)%98] for j in range(5)]
    return s[:L]
for k,m in o['mc'].items():
    by,sp=map(int,k.split('_'))
    for mode in('plan','circular'):
        R=[run(boot(30,mode),sp,by,'start') for _ in range(20000)];print('MC',k,mode,'mine',sum(r[0] for r in R)/20000,'planner(2000)',m['r'])
    # iid
print(o['seeds']);
