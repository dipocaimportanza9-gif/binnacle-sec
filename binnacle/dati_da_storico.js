const fs=require('fs'),vm=require('vm');
const ctx={console,Logger:{log(){}},Math,Object,Number,String,JSON,isFinite,Array,RegExp,Date};
vm.createContext(ctx);
for(const f of ['FG2Dati_v13.txt','FG2Controlli_v2.txt']) { try{ vm.runInContext(fs.readFileSync(require('path').join(__dirname,'js',f),'utf8'),ctx);}catch(e){console.error('ERR',f,e.message)} }
const tk=process.argv[2];
const S=JSON.parse(fs.readFileSync(process.env.BSEC_SEC||(require('path').join(__dirname,'..','data','sec_'+tk+'.json')),'utf8'));
const WORK=process.env.BINNACLE_WORK||'/tmp/work';
const serie={i:[],b:[],c:[]};
for(const y of Object.keys(S.storico)){const o=S.storico[y];for(const s of ['i','b','c']) if(o[s]&&Object.keys(o[s]).length) serie[s].push({fiscalYear:Number(y),date:o.date,data:o[s]});}
const anni=ctx.fg2Estrai_(serie);
const out={};
for(const y of Object.keys(anni)){out[y]={};for(const k of Object.keys(anni[y].v)) out[y][k]=anni[y].v[k].v;}
const voci=ctx.FG2_VOCI.map(v=>v.k);
fs.writeFileSync(WORK+'/dati_'+tk+'.json',JSON.stringify({voci,out}));
console.log('anni',Object.keys(out).length,'voci',voci.length);
