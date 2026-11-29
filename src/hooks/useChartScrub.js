import {useState,useRef} from 'react';

export default function useChartScrub(count, defaultIndex, maxIndex=count-1){
 const [selected,setSelected]=useState(null);
 const [keyboard,setKeyboard]=useState(false);
 const gesture=useRef(null);
 const limit=Math.max(0,maxIndex);
 const index=Math.min(limit,Math.max(0,selected??defaultIndex));
 const pick=e=>{
   const rect=e.currentTarget.getBoundingClientRect();
   const fraction=(e.clientX-rect.left-8)/Math.max(1,rect.width-16);
   const next=Math.max(0,Math.min(limit,Math.round(fraction*Math.max(0,count-1))));
   setSelected(next);
 };
 const props={
   tabIndex:0,role:'slider','aria-valuemin':0,'aria-valuemax':limit,'aria-valuenow':index,'data-keyboard':keyboard?'true':'false',
   onPointerDown:e=>{
     setKeyboard(false);
     gesture.current={x:e.clientX,y:e.clientY,id:e.pointerId,mode:'pending'};
     pick(e);
   },
   onPointerMove:e=>{
     if(e.pointerType==='mouse'){setKeyboard(false);pick(e);return;}
     const g=gesture.current;
     if(!g||g.id!==e.pointerId||g.mode==='vertical')return;
     if(g.mode==='pending'){
       const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y);
       if(Math.max(dx,dy)<5)return;
       g.mode=dx>=dy?'horizontal':'vertical';
       if(g.mode==='vertical'){setSelected(null);return;}
       e.currentTarget.setPointerCapture(e.pointerId);
     }
     pick(e);
   },
   onPointerUp:e=>{
     gesture.current=null;
     if(e.pointerType!=='mouse')setSelected(null);
   },
   onPointerCancel:()=>{gesture.current=null;setSelected(null);},
   onLostPointerCapture:e=>{if(e.pointerType!=='mouse'){gesture.current=null;setSelected(null);}},
   onPointerLeave:e=>{if(e.pointerType==='mouse'||!e.currentTarget.hasPointerCapture(e.pointerId)){gesture.current=null;setSelected(null);}},
   onBlur:()=>{setKeyboard(false);setSelected(null);},
   onKeyDown:e=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key)){setKeyboard(true);e.preventDefault();if(e.key==='Escape')setSelected(null);else setSelected(e.key==='Home'?0:e.key==='End'?limit:Math.max(0,Math.min(limit,index+(e.key==='ArrowLeft'?-1:1))));}}
 };
 return {index,selected,reset:()=>setSelected(null),props};
}
