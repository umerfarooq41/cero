export default function EditorTypeTabs({value,onChange,options,disabled=false,label='Type'}) {
 return <nav aria-label={label} className="flex">{options.map(({value:key,label,icon:Icon})=><button key={key} type="button" disabled={disabled} aria-pressed={value===key} onClick={()=>onChange(key)} className={'flex min-w-0 flex-1 items-center justify-center gap-1 border-b py-3 text-sm font-medium transition-colors disabled:opacity-60 '+(value===key?'border-primary text-primary':'border-border text-muted-foreground')}>{Icon&&<Icon className="size-4 shrink-0"/>}{label}</button>)}</nav>;
}
