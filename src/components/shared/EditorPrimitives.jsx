import {ChevronDown,Palette,Shapes,Tag} from 'lucide-react';
import CategoryIcon,{iconNames} from '@/components/shared/CategoryIcon';
import {cn} from '@/lib/utils';
function normalizeColor(value) {
  const text=String(value||'').trim().toLowerCase();
  if(/^#[0-9a-f]{3}$/.test(text))return '#'+text.slice(1).split('').map(c=>c+c).join('');
  return text;
}

export function EditorField({label,value,meta,icon:Icon,open,onToggle,children,disabled=false}) {
  return <section className="cero-editor-fields border-b border-border/60"><button type="button" disabled={disabled} aria-expanded={open} onClick={onToggle} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">{Icon&&<Icon className="size-5 shrink-0 text-muted-foreground"/>}<span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{label}</span><span className="cero-account-field-value block break-words text-sm text-foreground">{value}</span></span>{meta&&<span className="text-xs capitalize text-muted-foreground">{meta}</span>}<ChevronDown className={cn('size-4 shrink-0 text-muted-foreground',open&&'rotate-180')}/></button>{open&&<div className="space-y-2 pb-3">{children}</div>}</section>;
}

export function EditorPalette({label='Color',colors,color,onColor,icon,onIcon}){const palette=color&&!colors.some(x=>normalizeColor(x)===normalizeColor(color))?[...colors,color]:colors;return <><section className="py-3"><div className="mb-3 flex items-center gap-3"><Palette className="size-5 shrink-0 text-muted-foreground"/><span className="text-sm font-medium">{label}</span></div><div className="cero-account-palette">{palette.map(item=><button key={item} type="button" onClick={()=>onColor(item)} className={cn('app-color-swatch',normalizeColor(color)===normalizeColor(item)&&'is-selected')} style={{backgroundColor:item}} aria-label={'Use color '+item} aria-pressed={normalizeColor(color)===normalizeColor(item)}/>)}</div></section>{onIcon&&<section className="py-3"><div className="mb-3 flex items-center gap-3"><Shapes className="size-5 text-muted-foreground"/><span className="text-sm font-medium">Icon</span></div><div className="app-appearance-icons">{iconNames.map(item=><button key={item} type="button" onClick={()=>onIcon(item)} className={cn('app-icon-choice',icon===item&&'is-selected')} aria-label={'Use icon '+item} aria-pressed={icon===item}><CategoryIcon icon={item} color={icon===item?color:'#888'} size="sm" bare/></button>)}</div></section>}</>}

export function EditorInput({label,icon:Icon=Tag,multiline=false,inputRef,className,...props}){const Control=multiline?'textarea':'input';return <label className={cn("cero-account-input-row flex items-center gap-3 py-2",multiline&&"cero-note-row")}><Icon className="size-5 shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{label}</span><Control {...(multiline?{rows:2}:{})} {...props} ref={inputRef} className={cn("cero-account-value-input w-full bg-transparent text-sm outline-none",className)} style={{fontFamily:'inherit',fontFeatureSettings:'normal',fontVariantNumeric:'normal'}}/></span></label>}
