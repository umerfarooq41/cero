import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Landmark,
  Repeat,
  Settings2,
  SlidersHorizontal,
  Star,
  Target,
  User,
  LayoutDashboard,
  Receipt,
  Plus,
  WalletCards,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const navItems = [
  {
    path: '/',
    icon: LayoutDashboard,
    label: 'Dashboard',
    matches: ['/'],
    exact: true,
  },
  {
    path: '/plan',
    icon: CalendarCheck,
    label: 'Plan',
    matches: ['/plan', '/edit-plan'],
  },
  {
    path: '/transactions',
    icon: Receipt,
    label: 'Transactions',
    matches: ['/transactions', '/add-transaction'],
  },
  {
    path: '/accounts',
    icon: WalletCards,
    label: 'Accounts',
    matches: ['/accounts', '/add-account'],
  },

];

function isNavItemActive(pathname, item) {
  if (item.exact) return pathname === item.path;

  return item.matches.some((path) => {
    return pathname === path || pathname.startsWith(`${path}/`);
  });
}

function BottomNavStyles() {
  return (
    <style>
      {`
        html {
          --app-safe-area-bottom: env(safe-area-inset-bottom, 0px);
          --app-bottom-nav-height: calc(4.25rem + var(--app-safe-area-bottom));
        }

        .app-bottom-nav {
          height: var(--app-bottom-nav-height);
          padding-bottom: var(--app-safe-area-bottom);
          border: 0 !important;
          border-top: 1px solid hsl(var(--border)) !important;
          border-bottom: 0 !important;
          outline: 0 !important;
          background: hsl(var(--background)) !important;
          background-color: hsl(var(--background)) !important;
          background-image: none !important;
          box-shadow: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
      `}
    </style>
  );
}

const choices = [
  ['Accounts', '/accounts', WalletCards],
  ['Plan', '/plan', CalendarCheck],
  ['Transactions', '/transactions', Receipt],
  ['Scheduled transactions', '/transactions?tab=scheduled', CalendarClock],
  ['Dashboard', '/', LayoutDashboard],
  ['Recurring', '/settings/recurring', Repeat],
  ['Goals', '/settings/goals', Target],
  ['Payees', '/settings/payees', User],
  ['Institutions', '/settings/institutions', Landmark],
  ['Settings', '/settings', Settings2],
];

export default function BottomNav() {
  const location = useLocation();
  const navigate=useNavigate();
  const [menu,setMenu]=useState(false);
  const [favoritesOpen,setFavoritesOpen]=useState(false);
  const [flyout,setFlyout]=useState(null);
  const flyoutRef=useRef(null);
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cero:favorites'));
      if (Array.isArray(saved)) return [...new Set(saved)].filter(path => choices.some(choice => choice[1] === path));
    } catch {
      // Fall back to the defaults when storage is unavailable.
    }
    return ['/accounts', '/settings/recurring', '/settings/goals', '/transactions?tab=scheduled'];
  });
  useEffect(() => {
    try {
      if (localStorage.getItem('cero:favorites:scheduled-v1')) return;
      const next = [...new Set([...favorites, '/transactions?tab=scheduled'])];
      localStorage.setItem('cero:favorites', JSON.stringify(next));
      localStorage.setItem('cero:favorites:scheduled-v1', '1');
      setFavorites(next);
    } catch { /* Existing favorites remain usable without storage. */ }
  }, [favorites]);
  const [editing,setEditing]=useState(false);
  const favoritesTrigger = useRef(null);
  const timer=useRef(null), origin=useRef(null), held=useRef(false);
  const cancel=()=>{clearTimeout(timer.current);timer.current=null;};
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{setFavoritesOpen(false);setFlyout(null);setMenu(false);},[location.pathname,location.search]);
  const toggleFavorite=path=>setFavorites(old=>{const next=old.includes(path)?old.filter(p=>p!==path):[...old,path];try{localStorage.setItem('cero:favorites',JSON.stringify(next));}catch { /* Keep the change in memory if storage is unavailable. */ }return next;});
  const reorder=(path,step)=>setFavorites(old=>{const i=old.indexOf(path),j=i+step;if(i<0||j<0||j>=old.length)return old;const next=[...old];[next[i],next[j]]=[next[j],next[i]];try{localStorage.setItem('cero:favorites',JSON.stringify(next));}catch { /* Keep the change in memory if storage is unavailable. */ }return next;});
  const start=e=>{if(e.button!==0)return;held.current=false;favoritesTrigger.current=e.currentTarget;origin.current=[e.clientX,e.clientY];cancel();timer.current=setTimeout(()=>{held.current=true;setMenu(false);setEditing(false);setFavoritesOpen(true);},450);};
  const move=e=>{if(origin.current&&Math.hypot(e.clientX-origin.current[0],e.clientY-origin.current[1])>10)cancel();};
  const transaction=useCallback(()=>navigate('/add-transaction',{state:{backgroundLocation:location,returnToOrigin:true}}),[location,navigate]);
  const add=useCallback(()=>{const p=location.pathname;if(p==='/settings'){setMenu(x=>!x);return;}if(p==='/accounts'){navigate('/add-account',{state:{backgroundLocation:location}});return;}if(p==='/'||p==='/transactions'){transaction();return;}window.dispatchEvent(new CustomEvent('cero:context-add'));},[location,navigate,transaction]);

  useEffect(()=>{const quick=()=>{const anchor=document.querySelector('[data-quick-nav-anchor]');favoritesTrigger.current=anchor||document.activeElement;setMenu(false);setEditing(false);if(anchor&&anchor.getClientRects().length&&window.innerWidth>=768){const rect=anchor.getBoundingClientRect();setFavoritesOpen(false);setFlyout(old=>old?null:{left:Math.max(8,Math.min(rect.right+8,window.innerWidth-288)),top:Math.max(8,Math.min(rect.top,window.innerHeight-420))});}else setFavoritesOpen(true);};const customize=()=>{setFlyout(null);favoritesTrigger.current=document.activeElement;setMenu(false);setEditing(true);setFavoritesOpen(true);};window.addEventListener('cero:customize-nav',customize);window.addEventListener('cero:global-add',add);window.addEventListener('cero:quick-nav',quick);return()=>{window.removeEventListener('cero:customize-nav',customize);window.removeEventListener('cero:global-add',add);window.removeEventListener('cero:quick-nav',quick);};},[add]);
  useEffect(()=>{
    if(!flyout)return;
    const close=()=>setFlyout(null);
    const outside=e=>{if(!flyoutRef.current?.contains(e.target)&&!e.target.closest?.('[data-quick-nav-anchor]'))close();};
    const key=e=>{if(e.key==='Escape'){close();favoritesTrigger.current?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);window.addEventListener('resize',close);
    flyoutRef.current?.querySelector('button')?.focus({preventScroll:true});
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);window.removeEventListener('resize',close);};
  },[flyout]);
  useEffect(()=>{document.querySelector('[data-quick-nav-anchor]')?.setAttribute('aria-expanded',String(Boolean(flyout)));},[flyout]);
  const favoriteChoices = favorites.map(path => choices.find(choice => choice[1] === path)).filter(Boolean);
  const visibleChoices = editing
    ? [...favoriteChoices, ...choices.filter(([, path]) => !favorites.includes(path))]
    : favoriteChoices;

  return (
    <>
      <BottomNavStyles />
      {flyout&&createPortal(<motion.div ref={flyoutRef} id="cero-quick-flyout" role="region" aria-label="Quick navigation" initial={{opacity:0,x:-5}} animate={{opacity:1,x:0}} transition={{duration:.14}} style={{left:flyout.left,top:flyout.top,maxHeight:'calc(100dvh - '+(flyout.top+8)+'px)'}} className="fixed z-[100] w-[280px] overflow-y-auto rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-xl">
        <h2 className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Quick navigation</h2>
        {favoriteChoices.map(([label,path,Icon])=><button key={path} type="button" className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-[15px] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={()=>{setFlyout(null);navigate(path);}}><Icon className="size-5 shrink-0 text-primary" aria-hidden="true"/><span>{label}</span></button>)}
        {!favoriteChoices.length&&<p className="px-3 py-2 text-sm text-muted-foreground">No favorites yet.</p>}
        <div className="mt-2 border-t border-border pt-2"><button type="button" className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-[15px] hover:bg-muted" onClick={()=>{setFlyout(null);setEditing(true);setFavoritesOpen(true);}}><SlidersHorizontal className="size-4" aria-hidden="true"/>Customize favorites</button></div>
      </motion.div>,document.body)}

      <Sheet open={favoritesOpen} onOpenChange={setFavoritesOpen}>
        <SheetContent side="bottom" className="flex max-h-[min(80dvh,42rem)] flex-col" onCloseAutoFocus={(event) => {
          if (favoritesTrigger.current?.isConnected) {
            event.preventDefault();
            favoritesTrigger.current.focus({ preventScroll: true });
          }
        }}>
          <SheetHeader>
            <SheetTitle>{editing ? 'Customize favorites' : 'Quick navigation'}</SheetTitle>
            <SheetDescription>{editing ? 'Choose shortcuts and move your favorites into order.' : 'Jump to a favorite page.'}</SheetDescription>
          </SheetHeader>
          <ul aria-label={editing ? 'Available shortcuts' : 'Favorite pages'} className="app-dialog-scroll min-h-0 overflow-y-auto overscroll-contain">
            {visibleChoices.map(([label, path, Icon]) => {
              const index = favorites.indexOf(path);
              const selected = index >= 0;
              return (
                <li key={path} className="flex items-center gap-1">
                  <button type="button" aria-pressed={editing ? selected : undefined}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => { if (editing) toggleFavorite(path); else { favoritesTrigger.current = null; setFavoritesOpen(false); navigate(path); } }}>
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {editing ? <Star aria-hidden="true" className={cn('size-4 shrink-0', selected ? 'fill-primary text-primary' : 'text-muted-foreground')} /> : <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
                  </button>
                  {editing && selected && <>
                    <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => reorder(path, -1)}><ChevronUp className="size-4" aria-hidden="true" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Move ${label} down`} disabled={index === favorites.length - 1} onClick={() => reorder(path, 1)}><ChevronDown className="size-4" aria-hidden="true" /></Button>
                  </>}
                </li>
              );
            })}
            {!visibleChoices.length && <li className="px-2 py-4 text-sm text-muted-foreground">No favorites yet.</li>}
          </ul>
          <SheetFooter className="app-dialog-actions shrink-0">
            {editing ? <Button type="button" onClick={() => setEditing(false)}>Done</Button>
              : <Button type="button" variant="outline" onClick={() => setEditing(true)}><SlidersHorizontal aria-hidden="true" className="mr-2 size-4" />Customize favorites</Button>}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      {menu&&location.pathname==='/settings'&&<div className="fixed inset-0 z-[60]"><button type="button" aria-label="Close create menu" className="absolute inset-0 bg-black/30" onClick={()=>setMenu(false)}/><div className="absolute inset-x-3 bottom-[var(--app-bottom-nav-height)] md:bottom-auto md:top-24 md:left-20 md:right-auto md:w-72 rounded-xl border border-border bg-popover p-3 shadow-lg"><h2 className="px-2 py-2 font-semibold">Create new</h2>{[['Add transaction','/add-transaction'],['Add account','/add-account'],['Add category or group','/plan'],['Add payee','/settings/payees'],['Add institution','/settings/institutions'],['Add recurring rule','/settings/recurring'],['Add goal','/settings/goals']].map(([label,path])=><button key={path} type="button" className="block w-full rounded-md px-2 py-2 text-left text-sm hover:bg-muted" onClick={()=>{setMenu(false);if(path==='/add-transaction')transaction();else if(path==='/add-account')navigate(path,{state:{backgroundLocation:location}});else navigate(path,{state:{contextCreate:true}});}}>{label}</button>)}</div></div>}

      <nav className="app-bottom-nav fixed inset-x-0 bottom-0 z-50 md:hidden">
        <div className="mx-auto grid h-full w-full max-w-3xl grid-cols-5">
          {[...navItems.slice(0,2),{path:'/add-transaction',label:'Add',icon:Plus,action:true},...navItems.slice(2)].map((item) => {
            if(item.action)return <button type="button" key={item.path} onPointerDown={start} onPointerMove={move} onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel} onContextMenu={e=>{e.preventDefault();cancel();held.current=true;favoritesTrigger.current=e.currentTarget;setMenu(false);setEditing(false);setFavoritesOpen(true);}} onClick={()=>{if(held.current){held.current=false;return;}add();}} aria-label="Add" aria-description="Long press for quick navigation" className="flex flex-col items-center justify-center gap-1"><span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Plus className="size-6"/></span><span className="text-[10px] font-medium text-primary">Add</span></button>;
            const isActive = isNavItemActive(location.pathname, item);
            const Icon = item.icon;

            return (
              <Link
                key={item.path}
                to={item.path}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                data-haptic="true"
                className="group relative flex min-w-0 touch-manipulation items-center justify-center"
              >
                <motion.div
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                  className={cn(
                    'relative flex min-w-0 flex-col items-center justify-center gap-1 text-center transition-colors duration-200',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground/75 hover:text-foreground'
                  )}
                >
                  <motion.div
                    animate={{ scale: isActive ? 1.04 : 1, y: isActive ? -1 : 0 }}
                    transition={{ type: 'spring', stiffness: 430, damping: 28 }}
                    className="relative flex h-10 w-10 items-center justify-center rounded-full"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="bottom-nav-active-orb"
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-primary/10"
                        style={{
                          boxShadow: 'none',
                        }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}

                    {isActive && (
                      <motion.span
                        aria-hidden="true"
                        className="hidden"
                        initial={{ opacity: 0, scale: 0.75 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.75 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      />
                    )}

                    <Icon
                      className={cn(
                        'relative z-10 h-5 w-5 transition-all duration-200',
                        isActive
                          ? 'text-primary stroke-[2.65]'
                          : 'text-muted-foreground/80 stroke-[2.25] group-hover:text-foreground'
                      )}
                    />
                  </motion.div>

                  <motion.span
                    animate={{ opacity: isActive ? 1 : 0.68, y: isActive ? -1 : 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={cn(
                      'block max-w-full whitespace-nowrap text-[10px] leading-none transition-all duration-200',
                      isActive
                        ? 'font-bold text-primary'
                        : 'font-medium text-muted-foreground'
                    )}
                  >
                    {item.label}
                  </motion.span>
                </motion.div>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
