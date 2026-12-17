import React from 'react';
import { Link } from 'react-router-dom';
import { FileText, Github, Linkedin, Mail } from 'lucide-react';

const Footer: React.FC = () => {
  return (
    <footer className="bg-[var(--color-primary-navy)] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <FileText size={18} className="text-white" />
              </div>
              <span className="font-bold text-xl tracking-tight">
                Patent<span className="text-blue-400">Find</span>
              </span>
            </div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Search. Discover. Innovate.
            </p>
            <p className="text-slate-500 text-xs mt-2">
              A platform for patent discovery and research.
            </p>
          </div>

          {/* Links */}
          <div>
            <h4 className="font-semibold text-sm text-slate-300 mb-4 uppercase tracking-wider">Navigation &amp; Legal</h4>
            <ul className="space-y-2">
              <li><Link to="/privacy-policy" className="text-slate-400 hover:text-blue-400 text-sm transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="text-slate-400 hover:text-blue-400 text-sm transition-colors">Terms of Service</Link></li>
              <li><Link to="/admin/login" className="text-slate-500 hover:text-amber-400 text-xs transition-colors">Administrator Access</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-semibold text-sm text-slate-300 mb-4 uppercase tracking-wider">Connect</h4>
            <div className="flex items-center gap-3">
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="w-9 h-9 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center justify-center transition-colors" aria-label="GitHub">
                <Github size={16} className="text-slate-400" />
              </a>
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="w-9 h-9 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center justify-center transition-colors" aria-label="LinkedIn">
                <Linkedin size={16} className="text-slate-400" />
              </a>
              <a href="mailto:contact@patentfind.com" className="w-9 h-9 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center justify-center transition-colors" aria-label="Email">
                <Mail size={16} className="text-slate-400" />
              </a>
            </div>
            <p className="text-slate-500 text-xs mt-3">contact@patentfind.com</p>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-8 pt-6 text-center">
          <p className="text-slate-600 text-xs">
            &copy; {new Date().getFullYear()} PatentFind. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
