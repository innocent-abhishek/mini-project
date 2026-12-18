import React from 'react';
import { Check, X } from 'lucide-react';

interface PasswordStrengthProps {
  password?: string;
}

const requirements = [
  { regex: /.{12,}/, label: 'At least 12 characters' },
  { regex: /[A-Z]/, label: 'At least one uppercase letter' },
  { regex: /[a-z]/, label: 'At least one lowercase letter' },
  { regex: /[0-9]/, label: 'At least one number' },
  { regex: /[^A-Za-z0-9]/, label: 'At least one special character' },
  { regex: /^\S(.*\S)?$/, label: 'No leading or trailing spaces' },
];

const PasswordStrength: React.FC<PasswordStrengthProps> = ({ password = '' }) => {
  if (!password) return null;

  const passedCount = requirements.filter((req) => req.regex.test(password)).length;
  const percentage = (passedCount / requirements.length) * 100;

  let strengthLabel = 'Weak';
  let strengthColor = 'bg-red-500';
  let textColor = 'text-red-500';

  if (passedCount >= 6) {
    strengthLabel = 'Strong';
    strengthColor = 'bg-emerald-500';
    textColor = 'text-emerald-600 dark:text-emerald-400';
  } else if (passedCount >= 4) {
    strengthLabel = 'Good';
    strengthColor = 'bg-blue-500';
    textColor = 'text-blue-600 dark:text-blue-400';
  } else if (passedCount >= 2) {
    strengthLabel = 'Fair';
    strengthColor = 'bg-amber-500';
    textColor = 'text-amber-600 dark:text-amber-400';
  }

  return (
    <div className="mt-2 space-y-2 p-3 bg-gray-50 dark:bg-slate-800/60 rounded-lg border border-[var(--color-border)] text-xs">
      <div className="flex items-center justify-between">
        <span className="font-medium text-[var(--color-text-secondary)]">Password Strength:</span>
        <span className={`font-semibold ${textColor}`}>{strengthLabel}</span>
      </div>

      {/* Strength meter bar */}
      <div className="h-1.5 w-full bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${strengthColor} transition-all duration-300`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Requirements checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
        {requirements.map((req, i) => {
          const isPassed = req.regex.test(password);
          return (
            <div
              key={i}
              className={`flex items-center gap-1.5 ${
                isPassed ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-gray-400 dark:text-gray-500'
              }`}
            >
              {isPassed ? <Check size={13} className="shrink-0" /> : <X size={13} className="shrink-0" />}
              <span>{req.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PasswordStrength;
