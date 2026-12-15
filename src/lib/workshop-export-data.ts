import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/lib/paginate';

/** Read every authorized row before creating a workshop download. */
export async function fetchWorkshopExportData(workshopId: string) {
  const [dbFiles, workersData, profilesData, attendanceData, adjustmentsData, paymentsData, incomeData] = await Promise.all([
    fetchAllPages<any>((from, to) => supabase.from('workshop_files').select('*')
      .eq('workshop_id', workshopId).order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('workers').select('id, name, category')
      .order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('profiles').select('user_id, full_name')
      .order('user_id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('attendance').select('*')
      .eq('workshop_id', workshopId).order('work_date').order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('worker_adjustments').select('*')
      .eq('workshop_id', workshopId).order('work_date').order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('payments').select('*')
      .eq('workshop_id', workshopId).order('payment_date').order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('income').select('*')
      .eq('workshop_id', workshopId).order('income_date').order('id').range(from, to)),
  ]);
  return { dbFiles, workersData, profilesData, attendanceData, adjustmentsData, paymentsData, incomeData };
}