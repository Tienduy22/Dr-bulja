export function chunkText(text:string,minWords=280,maxWords=420):string[]{
 const paragraphs=text.split(/\n+/).map(s=>s.trim()).filter(Boolean);const chunks:string[]=[];let current:string[]=[];let count=0;
 const flush=()=>{if(current.length){chunks.push(current.join('\n'));current=[];count=0}};
 for(const paragraph of paragraphs){const words=paragraph.split(/\s+/);for(let i=0;i<words.length;){const space=maxWords-count;const slice=words.slice(i,i+space);current.push(slice.join(' '));count+=slice.length;i+=slice.length;if(count>=maxWords){flush();}}if(count>=minWords)flush();}
 flush();return chunks;
}
