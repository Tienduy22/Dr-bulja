/** Immutable operations for EmDash Portable Text. Never mutate saved objects. */
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export function normalize(value) { return Array.isArray(value) ? value : []; }
export function patchBlock(value, index, patch) {
  return normalize(value).map((node, i) => i === index ? { ...node, ...patch } : node);
}
export function patchSpan(value, blockIndex, spanIndex, patch) {
  return normalize(value).map((node, i) => i !== blockIndex ? node : {
    ...node, children: (node.children || []).map((span, j) => j !== spanIndex ? span : { ...span, ...patch })
  });
}
export function toggleMark(value, blockIndex, spanIndex, mark) {
  const span = value?.[blockIndex]?.children?.[spanIndex];
  if (!span || span._type !== 'span') return value;
  const old = Array.isArray(span.marks) ? span.marks : [];
  const next = old.includes(mark) ? old.filter(m => m !== mark) : [...old, mark];
  return patchSpan(value, blockIndex, spanIndex, { marks: next });
}
/** Apply a decorator to the selected characters only; surrounding spans retain marks. */
export function markTextRange(value, blockIndex, spanIndex, start, end, mark) {
  const node = value?.[blockIndex], span = node?.children?.[spanIndex];
  if (span?._type !== 'span' || !Number.isInteger(start) || !Number.isInteger(end)) return value;
  const text = String(span.text ?? '');
  if (start < 0 || end > text.length || end <= start) return toggleMark(value, blockIndex, spanIndex, mark);
  const before = text.slice(0,start), chosen = text.slice(start,end), after = text.slice(end);
  const marks = Array.isArray(span.marks) ? span.marks : [];
  const chosenMarks = marks.includes(mark) ? marks.filter(m=>m!==mark) : [...marks,mark];
  const childKey = span._key || `span-${spanIndex}`;
  const replacement = [
    ...(before ? [{...span,text:before,_key:`${childKey}-pre`}] : []),
    {...span,text:chosen,marks:chosenMarks,_key:`${childKey}-selected`},
    ...(after ? [{...span,text:after,_key:`${childKey}-post`}] : [])
  ];
  return patchBlock(value,blockIndex,{children:[...node.children.slice(0,spanIndex),...replacement,...node.children.slice(spanIndex+1)]});
}
export function insertBlock(value, index, block) {
  const next = [...normalize(value)]; next.splice(index, 0, block); return next;
}
export function removeBlock(value, index) { return normalize(value).filter((_,i) => i !== index); }
export function moveBlock(value, index, amount) {
  const next = [...normalize(value)], target = index + amount;
  if (target < 0 || target >= next.length) return value;
  const [node] = next.splice(index, 1); next.splice(target, 0, node); return next;
}
export function rowsOf(node) {
  if (Array.isArray(node.tableRows) && node.tableRows.length) {
    return node.tableRows.map(row => Array.from({length: Math.max(1, Math.min(5, Number(row.columnCount) || 3))}, (_,i) => ({
      text: String(row[`cell${i+1}`] ?? ''), colspan: Number(row[`span${i+1}`]) || 1, header: Boolean(row[`header${i+1}`])
    })));
  }
  return Array.isArray(node.rows) ? node.rows.map(row => row.map(cell => ({...cell}))) : [];
}
export function withRows(value, index, rows) {
  const tableRows = rows.map(row => {
    const obj = {columnCount: row.length};
    row.forEach((cell,i) => { obj[`cell${i+1}`] = cell.text ?? ''; obj[`span${i+1}`] = Number(cell.colspan) || 1; obj[`header${i+1}`] = Boolean(cell.header); });
    return obj;
  });
  return patchBlock(value,index,{ rows, tableRows });
}
export function updateCell(value, index, rowIndex, colIndex, patch) {
  const rows = rowsOf(value[index]);
  rows[rowIndex] = rows[rowIndex].map((c,i) => i === colIndex ? {...c,...patch} : c);
  return withRows(value,index,rows);
}
export function appendRow(value,index) {
  const rows=rowsOf(value[index]); const cols=Math.min(5, Math.max(1,rows[0]?.length||3));
  return withRows(value,index,[...rows,Array.from({length:cols},()=>({text:'',colspan:1,header:false}))]);
}
export function appendColumn(value,index) {
  const rows=rowsOf(value[index]); if(!rows.length || rows.some(r=>r.length>=5)) return value;
  return withRows(value,index,rows.map(r=>[...r,{text:'',colspan:1,header:false}]));
}
export function trimRow(value,index) {
  const rows=rowsOf(value[index]);return rows.length>1?withRows(value,index,rows.slice(0,-1)):value;
}
export function trimColumn(value,index) {
  const rows=rowsOf(value[index]);return rows.length && rows.every(r=>r.length>1)?withRows(value,index,rows.map(r=>r.slice(0,-1))):value;
}
export function newBlock(type) {
  const key = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `drb-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if(type === 'drbulja_table') return {_type:type,_key:key,rows:[[{text:'',header:true},{text:'',header:true}],[{text:''},{text:''}]]};
  if(type === 'drbulja_equation') return {_type:type,_key:key,latex:'',display:'display'};
  if(type === 'drbulja_figure') return {_type:type,_key:key,figureKey:'',caption:'',alt:''};
  return {_type:'block',_key:key,style:type==='h2'?'h2':type==='h3'?'h3':'normal',markDefs:[],children:[{_type:'span',_key:`${key}-span`,text:'',marks:[]}]};
}
