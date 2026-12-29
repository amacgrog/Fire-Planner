// 48 random households a province (seeded), used for both tax years. No pension splitting on either side; a couple's gains are halved.
let s=20261229;const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296},U=(a,b)=>Math.round(a+(b-a)*R());
const out=[];
for(const pr of ['ON','BC','AB','SK','MB','NB','NS','PE','NL','QC'])for(let k=0;k<48;k++){
 const kind=['work','early','old','lowold'][k%4],c=k%8<4,h={pr,k,kind,ageA:0};
 if(kind==='work'){h.ageA=U(30,59);h.wageA=U(30,220)*1000;if(c){h.ageB=U(30,59);h.wageB=U(0,1)?U(25,150)*1000:0}}
 if(kind==='early'){h.ageA=U(45,59);h.rrspA=U(0,90)*1000;h.divA=U(0,20)*1000;h.gain=U(0,60)*2000;if(c){h.ageB=U(45,59);h.rrspB=U(0,50)*1000}}
 if(kind==='old'){h.ageA=U(66,85);h.oasA=9000;h.cppA=U(4,17)*1000;h.penA=U(10,110)*1000;h.divA=U(0,10)*1000;h.gain=U(0,20)*2000;if(c){h.ageB=U(66,85);h.oasB=9000;h.cppB=U(0,14)*1000;h.penB=U(0,60)*1000}}
 if(kind==='lowold'){h.ageA=U(66,85);h.oasA=9000;h.cppA=U(2,12)*1000;h.penA=U(0,18)*1000;if(c){h.ageB=U(66,85);h.oasB=9000;h.cppB=U(0,8)*1000;h.penB=U(0,8)*1000}}
 out.push(h)}
module.exports=out;
