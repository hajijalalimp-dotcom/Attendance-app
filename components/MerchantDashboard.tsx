
import React, { useState, useMemo } from 'react';
import { AttendanceRecord, MerchantConfig, StaffMember, UserRole } from '../types';
import Camera from './Camera';

interface MerchantDashboardProps {
  records: AttendanceRecord[];
  staff: StaffMember[];
  config: MerchantConfig;
  role: UserRole;
  onUpdateConfig: (config: MerchantConfig) => void;
  onAddStaff: (staff: Omit<StaffMember, 'id' | 'createdAt'>) => void;
  onDeleteStaff: (id: string) => void;
  onUpdateStaff: (staff: StaffMember) => void;
  onUpdateAttendance: (record: AttendanceRecord) => void;
  onClose: () => void;
}

const MerchantDashboard: React.FC<MerchantDashboardProps> = ({ 
  records, 
  staff, 
  config, 
  role,
  onUpdateConfig, 
  onAddStaff, 
  onDeleteStaff,
  onUpdateStaff,
  onUpdateAttendance,
  onClose 
}) => {
  const [activeTab, setActiveTab] = useState<'LOGS' | 'APPROVALS' | 'STAFF' | 'REPORTS' | 'SETTINGS'>('LOGS');
  const isOwner = role === 'OWNER';
  
  // Date and Staff Filtering State for Reports
  const [reportDateRange, setReportDateRange] = useState({
    start: new Date().toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0]
  });
  const [staffFilter, setStaffFilter] = useState<string>('ALL');

  // UI state for detailed view
  const [detailedRecordId, setDetailedRecordId] = useState<string | null>(null);

  // New Staff Form State
  const [newName, setNewName] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [session1Start, setSession1Start] = useState('09:00');
  const [session1End, setSession1End] = useState('14:00');
  const [session2Start, setSession2Start] = useState('17:00');
  const [session2End, setSession2End] = useState('22:00');
  const [newPhoto, setNewPhoto] = useState<string | undefined>(undefined);
  const [showCamera, setShowCamera] = useState(false);

  // Editing Staff State
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editSession1Start, setEditSession1Start] = useState('');
  const [editSession1End, setEditSession1End] = useState('');
  const [editSession2Start, setEditSession2Start] = useState('');
  const [editSession2End, setEditSession2End] = useState('');

  // Editing Attendance Record State (Owner Only)
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editRecordStatus, setEditRecordStatus] = useState<'Verified' | 'Failed' | 'Pending'>('Verified');
  const [showRecordPinConfirm, setShowRecordPinConfirm] = useState(false);
  const [recordPinInput, setRecordPinInput] = useState('');

  // Settings State
  const [oldPinInput, setOldPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [pinTarget, setPinTarget] = useState<'MANAGER' | 'OWNER'>('MANAGER');

  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const rDate = r.timestamp.split('T')[0];
      const matchesDate = rDate >= reportDateRange.start && rDate <= reportDateRange.end;
      const matchesStaff = staffFilter === 'ALL' || r.staffId === staffFilter;
      return matchesDate && matchesStaff;
    });
  }, [records, reportDateRange, staffFilter]);

  const pendingRequests = useMemo(() => {
    return records.filter(r => r.exitRequestStatus === 'Pending');
  }, [records]);

  const handleAddStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newDesignation) return;
    onAddStaff({ 
      name: newName, 
      designation: newDesignation, 
      session1: { start: session1Start, end: session1End },
      session2: { start: session2Start, end: session2End },
      profilePhotoUrl: newPhoto
    });
    setNewName('');
    setNewDesignation('');
    setNewPhoto(undefined);
  };

  const handleStartEditDuty = (s: StaffMember) => {
    setEditingStaffId(s.id);
    setEditSession1Start(s.session1.start);
    setEditSession1End(s.session1.end);
    setEditSession2Start(s.session2.start);
    setEditSession2End(s.session2.end);
  };

  const handleSaveDuty = (s: StaffMember) => {
    onUpdateStaff({ 
      ...s, 
      session1: { start: editSession1Start, end: editSession1End },
      session2: { start: editSession2Start, end: editSession2End }
    });
    setEditingStaffId(null);
  };

  const handleStartEditRecord = (record: AttendanceRecord) => {
    if (!isOwner) return;
    setEditingRecord(record);
    setEditRecordStatus(record.status);
  };

  const handleConfirmRecordUpdate = () => {
    if (recordPinInput !== config.ownerPin) {
      alert("Incorrect Merchant PIN");
      return;
    }

    if (editingRecord) {
      onUpdateAttendance({
        ...editingRecord,
        status: editRecordStatus,
        isModified: true,
        modifiedAt: new Date().toISOString(),
        originalStatus: editingRecord.originalStatus || editingRecord.status
      });
      setEditingRecord(null);
      setShowRecordPinConfirm(false);
      setRecordPinInput('');
      alert("Attendance record updated successfully.");
    }
  };

  const handleHandleExitRequest = (record: AttendanceRecord, status: 'Approved' | 'Rejected') => {
    onUpdateAttendance({
      ...record,
      exitRequestStatus: status,
      exitRequestHandledBy: role
    });
    alert(`Request ${status}.`);
  };

  const handlePinUpdate = () => {
    if (newPinInput.length !== 4) {
      alert("PIN must be exactly 4 digits");
      return;
    }
    const currentPin = pinTarget === 'MANAGER' ? config.merchantPin : config.ownerPin;
    if (oldPinInput !== currentPin) {
      alert("Incorrect Current PIN");
      return;
    }
    const updatedConfig = { ...config };
    if (pinTarget === 'MANAGER') {
      updatedConfig.merchantPin = newPinInput;
    } else {
      updatedConfig.ownerPin = newPinInput;
    }
    onUpdateConfig(updatedConfig);
    alert(`${pinTarget} PIN updated successfully!`);
    setOldPinInput('');
    setNewPinInput('');
  };

  const handleContactUpdate = (index: number, val: string) => {
    const newContacts = [...config.alertContacts];
    newContacts[index] = val;
    onUpdateConfig({ ...config, alertContacts: newContacts });
  };

  const exportToCSV = () => {
    const headers = ["Date", "Name", "Designation", "Time In", "Time Out", "Work Reason", "GPS Dist"];
    const rows = filteredRecords.map(r => [
      new Date(r.timestamp).toLocaleDateString(),
      r.staffName,
      r.staffDesignation,
      new Date(r.timestamp).toLocaleTimeString(),
      r.exitTimestamp ? new Date(r.exitTimestamp).toLocaleTimeString() : 'N/A',
      r.exitRequestReason || '',
      `${r.distanceFromOffice.toFixed(0)}m`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n"
      + rows.map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `greensland_report_${reportDateRange.start}_to_${reportDateRange.end}.csv`);
    document.body.appendChild(link);
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#08102b] flex flex-col animate-in slide-in-from-bottom duration-300">
      <header className="bg-slate-900 border-b border-[#fbb034]/20 px-6 py-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-[#fbb034] uppercase tracking-tighter">
            {isOwner ? 'Merchant HQ' : 'Manager Center'}
          </h2>
          <p className="text-[10px] text-slate-500 font-bold tracking-widest uppercase">Greensland Tenkasi • {role}</p>
        </div>
        <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-800 text-slate-400 transition-colors">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div className="flex border-b border-[#fbb034]/10 bg-slate-900/50 overflow-x-auto whitespace-nowrap scrollbar-hide">
        {[
          { id: 'LOGS', label: 'Recent Logs' },
          { id: 'APPROVALS', label: `Approvals${pendingRequests.length > 0 ? ` (${pendingRequests.length})` : ''}` },
          { id: 'STAFF', label: 'Staff Directory' },
          { id: 'REPORTS', label: 'Attendance Reports' },
          ...(isOwner ? [{ id: 'SETTINGS', label: 'Security & App' }] : [])
        ].map(tab => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-6 py-4 text-[10px] font-black uppercase tracking-widest transition-colors ${activeTab === tab.id ? 'text-[#fbb034] border-b-2 border-[#fbb034]' : 'text-slate-500'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#08102b]">
        {activeTab === 'LOGS' && (
          <div className="space-y-4 max-w-2xl mx-auto">
             <div className="flex justify-between items-center px-1 mb-2">
               <h3 className="font-black text-xs text-slate-500 uppercase tracking-widest">Latest 50 Entries</h3>
             </div>
            {records.length === 0 ? (
              <div className="text-center py-20 text-slate-600 font-bold uppercase tracking-widest">No logs recorded</div>
            ) : (
              records.slice(0, 50).map(record => (
                <div key={record.id} className="bg-slate-900/50 rounded-2xl p-4 border border-[#fbb034]/10 flex space-x-4 group relative overflow-hidden">
                  <img src={record.photoUrl} alt="Punch" className="h-20 w-20 flex-shrink-0 rounded-xl object-cover bg-slate-800" />
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-[#fbb034] truncate uppercase text-sm">{record.staffName}</h4>
                        <p className="text-[10px] text-slate-500 font-bold">{record.staffDesignation}</p>
                      </div>
                      <div className="flex flex-col items-end space-y-2">
                        <span className={`text-[9px] font-black px-2 py-1 rounded ${record.status === 'Verified' ? 'bg-emerald-500/20 text-emerald-400' : record.status === 'Failed' ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-400'}`}>
                          {record.status.toUpperCase()}
                        </span>
                        {isOwner && (
                          <button 
                            onClick={() => handleStartEditRecord(record)}
                            className="p-1.5 bg-[#fbb034]/10 rounded-lg text-[#fbb034] opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2 font-mono flex items-center">
                      <svg className="h-3 w-3 mr-1 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" strokeWidth={2}/></svg>
                      {new Date(record.timestamp).toLocaleString()}
                    </p>
                    
                    {record.exitRequestStatus === 'Approved' && (
                      <div className="mt-2 text-[9px] font-black text-blue-400 uppercase tracking-widest">
                         Shop Work Authorized: {record.exitRequestReason}
                      </div>
                    )}

                    {record.exitTimestamp && (
                      <div className="mt-2 text-[9px] font-black text-rose-400 uppercase tracking-widest border-t border-rose-400/10 pt-2">
                        Left Campus At: {new Date(record.exitTimestamp).toLocaleTimeString()}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'APPROVALS' && (
          <div className="space-y-4 max-w-2xl mx-auto animate-in slide-in-from-left-4">
            <h3 className="font-black text-xs text-slate-500 uppercase tracking-widest mb-4">Pending Exit Requests</h3>
            {pendingRequests.length === 0 ? (
              <div className="text-center py-20 text-slate-700 font-bold uppercase tracking-widest bg-white/5 rounded-3xl border border-dashed border-white/5">
                No pending requests
              </div>
            ) : (
              pendingRequests.map(r => (
                <div key={r.id} className="bg-slate-900 border border-[#fbb034]/30 rounded-3xl p-6 space-y-4">
                  <div className="flex items-center space-x-4">
                    <img src={r.photoUrl} className="h-16 w-16 rounded-2xl object-cover border border-[#fbb034]/20" />
                    <div>
                      <h4 className="font-black text-white uppercase text-lg leading-tight">{r.staffName}</h4>
                      <p className="text-slate-500 font-bold uppercase text-[10px]">{r.staffDesignation}</p>
                    </div>
                  </div>
                  <div className="bg-[#08102b] p-4 rounded-2xl border border-white/5 space-y-1">
                    <h5 className="text-[9px] font-black text-[#fbb034] uppercase tracking-widest">Requested Reason:</h5>
                    <p className="text-sm font-bold text-slate-300 italic">"{r.exitRequestReason}"</p>
                  </div>
                  <div className="flex space-x-3 pt-2">
                    <button 
                      onClick={() => handleHandleExitRequest(r, 'Rejected')}
                      className="flex-1 py-3 bg-rose-500/10 text-rose-500 border border-rose-500/30 rounded-xl text-[10px] font-black uppercase tracking-widest"
                    >Deny</button>
                    <button 
                      onClick={() => handleHandleExitRequest(r, 'Approved')}
                      className="flex-1 py-3 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-blue-500/20"
                    >Grant Permission</button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'STAFF' && (
          <div className="space-y-8 max-w-2xl mx-auto">
            {isOwner && (
              <form onSubmit={handleAddStaffSubmit} className="bg-slate-900 border border-[#fbb034]/20 p-6 rounded-3xl space-y-6 animate-in slide-in-from-top-4">
                <h3 className="font-black text-sm text-[#fbb034] uppercase tracking-widest">Enroll New Employee</h3>
                
                <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-6">
                  <div className="relative h-28 w-28 rounded-3xl bg-[#08102b] border-2 border-dashed border-[#fbb034]/30 flex flex-col items-center justify-center overflow-hidden shrink-0 group">
                    {newPhoto ? (
                      <img src={newPhoto} className="h-full w-full object-cover" alt="Biometric" />
                    ) : (
                      <span className="text-[10px] font-black text-slate-600 uppercase">No Bio</span>
                    )}
                    <button 
                      type="button"
                      onClick={() => setShowCamera(true)}
                      className="absolute inset-0 bg-[#fbb034]/80 text-[#08102b] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center font-black text-[10px] uppercase"
                    >
                      {newPhoto ? 'Update' : 'Capture'}
                    </button>
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-white text-sm">Enroll Biometric Face</h4>
                    <p className="text-[10px] text-slate-500 leading-relaxed uppercase tracking-tight">
                      Merchant only access: Capture baseline biometric data.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input 
                    placeholder="FULL NAME" 
                    className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/10 text-sm outline-none focus:border-[#fbb034] text-white"
                    value={newName} onChange={e => setNewName(e.target.value)} required
                  />
                  <input 
                    placeholder="DESIGNATION" 
                    className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/10 text-sm outline-none focus:border-[#fbb034] text-white"
                    value={newDesignation} onChange={e => setNewDesignation(e.target.value)} required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Duty Session 1</label>
                    <div className="flex items-center space-x-2">
                      <input type="time" value={session1Start} onChange={e => setSession1Start(e.target.value)} className="flex-1 bg-[#08102b] border border-[#fbb034]/20 rounded-xl p-2 text-xs text-white" />
                      <span className="text-[#fbb034]">-</span>
                      <input type="time" value={session1End} onChange={e => setSession1End(e.target.value)} className="flex-1 bg-[#08102b] border border-[#fbb034]/20 rounded-xl p-2 text-xs text-white" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Duty Session 2</label>
                    <div className="flex items-center space-x-2">
                      <input type="time" value={session2Start} onChange={e => setSession2Start(e.target.value)} className="flex-1 bg-[#08102b] border border-[#fbb034]/20 rounded-xl p-2 text-xs text-white" />
                      <span className="text-[#fbb034]">-</span>
                      <input type="time" value={session2End} onChange={e => setSession2End(e.target.value)} className="flex-1 bg-[#08102b] border border-[#fbb034]/20 rounded-xl p-2 text-xs text-white" />
                    </div>
                  </div>
                </div>

                <button type="submit" className="w-full py-4 bg-[#fbb034] text-[#08102b] rounded-2xl font-black uppercase tracking-widest text-sm shadow-lg shadow-[#fbb034]/10">
                  Register Member
                </button>
              </form>
            )}

            <div className="space-y-3">
              <h3 className="font-black text-xs text-slate-500 uppercase tracking-widest px-1 flex justify-between">
                <span>Active Directory ({staff.length})</span>
                {!isOwner && <span className="text-[#fbb034]">Manager: Edit Duty Only</span>}
              </h3>
              <div className="grid gap-3">
                {staff.map(s => (
                  <div key={s.id} className="bg-slate-900 border border-[#fbb034]/5 p-4 rounded-2xl flex items-center justify-between group transition-all hover:border-[#fbb034]/20">
                    <div className="flex items-center space-x-4">
                      {s.profilePhotoUrl ? (
                        <img src={s.profilePhotoUrl} className="h-10 w-10 rounded-lg object-cover border border-[#fbb034]/20" />
                      ) : (
                        <div className="h-10 w-10 bg-[#fbb034]/10 rounded-lg flex items-center justify-center text-[#fbb034] font-black text-lg">
                          {s.name.charAt(0)}
                        </div>
                      )}
                      <div className="flex-1">
                        <p className="font-bold text-white text-sm uppercase">{s.name}</p>
                        {editingStaffId === s.id ? (
                          <div className="space-y-3 mt-2">
                            <div className="flex items-center space-x-2">
                               <input type="time" value={editSession1Start} onChange={e => setEditSession1Start(e.target.value)} className="bg-[#08102b] text-[10px] text-white p-1 rounded border border-[#fbb034]/20" />
                               <span className="text-[#fbb034]">-</span>
                               <input type="time" value={editSession1End} onChange={e => setEditSession1End(e.target.value)} className="bg-[#08102b] text-[10px] text-white p-1 rounded border border-[#fbb034]/20" />
                            </div>
                            <div className="flex items-center space-x-2">
                               <input type="time" value={editSession2Start} onChange={e => setEditSession2Start(e.target.value)} className="bg-[#08102b] text-[10px] text-white p-1 rounded border border-[#fbb034]/20" />
                               <span className="text-[#fbb034]">-</span>
                               <input type="time" value={editSession2End} onChange={e => setEditSession2End(e.target.value)} className="bg-[#08102b] text-[10px] text-white p-1 rounded border border-[#fbb034]/20" />
                            </div>
                            <div className="flex space-x-2">
                              <button onClick={() => handleSaveDuty(s)} className="text-[#fbb034] text-[10px] font-black uppercase">Save</button>
                              <button onClick={() => setEditingStaffId(null)} className="text-slate-500 text-[10px] font-black uppercase">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[9px] font-bold uppercase space-y-0.5">
                            <p className="text-slate-500">{s.designation}</p>
                            <div className="flex items-center text-slate-400">
                               <span className="w-12 text-[#fbb034]/60">S1:</span> {s.session1.start}-{s.session1.end}
                               <span className="mx-2 opacity-30">|</span>
                               <span className="w-12 text-[#fbb034]/60">S2:</span> {s.session2.start}-{s.session2.end}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <button 
                        onClick={() => handleStartEditDuty(s)}
                        className="p-2 text-slate-600 hover:text-[#fbb034] transition-colors"
                        title="Edit Duty Times"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      
                      {isOwner && (
                        <button 
                          onClick={() => onDeleteStaff(s.id)}
                          className="p-2 text-slate-700 hover:text-rose-500 transition-colors"
                          title="Delete Employee"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'REPORTS' && (
          <div className="space-y-6 max-w-5xl mx-auto animate-in fade-in duration-500">
            <div className="bg-slate-900 border border-[#fbb034]/20 p-6 rounded-3xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h3 className="font-black text-sm text-[#fbb034] uppercase tracking-widest">Attendance Range Reports</h3>
                <div className="flex space-x-2">
                   <button 
                    onClick={() => {
                      const today = new Date().toISOString().split('T')[0];
                      setReportDateRange({ start: today, end: today });
                    }}
                    className="px-3 py-1.5 bg-slate-800 rounded-lg text-[10px] font-black uppercase text-slate-400 hover:text-[#fbb034]"
                   >Daily</button>
                   <button 
                    onClick={() => {
                      const now = new Date();
                      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
                      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
                      setReportDateRange({ start: startOfMonth, end: endOfMonth });
                    }}
                    className="px-3 py-1.5 bg-slate-800 rounded-lg text-[10px] font-black uppercase text-slate-400 hover:text-[#fbb034]"
                   >Monthly</button>
                   <button 
                    onClick={exportToCSV}
                    className="px-4 py-1.5 bg-[#fbb034] rounded-lg text-[10px] font-black uppercase text-[#08102b] shadow-lg shadow-[#fbb034]/10"
                   >Export CSV</button>
                </div>
              </div>

              {/* Filtering Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#08102b]/50 p-4 rounded-2xl border border-white/5">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Filter by Staff</label>
                  <select 
                    className="w-full p-3 rounded-xl bg-[#08102b] border border-[#fbb034]/10 text-xs text-[#fbb034] outline-none"
                    value={staffFilter}
                    onChange={(e) => setStaffFilter(e.target.value)}
                  >
                    <option value="ALL">ALL STAFF</option>
                    {staff.map(s => <option key={s.id} value={s.id}>{s.name.toUpperCase()}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Start Date</label>
                  <input 
                    type="date"
                    className="w-full p-3 rounded-xl bg-[#08102b] border border-[#fbb034]/10 text-xs text-white outline-none focus:border-[#fbb034]"
                    value={reportDateRange.start}
                    onChange={e => setReportDateRange({ ...reportDateRange, start: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1">End Date</label>
                  <input 
                    type="date"
                    className="w-full p-3 rounded-xl bg-[#08102b] border border-[#fbb034]/10 text-xs text-white outline-none focus:border-[#fbb034]"
                    value={reportDateRange.end}
                    onChange={e => setReportDateRange({ ...reportDateRange, end: e.target.value })}
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-slate-800/50 text-[#fbb034] text-[9px] font-black uppercase tracking-widest">
                      <th className="p-4">Date</th>
                      <th className="p-4">Staff Member</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-600 font-bold uppercase text-[10px]">No records for selected filters</td>
                      </tr>
                    ) : (
                      filteredRecords.map(r => (
                        <tr key={r.id} className="text-[11px] text-slate-300 hover:bg-white/5 transition-colors">
                          <td className="p-4 font-mono font-bold">
                            {new Date(r.timestamp).toLocaleDateString()}
                          </td>
                          <td className="p-4">
                            <div className="font-bold text-white uppercase">{r.staffName}</div>
                            <div className="text-[8px] text-slate-500 font-bold uppercase">{r.staffDesignation}</div>
                          </td>
                          <td className="p-4">
                            <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${r.status === 'Verified' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                              {r.status}
                            </span>
                            {r.isModified && <span className="ml-2 text-[8px] text-amber-500 font-black uppercase">Edited</span>}
                            {r.exitRequestStatus === 'Approved' && <span className="ml-2 text-[8px] text-blue-400 font-black uppercase">On Work Exit</span>}
                          </td>
                          <td className="p-4 text-right">
                            <button 
                              onClick={() => setDetailedRecordId(r.id)}
                              className="px-4 py-1.5 bg-[#fbb034]/10 text-[#fbb034] rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-[#fbb034]/20 transition-all"
                            >More</button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'SETTINGS' && isOwner && (
          <div className="max-w-md mx-auto space-y-6 animate-in slide-in-from-right-4">
            <div className="bg-slate-900 border border-[#fbb034]/20 p-6 rounded-3xl space-y-6">
              <h3 className="font-black text-sm text-[#fbb034] uppercase tracking-widest flex items-center">
                <svg className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                Campus Exit Alerts (4 Contacts)
              </h3>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight leading-relaxed">
                When a staff member leaves the restaurant premises (100m radius), an alert will be sent to these numbers.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {config.alertContacts.map((contact, idx) => (
                  <div key={idx} className="space-y-1">
                    <label className="text-[9px] font-black text-slate-600 uppercase ml-1">Contact #{idx + 1}</label>
                    <input 
                      placeholder="+91..."
                      className="w-full p-3 rounded-xl bg-[#08102b] border border-[#fbb034]/10 text-xs text-[#fbb034] outline-none focus:border-[#fbb034]"
                      value={contact}
                      onChange={e => handleContactUpdate(idx, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 border border-[#fbb034]/20 p-6 rounded-3xl space-y-6">
              <h3 className="font-black text-sm text-[#fbb034] uppercase tracking-widest">Update Authorization PINs</h3>
              
              <div className="space-y-4">
                <div className="flex bg-[#08102b] rounded-xl overflow-hidden p-1">
                   <button 
                    onClick={() => setPinTarget('MANAGER')} 
                    className={`flex-1 py-2 text-[10px] font-black uppercase tracking-tighter transition-all ${pinTarget === 'MANAGER' ? 'bg-[#fbb034] text-[#08102b]' : 'text-slate-500'}`}
                   >
                     Manager PIN
                   </button>
                   <button 
                    onClick={() => setPinTarget('OWNER')} 
                    className={`flex-1 py-2 text-[10px] font-black uppercase tracking-tighter transition-all ${pinTarget === 'OWNER' ? 'bg-[#fbb034] text-[#08102b]' : 'text-slate-500'}`}
                   >
                     Owner PIN
                   </button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Current PIN</label>
                    <input 
                      type="password"
                      maxLength={4}
                      placeholder="••••"
                      className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/10 text-xl tracking-[0.5em] font-black text-center text-[#fbb034] outline-none"
                      value={oldPinInput}
                      onChange={e => setOldPinInput(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 uppercase ml-1">New PIN</label>
                    <input 
                      type="password"
                      maxLength={4}
                      placeholder="••••"
                      className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/10 text-xl tracking-[0.5em] font-black text-center text-[#fbb034] outline-none"
                      value={newPinInput}
                      onChange={e => setNewPinInput(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                </div>

                <button 
                  onClick={handlePinUpdate}
                  className="w-full bg-[#fbb034] text-[#08102b] py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-[#fbb034]/10"
                >
                  Verify & Update PIN
                </button>
              </div>
            </div>

            <div className="bg-slate-900 border border-[#fbb034]/20 p-6 rounded-3xl space-y-6">
              <h3 className="font-black text-sm text-[#fbb034] uppercase tracking-widest">Global Integrations</h3>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Merchant Webhook URL</label>
                  <input 
                    placeholder="https://..." 
                    className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/10 text-xs text-white outline-none"
                    value={config.webhookUrl}
                    onChange={e => onUpdateConfig({ ...config, webhookUrl: e.target.value })}
                  />
                </div>
                <div className="flex items-center justify-between py-2">
                   <span className="text-[10px] font-black text-slate-400 uppercase">Live Webhook Alerts</span>
                   <button 
                    onClick={() => onUpdateConfig({ ...config, isEnabled: !config.isEnabled })}
                    className={`h-6 w-12 rounded-full relative transition-all ${config.isEnabled ? 'bg-emerald-500' : 'bg-slate-800'}`}
                   >
                     <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${config.isEnabled ? 'right-1' : 'left-1'}`} />
                   </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Detail View Modal */}
      {detailedRecordId && (() => {
        const record = records.find(r => r.id === detailedRecordId);
        if (!record) return null;
        return (
          <div className="fixed inset-0 z-[110] bg-[#08102b]/95 backdrop-blur-2xl flex items-center justify-center p-6 animate-in zoom-in duration-300">
            <div className="bg-slate-900 border border-[#fbb034]/30 rounded-[2.5rem] w-full max-w-lg shadow-2xl flex flex-col overflow-hidden">
               <div className="p-8 border-b border-white/5 flex justify-between items-center">
                 <div>
                   <h3 className="text-xl font-black text-[#fbb034] uppercase tracking-widest">Record Intelligence</h3>
                   <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">Audit Log • {new Date(record.timestamp).toLocaleDateString()}</p>
                 </div>
                 <button onClick={() => setDetailedRecordId(null)} className="p-2 hover:bg-white/5 rounded-full text-slate-400">
                   <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                 </button>
               </div>

               <div className="flex-1 overflow-y-auto p-8 space-y-8">
                 <div className="flex space-x-6 items-start">
                   <img src={record.photoUrl} className="h-32 w-32 rounded-3xl object-cover border border-[#fbb034]/30" />
                   <div className="space-y-3">
                     <div>
                       <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Employee</h4>
                       <p className="text-lg font-black text-white uppercase">{record.staffName}</p>
                       <p className="text-xs text-slate-400 font-bold uppercase">{record.staffDesignation}</p>
                     </div>
                     <div className="flex space-x-3">
                        <span className={`px-2 py-1 rounded text-[9px] font-black uppercase ${record.status === 'Verified' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                          {record.status}
                        </span>
                        {record.exitRequestStatus === 'Approved' && <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-400 text-[9px] font-black uppercase">Work Authorized</span>}
                     </div>
                   </div>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div className="bg-white/5 p-4 rounded-2xl border border-white/5 space-y-1">
                      <h5 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Time In</h5>
                      <p className="text-sm font-black text-[#fbb034]">{new Date(record.timestamp).toLocaleTimeString()}</p>
                    </div>
                    <div className="bg-white/5 p-4 rounded-2xl border border-white/5 space-y-1">
                      <h5 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Time Out (Exit)</h5>
                      <p className="text-sm font-black text-rose-400">
                        {record.exitTimestamp ? new Date(record.exitTimestamp).toLocaleTimeString() : 'Not Exited'}
                      </p>
                    </div>
                    {record.exitRequestReason && (
                      <div className="col-span-2 bg-blue-500/5 p-4 rounded-2xl border border-blue-500/10 space-y-1">
                        <h5 className="text-[9px] font-black text-blue-400 uppercase tracking-widest">Shop Work Reason</h5>
                        <p className="text-xs text-slate-300 italic">"{record.exitRequestReason}"</p>
                        <p className="text-[8px] font-bold text-slate-500 uppercase">Authorized By: {record.exitRequestHandledBy || 'Manager'}</p>
                      </div>
                    )}
                    <div className="bg-white/5 p-4 rounded-2xl border border-white/5 space-y-1">
                      <h5 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">GPS Distance</h5>
                      <p className="text-sm font-black text-white">{record.distanceFromOffice.toFixed(1)} Meters</p>
                    </div>
                    <div className="bg-white/5 p-4 rounded-2xl border border-white/5 space-y-1">
                      <h5 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">AI Confidence</h5>
                      <p className="text-sm font-black text-white">{(record.verificationConfidence * 100).toFixed(0)}% Match</p>
                    </div>
                 </div>
               </div>

               <div className="p-8 bg-[#08102b]/50 border-t border-white/5 flex space-x-4">
                 <button onClick={() => setDetailedRecordId(null)} className="flex-1 py-4 bg-slate-800 rounded-2xl text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-white transition-all">Close Details</button>
                 {isOwner && (
                    <button 
                      onClick={() => { handleStartEditRecord(record); setDetailedRecordId(null); }}
                      className="flex-1 py-4 bg-[#fbb034] rounded-2xl text-[10px] font-black text-[#08102b] uppercase tracking-widest shadow-xl shadow-[#fbb034]/10"
                    >Modify Record</button>
                 )}
               </div>
            </div>
          </div>
        );
      })()}

      {/* Record Edit Modal (Owner Only) */}
      {editingRecord && (
        <div className="fixed inset-0 z-[100] bg-[#08102b]/90 backdrop-blur-xl flex items-center justify-center p-6 animate-in fade-in">
          <div className="bg-slate-900 border border-[#fbb034]/30 rounded-[2.5rem] p-8 w-full max-w-sm shadow-2xl space-y-6">
            <div className="text-center">
              <h3 className="text-lg font-black text-[#fbb034] uppercase tracking-widest">Modify Attendance</h3>
              <p className="text-[9px] text-slate-500 font-bold uppercase mt-1">Record ID: {editingRecord.id}</p>
            </div>

            <div className="flex items-center space-x-4 bg-white/5 p-4 rounded-2xl border border-white/5">
              <img src={editingRecord.photoUrl} className="h-14 w-14 rounded-xl object-cover grayscale" />
              <div>
                <p className="font-bold text-white uppercase text-xs">{editingRecord.staffName}</p>
                <p className="text-[9px] text-slate-500 font-bold uppercase">Original Status: {editingRecord.status}</p>
              </div>
            </div>

            <div className="space-y-3">
               <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Select Status</label>
               <div className="grid grid-cols-2 gap-2">
                 {['Verified', 'Failed'].map(st => (
                   <button 
                    key={st}
                    onClick={() => setEditRecordStatus(st as any)}
                    className={`py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${editRecordStatus === st ? 'bg-[#fbb034] text-[#08102b]' : 'bg-white/5 text-slate-500 border border-white/5'}`}
                   >{st}</button>
                 ))}
               </div>
            </div>

            {!showRecordPinConfirm ? (
              <div className="flex space-x-3">
                <button onClick={() => setEditingRecord(null)} className="flex-1 py-4 text-[10px] font-black text-slate-500 uppercase">Cancel</button>
                <button 
                  onClick={() => setShowRecordPinConfirm(true)} 
                  className="flex-1 py-4 bg-[#fbb034] text-[#08102b] rounded-2xl text-[10px] font-black uppercase shadow-xl shadow-[#fbb034]/10"
                >Apply Change</button>
              </div>
            ) : (
              <div className="space-y-4 animate-in zoom-in-95">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase text-center w-full block">Confirm Merchant PIN</label>
                  <input 
                    type="password"
                    maxLength={4}
                    autoFocus
                    placeholder="••••"
                    className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/20 text-2xl tracking-[0.5em] font-black text-center text-[#fbb034] outline-none"
                    value={recordPinInput}
                    onChange={e => setRecordPinInput(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
                <div className="flex space-x-3">
                  <button onClick={() => setShowRecordPinConfirm(false)} className="flex-1 py-4 text-[10px] font-black text-slate-500 uppercase">Go Back</button>
                  <button onClick={handleConfirmRecordUpdate} className="flex-1 py-4 bg-emerald-500 text-white rounded-2xl text-[10px] font-black uppercase shadow-xl shadow-emerald-500/20">Finalize</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showCamera && (
        <Camera 
          onCapture={(img) => { setNewPhoto(img); setShowCamera(false); }}
          onCancel={() => setShowCamera(false)}
        />
      )}
    </div>
  );
};

export default MerchantDashboard;
