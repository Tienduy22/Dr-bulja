import * as React from 'react';
import { RichTextGroup, canRichEdit } from './RichTextGroup';
import { MathPreview } from './MathPreview';
import { MediaPicker } from './MediaPicker';
import { FigurePreview } from './FigurePreview';
import { normalize, patchBlock, patchSpan, toggleMark, markTextRange, insertBlock, removeBlock, moveBlock, rowsOf, withRows, updateCell, appendRow, appendColumn, trimRow, trimColumn, newBlock } from './portable-text-utils.mjs';

/* Host controls saving, revisions, permissions and publication. This widget only calls onChange. */
type WidgetProps = {value: unknown; onChange: (next: unknown) => void; label: string; id: string; minimal?: boolean};
type PT = Record<string,any>;
const frame:React.CSSProperties={border:'1px solid #d4d4d8',borderRadius:9,padding:14,marginBottom:12,background:'#fff',color:'#18181b'};
const btn:React.CSSProperties={border:'1px solid #c9c9cf',background:'white',borderRadius:6,padding:'5px 9px',cursor:'pointer',fontSize:12};
const entry:React.CSSProperties={width:'100%',border:'1px solid #d4d4d8',borderRadius:5,padding:'8px',fontSize:14,color:'#18181b',boxSizing:'border-box'};
const controls:React.CSSProperties={display:'flex',gap:5,flexWrap:'wrap',alignItems:'center',marginBottom:8};
const renderText=(s:PT)=>{ let node:React.ReactNode=s.text??''; const marks=Array.isArray(s.marks)?s.marks:[];
  if(marks.includes('strong'))node=<strong>{node}</strong>;
  if(marks.includes('em'))node=<em>{node}</em>;
  if(marks.includes('sub'))node=<sub>{node}</sub>;
  if(marks.includes('sup'))node=<sup>{node}</sup>;
  return node;
};
function ScientificContent({value,onChange,label,id}:WidgetProps){
 const blocks=normalize(value) as PT[];
 const richGroups = new Map<number, PT[]>();
 const skipBlocks = new Set<number>();
 for(let pos=0;pos<blocks.length;){
   if(!canRichEdit(blocks[pos])){pos++;continue;}
   const start=pos; while(pos<blocks.length&&canRichEdit(blocks[pos]))pos++;
   richGroups.set(start,blocks.slice(start,pos));
   for(let j=start+1;j<pos;j++)skipBlocks.add(j);
 }
 const [preview,setPreview]=React.useState(false);
 const selection=React.useRef<Record<string, [number,number]>>({});
 const update=(next:PT[])=>onChange(next);
 const change=(i:number,p:PT)=>update(patchBlock(blocks,i,p));
 return <section id={id} aria-label={label} style={{fontFamily:'system-ui, sans-serif',width:'100%'}}>
   <div style={{...controls,justifyContent:'space-between'}}><strong>{label} — Scientific editor</strong><button type="button" style={btn} onClick={()=>setPreview(!preview)}>{preview?'Edit':'Preview'}</button></div>
   <p style={{fontSize:12,color:'#62626c'}}>Changes go into the EmDash draft. Use the host Save/Publish button to commit. Existing citations, unknown blocks and metadata are preserved.</p>
   {blocks.map((node,i)=>skipBlocks.has(i)?null:<div key={node._key || `${node._type}-${i}`} style={frame}>
     {!preview && <div style={controls}>
       <span style={{fontSize:11,color:'#71717a',marginRight:'auto'}}>{i+1}. {node._type === 'block' ? (node.style||'paragraph'):node._type}</span>
       <button type="button" style={btn} onClick={()=>update(moveBlock(blocks,i,-1))} disabled={i===0} aria-label="Move up">↑</button>
       <button type="button" style={btn} onClick={()=>update(moveBlock(blocks,i,1))} disabled={i===blocks.length-1} aria-label="Move down">↓</button>
       <button type="button" style={btn} onClick={()=>{if(confirm('Delete this content block?'))update(removeBlock(blocks,i));}} aria-label="Delete block">×</button>
     </div>}
     {node._type==='block' && richGroups.has(i) ? <RichTextGroup readOnly={preview} blocks={richGroups.get(i)!} onChange={next=>update([...blocks.slice(0,i),...next,...blocks.slice(i+richGroups.get(i)!.length)])}/> : node._type==='block'? <div>
       {!preview && <select style={{...entry,width:'auto',marginBottom:8}} value={node.style || 'normal'} onChange={e=>change(i,{style:e.target.value})}><option value="normal">Paragraph</option><option value="h2">H2</option><option value="h3">H3</option><option value="h4">H4</option><option value="blockquote">Quote</option></select>}
       {(node.children||[]).map((s:PT,j:number)=>s._type==='span'?<div key={s._key||j} style={{...controls,marginBottom:6}}>
         {preview? <span>{renderText(s)}</span>: <>
          <textarea aria-label={`Text segment ${j+1}`} rows={Math.max(1,Math.min(5,Math.ceil(String(s.text||'').length/90)))} style={{...entry,flex:'1 1 230px'}} value={s.text||''} onSelect={e=>{selection.current[`${i}:${j}`]=[e.currentTarget.selectionStart,e.currentTarget.selectionEnd]}} onChange={e=>update(patchSpan(blocks,i,j,{text:e.target.value}))}/>
          {(['strong','em','sub','sup'] as const).map((mark)=><button key={mark} type="button" title={mark} aria-pressed={(s.marks||[]).includes(mark)} style={{...btn,background:(s.marks||[]).includes(mark)?'#ffedd5':'white'}} onClick={()=>{const [start,end]=selection.current[`${i}:${j}`]||[0,0];update(markTextRange(blocks,i,j,start,end,mark));delete selection.current[`${i}:${j}`];}}>{mark==='strong'?'B':mark==='em'?'I':mark==='sub'?'X₂':'X²'}</button>)}
         </>}
       </div>:<p key={j} style={{fontSize:12,color:'#666'}}>Preserved inline object: {s._type}</p>)}
       {!preview && <button type="button" style={btn} onClick={()=>change(i,{children:[...(node.children||[]),{_type:'span',_key:`drb-${Date.now()}`,text:'',marks:[]}]})}>+ Text segment</button>}
     </div>:null}
     {node._type==='drbulja_table'? <div>
       <strong>Scientific table</strong><div style={{overflowX:'auto',marginTop:8}}><table style={{borderCollapse:'collapse',width:'100%',minWidth:320}}><tbody>{rowsOf(node).map((row:PT[],r:number)=><tr key={r}>{row.map((cell:PT,c:number)=><td key={c} style={{border:'1px solid #c9c9cf',padding:5,verticalAlign:'top'}}>{preview? cell.header?<strong>{cell.text}</strong>:cell.text:<div style={{display:'grid',gap:3}}><input aria-label={`Row ${r+1} cell ${c+1}`} style={{...entry,minWidth:65}} value={cell.text||''} onChange={e=>update(updateCell(blocks,i,r,c,{text:e.target.value}))}/><label style={{fontSize:10}}><input type="checkbox" checked={!!cell.header} onChange={e=>update(updateCell(blocks,i,r,c,{header:e.target.checked}))}/> Header</label><label style={{fontSize:10}}>Span <input type="number" min="1" max="5" style={{width:38}} value={cell.colspan||1} onChange={e=>update(updateCell(blocks,i,r,c,{colspan:Number(e.target.value)}))}/></label></div>}</td>)}</tr>)}</tbody></table></div>
       {!preview && <div style={{...controls,marginTop:9}}><button type="button" style={btn} onClick={()=>update(appendRow(blocks,i))}>+ Row</button><button type="button" style={btn} onClick={()=>update(trimRow(blocks,i))}>− Row</button><button type="button" style={btn} onClick={()=>update(appendColumn(blocks,i))}>+ Column</button><button type="button" style={btn} onClick={()=>update(trimColumn(blocks,i))}>− Column</button></div>}
     </div>:null}
     {node._type==='drbulja_equation'?<div><strong>LaTeX equation</strong>{!preview&&<textarea style={{...entry,fontFamily:'monospace',marginTop:8}} rows={3} value={node.latex||''} onChange={e=>change(i,{latex:e.target.value})}/>}<MathPreview latex={node.latex||''} display={node.display !== 'inline'}/></div>:null}
     {node._type==='drbulja_figure'?<div>
       <strong>Scientific figure</strong>
       <FigurePreview image={node.image} figureKey={node.figureKey} alt={node.alt} caption={node.caption}/>
       {!preview&&<>
         <MediaPicker current={typeof node.image==='string'?node.image:''} onSelect={(url)=>change(i,{image:url,figureKey:''})}/>
         {node.figureKey && <small style={{display:'block',marginTop:6,color:'#71717a'}}>Original figure key: {node.figureKey} — choosing a replacement will override this reference.</small>}
         <label style={{display:'block',fontSize:12,marginTop:8}}>Caption<input style={entry} value={node.caption||''} onChange={e=>change(i,{caption:e.target.value})}/></label>
         <label style={{display:'block',fontSize:12,marginTop:8}}>Alt text<input style={entry} value={node.alt||''} onChange={e=>change(i,{alt:e.target.value})}/></label>
       </>}
     </div>:null}
     {!['block','drbulja_table','drbulja_equation','drbulja_figure'].includes(node._type)&&<p style={{fontSize:12,color:'#71717a'}}>Preserved specialized block ({node._type}); edit it using its dedicated block form.</p>}
   </div>)}
   {!preview && <div style={controls}><strong style={{marginRight:8}}>Add block</strong>{[['normal','Paragraph'],['h2','H2'],['h3','H3'],['drbulja_figure','Figure'],['drbulja_table','Table'],['drbulja_equation','LaTeX']].map(([type,text])=><button type="button" key={type} style={btn} onClick={()=>update(insertBlock(blocks,blocks.length,newBlock(type)))}>{text}</button>)}</div>}
 </section>
}
export const fields = { scientificContent: ScientificContent };
