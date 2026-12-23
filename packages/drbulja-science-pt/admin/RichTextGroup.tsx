import * as React from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { toTiptap, fromTiptap, canRichEdit } from './portable-text-rich-adapter.mjs';
export { canRichEdit } from './portable-text-rich-adapter.mjs';

type PT = Record<string, any>;
type Props = { blocks: PT[]; onChange: (blocks: PT[]) => void; readOnly?: boolean };
const button:React.CSSProperties={padding:'5px 8px',border:'1px solid #d2d2d8',background:'white',borderRadius:5,cursor:'pointer'};
export function RichTextGroup({blocks,onChange,readOnly=false}:Props){
  // Rich text only for paragraphs whose Portable Text annotations are fully supported.
  // Specialized blocks are intentionally outside this editor and cannot be discarded by TipTap.
  const onChangeRef=React.useRef(onChange); onChangeRef.current=onChange;
  const originalRef=React.useRef(blocks); originalRef.current=blocks;
  const editor=useEditor({
    immediatelyRender:false,
    shouldRerenderOnTransaction:true,
    extensions:[StarterKit.configure({horizontalRule:false,codeBlock:false,heading:{levels:[2,3,4]}}),Subscript,Superscript],
    content:toTiptap(blocks),
    onUpdate:({editor})=>{
      const next=fromTiptap(editor.getJSON().content||[],originalRef.current);
      onChangeRef.current(next);
    },
    editorProps:{attributes:{class:'drbulja-rich-text',style:'min-height:60px;outline:none;line-height:1.7;font-size:16px;'}}
  });
  React.useEffect(()=>{editor?.setEditable(!readOnly);},[editor,readOnly]);
  if(!editor)return <p>Loading rich text editor…</p>;
  const action=(label:string,fn:()=>void,active=false)=><button type="button" aria-pressed={active} style={{...button,background:active?'#ffedd5':'white'}} onMouseDown={e=>e.preventDefault()} onClick={fn}>{label}</button>;
  return <div style={{border:'1px solid #dededc',borderRadius:8,padding:10,background:'#fff'}}>
    {!readOnly&&<div style={{display:'flex',gap:5,flexWrap:'wrap',marginBottom:9}}>
      {action('B',()=>editor.chain().focus().toggleBold().run(),editor.isActive('bold'))}
      {action('I',()=>editor.chain().focus().toggleItalic().run(),editor.isActive('italic'))}
      {action('X₂',()=>editor.chain().focus().toggleSubscript().run(),editor.isActive('subscript'))}
      {action('X²',()=>editor.chain().focus().toggleSuperscript().run(),editor.isActive('superscript'))}
      {action('H2',()=>editor.chain().focus().toggleHeading({level:2}).run(),editor.isActive('heading',{level:2}))}
      {action('H3',()=>editor.chain().focus().toggleHeading({level:3}).run(),editor.isActive('heading',{level:3}))}
      {action('• List',()=>editor.chain().focus().toggleBulletList().run())}
      {action('1. List',()=>editor.chain().focus().toggleOrderedList().run())}
      {action('↶',()=>editor.chain().focus().undo().run())}
      {action('↷',()=>editor.chain().focus().redo().run())}
      {action('Link',()=>{
        const href=window.prompt('Link URL (https://...)',editor.getAttributes('link').href||'');
        if(href===null)return;
        if(!href){editor.chain().focus().unsetLink().run();return;}
        if(!/^https?:\/\//i.test(href) && !href.startsWith('/') && !href.startsWith('#'))return window.alert('Use an http(s), site-relative or anchor URL.');
        editor.chain().focus().setLink({href}).run();
      },editor.isActive('link'))}
    </div>}
    <style>{`.drbulja-rich-text p { margin: 0.55em 0; }
      .drbulja-rich-text h2 { font-size: 1.45em; font-weight: 700; margin: 0.75em 0 0.4em; }
      .drbulja-rich-text h3 { font-size: 1.22em; font-weight: 700; margin: 0.7em 0 0.4em; }
      .drbulja-rich-text blockquote { border-left: 3px solid #e4a352; margin: 1em 0; padding-left: 1em; }
      .drbulja-rich-text ul { padding-left: 1.5em; list-style: disc; }
      .drbulja-rich-text ol { padding-left: 1.5em; list-style: decimal; }
      .drbulja-rich-text a { color:#ae5d12; text-decoration:underline; }
      .drbulja-rich-text sub { vertical-align:sub; font-size:.75em; }
      .drbulja-rich-text sup { vertical-align:super; font-size:.75em; }`}</style>
    <EditorContent editor={editor}/>
    {!readOnly&&<small style={{color:'#71717a'}}>Rich text uses the TipTap editing engine. The EmDash Save/Publish button commits your changes.</small>}
  </div>;
}
