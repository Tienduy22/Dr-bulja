export type PublishEnv={MEDIA?:R2Bucket;LINKEDIN_ACCESS_TOKEN?:string;LINKEDIN_ORGANIZATION_ID?:string;LINKEDIN_API_VERSION?:string;FACEBOOK_PAGE_ACCESS_TOKEN?:string;FACEBOOK_PAGE_ID?:string;FACEBOOK_GRAPH_VERSION?:string};
export class LinkedInImagePreparationError extends Error {
 constructor(message:string){super(message);this.name='LinkedInImagePreparationError';}
}
export async function publishSocial(env:PublishEnv,channel:'linkedin'|'facebook',body:string,media?:{imageUrl:string;altText:string;siteOrigin:string}):Promise<{id:string;url:string|null;imageUrn?:string}>{
 if(channel==='linkedin'){
  if(!env.LINKEDIN_ACCESS_TOKEN||!/^\d+$/.test(env.LINKEDIN_ORGANIZATION_ID||''))throw Error('LinkedIn Page credentials missing');
  let imageUrn:string|undefined;
  if(media){
   try{imageUrn=await uploadLinkedInImage(env,media.imageUrl,media.siteOrigin);}
   catch(error){throw new LinkedInImagePreparationError(error instanceof Error?error.message:String(error));}
  }
  const content=imageUrn?{content:{media:{id:imageUrn,altText:media!.altText.slice(0,120)}}}:{};
  const response=await fetch('https://api.linkedin.com/rest/posts',{method:'POST',headers:{Authorization:`Bearer ${env.LINKEDIN_ACCESS_TOKEN}`,'Content-Type':'application/json','X-Restli-Protocol-Version':'2.0.0','Linkedin-Version':env.LINKEDIN_API_VERSION||'202610'},body:JSON.stringify({author:`urn:li:organization:${env.LINKEDIN_ORGANIZATION_ID}`,commentary:body,visibility:'PUBLIC',distribution:{feedDistribution:'MAIN_FEED',targetEntities:[],thirdPartyDistributionChannels:[]},...content,lifecycleState:'PUBLISHED',isReshareDisabledByAuthor:false})});
  if(!response.ok)throw Error(`LinkedIn publish HTTP ${response.status}`);
  const id=response.headers.get('x-restli-id');if(!id)throw Error('LinkedIn accepted post without x-restli-id; inspect channel manually');
  return {id,url:null,imageUrn};
 }
 if(!env.FACEBOOK_PAGE_ACCESS_TOKEN||!/^\d+$/.test(env.FACEBOOK_PAGE_ID||''))throw Error('Facebook Page credentials missing');
 const version=env.FACEBOOK_GRAPH_VERSION||'v26.0';
 if(!/^v\d+\.\d+$/.test(version))throw Error('Invalid Facebook API version');
 const response=await fetch(`https://graph.facebook.com/${version}/${env.FACEBOOK_PAGE_ID}/feed`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({message:body,access_token:env.FACEBOOK_PAGE_ACCESS_TOKEN})});
 if(!response.ok)throw Error(`Facebook publish HTTP ${response.status}`);
 const payload=await response.json() as {id?:string};if(!payload.id)throw Error('Facebook publish response did not include an ID');
 return {id:payload.id,url:`https://www.facebook.com/${encodeURIComponent(payload.id)}`};
}

/** Manual Facebook-only publishing: upload one unpublished photo then attach to feed.
 * Do not retry after any ambiguous API/network result.
 */
function facebookEndpoint(env:PublishEnv,edge:'photos'|'feed') {
 if(!env.FACEBOOK_PAGE_ACCESS_TOKEN||!/^[0-9]+$/.test(env.FACEBOOK_PAGE_ID||''))throw Error('Facebook Page credentials missing');
 const version=env.FACEBOOK_GRAPH_VERSION||'v26.0';
 if(!/^v\d+\.\d+$/.test(version))throw Error('Invalid Facebook API version');
 return `https://graph.facebook.com/${version}/${env.FACEBOOK_PAGE_ID}/${edge}`;
}
export async function uploadFacebookTestPhoto(env:PublishEnv,imageUrl:string):Promise<string> {
 const url=new URL(imageUrl);
 if(url.protocol!=='https:' || url.username || url.password) throw Error('Featured image URL must be public HTTPS');
 const response=await fetch(facebookEndpoint(env,'photos'),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({url:url.toString(),published:'false',access_token:env.FACEBOOK_PAGE_ACCESS_TOKEN!})});
 if(!response.ok)throw Error(`Facebook unpublished photo upload HTTP ${response.status}`);
 const data=await response.json() as {id?:string};
 if(!data.id)throw Error('Facebook photo upload accepted without a photo ID; verify manually');
 return data.id;
}
export async function publishFacebookTestPhotoPost(env:PublishEnv,body:string,photoId:string):Promise<{id:string;url:string}> {
 if(!/^\d+$/.test(photoId))throw Error('Invalid Facebook photo ID');
 const response=await fetch(facebookEndpoint(env,'feed'),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({message:body,'attached_media[0]':JSON.stringify({media_fbid:photoId}),access_token:env.FACEBOOK_PAGE_ACCESS_TOKEN!})});
 if(!response.ok)throw Error(`Facebook post-with-photo HTTP ${response.status}`);
 const data=await response.json() as {id?:string};
 if(!data.id)throw Error('Facebook feed did not return post ID; verify manually');
 return {id:data.id,url:`https://www.facebook.com/${encodeURIComponent(data.id)}`};
}


/** Single-image LinkedIn publishing. Upload the EmDash featured image bytes directly
 * using the versioned Images API. Never put an unverified external URL in fetch().
 */
export async function uploadLinkedInImage(env:PublishEnv,imageUrl:string,siteOrigin:string):Promise<string>{
 if(!env.LINKEDIN_ACCESS_TOKEN||!/^[0-9]+$/.test(env.LINKEDIN_ORGANIZATION_ID||''))throw Error('LinkedIn Organization credentials missing');
 const source=new URL(imageUrl);
 const expected=new URL(siteOrigin);
 if(source.protocol!=='https:'||source.origin!==expected.origin||source.username||source.password||source.hash)
  throw Error('LinkedIn featured image must come from the configured HTTPS EmDash site');
 // The EmDash media/file URL is a public presentation route, not a reliable
 // server-to-server download endpoint. Read its storage key from the URL and
 // fetch the object from the same R2 MEDIA binding used by the CMS.
 const prefix='/_emdash/api/media/file/';
 const isEmDashMedia=source.pathname.startsWith(prefix);
 let mime:string;
 let bytes:ArrayBuffer;
 if(isEmDashMedia){
  if(!env.MEDIA)throw Error('R2 MEDIA binding missing; cannot read EmDash featured image');
  let key:string;
  try{key=decodeURIComponent(source.pathname.slice(prefix.length));}
  catch{throw Error('Malformed EmDash media storage key');}
  if(!key || key.startsWith('/') || key.split('/').some(part=>part==='.'||part==='..') || key.includes('\\') || key.includes('\0'))
   throw Error('Invalid EmDash media storage key');
  const object=await env.MEDIA.get(key);
  if(!object)throw Error(`EmDash featured image not present in R2 MEDIA: ${key}`);
  if(object.size>8*1024*1024)throw Error('LinkedIn featured image exceeds 8 MB');
  mime=(object.httpMetadata?.contentType||'').split(';')[0].trim().toLowerCase();
  bytes=await new Response(object.body).arrayBuffer();
 }else{
  // Only explicitly approved same-origin HTTPS URLs are fetched externally.
  // The edge runtime does not support fetch({redirect:'error'}).
  const downloaded=await fetch(source.toString(),{redirect:'manual',headers:{Accept:'image/jpeg,image/png,image/gif'}});
  if(downloaded.status>=300 && downloaded.status<400)throw Error(`EmDash featured image redirected HTTP ${downloaded.status}`);
  if(!downloaded.ok)throw Error(`EmDash featured image HTTP ${downloaded.status}`);
  const size=Number(downloaded.headers.get('content-length')||0);
  if(size>8*1024*1024)throw Error('LinkedIn featured image exceeds 8 MB');
  mime=(downloaded.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  bytes=await downloaded.arrayBuffer();
 }
 if(!['image/jpeg','image/png','image/gif'].includes(mime))throw Error(`Unsupported LinkedIn image type: ${mime||'unknown'}`);
 if(!bytes.byteLength||bytes.byteLength>8*1024*1024)throw Error('Featured image empty or exceeds 8 MB');
 const headers={Authorization:`Bearer ${env.LINKEDIN_ACCESS_TOKEN}`,'Content-Type':'application/json','X-Restli-Protocol-Version':'2.0.0','Linkedin-Version':env.LINKEDIN_API_VERSION||'202610'};
 const initialized=await fetch('https://api.linkedin.com/rest/images?action=initializeUpload',{
  method:'POST',headers,body:JSON.stringify({initializeUploadRequest:{owner:`urn:li:organization:${env.LINKEDIN_ORGANIZATION_ID}`}})
 });
 if(!initialized.ok)throw Error(`LinkedIn image initialization HTTP ${initialized.status}`);
 const value=await initialized.json() as {value?:{image?:string;uploadUrl?:string}};
 if(!value.value?.image||!/^urn:li:image:[a-zA-Z0-9_-]+$/.test(value.value.image)||!value.value.uploadUrl)
  throw Error('LinkedIn image initialization returned invalid Image URN or upload URL');
 const uploadUrl=new URL(value.value.uploadUrl);
 if(uploadUrl.protocol!=='https:'||!['www.linkedin.com','api.linkedin.com'].includes(uploadUrl.hostname)||uploadUrl.username||uploadUrl.password)
  throw Error('Unexpected LinkedIn image upload host');
 const uploaded=await fetch(uploadUrl.toString(),{method:'PUT',headers:{Authorization:`Bearer ${env.LINKEDIN_ACCESS_TOKEN}`,'Content-Type':mime},body:bytes});
 if(!uploaded.ok)throw Error(`LinkedIn binary image upload HTTP ${uploaded.status}`);
 // Images API processes asynchronously. Never publish a post until image is AVAILABLE.
 for(let check=0;check<5;check++){
  const statusResponse=await fetch(`https://api.linkedin.com/rest/images/${encodeURIComponent(value.value.image)}`,{
   headers:{Authorization:`Bearer ${env.LINKEDIN_ACCESS_TOKEN}`,'X-Restli-Protocol-Version':'2.0.0','Linkedin-Version':env.LINKEDIN_API_VERSION||'202610'}
  });
  if(!statusResponse.ok)throw Error(`LinkedIn image status HTTP ${statusResponse.status}`);
  const status=(await statusResponse.json() as {status?:string}).status;
  if(status==='AVAILABLE')return value.value.image;
  if(status==='PROCESSING_FAILED')throw Error('LinkedIn image processing failed');
  if(!['PROCESSING','WAITING_UPLOAD'].includes(status||''))throw Error(`Unknown LinkedIn image status: ${status}`);
  if(check<4)await new Promise(resolve=>setTimeout(resolve,500));
 }
 throw Error('LinkedIn image is not ready; post NOT created. Inspect LinkedIn media before retry.');
}
