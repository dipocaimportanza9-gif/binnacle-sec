function ginzu(a){
  const g=(k,d)=>a[k]!=null?a[k]:d;
  const R0=a.ricavi, rf=a.riskfree, gp=g('g_perp',null), rt=g('rf_term',null);
  const gT=gp!=null?gp:(rt!=null?rt:rf), erp=g('erp_maturo',0.045);
  const wT=a.wacc_term!=null?a.wacc_term:((rt!=null?rt:rf)+erp);
  const gr=[a.g1,a.g2_5,a.g2_5,a.g2_5,a.g2_5]; for(let k=1;k<=5;k++) gr.push(a.g2_5-(a.g2_5-gT)*k/5);
  const rev=[R0]; gr.forEach(x=>rev.push(rev[rev.length-1]*(1+x)));
  const revM=rev[10]*(1+gT);
  const conv=a.anno_conv,tgt=a.margine_target,m1=a.margine1;
  const mar=[m1]; for(let y=2;y<=10;y++) mar.push(y>conv?tgt:tgt-((tgt-m1)/conv)*(conv-y));
  const ebit=mar.map((m,i)=>m*rev[i+1]); const ebitM=mar[9]*revM;
  const te=a.aliq_eff, tm=a.aliq_marg;
  const tax=[te,te,te,te,te]; for(let k=1;k<=5;k++) tax.push(te+(tm-te)*k/5);
  let nol=[g('nol',0)], nopat=[];
  for(let i=0;i<10;i++){const e=ebit[i],n=nol[nol.length-1];
    nopat.push(e>0?(e<n?e:e-(e-n)*tax[i]):e); nol.push(e<0?-e+n:(n>e?n-e:0));}
  const nopatM=ebitM*(1-tm);
  const s2c=[0,0,0,0,0].map(()=>a.s2c_1_5).concat([0,0,0,0,0].map(()=>a.s2c_6_10));
  const rein=[]; for(let i=0;i<10;i++) rein.push((rev[i+2<=10?i+2:10]*0+ (i<9? rev[i+2]-rev[i+1] : revM-rev[10]))/s2c[i]);
  const roicT=a.roic_term!=null?a.roic_term:wT;
  const reinM=gT>0?(gT/roicT)*nopatM:0;
  const fcff=nopat.map((x,i)=>x-rein[i]); const fcffM=nopatM-reinM;
  const w0=a.wacc; const wacc=[w0,w0,w0,w0,w0]; for(let k=1;k<=5;k++) wacc.push(w0-(w0-wT)*k/5);
  let f=1,pv=0; const df=[]; for(let i=0;i<10;i++){f/=1+wacc[i];df.push(f);pv+=fcff[i]*f;}
  const tv=fcffM/(wT-gT), pvtv=tv*f, tot=pvtv+pv;
  const eq=tot-a.debito-a.minoranze+a.cassa+a.partecipazioni;
  const vps=eq/a.azioni;
  const cap=[a.patrimonio+a.debito-a.cassa]; rein.forEach(r=>cap.push(cap[cap.length-1]+r));
  return {vps,eq,op:tot,pv,pvtv,tv,rev,ebit,nopat,rein,fcff,wacc,df,roic:nopat.map((n,i)=>n/cap[i]),cap,wT,gT,fcffM,nopatM,reinM,tax,mar};
}
if(typeof module!=='undefined') module.exports=ginzu;
