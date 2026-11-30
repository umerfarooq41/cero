import EditorTypeTabs from '@/components/shared/EditorTypeTabs';
import {ArrowDownLeft as TypeIncome,ArrowUpRight as TypeExpense,PiggyBank as TypeSavings,ArrowLeftRight as TypeDebt} from 'lucide-react';
import {EditorPalette,EditorField} from '@/components/shared/EditorPrimitives';
import CompactChoiceChip from '@/components/shared/CompactChoiceChip';
import {EditorChoice} from '@/components/manage-plan/EditorFields';
import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { iconNames } from '@/components/shared/CategoryIcon';
import CategoryIcon from '@/components/shared/CategoryIcon';
import { cn } from '@/lib/utils';

const COLORS = [
  // Blues / Teals
  '#276FE4',
  '#16AAFE',
  '#5FCEF3',
  '#18D1C8',
  '#1B8989',
  '#2898BB',

  // Soft neutrals
  '#8CBC95',
  '#9CB3C7',
  '#6F979F',
  '#54887C',

  // Greens
  '#72AA00',
  '#38C17D',
  '#3BA40E',

  // Browns / Earth
  '#634E4A',
  '#A85539',
  '#A58F85',

  // Yellow / Orange
  '#EEB82D',
  '#FFB800',
  '#FF8B00',
  '#FF6D10',
  '#F84C00',

  // Reds
  '#FB2C2C',
  '#E40335',
  '#B1003B',

  // Pinks
  '#E98ABE',
  '#F39AB5',
  '#FA5C8C',
  '#E33BA3',

  // Purples
  '#B393EA',
  '#8C7EF0',
  '#6970ED',
  '#8845F5',
];

const randomColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];

export default function CategoryEditorModal({
  open,
  onClose,
  onSave,
  onDelete,
  onArchive,
  parentCategories = [],
  initialType = 'expense',
  editingCategory = null,
  allowGroups = false,
}) {


  const [name, setName] = useState('');
  const [type, setType] = useState(initialType);
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState(COLORS[0]);
  const [parentId, setParentId] = useState('');
  const [saving, setSaving] = useState(false);
  const [isGroup,setIsGroup]=useState(false);

  const isEditing = !!editingCategory?.id;
  const groupSchemaReady=parentCategories.some(c=>Object.prototype.hasOwnProperty.call(c,'is_group'));

  useEffect(() => {
    if (!open) return;

    if (editingCategory) {
      setName(editingCategory.name || '');
      setType(editingCategory.type || initialType);
      setIcon(editingCategory.icon || 'tag');
      setColor(editingCategory.color || COLORS[0]);
      setParentId(editingCategory.parent_id || '');
      setIsGroup(Boolean(editingCategory.is_group));
    } else {
      setName('');
      setType(initialType);
      setIcon('tag');
      setColor(randomColor());
      setParentId('');
      setIsGroup(false);
    }


  }, [open, editingCategory, initialType]);

  const handleSave = async () => {
    if (!name.trim()) return;

    setSaving(true);

    try {
      await onSave(
        {
          name: name.trim(),
          type,
          icon,
          color,
          parent_id: !isGroup && parentId && parentId !== 'none' ? parentId : null,
          ...(allowGroups && (groupSchemaReady || isGroup) ? {is_group:isGroup}:{}),
        },
        editingCategory?.id
      );

      onClose();
    } catch { /* caller displays the save error; keep editor open */ } finally {
      setSaving(false);
    }
  };

  const filteredParents = parentCategories.filter(
    (category) =>
      category.type === type &&
      !category.parent_id && !category.is_archived && (category.is_group || category.id===editingCategory?.parent_id) &&
      category.id !== editingCategory?.id
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md app-desktop-editor">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? (isGroup?'Edit Group':'Edit Category') : (isGroup?'New Group':'New Category')}
          </DialogTitle>
        </DialogHeader>

        <div className="app-dialog-scroll">
        <div className="flex items-center gap-3 py-2">
          <CategoryIcon icon={icon} color={color} size="lg" />

          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">
              {name.trim() || (isGroup?'Group Name':'Category Name')}
            </div>
            <div className="text-xs text-muted-foreground capitalize">
              {type}
            </div>
          </div>
        </div>

        <div className="space-y-4 py-2">
          {allowGroups&&<div className="space-y-1.5"><label className="text-sm font-medium text-foreground">Create as</label><div className="flex flex-wrap gap-1.5">{[false,true].map(group=><CompactChoiceChip key={String(group)} selected={isGroup===group} onClick={()=>{setIsGroup(group);if(group)setParentId('')}}>{group?'Group':'Category'}</CompactChoiceChip>)}</div>{isGroup&&<p className="text-xs text-muted-foreground">Groups summarize their categories and cannot receive transactions or allocations.</p>}</div>}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Name
            </label>
            <Input
              
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={'e.g. '+((isGroup?{income:'Employment Income',expense:'Living Expenses',savings:'Savings & Investments',debt:'Loans & Installments'}:{income:'Salary',expense:'Groceries',savings:'Emergency Fund',debt:'Car Loan'})[type]|| (isGroup?'New group':'New category'))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Type
            </label>

            <EditorTypeTabs value={type} onChange={v=>{setType(v);setParentId('')}} options={[{value:'income',label:'Income',icon:TypeIncome},{value:'expense',label:'Expense',icon:TypeExpense},{value:'savings',label:'Savings',icon:TypeSavings},{value:'debt',label:'Debt',icon:TypeDebt}]}/>
          </div>

          {!isGroup && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Parent group (optional)
              </label>

              <EditorChoice value={parentId||'none'} onChange={v=>setParentId(v==='none'?'':v)} items={[{id:'none',name:'None — standalone'},...filteredParents]}/>
            </div>
          )}

          <EditorPalette label={isGroup?'Group color':'Category color'} colors={COLORS} color={color} onColor={setColor} icon={icon} onIcon={setIcon}/>
        </div>

        </div>
        <DialogFooter className="app-dialog-actions">
          {editingCategory?.id && onDelete && <Button type="button" variant="ghost" className="text-destructive mr-auto" disabled={saving} onClick={()=>onDelete(editingCategory)}>Delete category</Button>}
          {editingCategory?.id && onArchive && <Button type="button" variant="outline" disabled={saving} onClick={()=>onArchive(editingCategory)}>Archive</Button>}
          <Button className="h-11 w-full rounded-xl text-sm font-semibold" onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? 'Saving…' : isEditing ? 'Save Changes' : isGroup?'Create group':'Create category'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}