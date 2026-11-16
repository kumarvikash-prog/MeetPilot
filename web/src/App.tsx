import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-indigo-600">MeetPilot</h1>
      </header>
      <main className="flex-1 p-6">
        <Routes>
          <Route
            path="/"
            element={
              <div className="max-w-xl mx-auto mt-12 bg-white p-6 rounded-lg border border-slate-200 shadow-sm text-center">
                <h2 className="text-lg font-semibold text-slate-800">Welcome to MeetPilot</h2>
                <p className="text-slate-500 text-sm mt-2">
                  AI-powered meeting transcript intelligence and action tracking.
                </p>
              </div>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
