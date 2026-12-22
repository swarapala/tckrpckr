import type { AuthError } from '@supabase/supabase-js';

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Check them, or choose Forgot password.",
  email_not_confirmed: 'Please confirm your email first. Open the link we sent you, or send a new one below.',
  email_address_invalid: "That email address doesn't look right. Please check it.",
  email_address_not_authorized: "We couldn't send an email to that address. Please try again later.",
  over_email_send_rate_limit: "We've sent a lot of emails in the past hour. Please wait a while and try again.",
  over_request_rate_limit: 'Too many tries. Please wait a few minutes and try again.',
  signup_disabled: 'New accounts are closed at the moment. Please check back later.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Please choose a longer password that is harder to guess.',
  same_password: 'Please choose a password that is different from your old one.',
  session_not_found: 'This link has expired. Please ask for a new one.',
};

/** What went wrong, in plain words. */
export const authErrorText = (error: AuthError) =>
  MESSAGES[error.code ?? ''] ?? "That didn't work. Please try again in a few minutes.";
