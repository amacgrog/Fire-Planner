# shared: split 'two' households into two returns
def returns(hh):
    out=[]
    for i,h in enumerate(hh):
        if h['st']!='two': out.append((i,h['st'],[ (h['ageA'],h['wageA'],h['pensionA'],h['ssA'],h['seA']) ]+([(h['ageB'],h['wageB'],h['pensionB'],h['ssB'],h['seB'])] if h['st']=='mfj' else []),h['trad'],h['gain'],h['qdiv'],h['int'],h['kids'],h['ptax'],h['mort'],h['med']))
        else:
            k=h['kids']
            for w,ks in (('A',k),('B',[])):
                out.append((i,'hoh' if ks else 'single',[(h['age'+w],h['wage'+w],h['pension'+w],h['ss'+w],h['se'+w])],h['trad']/2,h['gain']/2,h['qdiv']/2,h['int']/2,ks,h['ptax']/2,h['mort']/2,h['med']/2))
    return out
