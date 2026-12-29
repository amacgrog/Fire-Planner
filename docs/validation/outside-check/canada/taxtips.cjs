// Fills in TaxTips' calculator (all provinces but Quebec) with households.cjs. Usage: node taxtips.cjs <2026|2027> <part 0|1>. About 5 minutes a part.
// The site's content is under copyright: its answers stay out of the repository, only the differences are recorded.
const {chromium}=require('playwright'),fs=require('fs'),y=+process.argv[2],part=+process.argv[3],H=require('./households.cjs').filter(h=>h.pr!=='QC').filter((h,i)=>i%2===part);
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||undefined,proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY}:undefined});const p=await b.newPage();p.on('dialog',d=>d.dismiss());await p.route('**/*',r=>/taxtips\.ca/.test(r.request().url())?r.continue():r.abort());
await p.goto('https://www.taxtips.ca/calculators/canadian-tax/canadian-tax-calculator.htm',{waitUntil:'load',timeout:60000});await p.waitForTimeout(1200);
const F={wage:["TaxEmpInc","blankemplinc_2"],gain:["TaxCapGains","XLEW_1_30_8"],div:["TaxEligibleDivs","XLEW_1_33_8"],pen:["XLEW_1_38_6","XLEW_1_38_8"],rrsp:["TaxRRSP","XLEW_1_35_8"],oas:["TaxOAS","XLEW_1_23_8"],cpp:["TaxCPP","XLEW_1_24_8"]};
const jobs=H.map(h=>{const v={prov:h.pr,taxyear:y,witb:'N',witbspouse:'N',byear:y-h.ageA,sbyear:y-(h.ageB||h.ageA),bmonth:1,sbmonth:1,single:h.ageB?'N':'Y'};
 for(const k in F)['A','B'].forEach((s,i)=>{v[F[k][i]]=k==='gain'?(h.ageB?(h.gain||0)/2:i?0:h.gain||0):h[k+s]||0});return v});
const out=[];const t0=Date.now();for(let i=0;i<jobs.length;i+=8){
 const r=await p.evaluate(J=>J.map(v=>{for(const [k,x] of Object.entries(v)){const e=document.getElementById(k);if(e.value.replace(/[,\s]/g,'')===String(x))continue;e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))}
  const n=e=>{const t=e?e.value.replace(/[$,\s]/g,''):'';return t===''||t==='-'?0:/^\(/.test(t)?-t.replace(/[()]/g,''):+t},g=id=>n(document.getElementById(id));
  const row=re=>{const r=[...document.querySelectorAll('tr')].find(r=>re.test(r.innerText.replace(/\s+/g,' ').trim()));return r?[...r.querySelectorAll('input')].map(n):null};
  return {fed:g('Taxpayer_3')+g('Fed_2'),prov:g('XLEW_1_7_10')+g('XLEW_1_7_12'),fA:g('Taxpayer_3'),pA:g('XLEW_1_7_10'),netA:g('netincome'),netB:g('spousenetinc'),transfer:row(/^Amounts transferred from spouse/),mb:row(/^Family tax benefit/),amt:row(/^Additional tax for minimum/),red:row(/^Tax reduction - non-refundable/)}}),jobs.slice(i,i+8));out.push(...r);fs.writeFileSync('tt'+y+'_'+part+'.json',JSON.stringify(out));if(i%40===0)console.log(y,part,out.length,Date.now()-t0)}
console.log(y,out.length,((Date.now()-t0)/1000).toFixed(0)+'s',JSON.stringify(out[2]));await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,400));process.exit(1)});
