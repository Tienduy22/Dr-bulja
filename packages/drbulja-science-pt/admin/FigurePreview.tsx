import * as React from 'react';
import { figureImageFromResponse, imageUrlOf } from './figure-media.mjs';

type Props = { image?:unknown; figureKey?:string; alt?:string; caption?:string };
export function FigurePreview({image,figureKey,alt,caption}:Props) {
  const direct = imageUrlOf(image);
  const [resolved,setResolved]=React.useState('');
  const [status,setStatus]=React.useState('');
  const [failed,setFailed]=React.useState(false);
  React.useEffect(()=>{
    setFailed(false);
    if(direct || !figureKey){setResolved('');setStatus('');return;}
    // Admin entry route: /_emdash/admin/content/posts/<id>?locale=en
    const segments=window.location.pathname.split('/').filter(Boolean);
    const at=segments.indexOf('content');
    const collection=at>=0?segments[at+1]:'';
    const id=at>=0?segments[at+2]:'';
    if(!['posts','products','services','pages'].includes(collection)||!id) {
      setStatus('This image uses a legacy figure key. Open it from an entry editor to resolve its Media.');return;
    }
    const controller=new AbortController();
    const locale=new URLSearchParams(window.location.search).get('locale');
    const url=`/_emdash/api/content/${encodeURIComponent(collection)}/${encodeURIComponent(id)}${locale?`?locale=${encodeURIComponent(locale)}`:''}`;
    setStatus('Loading original image from this entry…');setResolved('');
    fetch(url,{credentials:'same-origin',signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error(`Media lookup HTTP ${response.status}`);return response.json();})
      .then(json=>{const next=figureImageFromResponse(json,figureKey);setResolved(next);setStatus(next?'':'Could not resolve the figure key from this entry. The image data has not been changed.');})
      .catch(error=>{if(error?.name!=='AbortError')setStatus(`Preview unavailable: ${error.message || error}`);});
    return()=>controller.abort();
  },[direct,figureKey]);
  const url=direct||resolved;
  return <div style={{margin:'10px 0',padding:10,background:'#fafafa',border:'1px solid #e4e4e7',borderRadius:8}}>
    {url && !failed ? <>
      <a href={url} target="_blank" rel="noreferrer" title="Open full-size original image" style={{display:'block',textAlign:'center'}}>
        <img src={url} alt={alt||'Scientific figure preview'} onError={()=>setFailed(true)} style={{maxWidth:'100%',maxHeight:320,width:'auto',height:'auto',objectFit:'contain',display:'inline-block'}}/>
      </a>
      <div style={{fontSize:12,color:'#52525b',marginTop:6}}>Image preview · Click to view full size{!direct?' · Original figure reference':''}</div>
    </> : <div role="status" style={{fontSize:12,color:'#71717a',minHeight:48,display:'flex',alignItems:'center'}}>{failed?'The image could not be loaded. Check the asset in EmDash Media.':status || (figureKey?'Original figure preview unavailable':'Choose an image from EmDash Media to preview it here.')}</div>}
    {caption && <div style={{fontSize:12,marginTop:5,color:'#52525b'}}>{caption}</div>}
  </div>;
}
