import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useRef } from 'react';
import { motion } from 'framer-motion';

import DesktopTopNav from './DesktopTopNav';
import BottomNav from './BottomNav';
import ScrollManager from './ScrollManager';
import ErrorBoundary from '@/components/shared/ErrorBoundary';

const pageTransition = {
  duration: 0.18,
  ease: [0.22, 1, 0.36, 1],
};

export default function AppLayout() {
  const location = useLocation();
  const layout = useResponsiveLayout();
  const navigate=useNavigate();
  const gesture=useRef(null), suppress=useRef(0), direction=useRef(0);
  const paths=['/','/plan','/transactions','/accounts'];
  const start=e=>{
    gesture.current=null;
    if(e.touches.length!==1||!paths.includes(location.pathname)||document.querySelector('[role="dialog"],[aria-modal="true"]'))return;
    const t=e.touches[0], target=e.target;
    if(window.matchMedia('(min-width: 768px)').matches)return;
    if(t.clientX<24||t.clientX>window.innerWidth-24)return;
    const nav=target.closest('.app-bottom-nav');
    if(!nav&&target.closest('button,a,input,select,textarea,label,form,table,[role="slider"],[role="tablist"],[contenteditable],.recharts-wrapper,.touch-pan-y,[data-no-page-swipe],[class*="overflow-x"],[class*="chart"],[class*="Chart"]'))return;
    if(nav&&target.closest('button'))return;
    for(let node=target;node&&node!==e.currentTarget;node=node.parentElement){if(node.scrollWidth>node.clientWidth+4&&/auto|scroll/.test(getComputedStyle(node).overflowX))return;}
    gesture.current={x:t.clientX,y:t.clientY,path:location.pathname};
  };
  const move=e=>{const g=gesture.current;if(!g)return;if(e.touches.length!==1){gesture.current=null;return;}const t=e.touches[0];if(Math.abs(t.clientY-g.y)>18&&Math.abs(t.clientY-g.y)>Math.abs(t.clientX-g.x))gesture.current=null;};
  const end=e=>{
    const g=gesture.current;gesture.current=null;
    if(!g||g.path!==location.pathname||!e.changedTouches.length||document.querySelector('[role="dialog"],[aria-modal="true"]'))return;
    const t=e.changedTouches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
    if(Math.abs(dx)<70||Math.abs(dx)<Math.abs(dy)*1.6)return;
    const step=dx<0?1:-1,next=paths[paths.indexOf(g.path)+step];
    if(!next)return;
    suppress.current=Date.now()+450;direction.current=step;navigate(next);
  };

  return (
    <div onTouchStart={start} onTouchMove={move} onTouchCancel={()=>{gesture.current=null;}} onTouchEnd={end} onClickCapture={e=>{if(Date.now()<suppress.current){e.preventDefault();e.stopPropagation();}}} data-layout={layout} className="cero-desktop-workspace app-page-surface flex h-[100dvh] min-h-[100dvh] flex-col overflow-hidden md:flex-row">
      <ScrollManager />

      <DesktopTopNav />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <main className="app-page-surface app-main-scroll flex-1 overflow-y-auto md:pb-0">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, x: direction.current*24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={pageTransition}
            onAnimationComplete={()=>{direction.current=0;}}
            className="min-h-full"
          >
            <ErrorBoundary key={location.pathname}><Outlet /></ErrorBoundary>
          </motion.div>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
