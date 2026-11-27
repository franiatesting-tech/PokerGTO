"""Reproducible empirical rake audit. Does not claim official current tariff verification."""
from pathlib import Path
import json,hashlib,collections
root=Path(__file__).resolve().parents[1]
hands=json.loads((root/'src/initial-data.json').read_text())
def base(h): return h['gross']-h['bonus']-h['uncalled']
def round10(c): return (c+5)//10
out={'date':'2026-11-27','source':'Winamax TXT histories, 2026-11-15 through 2026-11-26 UTC','status':'inferred_from_complete_user_corpus_not_official_tariff','model':{'rate':.10,'taxable_base':'gross - known_promotion - unmatched_excess','rounding':'nearest cent, halves up','no_flop_no_drop':True,'NL10_cap_cents':250,'NL2_cap_cents':None},'stakes':{},'deviations':[]}
for bb in [2,10]:
 rows=[h for h in hands if h['bb']==bb];post=[h for h in rows if h['board']];pre=[h for h in rows if not h['board']]
 predicted=lambda h: 0 if not h['board'] else min(250,round10(base(h))) if bb==10 else round10(base(h))
 errors=[{'id':h['id'],'predicted':predicted(h),'observed':h['rake']}for h in rows if predicted(h)!=h['rake']]
 alt={}
 for label,fun in [('10pct_gross',lambda h:h['gross']),('10pct_gross_minus_uncalled',lambda h:h['gross']-h['uncalled']),('10pct_excluding_promo_and_uncalled',base)]:
  alt[label]={'round_half_up_mismatches':sum(round10(fun(h))!=h['rake'] for h in post),'floor_mismatches':sum(fun(h)//10!=h['rake'] for h in post),'ceil_mismatches':sum((fun(h)+9)//10!=h['rake'] for h in post)}
 out['stakes']['NL'+str(bb)]={'hands':len(rows),'postflop':len(post),'no_flop':len(pre),'no_flop_positive_rake':sum(h['rake']>0 for h in pre),'postflop_zero_rake':sum(h['rake']==0 for h in post),'promotional_hands':sum(h['bonus']>0 for h in rows),'postflop_promotional_hands':sum(h['bonus']>0 for h in post),'max_observed_rake_cents':max(h['rake']for h in rows),'max_observed_taxable_base_cents':max(base(h) for h in post),'seated_counts':dict(collections.Counter(len(h['seats'])for h in rows)),'exact_model_matches':len(rows)-len(errors),'errors':errors,'alternative_models':alt,'caps_binding_examples':[{'id':h['id'],'gross_cents':h['gross'],'bonus_cents':h['bonus'],'uncalled_cents':h['uncalled'],'taxable_base_cents':base(h),'observed_rake_cents':h['rake'],'seated':len(h['seats'])}for h in post if round10(base(h))>h['rake']]}
 out['deviations'].extend(errors)
out['all_matches']=not out['deviations'];out['total_hands']=len(hands)
archive=root.parent/'data/Winamax_historial_descifrado.zip'
if archive.exists():out['source_archive_sha256']=hashlib.sha256(archive.read_bytes()).hexdigest()
out['cap_identifiability']={'NL2_5_or_6':'not_reached','NL10_5':'not_reached_max_taxable2092c','NL10_6':'250c_three_binding_examples'}
out['preflop_allin_then_flop_count']=sum(any(a.get('allin')and a['street']=='preflop' for a in h['actions'])and bool(h['board'])for h in hands)
out['preflop_allin_then_flop_positive_rake']=sum(any(a.get('allin')and a['street']=='preflop' for a in h['actions'])and bool(h['board'])and h['rake']>0 for h in hands)
out['tie_half_cent_examples']=[{'id':h['id'],'taxable_base_cents':base(h),'rake_cents':h['rake']}for h in hands if h['board'] and base(h)%10==5 and round10(base(h))==h['rake']][:8]
(root/'docs/rake-audit.json').write_text(json.dumps(out,indent=2))
print(json.dumps(out,indent=2))
assert out['all_matches']
