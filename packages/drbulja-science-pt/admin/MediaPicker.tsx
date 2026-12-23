import * as React from 'react';

type MediaItem={id:string;filename?:string;name?:string;url?:string;publicUrl?:string;src?:string;mimeType?:string;contentType?:string;alt?:string;asset?:{url?:string}};
const button:React.CSSProperties={background:'#fff',border:'1px solid #d4d4d8',padding:'7px 10px',borderRadius:6,cursor:'pointer'};
function urlOf(item:MediaItem):string | undefined{
  return item.url || item.publicUrl || item.src || item.asset?.url;
}
export function MediaPicker({current,onSelect}:{current:string;onSelect:(url:string)=>void}){
  const [open,setOpen]=React.useState(false),[items,setItems]=React.useState<MediaItem[]>([]),[search,setSearch]=React.useState(''),[error,setError]=React.useState(''),[loading,setLoading]=React.useState(false);
  const [page,setPage]=React.useState(1),[hasMore,setHasMore]=React.useState(false);
  React.useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    setLoading(true);setError('');
    fetch(`/_emdash/api/media?page=${page}&limit=100`,{credentials:'same-origin',signal:controller.signal})
      .then(async r=>{if(!r.ok)throw new Error('Media API HTTP '+r.status);return r.json();})
      .then(json=>{
        const data=json?.data || json;
        const records=data?.items || data?.media || data?.results || [];
        if(!Array.isArray(records))throw new Error('Unexpected Media API response');
        const images=records.filter((x:MediaItem)=>(!(x.mimeType||x.contentType) || (x.mimeType||x.contentType||'').startsWith('image/')));
        setItems(old=>page===1?images:[...old,...images]);
        setHasMore(typeof data?.totalCount==='number'?page*100<data.totalCount:records.length===100);
      }).catch(e=>{if(e?.name!=='AbortError')setError(String(e));}).finally(()=>setLoading(false));
    return()=>controller.abort();
  },[open,page]);
  const shown=items.filter(x=>(x.filename||x.name||x.id||'').toLowerCase().includes(search.toLowerCase()));
  return <div style={{marginTop:9}}>
    <label style={{display:'block',fontSize:12}}>Image URL or existing Media ID<input style={{width:'100%',padding:8,border:'1px solid #d4d4d8',borderRadius:5,boxSizing:'border-box'}} value={current} onChange={e=>onSelect(e.target.value)}/></label>
    <button type="button" style={{...button,marginTop:7}} onClick={()=>{setPage(1);setItems([]);setOpen(x=>!x);}}>{open?'Close media library':'Choose from EmDash Media'}</button>
    {open&&<div role="dialog" aria-label="Choose Media" style={{marginTop:8,border:'1px solid #dedee4',padding:12,borderRadius:8,background:'#fafafa'}}>
      <input aria-label="Search filename" placeholder="Filter media by filename" value={search} onChange={e=>setSearch(e.target.value)} style={{width:'100%',padding:8,boxSizing:'border-box'}}/>
      {loading&&<p>Loading Media Library…</p>}{error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(115px,1fr))',gap:8,maxHeight:320,overflowY:'auto',marginTop:10}}>
        {shown.map((item)=>{const url=urlOf(item);return <button type="button" key={item.id} disabled={!url} title={!url?'No usable URL returned by Media API':item.filename} onClick={()=>{if(url){onSelect(url);setOpen(false);}}} style={{...button,opacity:url?1:0.5,textAlign:'left',overflow:'hidden'}}>
          {url&&<img src={url} alt={item.alt||''} loading="lazy" style={{width:'100%',height:80,objectFit:'contain'}}/>}
          <span style={{fontSize:11,overflowWrap:'anywhere'}}>{item.filename||item.name||item.id}</span>
        </button>;})}
      </div>
      {hasMore&&<button type="button" style={{...button,marginTop:9}} onClick={()=>setPage(x=>x+1)} disabled={loading}>Load more images</button>}
      <small style={{display:'block',marginTop:9,color:'#71717a'}}>Existing images are read through the EmDash Media API. Upload new assets in the full Media Library.</small>
      <a href="/_emdash/admin/media" target="_blank" rel="noreferrer" style={{fontSize:12}}>Open full EmDash Media Library</a>
    </div>}
  </div>;
}
