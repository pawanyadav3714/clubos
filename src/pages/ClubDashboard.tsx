import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, GraduationCap, ArrowRight } from 'lucide-react';
import { User } from '../types';
import DoomBlueprintBackdrop from '../components/DoomBlueprintBackdrop';

const withBase = (path: string) => `${import.meta.env.BASE_URL}${path.startsWith('/') ? path.slice(1) : path}`;

const udaan1 = withBase("/udaan/u1.jpg");
const udaan2 = withBase("/udaan/u2.jpg");
const udaan3 = withBase("/udaan/u3.jpg");
const udaan4 = withBase("/udaan/u3.jpg");

const d1 = withBase("/gallery/col1.jpg");
const d2 = withBase("/gallery/col2.jpg");
const codeHack3 = withBase("/gallery/col3.jpg");
const codeHack4 = withBase("/gallery/col4.png");

export default function ClubDashboard({ user }: { user: User | null }) {
  const { clubName } = useParams<{ clubName: string }>();
  const navigate = useNavigate();

  return (
    <div className="relative flex-1 min-h-screen text-slate-100 overflow-x-clip">
      <DoomBlueprintBackdrop />

      <div className="relative z-10 space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
        <button
          onClick={() => navigate(user?.role ? (user.role === 'student' ? '/student-dashboard' : '/faculty-dashboard') : '/clubs')}
          className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-slate-300 hover:text-emerald-300 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Clubs
        </button>

        <div className="relative overflow-hidden bg-[#06141d]/90 backdrop-blur-md border border-emerald-400/25 rounded-3xl p-8 md:p-14 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
          <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-emerald-500/15 blur-[100px] rounded-full pointer-events-none" />
          <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-96 h-96 bg-amber-400/10 blur-[100px] rounded-full pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-8">
            <div className="max-w-2xl text-left">
              <p className="font-mono text-xs tracking-[0.28em] uppercase text-emerald-300/85 mb-4">
                Club Hub
              </p>
              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold text-amber-50 capitalize mb-5 tracking-tight leading-tight">
                {clubName?.replace('-', ' ')}
              </h1>
              <p className="text-slate-300 font-medium text-base md:text-lg leading-relaxed">
                Welcome to the official portal. Choose your role below to access the dashboard.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 mt-10">
          <button
            onClick={() => navigate(`/club-student/${clubName}`)}
            className="group relative flex flex-col items-start text-left p-8 md:p-10 bg-[#071620]/90 backdrop-blur-md rounded-3xl border border-emerald-400/20 hover:border-emerald-300/50 shadow-[0_18px_50px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-1"
          >
            <div className="w-16 h-16 bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 rounded-2xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-300">
              <GraduationCap className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 mb-3">Student Portal</h2>
            <p className="text-slate-400 font-medium text-base mb-8 max-w-sm leading-relaxed">
              Join the club, access resources, and connect with other members.
            </p>
            <div className="mt-auto inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-emerald-300 font-bold group-hover:gap-3.5 transition-all">
              Enter Portal <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          <button
            onClick={() => navigate(`/club-admin/${clubName}`)}
            className="group relative flex flex-col items-start text-left p-8 md:p-10 bg-[#071620]/90 backdrop-blur-md rounded-3xl border border-emerald-400/20 hover:border-amber-300/45 shadow-[0_18px_50px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-1"
          >
            <div className="w-16 h-16 bg-amber-400/10 border border-amber-300/30 text-amber-300 rounded-2xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-300">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 mb-3">Admin Dashboard</h2>
            <p className="text-slate-400 font-medium text-base mb-8 max-w-sm leading-relaxed">
              Manage members, approve requests, and oversee club activities.
            </p>
            <div className="mt-auto inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-amber-300 font-bold group-hover:gap-3.5 transition-all">
              Manage Club <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </div>

        <div className="mt-14 pt-12 border-t border-emerald-400/15">
          <h3 className="font-display text-2xl font-bold text-amber-50 mb-8">Recent Activity Gallery</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {clubName === 'Udaan Bharat' ? (
              <>
                <img src={udaan1} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={udaan2} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={udaan3} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={udaan4} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : clubName === 'CODE-HACK Club' || clubName === 'Code Hack Club' ? (
              <>
                {Array.from({ length: 25 }, (_, i) => {
                  const num = i + 1;
                  return (
                    <img
                      key={num}
                      src={withBase(`/Hack/h${num}.jpg`)}
                      alt={`${clubName} Image ${num}`}
                      className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover"
                    />
                  );
                })}
              </>
            ) : clubName === 'NSS Club' || clubName === 'National Service Scheme (NSS)' ? (
              <>
                <img src={withBase("/nss/n1.png")} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/nss/n2.png")} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/nss/n4.png")} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/nss/n3.png")} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : clubName === 'IIC Club' || clubName === "Institution's Innovation Council (IIC)" ? (
              <>
                <img src={withBase("/iic/i1.png")} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/iic/i2.png")} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/iic/i3.png")} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/iic/i4.png")} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : clubName === 'SIC Club' || clubName === 'Science & Innovation Club (SIC)' ? (
              <>
                <img src={withBase("/sic/s1.png")} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/sic/s2.png")} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/sic/s3.png")} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/sic/s4.png")} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : clubName === 'Arts and Culture' || clubName === 'Arts and Culture Club' || clubName === 'Arts & Cultural Society' ? (
              <>
                <img src={withBase("/arts/ar1.jpeg")} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/arts/ar2.jpeg")} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/arts/ar3.jpeg")} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/arts/ar4.jpeg")} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : clubName === 'RangShrijan Club of Painting' || clubName === 'Rang Srijan' || clubName === 'Sandhan Club' || clubName === 'Comic Club' ? (
              <>
                <img src={d1} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={d2} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={codeHack3} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={codeHack4} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : clubName === 'E-Cell' || clubName === 'Entrepreneurship Cell (E-Cell)' ? (
              <>
                <img src={withBase("/Ecell/e1.png")} alt={`${clubName} Image 1`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/Ecell/e2.png")} alt={`${clubName} Image 2`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/Ecell/e3.png")} alt={`${clubName} Image 3`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
                <img src={withBase("/Ecell/e4.png")} alt={`${clubName} Image 4`} className="rounded-2xl border border-emerald-400/15 shadow-lg w-full aspect-[4/5] object-cover" />
              </>
            ) : (
              [1, 2, 3, 4].map((i) => (
                <div key={i} className="group relative overflow-hidden rounded-2xl aspect-[4/5] bg-[#071620] border border-emerald-400/15">
                  <img
                    src={withBase(`/placement/p${i}.png`)}
                    alt={`${clubName} Activity ${i}`}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.src = 'https://images.unsplash.com/photo-1523240795612-9a054b09644e?auto=format&fit=crop&w=400&q=80';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
