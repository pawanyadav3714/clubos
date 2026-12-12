import { useEffect, useState } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import { supabase, fetchOrSyncAppUser } from './lib/supabase';
import { User } from './types';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Auth from './pages/Auth';
import StudentDashboard from './pages/StudentDashboard';
import FacultyDashboard from './pages/FacultyDashboard';
import DepartmentPage from './pages/Departments';
import FacultyPage from './pages/Faculty';
import Placements from './pages/Placements';
import Clubs from './pages/Clubs';
import Gallery from './pages/Gallery';
import Syllabus from './pages/Syllabus';
import Roadmaps from './pages/Roadmaps';
import ClubDashboard from './pages/ClubDashboard';
import ClubAdminPortal from './pages/ClubAdminPortal';
import ClubStudentPortal from './pages/ClubStudentPortal';
import Events from './pages/Events';
import Recruitments from './pages/Recruitments';
import Calendar from './pages/Calendar';
import Notices from './pages/Notices';

function AppContent({ user }: { user: User | null }) {
  const location = useLocation();
  const isSyllabus = location.pathname === '/syllabus';
  const isRoadmaps = location.pathname === '/roadmaps';
  const isDoomThemedSection = !isSyllabus && !isRoadmaps;

  return (
    <div className="min-h-screen flex flex-col bg-[#030b10]">
      {(!isSyllabus && !isRoadmaps) && <Navbar user={user} />}
      <main className={isDoomThemedSection ? 'w-full m-0 p-0 flex-1 flex flex-col' : 'flex-1 p-1'}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/auth" element={!user ? <Auth /> : <Navigate to={user.role === 'student' ? '/student-dashboard' : '/faculty-dashboard'} />} />
          <Route path="/departments" element={<DepartmentPage />} />
          <Route path="/faculty" element={<FacultyPage />} />
          <Route path="/placements" element={<Placements />} />
          <Route path="/clubs" element={<Clubs />} />
          <Route path="/clubs/:clubName" element={<ClubDashboard user={user} />} />
          <Route path="/club-admin/:clubName" element={<ClubAdminPortal />} />
          <Route path="/club-student/:clubName" element={<ClubStudentPortal />} />
          <Route path="/events" element={<Events />} />
          <Route path="/recruitments" element={<Recruitments />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/notices" element={<Notices />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/syllabus" element={<Syllabus />} />
          <Route path="/roadmaps" element={<Roadmaps />} />
          
          <Route 
            path="/student-dashboard/*" 
            element={user?.role === 'student' ? <StudentDashboard user={user} /> : <Navigate to="/" />} 
          />
          <Route 
            path="/faculty-dashboard/*" 
            element={user?.role === 'faculty' ? <FacultyDashboard user={user} /> : <Navigate to="/" />} 
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadUserProfile = async (authUser: SupabaseAuthUser | null) => {
      if (!authUser) {
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      try {
        const appUser = await fetchOrSyncAppUser(authUser);
        if (active) {
          setUser(appUser);
        }
      } catch (err) {
        console.error('Unexpected error loading user profile:', err);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        void loadUserProfile(session?.user ?? null);
      })
      .catch((err) => {
        console.error('Failed to restore auth session:', err);
        if (active) {
          setUser(null);
          setLoading(false);
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadUserProfile(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    // Detect page refresh
    const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (entry && entry.type === 'reload') {
      window.location.hash = '/';
    }
  }, []);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#030b10]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-400"></div>
      </div>
    );
  }

  return (
    <Router>
      <Toaster position="top-center" />
      <AppContent user={user} />
    </Router>
  );
}
