// Fills in TaxTips' calculator (one page load) with each made-up household and writes its answers. Usage: node taxtips.cjs tt.json
// The site's content is under copyright: its answers stay out of the repository, only our differences are recorded.
const {chromium}=require('playwright'),fs=require('fs'),H=require('./households.cjs');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||undefined,proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY}:undefined});
const p=await b.newPage();p.on('dialog',d=>d.dismiss());await p.route('**/*',r=>/taxtips\.ca/.test(r.request().url())?r.continue():r.abort());
await p.goto('https://www.taxtips.ca/calculators/canadian-tax/canadian-tax-calculator.htm',{waitUntil:'load',timeout:60000});await p.waitForTimeout(1500);
const F=await p.evaluate(()=>{const f=(re)=>{const r=[...document.querySelectorAll('tr')].find(r=>re.test(r.innerText.replace(/\s+/g,' ').trim()));return r?[...r.querySelectorAll('input:not([readonly]):not([disabled])')].map(e=>e.id):null};
return {gain:f(/^Capital gains in excess/),div:f(/^Cdn dividends eligible/),med:f(/^Medical expenses-usually/),pen:f(/^Pension income \(eligible/),rrsp:f(/^RRSP\/RRIF withdrawals \(when/),oas:f(/^Old Age Security \(OAS\) \(T4A/),cpp:f(/^CPP\/QPP retirement or disability pension \(/)}});
console.log(JSON.stringify(F));
const out=[];
for(const y of [2026,2027])for(const pr of ['ON','BC','AB','SK','MB','NB','NS','PE','NL'])for(const h of H){
 const v={prov:pr,taxyear:y,byear:y-h.ageA,sbyear:y-(h.ageB||h.ageA),bmonth:1,sbmonth:1,single:h.ageB?'N':'Y'};
 for(const k of ['oas','cpp','pen','gain','div','rrsp'])['A','B'].forEach((s,i)=>{v[F[k][i]]=h[k+s]||0});
 if(F.med){v[F.med[0]]=h.med||0}
 const r=await p.evaluate(v=>{for(const [k,x] of Object.entries(v)){const e=document.getElementById(k);if(e.value===String(x))continue;e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))}
  const n=id=>{const e=document.getElementById(id);const t=e?e.value.replace(/[$,\s]/g,''):'';return t===''||t==='-'?0:/^\(/.test(t)?-t.replace(/[()]/g,''):+t};
  return {bad:Object.entries(v).filter(([k,x])=>{const t=document.getElementById(k).value.replace(/[$,\s]/g,'');return t!==String(x)&&!(x===0&&/^(-|0)?$/.test(t))}).map(([k])=>k),fedA:n('Taxpayer_3'),fedB:n('Fed_2'),provA:n('XLEW_1_7_10'),provB:n('XLEW_1_7_12'),totA:n('XLEW_1_8_10'),totB:n('Total'),r9:n('XLEW_1_9_10'),r10:n('XLEW_1_10_10'),claw:n('XLEW_1_89_10'),netA:n('netincome')}},v);
 out.push({y,pr,n:h.n,...r});}
fs.writeFileSync(process.argv[2]||'tt.json',JSON.stringify(out));console.log(out.length,out.filter(o=>o.bad.length).slice(0,3));for(const o of out.slice(0,9))console.log(JSON.stringify(o));await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,500));process.exit(1)});
