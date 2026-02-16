
import React from 'react';
import { AttendanceRecord } from '../types';

interface AttendanceHistoryProps {
  records: AttendanceRecord[];
}

const AttendanceHistory: React.FC<AttendanceHistoryProps> = ({ records }) => {
  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-slate-700">
        <svg xmlns="http://www.w3.org/2000/svg" className="mb-4 h-12 w-12 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-xs font-black uppercase tracking-widest">No previous check-ins</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {records.map((record) => (
        <div key={record.id} className="flex overflow-hidden rounded-2xl border border-[#fbb034]/10 bg-white/5 backdrop-blur-sm">
          <div className="h-20 w-20 flex-shrink-0">
            <img src={record.photoUrl} alt="Capture" className="h-full w-full object-cover grayscale opacity-70" />
          </div>
          <div className="flex flex-1 flex-col justify-between p-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-black text-[#fbb034] uppercase tracking-wider">
                  {new Date(record.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} • {new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className="text-[9px] text-slate-500 font-bold uppercase mt-1">
                  At Office • GPS {(record.distanceFromOffice).toFixed(0)}m
                </p>
              </div>
              <span className={`text-[8px] font-black px-2 py-0.5 rounded ${
                record.status === 'Verified' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
              }`}>
                {record.status.toUpperCase()}
              </span>
            </div>
            {record.status === 'Verified' && (
              <div className="mt-2 h-[2px] w-full overflow-hidden rounded-full bg-slate-800">
                <div 
                  className="h-full bg-emerald-500" 
                  style={{ width: `${record.verificationConfidence * 100}%` }}
                />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

export default AttendanceHistory;
