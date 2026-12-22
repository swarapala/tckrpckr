import { supabase } from '../lib/supabase';

/** Whether the user gets the weekly email. Null if supabase/weekly-email.sql hasn't been run yet. */
export const getWeeklyEmail = async (): Promise<boolean | null> => {
  const { data, error } = await supabase.from('weekly_email').select('enabled').maybeSingle();
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return null;
    console.error('Error fetching the weekly email setting:', error);
    throw new Error("Your weekly email setting couldn't be loaded. Please try again shortly.");
  }
  return data?.enabled ?? false;
};

export const setWeeklyEmail = async (on: boolean): Promise<void> => {
  const { error } = await supabase.rpc('set_weekly_email', { p_on: on });
  if (error) {
    console.error('Error saving the weekly email setting:', error);
    throw new Error("Your choice couldn't be saved. Please try again.");
  }
};
