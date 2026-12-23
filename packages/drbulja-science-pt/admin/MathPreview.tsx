import * as React from 'react';

type Katex = {renderToString:(source:string,options:Record<string,unknown>)=>string};
let cached:Promise<Katex>|null=null;
function katexModule():Promise<Katex>{
  // Keep the renderer inside the plugin source graph. Vite cannot import JS
  // from public/, which is served as a static asset only.
  if(!cached)cached=import('./vendor/katex-mathml.mjs').then((m:any)=>m.default || m).catch(e=>{cached=null;throw e;});
  return cached;
}
/** MathML-only output requires no custom KaTeX font files. */
export function MathPreview({latex,display=true}:{latex:string;display?:boolean}){
  const [html,setHtml]=React.useState('');
  const [error,setError]=React.useState('');
  React.useEffect(()=>{
    let alive=true;
    if(!latex.trim()){setHtml('');setError('');return;}
    katexModule().then(k=>{
      try {
        const result=k.renderToString(latex,{output:'mathml',displayMode:display,throwOnError:true,trust:false,maxExpand:300});
        if(alive){setHtml(result);setError('');}
      } catch(e){if(alive){setHtml('');setError(String(e instanceof Error?e.message:e));}}
    }).catch(e=>{if(alive){setHtml('');setError('KaTeX preview unavailable: '+String(e));}});
    return()=>{alive=false;};
  },[latex,display]);
  return <div style={{marginTop:9,padding:14,borderRadius:6,background:'#f4f4f5',overflowX:'auto',color:'#111827'}}>
    {error ? <div role="alert" style={{color:'#b91c1c',fontSize:12}}>{error}</div> : html ? <div aria-label="Rendered LaTeX preview" dangerouslySetInnerHTML={{__html:html}}/> : <em style={{fontSize:12,color:'#71717a'}}>Enter LaTeX to preview the equation.</em>}
  </div>;
}
