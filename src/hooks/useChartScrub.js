import {useState,useRef} from 'react';
export default function useChartScrub(count, defaultIndex, maxIndex=count-1){
 const [selected,setSelected]=useState(null);
 const start=useRef(null);
 const limit=Math.max(0,maxIndex);
 const index=Math.min(limit,Math.max(0,selected??defaultIndex));
 const pick=e=>{
   const rect=e.currentTarget.getBoundingClientRect();
   const fraction=(e.clientX-rect.left-8)/Math.max(1,rect.width-16);
   setSelected(Math.max(0,Math.min(limit,Math.round(fraction*Math.max(0,count-1)))));
 };
 const props={
   tabIndex:0,role:'slider','aria-valuemin':0,'aria-valuemax':limit,'aria-valuenow':index,
   onPointerDown:e=>{start.current={x:e.clientX,y:e.clientY};pick(e);},
   onPointerMove:e=>{
     if(e.pointerType==='mouse'){pick(e);return;}
     if(!start.current)return;
     const dx=Math.abs(e.clientX-start.current.x),dy=Math.abs(e.clientY-start.current.y);
     if(dx>5&&dx>dy){if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);pick(e);}
   },
   onPointerUp:()=>{start.current=null;},
   onPointerCancel:()=>{start.current=null;setSelected(null);},
   onPointerLeave:e=>{if(e.pointerType==='mouse')setSelected(null);},
   onBlur:()=>setSelected(null),
   onKeyDown:e=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key)){e.preventDefault();if(e.key==='Escape')setSelected(null);else setSelected(e.key==='Home'?0:e.key==='End'?limit:Math.max(0,Math.min(limit,index+(e.key==='ArrowLeft'?-1:1))));}}
 };
 return {index,selected,reset:()=>setSelected(null),props};
}
