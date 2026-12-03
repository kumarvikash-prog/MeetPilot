import { useState, FormEvent } from 'react';
import { MessageSquareText, ArrowRight, BookOpen } from 'lucide-react';

export default function AskPage() {
  const [question, setQuestion] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="text-center sm:text-left border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2 justify-center sm:justify-start">
          <MessageSquareText className="w-5 h-5 text-indigo-600" />
          <span>Ask Meetings</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Query meeting transcripts across the workspace and receive grounded answers with verifiable citations.
        </p>
      </div>

      {/* Question Form */}
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about decisions, roadmap discussions, or blockers from past meetings..."
            className="block w-full resize-none border-0 bg-transparent p-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 bg-slate-50/50 rounded-b-lg">
            <span className="text-[11px] text-slate-400">
              Answers are cited from indexed transcripts only.
            </span>
            <button
              type="submit"
              disabled={!question.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>Ask</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>

      {/* Info / Empty state */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-md bg-indigo-50 text-indigo-600 shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <h4 className="text-xs font-semibold text-slate-800">
              How Grounded Answers Work
            </h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              MeetPilot uses hybrid semantic search and RAG embeddings to retrieve exact passages from your completed meetings. Every answer includes verifiable citation chips linked to source transcripts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
