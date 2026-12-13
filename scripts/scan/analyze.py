# Totals only: no address is printed.
import json, collections
E=[o for o in json.load(open('escrows.json')) if o.get('escrow')]
def roles(e):
    r=e['escrow']['roles']
    res = r.get('dispute_resolvers') or ([r['dispute_resolver']] if r.get('dispute_resolver') else [])
    appr = r.get('approvers') or ([r['approver']] if r.get('approver') else [])
    sp = r.get('service_providers') or ([r['service_provider']] if r.get('service_provider') else [])
    return dict(res=res, appr=appr, sp=sp, plat=r.get('platform_address') or r.get('platform'), rel=r.get('release_signers') or [r.get('release_signer')], recv=r.get('receiver'), admin=r.get('admin'))
def amt(e):
    es=e['escrow']
    if 'amount' in es: return int(es['amount'])
    return sum(int(m.get('amount',0)) for m in es.get('milestones',[]))
kinds=collections.Counter(); rows=[]
for o in E:
    R=roles(o); es=o['escrow']
    kind = 'v2' if 'dispute_resolvers' in es['roles'] else ('multi' if any('amount' in m for m in es.get('milestones',[])) else 'single-v1')
    kinds[kind]+=1
    selfie = len(set(R['appr']+R['sp']))==1 and set(R['appr'])==set(R['sp'])
    rows.append(dict(id=o['id'], kind=kind, R=R, amount=amt(o), bal=int(o.get('balance') or 0), selfie=selfie, token=es['trustline']['address'], title=es.get('title','')))
print('kinds', dict(kinds))
real=[r for r in rows if not r['selfie']]
print('escrows', len(rows), 'with distinct client and provider', len(real))
one=[r for r in real if len(r['res'] if 'res' in r else r['R']['res'])==1]
print('single resolver key', len([r for r in real if len(r['R']['res'])==1]), 'multi', len([r for r in real if len(r['R']['res'])>1]), 'none', len([r for r in real if len(r['R']['res'])==0]))
same_plat=[r for r in real if r['R']['plat'] in r['R']['res']]
same_sp=[r for r in real if set(r['R']['sp'])&set(r['R']['res'])]
same_ap=[r for r in real if set(r['R']['appr'])&set(r['R']['res'])]
print('resolver is the platform', len(same_plat), '| resolver is the service provider (payee)', len(same_sp), '| resolver is the approver/client', len(same_ap))
USDC='CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75'
def usd(x): return x/1e7
tok=collections.Counter(r['token'] for r in real); print('tokens', tok.most_common(4))
tot=sum(r['amount'] for r in real if r['token']==USDC); held=sum(r['bal'] for r in real if r['token']==USDC)
print('USDC amount across real escrows', usd(tot), 'held now', usd(held))
byres=collections.defaultdict(int)
for r in real:
    for k in r['R']['res']: byres[k]+=1
print('distinct resolver keys', len(byres))
d=json.load(open('fee_ops_detail.json'))
disp=[o for o in d if o.get('fn') in ('resolve_dispute','resolve_milestone_dispute')]
print('fee payouts', len(d), '| disputes resolved', len(disp), 'on', len(set(o['contract'] for o in disp)), 'escrows')
