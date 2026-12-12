import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronUp, ChevronRight } from 'lucide-react';

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  return (
    <footer className="bg-[#06131b] text-slate-200 border-t border-teal-400/15 pt-14 pb-0 mt-0 px-4 w-full">
      <div className="max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
          {/* About GEC */}
          <div className="space-y-4">
            <h3 className="text-lg font-display font-bold tracking-wider text-amber-100 mb-5">About GEC</h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Government Engineering College, Palamu (GEC), since inception in the year 2022, has reached new echelons in all areas of functionality showing positive growth trend in academic discourse over the years. The motive has always been to attain the global level of excellence in scientific and technical education, fostering research, innovation, leadership qualities and entrepreneurial attitude, contributing to the advancement of the society and mankind.
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-4">
            <h3 className="text-lg font-display font-bold tracking-wider text-amber-100 mb-5">Quick Links</h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-center gap-2">
                <ChevronRight className="w-4 h-4 text-teal-400/80" /> <Link to="/" className="hover:text-teal-300 transition-colors">Home</Link>
              </li>
              <li className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <ChevronRight className="w-4 h-4 text-teal-400/80" /> <span>About Us</span>
                </div>
                <ul className="pl-6 space-y-2">
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-3 h-3 text-teal-400/60" /> <Link to="/clubs" className="hover:text-teal-300 transition-colors">Vision and Mission</Link>
                  </li>
                </ul>
              </li>
              <li className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <ChevronRight className="w-4 h-4 text-teal-400/80" /> <span>Principal&apos;s Desk</span>
                </div>
                <ul className="pl-6 space-y-2">
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-3 h-3 text-teal-400/60" /> <Link to="/notices" className="hover:text-teal-300 transition-colors">Principal Message</Link>
                  </li>
                </ul>
              </li>
              <li className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <ChevronRight className="w-4 h-4 text-teal-400/80" /> <span>Department</span>
                </div>
                <ul className="pl-6 space-y-2">
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-3 h-3 text-teal-400/60" /> <Link to="/departments" className="hover:text-teal-300 transition-colors">Mechanical Engineering</Link>
                  </li>
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-3 h-3 text-teal-400/60" /> <Link to="/departments" className="hover:text-teal-300 transition-colors">Electrical Engineering</Link>
                  </li>
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-3 h-3 text-teal-400/60" /> <Link to="/departments" className="hover:text-teal-300 transition-colors">Computer Science and Engineering</Link>
                  </li>
                </ul>
              </li>
            </ul>
          </div>

          {/* Social Links */}
          <div className="space-y-4">
            <h3 className="text-lg font-display font-bold tracking-wider text-amber-100 mb-5">Social Links</h3>
            <p className="text-sm text-slate-400">
              Connect with GEC Palamu clubs, events, and campus announcements across the ecosystem.
            </p>
          </div>

          {/* Address */}
          <div className="space-y-4">
            <h3 className="text-lg font-display font-bold tracking-wider text-amber-100 mb-5">Address</h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Post: Lesliganj, Medninagar, Palamu (Jharkhand) - 822118
              <br />
              Email: gecp.academic@gmail.com
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="bg-[#030a0f] border-t border-teal-400/10 py-6 px-4 -mx-4 relative flex flex-col items-center">
        <p className="text-xs sm:text-sm text-center text-slate-400">
          Copyright © 2026 Government Engineering College, Palamu, Jharkhand. All rights reserved.
        </p>
        <p className="text-xs text-center text-slate-500 mt-1">
          Pragyasoft Technologies
        </p>

        {/* Scroll to top button */}
        <button
          type="button"
          onClick={scrollToTop}
          className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 bg-teal-400/15 hover:bg-teal-400/30 border border-teal-400/35 text-teal-200 p-2.5 md:p-3 rounded-lg transition-colors"
          aria-label="Scroll to top"
        >
          <ChevronUp className="w-5 h-5" strokeWidth={2.5} />
        </button>
      </div>
    </footer>
  );
}
