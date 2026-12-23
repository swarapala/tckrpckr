import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { getWeeklyEmailPreview, sendWeeklyEmailTest } from '../services/api';
import { getWeeklyEmail, setWeeklyEmail } from '../services/weeklyEmail';

const BUTTON = 'px-4 py-2.5 border border-white/15 hover:bg-white/5 rounded-lg transition-colors disabled:opacity-60';

/** Settings section for the weekly email: on or off, see it, and send one now. */
const WeeklyEmail: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showing, setShowing] = useState(false);

  const key = ['weeklyEmail', user?.id];
  const setting = useQuery({ queryKey: key, queryFn: getWeeklyEmail });
  const save = useMutation({
    mutationFn: setWeeklyEmail,
    onSuccess: (_, on) => queryClient.setQueryData(key, on),
  });
  const preview = useMutation({ mutationFn: getWeeklyEmailPreview, onSuccess: () => setShowing(true) });
  const test = useMutation({ mutationFn: sendWeeklyEmailTest });

  const on = setting.data === true;
  const problem = [setting.error, save.error, preview.error, test.error].find(Boolean) as Error | undefined;

  return (
    <section className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
      <h2 className="section-label mb-3">Weekly email</h2>
      <p className="text-white/75">
        Every Saturday morning: how each stock you hold moved that week, and the main headlines. It never includes your
        share counts or totals.
      </p>
      <p className="text-white/75 mt-2">
        Can't find it? Look in your spam folder or, in Gmail, the Promotions tab. Moving it to your inbox once helps later
        ones arrive there.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
        <span aria-live="polite">
          {setting.isLoading
            ? 'Loading…'
            : setting.data === null
              ? "The weekly email isn't available yet."
              : setting.isError
                ? ''
                : on
                  ? <>On. It goes to <span className="[overflow-wrap:anywhere]">{user?.email}</span>.</>
                  : 'Off'}
        </span>
        {typeof setting.data === 'boolean' && (
          <button
            onClick={() => save.mutate(!on)}
            disabled={save.isPending}
            className={on ? BUTTON : 'px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-onaccent rounded-lg transition-colors disabled:opacity-60'}
          >
            {save.isPending ? 'Saving…' : on ? 'Turn off' : 'Turn on'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 pt-4 border-t border-white/10">
        <button onClick={() => preview.mutate()} disabled={preview.isPending} className={BUTTON}>
          {preview.isPending ? 'Putting it together…' : "See last week's email"}
        </button>
        {typeof setting.data === 'boolean' && (
          <button onClick={() => test.mutate()} disabled={test.isPending} className={BUTTON}>
            {test.isPending ? 'Sending…' : 'Email it to me now'}
          </button>
        )}
      </div>

      {test.data && !test.isPending && (
        <p role="status" className="mt-3 break-words">
          Sent to {test.data.sentTo}. It can take a few minutes to arrive.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-red-400 mt-3">
          {problem.message}
        </p>
      )}

      {showing && preview.data && <Preview {...preview.data} onClose={() => setShowing(false)} />}
    </section>
  );
};

const Preview: React.FC<{ subject: string; html: string; onClose: () => void }> = ({ subject, html, onClose }) => {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="The weekly email"
        className="bg-black border border-white/15 rounded-xl w-full max-w-3xl h-full max-h-[56rem] flex flex-col"
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-white/10">
          <div className="min-w-0">
            <div className="text-sm text-white/75">Subject</div>
            <div>{subject}</div>
          </div>
          <button autoFocus onClick={onClose} className={BUTTON}>
            Close
          </button>
        </div>
        {/* No scripts can run in here, and links open in a new tab */}
        <iframe
          title="The weekly email"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={html.replace('<head>', '<head><base target="_blank">')}
          className="flex-1 w-full bg-[#ffffff]"
        />
      </div>
    </div>
  );
};

export default WeeklyEmail;
