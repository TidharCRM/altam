
import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Package, History, LogIn, User } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { AnimatePresence, motion } from "framer-motion";

const pages = [
  { name: "מלאי", url: createPageUrl("Inventory"), icon: Package },
  { name: "חיסול", url: createPageUrl("Sessions"), icon: LogIn },
  { name: "ארכיון", url: createPageUrl("History"), icon: History }
];

export default function Layout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [technicianName, setTechnicianName] = useState(() => {
    return sessionStorage.getItem('technicianName') || "";
  });

  useEffect(() => {
    const fetchTechnician = async () => {
      try {
        const cachedName = sessionStorage.getItem('technicianName');
        if (cachedName) {
          setTechnicianName(cachedName);
        }
        
        const user = await base44.auth.me();
        if (user.full_name) {
          setTechnicianName(user.full_name);
          sessionStorage.setItem('technicianName', user.full_name);
        }
      } catch (error) {
        console.error("Error fetching user:", error);
      }
    };
    fetchTechnician();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <style>{`
        :root {
          --primary: 217 91% 60%;
          --primary-foreground: 0 0% 100%;
          --accent: 173 80% 40%;
        }
      `}</style>

      {technicianName && (
        <div className="bg-blue-600 text-white py-2 px-4">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2">
            <span className="text-sm font-medium" dir="rtl">טכנאי: {technicianName}</span>
            <User className="w-4 h-4" />
          </div>
        </div>
      )}

      <main className="pb-20">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="bg-white/95 backdrop-blur-md border-t border-slate-200 fixed bottom-0 left-0 right-0 z-50 shadow-lg">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center">
            {pages.map((page) => {
              const Icon = page.icon;
              const isActive = location.pathname === page.url;

              return (
                <button
                  key={page.name}
                  onClick={() => navigate(page.url)}
                  className={`flex-1 flex flex-col items-center gap-1 py-3 relative transition-all duration-200 ${
                    isActive ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeTab"
                      className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-blue-500 to-teal-500 rounded-full"
                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                    />
                  )}
                  <Icon className="w-5 h-5" />
                  <span className="font-medium text-xs">{page.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}
