const a=require(process.argv[2] && require.main===module ? process.argv[2] : "./align_eleven_v3.json");let w="",st=0,out=[];
a.characters.forEach((c,i)=>{if(c===" "){if(w)out.push([w,st,a.character_end_times_seconds[i-1]]);w=""}else{if(!w)st=a.character_start_times_seconds[i];w+=c}});
out.push([w,st,a.character_end_times_seconds.at(-1)]);module.exports=out;
if(require.main===module){let p=0;console.log(out.map(([w,s,e])=>{const g=s-p;p=e;return (g>0.35?`\n[gap ${g.toFixed(2)}] `:"")+w+"@"+s.toFixed(2)}).join(" "))}
