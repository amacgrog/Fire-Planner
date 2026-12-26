import cmp
from cmp import rows
k=['set','st','ageA','ageB','wageA','wageB','pensionA','pensionB','trad','ssA','ssB','gain','qdiv','int','kids','ptax','mort','med','seA','seB']
am=[h for h in rows if h['amtP']>1]
print('AMT households',len(am),'within $1 of either',sum(min(abs(h['dt']),abs(h['dp']))<=1 for h in am), 'by status',{s:sum(h['st']==s for h in am) for s in('mfj','single','hoh','qss','two')})
b=[h for h in rows if min(abs(h['dt']),abs(h['dp']))>1]
print(len(b))
for h in b: print({x:h[x] for x in k if h[x]},'planner-TC',round(h['dt'],1),'planner-PE',round(h['dp'],1),'amt',round(h['amtT']),round(h['amtP']))
