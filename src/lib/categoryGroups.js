// Presentation-only category organization. Never select a group as a financial category.
export function groupCategoryChoices(items=[], categories=items, query=''){
 const parents=new Map(categories.filter(c=>c.is_group&&!c.is_archived).map(c=>[c.id,c]));
 const buckets=new Map();
 const term=String(query).trim().toLowerCase();
 for(const item of items){
  if(item.is_group)continue;
  const parent=parents.get(item.parent_id);
  if(term&&!String(item.name||'').toLowerCase().includes(term)&&!String(parent?.name||'').toLowerCase().includes(term))continue;
  const id=parent?.id||'standalone';
  if(!buckets.has(id))buckets.set(id,{id,name:parent?.name||'Standalone categories',icon:parent?.icon,color:parent?.color,items:[]});
  buckets.get(id).items.push(item);
 }
 return [...buckets.values()].sort((a,b)=>a.id==='standalone'?1:b.id==='standalone'?-1:a.name.localeCompare(b.name));
}
export function categoryFilterOptions(categories=[]){
 const groups=groupCategoryChoices(categories,categories);
 return [...categories.filter(c=>c.is_group&&!c.is_archived).map(c=>({...c,name:c.name+' (group)'})),...groups.flatMap(g=>g.items)];
}
