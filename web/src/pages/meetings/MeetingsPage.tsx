import { Upload, FileText } from 'lucide-react';

export default function MeetingsPage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Meetings</h1>
          <p className="text-xs text-slate-500 mt-1">
            Upload meeting transcripts to generate summaries, decisions, and action items.
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-colors self-start sm:self-auto"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Transcript</span>
        </button>
      </div>

      {/* Empty State / Initial View */}
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
          <FileText className="w-6 h-6" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-slate-900">No meetings uploaded yet</h3>
        <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
          Start by uploading a raw transcript (.txt). MeetPilot will extract summary, verifiable decisions, and action items.
        </p>
        <div className="mt-5">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>Select .txt file</span>
          </button>
        </div>
      </div>
    </div>
  );
}
