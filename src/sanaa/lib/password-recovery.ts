import { supabase } from '@/integrations/supabase/client';

const markerKey = 'sanaa-password-recovery-user';
let recoveryUser = '';

// Register before Auth finishes consuming the recovery hash; store no tokens.
if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      recoveryUser = session?.user.id ?? '';
      try { sessionStorage.setItem(markerKey, recoveryUser); } catch { /* memory fallback */ }
      if (window.location.pathname.replace(/\/$/, '') !== '/reset-password') {
        window.location.replace('/reset-password');
      }
    } else if (event === 'SIGNED_OUT') {
      recoveryUser = '';
      try { sessionStorage.removeItem(markerKey); } catch { /* memory fallback */ }
    }
  });
}

export async function requestPasswordRecovery(email: string, origin: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${origin}/reset-password`,
  });
  if (!error) return '';
  return error.status === 429 ? 'rate' : 'send';
}

export async function hasRecoverySession() {
  // Await initialization (and PASSWORD_RECOVERY) before inspecting the marker.
  await supabase.auth.getSession();
  const { data, error } = await supabase.auth.getUser();
  let marker = recoveryUser;
  try { marker = sessionStorage.getItem(markerKey) || marker; } catch { /* memory fallback */ }
  return !error && !!data.user && marker === data.user.id;
}

export function passwordProblem(password: string, confirmation: string) {
  if (password.length < 8 || new TextEncoder().encode(password).length > 72) return 'length';
  if (password !== confirmation) return 'match';
  return '';
}

export async function completePasswordRecovery(password: string, confirmation: string) {
  const problem = passwordProblem(password, confirmation);
  if (problem) return problem;
  if (!(await hasRecoverySession())) return 'expired';
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return error.code === 'same_password' ? 'same' : 'update';
  recoveryUser = '';
  try { sessionStorage.removeItem(markerKey); } catch { /* memory fallback */ }
  await supabase.auth.signOut({ scope: 'local' });
  return '';
}