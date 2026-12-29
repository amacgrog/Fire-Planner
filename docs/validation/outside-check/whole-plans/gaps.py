# What a gap is made of. python3 gaps.py <owl.json> <ours.json> [<ours with ALIGN=...>.json ...]: the end balance of each file against Owl, in
# percent (at Owl's last year when a plan runs out), then every year with $100 or more between Owl and the LAST file: tax, Medicare and
# insurance, required withdrawals (ours less Owl's).
import json,os,sys
o,*F=[json.load(open(f)) for f in sys.argv[1:]]
print('plan'.ljust(13),*[os.path.basename(f)[:-5][:11].rjust(11) for f in sys.argv[2:]])
K=[k for k in F[0] if o.get(k,{}).get('rows')]
for k in K:
    n=len(o[k]['rows']);print(k.ljust(13),*[f"{100*(f[k]['rows'][n-1]['total']/o[k]['rows'][-1]['total']-1):+11.2f}" for f in F])
for k in K:
    print(k)
    for q in('tax','health','rmd'):
        d=[(x['age'],x[q]-y[q]) for x,y in zip(F[-1][k]['rows'],o[k]['rows'])];print('  ',q,*[f'{a}:{v:+.0f}' for a,v in d if abs(v)>=100])
