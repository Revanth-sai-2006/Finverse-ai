import os, json, numpy as np
os.environ["TF_CPP_MIN_LOG_LEVEL"]="3"
import tensorflow as tf
m = tf.keras.models.load_model("/workspace/work/finverse-ai/backend/app/ml/artifacts/lstm_forecast.keras", compile=False)
layers=[]
for l in m.layers:
    c=l.get_config()
    info={"type":type(l).__name__,"name":l.name}
    if info["type"]=="LSTM":
        k,rk,b=l.get_weights(); info.update(units=c["units"],activation=c["activation"],recurrent_activation=c["recurrent_activation"],return_sequences=c["return_sequences"],kernel=k.round(9).tolist(),recurrent_kernel=rk.round(9).tolist(),bias=b.round(9).tolist())
    elif info["type"]=="Dense":
        k,b=l.get_weights(); info.update(units=c["units"],activation=c["activation"],kernel=k.round(9).tolist(),bias=b.round(9).tolist())
    layers.append(info); print(info["type"],{k:v for k,v in info.items() if k in("units","activation","recurrent_activation","return_sequences")})
meta=json.load(open("/workspace/work/finverse-ai/backend/app/ml/artifacts/lstm_forecast_meta.json"))
json.dump({"format":"finverse-lstm-v1","window":12,"features":meta["features"],"meta":meta,"layers":layers},open("/workspace/work/fv-ml/functions/finverse_ml/model/lstm.json","w"))
# sample inputs: random realistic windows
rng=np.random.default_rng(0)
X=[]
for i in range(200):
    r=np.clip(rng.normal(rng.uniform(-0.3,0.5),0.15,12)+ (rng.random(12)<0.1)*rng.uniform(0.3,1.0,12),-2,2)
    start=rng.integers(1,13); mo=(np.arange(12)+start-1)%12+1
    ang=2*np.pi*(mo-1)/12
    X.append(np.column_stack([r,np.sin(ang),np.cos(ang)]))
X=np.array(X,dtype="float32")
Y=m(X,training=False).numpy()[:,0]
json.dump({"X":X.tolist(),"Y":Y.tolist()},open("/workspace/work/fv-ml/export/lstm_samples.json","w"))
print("ok",Y[:5])
