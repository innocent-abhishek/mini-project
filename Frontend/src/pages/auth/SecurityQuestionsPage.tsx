import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  Save,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../lib/apiClient';
import {
  PREDEFINED_SECURITY_QUESTIONS,
  REQUIRED_SECURITY_QUESTIONS_COUNT,
} from '../../constants/securityQuestions';

const SecurityQuestionsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasConfigured, setHasConfigured] = useState(false);
  const [existingQuestions, setExistingQuestions] = useState<string[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // 5 question slots
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([
    PREDEFINED_SECURITY_QUESTIONS[0],
    PREDEFINED_SECURITY_QUESTIONS[1],
    PREDEFINED_SECURITY_QUESTIONS[2],
    PREDEFINED_SECURITY_QUESTIONS[3],
    PREDEFINED_SECURITY_QUESTIONS[4],
  ]);

  const [answers, setAnswers] = useState<string[]>(['', '', '', '', '']);

  useEffect(() => {
    fetchSecurityQuestionsStatus();
  }, []);

  const fetchSecurityQuestionsStatus = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/auth/security-questions');
      if (res.data.success) {
        setHasConfigured(res.data.hasConfigured);
        setExistingQuestions(res.data.questions || []);
        if (!res.data.hasConfigured) {
          setIsEditing(true);
        }
      }
    } catch (err: any) {
      toast.error('Could not load security questions status');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuestionChange = (index: number, newQuestion: string) => {
    const updated = [...selectedQuestions];
    updated[index] = newQuestion;
    setSelectedQuestions(updated);
  };

  const handleAnswerChange = (index: number, newAnswer: string) => {
    const updated = [...answers];
    updated[index] = newAnswer;
    setAnswers(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    // Validation 1: Distinct questions
    const unique = new Set(selectedQuestions);
    if (unique.size !== REQUIRED_SECURITY_QUESTIONS_COUNT) {
      setErrorMessage('All 5 selected security questions must be different.');
      return;
    }

    // Validation 2: Non-empty answers
    const allAnswered = answers.every((a) => a.trim().length > 0);
    if (!allAnswered) {
      setErrorMessage('Please provide an answer for all 5 security questions.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        securityQuestions: selectedQuestions.map((q, idx) => ({
          question: q,
          answer: answers[idx].trim(),
        })),
      };

      const res = await apiClient.put('/auth/security-questions', payload);
      if (res.data.success) {
        toast.success('Security questions saved successfully!');
        setHasConfigured(true);
        setExistingQuestions(selectedQuestions);
        setIsEditing(false);
        setAnswers(['', '', '', '', '']);
      }
    } catch (err: any) {
      setErrorMessage(
        err.response?.data?.message || 'Failed to save security questions. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Navigation back */}
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          <ArrowLeft size={16} /> Back
        </button>

        {/* Main Card */}
        <div className="card p-6 sm:p-8 space-y-6 shadow-sm border border-[var(--color-border)]">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                <Lock size={14} /> Account Security
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--color-text-primary)]">
                Password Recovery Security Questions
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
                Configure five personal security questions to verify your identity when resetting your password without requiring SMTP or email verification.
              </p>
            </div>

            {!isLoading && (
              <div className="flex items-center">
                {hasConfigured ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <ShieldCheck size={14} /> Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    <ShieldAlert size={14} /> Action Required
                  </span>
                )}
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-[var(--color-text-secondary)]">
              Loading security configuration...
            </div>
          ) : !isEditing && hasConfigured ? (
            /* View Mode */
            <div className="space-y-6">
              <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 size={16} /> Security Questions Active
                </div>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed">
                  Your 5 recovery questions are configured and securely hashed using Argon2id. Your answers are never stored in plain text and cannot be viewed by anyone.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  Your Configured Questions:
                </h3>
                <div className="space-y-2">
                  {existingQuestions.map((q, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg text-xs sm:text-sm font-medium text-[var(--color-text-primary)] flex items-start gap-2.5"
                    >
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs flex items-center justify-center font-bold">
                        {idx + 1}
                      </span>
                      <span>{q}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setIsEditing(true)}
                  className="btn-primary text-sm inline-flex items-center gap-2"
                >
                  Update Security Questions
                </button>
              </div>
            </div>
          ) : (
            /* Edit Mode */
            <form onSubmit={handleSubmit} className="space-y-6">
              {!hasConfigured && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl space-y-1.5 text-xs text-amber-800 dark:text-amber-300">
                  <p className="font-bold flex items-center gap-1.5">
                    <HelpCircle size={15} /> Setup Required
                  </p>
                  <p className="leading-relaxed">
                    Please select 5 different questions from the list and provide answers. Answers will be normalized and hashed using Argon2id for maximum security.
                  </p>
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                  <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="space-y-5">
                {selectedQuestions.map((questionVal, idx) => {
                  // Questions chosen in other slots
                  const otherSelected = selectedQuestions.filter((_, i) => i !== idx);

                  return (
                    <div
                      key={idx}
                      className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold">
                          {idx + 1}
                        </span>
                        <label className="text-xs font-bold text-[var(--color-text-primary)]">
                          Security Question #{idx + 1}
                        </label>
                      </div>

                      <select
                        value={questionVal}
                        onChange={(e) => handleQuestionChange(idx, e.target.value)}
                        disabled={isSaving}
                        className="input-field text-xs sm:text-sm h-10 w-full"
                      >
                        {PREDEFINED_SECURITY_QUESTIONS.map((q) => {
                          const isAlreadyChosen = otherSelected.includes(q);
                          return (
                            <option key={q} value={q} disabled={isAlreadyChosen}>
                              {q} {isAlreadyChosen ? '(already chosen)' : ''}
                            </option>
                          );
                        })}
                      </select>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
                          Your Answer <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={answers[idx]}
                          onChange={(e) => handleAnswerChange(idx, e.target.value)}
                          placeholder="Enter your personal answer (case-insensitive)"
                          disabled={isSaving}
                          className="input-field text-xs sm:text-sm h-10 w-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border)]">
                {hasConfigured ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setErrorMessage('');
                    }}
                    disabled={isSaving}
                    className="btn-secondary text-xs sm:text-sm"
                  >
                    Cancel
                  </button>
                ) : (
                  <div />
                )}

                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary text-xs sm:text-sm inline-flex items-center gap-2"
                >
                  {isSaving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Saving Questions...</span>
                    </>
                  ) : (
                    <>
                      <Save size={15} />
                      <span>Save Security Questions</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default SecurityQuestionsPage;
