import { NavLink } from 'react-router-dom';
import { History, MessageSquareText } from 'lucide-react';

export function AskSubNav() {
  return (
    <nav aria-label="Ask navigation" className="flex items-center gap-5 border-b border-slate-200">
      <NavLink
        to="/ask"
        end
        className={({ isActive }) =>
          `mp-tab inline-flex items-center gap-1.5 pb-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-t-sm ${
            isActive ? 'text-indigo-700' : 'text-slate-600 hover:text-slate-900'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <MessageSquareText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Ask</span>
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-indigo-600"
              />
            )}
          </>
        )}
      </NavLink>

      <NavLink
        to="/ask/history"
        className={({ isActive }) =>
          `mp-tab inline-flex items-center gap-1.5 pb-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-t-sm ${
            isActive ? 'text-indigo-700' : 'text-slate-600 hover:text-slate-900'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>History</span>
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-indigo-600"
              />
            )}
          </>
        )}
      </NavLink>
    </nav>
  );
}
