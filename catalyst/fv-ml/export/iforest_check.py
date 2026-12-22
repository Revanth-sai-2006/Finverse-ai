"""(a) Python feature matrix == JS feature matrix; (b) JS scoring of sklearn's exported trees == sklearn score_samples;
(c) JS-fit forest vs sklearn-fit forest on the same features: score correlation and outlier overlap."""
import json, sys, numpy as np, pandas as pd
sys.path.insert(0,"/workspace/work/finverse-ai/backend")
from sklearn.ensemble import IsolationForest
from app.ml.features import transactions_to_df
import app.ml.anomaly as A
J=json.load(open("/workspace/work/fv-ml/export/js_feats.json")); sets=json.load(open("/workspace/work/fv-ml/export/demo_sets.json"))
captured={}
orig=IsolationForest.fit
def fit(self,X,*a,**k):
    captured["X"]=np.array(X); return orig(self,X,*a,**k)
IsolationForest.fit=fit
out={}
for name in J:
    df=transactions_to_df(sets[name]["transactions"]); A.detect_anomalies(df)
    Xp=captured["X"]; Xj=np.array(J[name]["feats"])
    feat_diff=float(np.abs(Xp-Xj).max())
    m=IsolationForest(n_estimators=200,contamination=0.03,random_state=42).fit(Xp)
    trees=[{"left":e.tree_.children_left.tolist(),"right":e.tree_.children_right.tolist(),"feature":[int(f) for f in e.tree_.feature],"threshold":e.tree_.threshold.tolist(),"n":e.tree_.n_node_samples.tolist(),"feats":[int(f) for f in fs]} for e,fs in zip(m.estimators_,m.estimators_features_)]
    out[name]={"feat_max_abs_diff":feat_diff,"trees":trees,"max_samples":int(m.max_samples_),"sk_ss":m.score_samples(Xp).tolist(),"offset":float(m.offset_),"sk_pred":m.predict(Xp).tolist(),"X":Xp.tolist()}
    print(name,"feature max |py-js|",feat_diff, "max_samples",m.max_samples_)
json.dump(out,open("/workspace/work/fv-ml/export/sk_forest.json","w"))
