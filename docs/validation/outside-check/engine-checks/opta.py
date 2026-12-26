import json
L=[json.loads(x) for x in open('opt.log') if x[0]=='{']
print(len(L))
late=lambda x:x if x else 999
def cmp(a,b,name):
    worse=[];better=0
    for o in L:
        A,B=o[a],o[b]
        if not A or not B: continue
        d=A['end']-B['end']
        if late(A['dep'])<late(B['dep']) or (A['dep']==B['dep'] and d<-2): worse.append((o['k'],d,A['dep'],B['dep']))
        if d>2: better+=1
    print(name,'better',better,'worse',worse)
cmp('auto','off','auto plan vs guard off');cmp('ap','auto','applied vs auto');cmp('off','none','conversions(no guard) vs none');cmp('auto','none','auto (guard on) vs no plan/no conversions')
print('gain claim vs rerun diff:',[(o['k'],o['gain'],o['ap']['end']-o['auto']['end'],o['used']) for o in L if o['ap']])
print('not used',[o['k'] for o in L if o['ap'] and not (o['used'] or {}).get('u')])
print('hist auto<off',[(o['k'],o['auto']['hist'],o['off']['hist']) for o in L if o['auto']['hist']<o['off']['hist']]);print('hist auto>off',[(o['k'],o['auto']['hist'],o['off']['hist']) for o in L if o['auto']['hist']>o['off']['hist']])
print('hist ap<auto',[(o['k'],o['ap']['hist'],o['auto']['hist']) for o in L if o['ap'] and o['ap']['hist']<o['auto']['hist']])
print('cost auto>off',[(o['k'],o['auto']['cost']-o['off']['cost'],o['auto']['end']-o['off']['end']) for o in L if o['auto']['cost']>o['off']['cost']+5000][:20])
print('spend changed',[(o['k'],o['auto']['spend']-o['off']['spend']) for o in L if abs(o['auto']['spend']-o['off']['spend'])>50])
