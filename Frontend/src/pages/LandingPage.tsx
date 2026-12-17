import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { DidYouMeanBanner } from '../components/search/DidYouMeanBanner';
import { useSpellCheck } from '../hooks/useSpellCheck';
import {
  Search,
  Zap,
  Globe,
  Filter,
  Database,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Shield,
  BookOpen,
  Users,
  FileSearch,
  TrendingUp,
  Award,
} from 'lucide-react';

const suggestedSearches = [
  'Artificial Intelligence',
  'Renewable Energy',
  'Blockchain',
  'Healthcare',
];

const features = [
  {
    icon: Zap,
    title: 'Fast & Accurate Search',
    description: 'Quickly locate relevant patents using keyword, inventor, classification or publication number queries.',
    color: 'text-yellow-500',
    bg: 'bg-yellow-50 dark:bg-yellow-900/20',
  },
  {
    icon: Globe,
    title: 'Global Patent Coverage',
    description: 'Access patents from major intellectual property offices and jurisdictions worldwide.',
    color: 'text-blue-500',
    bg: 'bg-blue-50 dark:bg-blue-900/20',
  },
  {
    icon: Filter,
    title: 'Advanced Filters',
    description: 'Narrow your search with date ranges, classifications, inventors, assignees and more.',
    color: 'text-purple-500',
    bg: 'bg-purple-50 dark:bg-purple-900/20',
  },
  {
    icon: Database,
    title: 'Reliable Patent Database',
    description: 'Built on verified patent data with structured metadata for detailed exploration and analysis.',
    color: 'text-green-500',
    bg: 'bg-green-50 dark:bg-green-900/20',
  },
];

const capabilities = [
  { icon: FileSearch, title: 'Patent Discovery', description: 'Find patents across multiple classification systems and jurisdictions.', planned: false },
  { icon: BookOpen, title: 'Publication Lookup', description: 'Search by application number, publication number or patent family.', planned: false },
  { icon: Search, title: 'Keyword Search', description: 'Full-text search across title, abstract, claims and description.', planned: false },
  { icon: Filter, title: 'Metadata Filters', description: 'Filter by date, inventor, assignee, classification, status and more.', planned: true },
  { icon: TrendingUp, title: 'Relevance Ranking', description: 'Intelligent ranking to surface the most relevant results first.', planned: true },
  { icon: Award, title: 'Related Patents', description: 'Discover related patents through citation analysis and semantic similarity.', planned: true },
];

const faqs = [
  {
    question: 'What is PatentFind?',
    answer: 'PatentFind is a patent discovery and search platform designed to help students, researchers and attorneys find, explore and analyze patent information efficiently.',
  },
  {
    question: 'Who can register on PatentFind?',
    answer: 'PatentFind is open to students, researchers and attorneys. Each role has tailored registration fields and will have role-specific features in the workspace.',
  },
  {
    question: 'What roles are supported?',
    answer: 'We support three public roles: Student, Researcher and Attorney. Each role provides a customized experience relevant to their professional or academic needs.',
  },
  {
    question: 'How does registration work?',
    answer: 'Choose your role during registration, fill in the required fields for your role, and verify your email. Once verified, you can log in and access the PatentFind platform.',
  },
  {
    question: 'How can I reset my password?',
    answer: 'Use the Forgot Password link on the login page. Enter your registered email and we will send you a secure password reset link valid for 30 minutes.',
  },
  {
    question: 'Is email verification required?',
    answer: 'Yes. Email verification is mandatory to activate your account and ensure security. After registering, check your inbox for a verification link.',
  },
];

const FAQItem: React.FC<{ question: string; answer: string }> = ({ question, answer }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="border border-[var(--color-border)] rounded-xl overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors"
      >
        <span className="font-semibold text-[var(--color-text-primary)] text-sm sm:text-base pr-4">{question}</span>
        {isOpen ? <ChevronUp size={18} className="text-blue-600 flex-shrink-0" /> : <ChevronDown size={18} className="text-[var(--color-text-secondary)] flex-shrink-0" />}
      </button>
      {isOpen && (
        <div className="px-6 pb-4 text-[var(--color-text-secondary)] text-sm leading-relaxed border-t border-[var(--color-border)] pt-3 bg-gray-50/50 dark:bg-slate-800/30">
          {answer}
        </div>
      )}
    </div>
  );
};

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');

  const {
    suggestion,
    dismissSuggestion,
    acceptSuggestion,
  } = useSpellCheck(searchQuery);

  const handleAcceptSuggestion = (suggested: string) => {
    acceptSuggestion();
    setSearchQuery(suggested);
    handleSearch();
  };

  const handleSearch = () => {
    navigate('/login', { state: { message: 'Please sign in to search patents.' } });
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      <Navbar />
      {/* Hero Section */}
      <section className="relative pt-16 pb-20 sm:pb-28 overflow-hidden">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B1F46] via-[#0d2555] to-[#1266D5] opacity-95" />
        <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(ellipse at 70% 50%, rgba(54,168,245,0.15) 0%, transparent 70%)' }} />
        
        {/* Grid pattern */}
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Left: Content */}
            <div className="animate-slide-up">
              <div className="inline-flex items-center gap-2 bg-blue-500/20 border border-blue-400/30 rounded-full px-4 py-1.5 mb-6">
                <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                <span className="text-blue-200 text-sm font-medium">Now in Development</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white leading-tight mb-6">
                Find the Right{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-300 to-cyan-300">
                  Patent,
                </span>
                {' '}Faster.
              </h1>

              <p className="text-lg text-blue-100 leading-relaxed mb-8 max-w-xl">
                PatentFind helps you discover, explore and analyze patent information with powerful and precise search tools — built for students, researchers and attorneys.
              </p>

              {/* Search bar */}
              <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-3 mb-6">
                <div className="flex gap-2">
                  <div className="flex-1 flex items-center gap-3 bg-white rounded-xl px-4 py-3">
                    <Search size={18} className="text-gray-400 flex-shrink-0" />
                    <input
                      type="text"
                      placeholder="Search patents, inventors, technology areas..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                      className="flex-1 outline-none text-gray-800 placeholder-gray-400 bg-transparent text-sm"
                    />
                  </div>
                  <button
                    onClick={handleSearch}
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all duration-200 flex items-center gap-2 whitespace-nowrap shadow-lg"
                  >
                    <Search size={16} />
                    Search
                  </button>
                </div>
                {/* Spelling correction suggestion banner */}
                <DidYouMeanBanner
                  suggestion={suggestion}
                  onAccept={handleAcceptSuggestion}
                  onReject={dismissSuggestion}
                  accentColor="blue"
                  className="mt-2"
                />
                <div className="flex flex-wrap gap-2 mt-3 px-1">
                  <span className="text-blue-200 text-xs">Try:</span>
                  {suggestedSearches.map((term) => (
                    <button
                      key={term}
                      onClick={() => { setSearchQuery(term); handleSearch(); }}
                      className="text-xs bg-white/10 hover:bg-white/20 text-blue-100 px-3 py-1 rounded-full border border-white/20 transition-colors"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => navigate('/register')}
                  className="flex items-center gap-2 px-6 py-3 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-all shadow-lg"
                >
                  Get Started Free <ArrowRight size={16} />
                </button>
                <button
                  onClick={() => { const el = document.getElementById('about'); el?.scrollIntoView({ behavior: 'smooth' }); }}
                  className="flex items-center gap-2 px-6 py-3 border border-white/30 text-white font-semibold rounded-xl hover:bg-white/10 transition-all"
                >
                  Learn More
                </button>
              </div>
            </div>

            {/* Right: Illustration */}
            <div className="hidden lg:flex items-center justify-center">
              <div className="relative w-full max-w-md">
                <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-6 shadow-2xl">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-red-400" />
                      <div className="w-3 h-3 rounded-full bg-yellow-400" />
                      <div className="w-3 h-3 rounded-full bg-green-400" />
                    </div>
                    <div className="flex-1 bg-white/20 rounded-md px-3 py-1 text-blue-200 text-xs">patentfind.io/search</div>
                  </div>

                  <div className="space-y-3">
                    {['US Patent 11,234,567', 'WO 2023/012345', 'EP 4,123,456 B1', 'IN 202311023456'].map((patent, i) => (
                      <div
                        key={patent}
                        className="bg-white/10 border border-white/20 rounded-lg px-4 py-3 flex items-center gap-3"
                      >
                        <div className="w-2 h-2 rounded-full bg-blue-400" />
                        <div className="flex-1">
                          <div className="text-white text-sm font-medium">{patent}</div>
                          <div className="text-blue-300 text-xs mt-0.5">
                            {['Neural Network Architecture', 'Solar Cell Efficiency', 'Distributed Ledger', 'Drug Delivery System'][i]}
                          </div>
                        </div>
                        <div className="text-blue-400">
                          <Shield size={14} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center gap-2 text-blue-200 text-xs">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    Demonstrating patent discovery capabilities
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Wave divider */}
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 1440 80" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full">
            <path d="M0 80L1440 80L1440 20C1200 60 960 0 720 20C480 40 240 10 0 30L0 80Z" fill="var(--color-bg)" />
          </svg>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="section-padding">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-[var(--color-text-primary)] mb-4">Why PatentFind?</h2>
            <p className="text-[var(--color-text-secondary)] text-lg max-w-2xl mx-auto">
              Designed specifically for the needs of the patent research community.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="card p-6 hover:shadow-md transition-all duration-200 group">
                  <div className={`w-12 h-12 ${feature.bg} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-200`}>
                    <Icon size={24} className={feature.color} />
                  </div>
                  <h3 className="font-bold text-[var(--color-text-primary)] mb-2">{feature.title}</h3>
                  <p className="text-[var(--color-text-secondary)] text-sm leading-relaxed">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="section-padding bg-[var(--color-primary-navy)] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-block bg-blue-600/20 border border-blue-500/30 rounded-full px-4 py-1.5 mb-6">
                <span className="text-blue-300 text-sm font-medium">About PatentFind</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-white mb-6">Making Patent Research Accessible</h2>
              <p className="text-slate-300 leading-relaxed mb-4">
                PatentFind is a student-led initiative to build a comprehensive patent search and discovery platform tailored to the needs of academia and the legal profession.
              </p>
              <p className="text-slate-400 leading-relaxed mb-6">
                Our goal is to lower the barrier to patent discovery, making it easy for students, independent researchers and IP attorneys to find, analyze and explore patent information without specialized tools or subscriptions.
              </p>
              <div className="flex flex-wrap gap-4">
                <div className="flex items-center gap-2 text-sm text-slate-300">
                  <Users size={16} className="text-blue-400" />
                  <span>Student & Researcher Friendly</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-300">
                  <Shield size={16} className="text-blue-400" />
                  <span>Privacy Focused</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: 'Roles Supported', value: '3', sub: 'Student, Researcher, Attorney' },
                { label: 'Platform Status', value: 'Phase 1', sub: 'Authentication & Core' },
                { label: 'Security', value: 'Argon2id', sub: 'Industry-standard hashing' },
                { label: 'Access', value: 'Free', sub: 'Register to get started' },
              ].map((stat) => (
                <div key={stat.label} className="bg-white/5 border border-white/10 rounded-xl p-5">
                  <div className="text-2xl font-black text-blue-300 mb-1">{stat.value}</div>
                  <div className="text-white font-semibold text-sm mb-1">{stat.label}</div>
                  <div className="text-slate-500 text-xs">{stat.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="section-padding">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-block bg-blue-100 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 rounded-full px-4 py-1.5 mb-6">
              <span className="text-blue-700 dark:text-blue-300 text-sm font-medium">Platform Capabilities</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-[var(--color-text-primary)] mb-4">Built for Patent Research</h2>
            <p className="text-[var(--color-text-secondary)] text-lg max-w-2xl mx-auto">
              Explore the capabilities planned and under development for PatentFind.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {capabilities.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="card p-6 flex gap-4">
                  <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Icon size={20} className="text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-[var(--color-text-primary)] text-sm">{cap.title}</h3>
                      {cap.planned && (
                        <span className="text-[10px] font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-700">Planned</span>
                      )}
                    </div>
                    <p className="text-[var(--color-text-secondary)] text-sm leading-relaxed">{cap.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="section-padding bg-gray-50 dark:bg-slate-900/50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-[var(--color-text-primary)] mb-4">Frequently Asked Questions</h2>
            <p className="text-[var(--color-text-secondary)]">
              Everything you need to know about PatentFind.
            </p>
          </div>
          <div className="space-y-3">
            {faqs.map((faq) => (
              <FAQItem key={faq.question} question={faq.question} answer={faq.answer} />
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="section-padding">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-[var(--color-text-primary)] mb-4">Get in Touch</h2>
          <p className="text-[var(--color-text-secondary)] mb-8">
            Have questions about PatentFind? We'd love to hear from you.
          </p>
          <div className="card p-8 inline-block w-full">
            <p className="text-[var(--color-text-secondary)] mb-4 text-sm">Reach us at:</p>
            <a
              href="mailto:contact@patentfind.com"
              className="text-blue-600 dark:text-blue-400 font-semibold text-lg hover:underline"
            >
              contact@patentfind.com
            </a>
            <div className="mt-6 pt-6 border-t border-[var(--color-border)]">
              <button
                onClick={() => navigate('/register')}
                className="btn-primary inline-flex items-center gap-2"
              >
                Create Your Account <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </div>
  );
};

export default LandingPage;
