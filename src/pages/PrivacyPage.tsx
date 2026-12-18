import React from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { Shield } from 'lucide-react';

const PrivacyPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] transition-colors duration-200">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16">
        <div className="card p-8 sm:p-12 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Shield size={22} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)]">
                Privacy Policy
              </h1>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                Effective Date: November 1, 2026 • PatentFind Platform
              </p>
            </div>
          </div>

          <div className="prose dark:prose-invert max-w-none text-sm text-[var(--color-text-secondary)] space-y-4 leading-relaxed">
            <p>
              At <strong>PatentFind</strong> (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;us&rdquo;), we take intellectual property, professional identity, and student data protection seriously. This Privacy Policy outlines our procedures concerning the collection, storage, and cryptographic protection of personal details collected during stakeholder registration and authentication.
            </p>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              1. Information We Collect
            </h3>
            <p>
              Depending on whether you register as a <strong>Student</strong>, <strong>Researcher</strong>, or <strong>Attorney</strong>, we collect identifying information including:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Personal identity: Full Name, normalized primary email address, contact phone number.</li>
              <li>Geographic metadata: Country, state/region, and city of residence.</li>
              <li>Academic & Institutional credentials: College name, roll number, academic programme, expected graduation year, department.</li>
              <li>Research profile identifiers: Research institution, designation, primary domain, and verified ORCID identifiers where provided.</li>
              <li>Legal Bar Council credentials: Jurisdictional admission details, enrollment numbers, law firm affiliations, and verified practice areas.</li>
            </ul>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              2. Security & Token Cryptography
            </h3>
            <p>
              We implement industry-standard security defenses:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Argon2id Hashing:</strong> Passwords are never stored in plaintext and are salted using high-memory Argon2id parameters.</li>
              <li><strong>Token Rotation:</strong> Short-lived access tokens and single-use, rotating refresh tokens stored with SHA-256 digests.</li>
              <li><strong>Isolated Cookies:</strong> Tokens are transported in HTTP-only, Secure SameSite cookies to protect against Cross-Site Scripting (XSS).</li>
            </ul>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              3. Data Retention & Third Parties
            </h3>
            <p>
              We do not sell, rent, or trade your credentials to commercial advertising networks. Verification tokens expire automatically after 24 hours, and password reset tokens expire after 30 minutes.
            </p>

            <h3 className="text-base font-bold text-[var(--color-text-primary)] pt-2">
              4. Contact & Inquiries
            </h3>
            <p>
              If you have any questions regarding your data privacy, account deletion, or credentials verification, please contact us at <a href="mailto:privacy@patentfind.com" className="text-blue-600 dark:text-blue-400 underline">privacy@patentfind.com</a>.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default PrivacyPage;
