import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { RouteLink } from '../../../context/RouterContext';

export const NotFoundPage: React.FC = () => {
  const { user, role } = useAuth();
  const isMemberUser = Boolean(user && role === 'member');

  return (
    <section className="py-28 px-4 text-center bg-[#090909]">
      <div className="mx-auto max-w-lg">
        <p className="font-mono text-sm font-semibold text-[#E32636]">404</p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl font-bold uppercase text-[#FFFFFF]">
          Page Not Found
        </h1>
        <p className="mt-4 text-sm text-[#B8B8B8] leading-relaxed">
          The page you requested does not exist on this GYM REVOLUTION website preview.
        </p>
        <div className="mt-8">
          <RouteLink
            to={isMemberUser ? '/member' : '/'}
            className="inline-flex items-center gap-2 rounded-md bg-[#E32636] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#B91C2B] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            {isMemberUser ? 'Return to Dashboard' : 'Return to Home'}
          </RouteLink>
        </div>
      </div>
    </section>
  );
};
