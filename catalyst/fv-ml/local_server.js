const http=require("http"); const h=require("./functions/finverse_ml/index.js");
http.createServer((q,s)=>h(q,s)).listen(+process.env.PORT||8790,()=>console.log("listening"));
