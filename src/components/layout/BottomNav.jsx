import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarCheck,
  LayoutDashboard,
  Receipt,
  Plus,
  WalletCards,
} from 'lucide-react';
import { cn } from '@/lib/utils';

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

export default function BottomNav() {
  const location = useLocation();
  const navigate=useNavigate();
  const [menu,setMenu]=useState(false);
  const transaction=()=>navigate('/add-transaction',{state:{backgroundLocation:location,returnToOrigin:true}});
  const add=()=>{const p=location.pathname;if(p==='/settings'){setMenu(x=>!x);return;}if(p==='/accounts'){navigate('/add-account',{state:{backgroundLocation:location}});return;}if(p==='/'||p==='/transactions'){transaction();return;}window.dispatchEvent(new CustomEvent('cero:context-add'));};

  return (
    <>
      <BottomNavStyles />
      {menu&&location.pathname==='/settings'&&<div className="fixed inset-0 z-[60] md:hidden"><button type="button" aria-label="Close create menu" className="absolute inset-0 bg-black/30" onClick={()=>setMenu(false)}/><div className="absolute inset-x-3 bottom-[var(--app-bottom-nav-height)] rounded-xl border border-border bg-popover p-3 shadow-lg"><h2 className="px-2 py-2 font-semibold">Create new</h2>{[['Add transaction','/add-transaction'],['Add account','/add-account'],['Add category or group','/plan'],['Add payee','/settings/payees'],['Add institution','/settings/institutions'],['Add recurring rule','/settings/recurring'],['Add goal','/settings/goals']].map(([label,path])=><button key={path} type="button" className="block w-full rounded-md px-2 py-2 text-left text-sm hover:bg-muted" onClick={()=>{setMenu(false);if(path==='/add-transaction')transaction();else if(path==='/add-account')navigate(path,{state:{backgroundLocation:location}});else navigate(path,{state:{contextCreate:true}});}}>{label}</button>)}</div></div>}

      <nav className="app-bottom-nav fixed inset-x-0 bottom-0 z-50 md:hidden">
        <div className="mx-auto grid h-full w-full max-w-3xl grid-cols-5">
          {[...navItems.slice(0,2),{path:'/add-transaction',label:'Add',icon:Plus,action:true},...navItems.slice(2)].map((item) => {
            if(item.action)return <button type="button" key={item.path} onClick={add} aria-label="Add" className="flex flex-col items-center justify-center gap-1"><span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Plus className="size-6"/></span><span className="text-[10px] font-medium text-primary">Add</span></button>;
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
