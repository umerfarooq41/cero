import {useLocation,useNavigate} from 'react-router-dom';
import PageHeader from '@/components/layout/PageHeader';
import ManageRecurringPanel from '@/components/manage-plan/ManageRecurringPanel';
import ManageGoalsPanel from '@/components/manage-plan/ManageGoalsPanel';
import ManageCategoriesPanel from '@/components/manage-plan/ManageCategoriesPanel';
export default function ManagePlan(){
 const location=useLocation(),navigate=useNavigate();
 const params=new URLSearchParams(location.search);
 const tab=location.pathname.endsWith('/goals')?'goals':location.pathname.endsWith('/recurring')?'recurring':params.get('tab')||'recurring';
 const title=tab==='goals'?'Savings goals':tab==='categories'?'Categories':'Recurring';
 const back=location.state?.from==='plan'?'/plan':location.state?.from==='scheduled'?'/transactions?tab=scheduled':'/settings';
 return <div className="min-h-full"><PageHeader title={title} onBack={()=>navigate(back)}/><main className="cero-page-content mx-auto w-full max-w-7xl px-4 py-3 pb-24 md:pb-8 lg:px-8">{tab==='goals'?<ManageGoalsPanel/>:tab==='categories'?<ManageCategoriesPanel/>:<ManageRecurringPanel/>}</main></div>;
}
