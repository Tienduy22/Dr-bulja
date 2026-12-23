/** Read request bodies with a hard byte cap, including chunked requests that
 * omit Content-Length. Never call request.text() on an unbounded public body.
 */
export class BodyTooLargeError extends Error {}
export async function boundedText(request:Request,maxBytes:number){
 const reported=Number(request.headers.get('content-length')||0);
 if(reported>maxBytes)throw new BodyTooLargeError('Payload too large');
 if(!request.body)return '';
 const reader=request.body.getReader();let total=0;
 const chunks:Uint8Array[]=[];
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;
   if(total>maxBytes){await reader.cancel();throw new BodyTooLargeError('Payload too large')}
   chunks.push(value);
  }
 }finally{reader.releaseLock()}
 const result=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}
 return new TextDecoder('utf-8',{fatal:true}).decode(result);
}
