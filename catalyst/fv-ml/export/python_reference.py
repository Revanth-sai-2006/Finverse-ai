"""Run the original Python models on the demo datasets and dump reference outputs."""
import os, sys, json, types
os.environ["TF_CPP_MIN_LOG_LEVEL"]="3"
sys.path.insert(0,"/workspace/work/finverse-ai/backend")
import numpy as np
from app.ml.forecast import forecast_flow_ratios
from app.ml.risk_model import assess_risk
from app.ml.anomaly import detect_anomalies
from app.ml.features import transactions_to_df
from sklearn.ensemble import IsolationForest
sets=json.load(open("/workspace/work/fv-ml/export/demo_sets.json"))
out={}
answer_sets=[dict(horizon=h,loss_reaction=l,knowledge=k,income_stability=s,experience=e,goal_priority=g) for h,l,k,s,e,g in [(2,2,2,3,2,2),(4,4,3,4,3,4),(1,1,1,2,1,1),(3,2,3,3,2,3),(4,3,2,2,4,3)]]
for name,d in sets.items():
    s=d["snapshot"]; ser=s["series"]
    ratios,method=forecast_flow_ratios(ser,12,"lstm")
    snap=types.SimpleNamespace(**{k:v for k,v in s.items() if k not in("series","categories")})
    risks=[assess_risk(a,snap) for a in answer_sets]
    df=transactions_to_df(d["transactions"])
    an=detect_anomalies(df)
    # exact IF scoring check: sklearn forest on this set's standardized features, trees exported
    out[name]={"ratios":ratios.tolist(),"method":method,"answers":answer_sets,
      "risk":[{"profile":r["profile"],"probabilities":r["probabilities"],"risk_score":r["risk_score"],"method":r["method"]} for r in risks],
      "anomalies":[{"id":int(r.id),"is_anomaly":bool(r.is_anomaly),"score":float(r.anomaly_score),"reason":(r.anomaly_reason if isinstance(r.anomaly_reason,str) else None),"z":float(r.z_score)} for r in an.itertuples()]}
    print(name,method,np.round(ratios,4)[:4],[r["profile"] for r in risks],int(an.is_anomaly.sum()))
json.dump(out,open("/workspace/work/fv-ml/export/python_reference.json","w"))
