import React from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { Scale } from 'lucide-react';

const TermsPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] transition-colors duration-200">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16">
        <div className="card p-8 sm:p-12 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Scale size={22} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)]">
                Terms of Service
              </h1>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                Effective Date: November 1, 2026 • PatentFind Platform
              </p>
            </div>
          </div>

          <div className="prose dark:prose-invert max-w-none text-sm text-[var(--color-text-secondary)] space-y-4 leading-relaxed">
            <p>
              Welcome to <strong>PatentFind</strong>. By registering, browsing the landing page, or accessing any authenticated services, you agree to comply with and be bound by these Terms of Service.
            </p>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              1. Platform Purpose & Scope
            </h3>
            <p>
              PatentFind is an intellectual property discovery and search system built to aid students, academic researchers, and legal counsel in exploring patent publications, prior art classifications, and innovation analytics. In Phase 1, access is restricted to account management, registration, and authentication verification.
            </p>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              2. Stakeholder Registration & Accuracy of Representation
            </h3>
            <p>
              Users registering under specialized roles represent and warrant that:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Students:</strong> You are actively enrolled in the stated academic institution or recent graduate within the designated department.</li>
              <li><strong>Researchers:</strong> You hold genuine scholarly or scientific research affiliations.</li>
              <li><strong>Attorneys:</strong> You are duly authorized, admitted, or enrolled before the declared regulatory jurisdiction or Bar Council. Falsification of attorney enrollment constitutes grounds for immediate account suspension and referral.</li>
            </ul>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              3. Account Security & Session Integrity
            </h3>
            <p>
              You are responsible for maintaining the confidentiality of your credentials. Sharing sessions or attempting unauthorized role escalation to Administrator access is strictly prohibited and subject to automated security logging and revocation.
            </p>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              4. Governing Law & Contact
            </h3>
            <p>
              For legal inquiries regarding licensing, usage policies, or stakeholder credentials verification, please reach out to <a href="mailto:legal@patentfind.com" className="text-blue-600 dark:text-blue-400 underline">legal@patentfind.com</a>.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default TermsPage;
