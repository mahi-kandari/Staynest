import React from 'react';
import { Globe } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 mt-16 text-xs text-slate-500">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
          <div>
            <h4 className="font-semibold text-slate-800 mb-3 text-sm">Support</h4>
            <ul className="space-y-2">
              <li><a href="#" className="hover:underline">Help Centre</a></li>
              <li><a href="#" className="hover:underline">AirCover protection</a></li>
              <li><a href="#" className="hover:underline">Anti-discrimination</a></li>
              <li><a href="#" className="hover:underline">Disability support</a></li>
              <li><a href="#" className="hover:underline">Cancellation options</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-slate-800 mb-3 text-sm">Hosting</h4>
            <ul className="space-y-2">
              <li><a href="#" className="hover:underline">Airbnb your home</a></li>
              <li><a href="#" className="hover:underline">AirCover for Hosts</a></li>
              <li><a href="#" className="hover:underline">Hosting resources</a></li>
              <li><a href="#" className="hover:underline">Community forum</a></li>
              <li><a href="#" className="hover:underline">Hosting responsibly</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-slate-800 mb-3 text-sm">Airbnb</h4>
            <ul className="space-y-2">
              <li><a href="#" className="hover:underline">Newsroom</a></li>
              <li><a href="#" className="hover:underline">New features</a></li>
              <li><a href="#" className="hover:underline">Careers</a></li>
              <li><a href="#" className="hover:underline">Investors</a></li>
              <li><a href="#" className="hover:underline">Gift cards</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-slate-800 mb-3 text-sm">Capstone Project</h4>
            <p className="text-slate-600 leading-relaxed">
              MERN Stack Architecture developed for Full Stack Web Development Module 8.
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <span>© 2025 Staynest, Inc. · Privacy · Terms · Sitemap · Company details</span>
          </div>
          <div className="flex items-center space-x-4">
            <button className="flex items-center space-x-1 font-medium text-slate-700 hover:underline">
              <Globe className="w-4 h-4" />
              <span>English (IN)</span>
            </button>
            <span className="font-medium text-slate-700">₹ INR</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
