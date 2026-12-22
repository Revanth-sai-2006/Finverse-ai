import json, numpy as np, sys
sys.path.insert(0,"/workspace/work/finverse-ai/backend")
from xgboost import XGBClassifier
from app.ml.risk_model import synthetic_dataset, MODEL_PATH
d=json.load(open(MODEL_PATH)); L=d["learner"]; g=L["gradient_booster"]["model"]
trees=[]
for t,cls in zip(g["trees"],g["tree_info"]):
    assert all(s==0 for s in t["split_type"])
    trees.append({"c":cls,"l":t["left_children"],"r":t["right_children"],"f":t["split_indices"],"t":t["split_conditions"],"d":t["default_left"]})
base=json.loads(L["learner_model_param"]["base_score"])
meta=json.load(open(str(MODEL_PATH).replace("risk_xgb.json","risk_xgb_meta.json")))
json.dump({"format":"finverse-xgb-v1","objective":L["objective"]["name"],"num_class":3,"base_score":base,"meta":meta,"trees":trees},open("/workspace/work/fv-ml/functions/finverse_ml/model/risk_xgb.json","w"),separators=(",",":"))
m=XGBClassifier(); m.load_model(str(MODEL_PATH))
X,_=synthetic_dataset(2000,seed=123)
rng=np.random.default_rng(1)
X=np.vstack([X, np.column_stack([rng.uniform(18,70,300),rng.uniform(0,200,300),rng.integers(0,6,300),rng.uniform(0,24,300),rng.uniform(0,0.8,300),rng.integers(1,5,(300,6))])])
P=m.predict_proba(X)
json.dump({"X":X.tolist(),"P":P.tolist()},open("/workspace/work/fv-ml/export/xgb_samples.json","w"))
print(len(trees), base, P[:2])
