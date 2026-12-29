import React from 'react';
import { Link } from 'react-router-dom';
import { Globe } from 'lucide-react';

const COLUMNS = [
  {
    title: 'Explore',
    links: [
      ['Home', '/'],
      ['Search stays', '/#trip-fit'],
      ['Saved stays', '/favorites'],
      ['My trips', '/dashboard'],
    ],
  },
  {
    title: 'Hosting',
    links: [
      ['Become a host', '/become-a-host'],
      ['Manage listings', '/manage-listings'],
      ['Guest reservations', '/host-reservations'],
    ],
  },
  {
    title: 'Staynest',
    links: [
      ['Messages', '/messages'],
      ['Your profile', '/profile'],
      ['Edit profile', '/profile/edit'],
    ],
  },
];

const Footer = () => (
  <footer className="border-t border-slate-200 bg-slate-50 mt-16 text-xs text-slate-500">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-8 mb-8">
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <h4 className="font-semibold text-slate-800 mb-3 text-sm">{column.title}</h4>
            <ul className="space-y-2">
              {column.links.map(([label, to]) => (
                <li key={label}><Link to={to} className="inline-block py-1.5 hover:underline">{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <span>© {new Date().getFullYear()} Staynest</span>
        <div className="flex items-center space-x-4">
          <span className="flex items-center space-x-1 font-medium text-slate-700">
            <Globe className="w-4 h-4" aria-hidden="true" />
            <span>English (IN)</span>
          </span>
          <span className="font-medium text-slate-700">₹ INR</span>
        </div>
      </div>
    </div>
  </footer>
);

export default Footer;
