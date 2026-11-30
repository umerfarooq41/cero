import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { supabase } from '@/lib/supabase';
export function useInstitutions(){
 const {user}=useAuth();
 return useQuery({queryKey:['institutions',user?.id],enabled:!!user?.id,queryFn:async()=>{const {data,error}=await supabase.from('user_institutions').select('name').order('name');if(error)throw error;return data||[];}});
}
export function useManageInstitution(){
 const qc=useQueryClient();
 return async(action,name,newName=null)=>{const {error}=await supabase.rpc('cero_manage_institution',{p_action:action,p_name:name,p_new_name:newName});if(error)throw error;await Promise.all([qc.invalidateQueries({queryKey:['institutions']}),qc.invalidateQueries({queryKey:['accounts']})]);};
}
