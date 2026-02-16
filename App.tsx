
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  AppState, 
  AttendanceRecord, 
  MerchantConfig,
  ViewMode,
  StaffMember,
  UserRole
} from './types';
import { 
  OFFICE_LOCATION, 
  MAX_DISTANCE_METERS, 
  STORAGE_KEY_HISTORY, 
  STORAGE_KEY_STAFF, 
  STORAGE_KEY_MERCHANT
} from './constants';
import { calculateDistance, getCurrentPosition } from './utils/geoUtils';
import { verifyFaceMatch } from './services/geminiService';
import { notifyMerchant, notifyCampusExit, notifyWorkExitRequest } from './services/notificationService';
import Camera from './components/Camera';
import AttendanceHistory from './components/AttendanceHistory';
import MerchantDashboard from './components/MerchantDashboard';

const App: React.FC = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffMember[]>([]);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  
  const [currentDistance, setCurrentDistance] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEnrolling, setIsEnrolling] = useState(false);
  
  const [viewMode, setViewMode] = useState<ViewMode>('STAFF');
  const [activeRole, setActiveRole] = useState<UserRole | null>(null);
  const [merchantConfig, setMerchantConfig] = useState<MerchantConfig>({
    webhookUrl: '',
    merchantPin: '1234',
    ownerPin: '4321', 
    isEnabled: false,
    alertContacts: ['', '', '', '']
  });
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');

  // Work Exit Request UI
  const [showWorkExitModal, setShowWorkExitModal] = useState(false);
  const [workExitReason, setWorkExitReason] = useState('');

  // Geofence exit tracking
  const watchId = useRef<number | null>(null);
  const isCheckedInRef = useRef<boolean>(false);
  const currentRecordRef = useRef<AttendanceRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const savedHistory = localStorage.getItem(STORAGE_KEY_HISTORY);
    if (savedHistory) {
      const parsed = JSON.parse(savedHistory);
      setHistory(parsed);
      
      // Try to find if user is currently checked in today
      const today = new Date().toISOString().split('T')[0];
      const active = parsed.find((r: AttendanceRecord) => 
        r.timestamp.startsWith(today) && r.status === 'Verified' && !r.exitTimestamp
      );
      if (active) {
        isCheckedInRef.current = true;
        currentRecordRef.current = active;
      }
    }

    const savedStaff = localStorage.getItem(STORAGE_KEY_STAFF);
    if (savedStaff) setStaffDirectory(JSON.parse(savedStaff));

    const savedMerchant = localStorage.getItem(STORAGE_KEY_MERCHANT);
    if (savedMerchant) {
      const parsed = JSON.parse(savedMerchant);
      setMerchantConfig({
        ...parsed,
        ownerPin: parsed.ownerPin || '4321',
        alertContacts: parsed.alertContacts || ['', '', '', '']
      });
    }
  }, []);

  const isNowInDuty = (staff: StaffMember) => {
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    const checkSession = (session: { start: string; end: string }) => {
      if (!session.start || !session.end) return false;
      return currentTime >= session.start && currentTime <= session.end;
    };

    return checkSession(staff.session1) || checkSession(staff.session2);
  };

  // Monitor geofence exit
  useEffect(() => {
    if (isCheckedInRef.current && !watchId.current) {
      watchId.current = navigator.geolocation.watchPosition(
        (position) => {
          const dist = calculateDistance(
            { latitude: position.coords.latitude, longitude: position.coords.longitude },
            OFFICE_LOCATION
          );
          
          if (dist > MAX_DISTANCE_METERS && currentRecordRef.current && !currentRecordRef.current.exitTimestamp) {
            // Check if they have an APPROVED work exit request
            if (currentRecordRef.current.exitRequestStatus === 'Approved') {
              // Mark as exited but don't fire urgent alert
              const exitTime = new Date().toISOString();
              const updatedRecord = { ...currentRecordRef.current, exitTimestamp: exitTime };
              currentRecordRef.current = updatedRecord;
              updateAttendanceRecord(updatedRecord);
              return; // Silent exit (logged but not alarming)
            }

            // Otherwise check duty hours for alert
            const staff = staffDirectory.find(s => s.id === currentRecordRef.current?.staffId);
            if (staff && isNowInDuty(staff)) {
              const exitTime = new Date().toISOString();
              const updatedRecord = { ...currentRecordRef.current, exitTimestamp: exitTime };
              currentRecordRef.current = updatedRecord;
              updateAttendanceRecord(updatedRecord);
              notifyCampusExit(updatedRecord, merchantConfig);
              
              if (watchId.current) {
                navigator.geolocation.clearWatch(watchId.current);
                watchId.current = null;
              }
            }
          }
        },
        (err) => console.error("Geofence Watch Error:", err),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
      );
    }

    return () => {
      if (watchId.current) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
    };
  }, [history, merchantConfig, staffDirectory]);

  const saveHistory = useCallback((record: AttendanceRecord) => {
    const newHistory = [record, ...history].slice(0, 500);
    setHistory(newHistory);
    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(newHistory));
    
    if (record.status === 'Verified') {
      notifyMerchant(record, merchantConfig);
      isCheckedInRef.current = true;
      currentRecordRef.current = record;
    }
  }, [history, merchantConfig]);

  const updateAttendanceRecord = (updatedRecord: AttendanceRecord) => {
    setHistory(prev => {
      const newHistory = prev.map(r => r.id === updatedRecord.id ? updatedRecord : r);
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(newHistory));
      return newHistory;
    });
    if (currentRecordRef.current?.id === updatedRecord.id) {
      currentRecordRef.current = updatedRecord;
    }
  };

  const updateStaffDirectory = (newDir: StaffMember[]) => {
    setStaffDirectory(newDir);
    localStorage.setItem(STORAGE_KEY_STAFF, JSON.stringify(newDir));
  };

  const handleAddStaff = (data: Omit<StaffMember, 'id' | 'createdAt'>) => {
    const newStaff: StaffMember = {
      ...data,
      id: Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString()
    };
    updateStaffDirectory([...staffDirectory, newStaff]);
  };

  const handleDeleteStaff = (id: string) => {
    updateStaffDirectory(staffDirectory.filter(s => s.id !== id));
  };

  const handleUpdateStaff = (updatedStaff: StaffMember) => {
    updateStaffDirectory(staffDirectory.map(s => s.id === updatedStaff.id ? updatedStaff : s));
  };

  const handleEnrollFace = (photo: string) => {
    if (!selectedStaff) return;
    const updated = staffDirectory.map(s => 
      s.id === selectedStaff.id ? { ...s, profilePhotoUrl: photo } : s
    );
    updateStaffDirectory(updated);
    setSelectedStaff({ ...selectedStaff, profilePhotoUrl: photo });
    setIsEnrolling(false);
    setAppState(AppState.IDLE);
  };

  const startCheckIn = async () => {
    if (!selectedStaff) return;
    if (!selectedStaff.profilePhotoUrl) {
      setErrorMsg("Facial profile not found. Please contact your manager to enroll your biometric photo.");
      return;
    }

    setAppState(AppState.CHECKING_LOCATION);
    setErrorMsg(null);

    try {
      const position = await getCurrentPosition();
      const dist = calculateDistance(
        { latitude: position.coords.latitude, longitude: position.coords.longitude },
        OFFICE_LOCATION
      );
      setCurrentDistance(dist);

      if (dist > MAX_DISTANCE_METERS) {
        setAppState(AppState.ERROR);
        setErrorMsg(`Location Error: You are ${Math.round(dist)}m away. Attendance only permitted within ${MAX_DISTANCE_METERS}m.`);
        return;
      }
      setAppState(AppState.CAPTURING_PHOTO);
    } catch (err: any) {
      setAppState(AppState.ERROR);
      setErrorMsg("GPS Access Denied. Please enable high-accuracy location to punch in.");
    }
  };

  const processAttendance = async (selfie: string) => {
    if (!selectedStaff?.profilePhotoUrl) return;
    setAppState(AppState.VERIFYING);
    try {
      const result = await verifyFaceMatch(selectedStaff.profilePhotoUrl, selfie);
      const record: AttendanceRecord = {
        id: Date.now().toString(),
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        staffDesignation: selectedStaff.designation,
        timestamp: new Date().toISOString(),
        location: OFFICE_LOCATION,
        status: result.isMatch ? 'Verified' : 'Failed',
        photoUrl: selfie,
        distanceFromOffice: currentDistance || 0,
        verificationConfidence: result.confidence,
        exitRequestStatus: 'None'
      };
      saveHistory(record);
      if (result.isMatch) {
        setAppState(AppState.SUCCESS);
        setTimeout(() => {
          setAppState(AppState.IDLE);
          setSelectedStaff(null);
        }, 3000);
      } else {
        setAppState(AppState.ERROR);
        setErrorMsg(`Biometric mismatch: Facial identity could not be verified. Please try again with better lighting.`);
      }
    } catch {
      setAppState(AppState.ERROR);
      setErrorMsg("Verification system offline. Please alert management.");
    }
  };

  const handleRequestWorkExit = () => {
    if (!currentRecordRef.current || !workExitReason.trim()) return;
    const updated = {
      ...currentRecordRef.current,
      exitRequestReason: workExitReason,
      exitRequestStatus: 'Pending' as const
    };
    updateAttendanceRecord(updated);
    notifyWorkExitRequest(updated, merchantConfig);
    setWorkExitReason('');
    setShowWorkExitModal(false);
    alert("Request submitted to Manager. Please wait for approval before leaving.");
  };

  if (showSplash) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#08102b] flex flex-col items-center justify-center p-8 animate-in fade-in duration-500">
        <div className="relative w-full max-w-lg p-12 overflow-hidden flex flex-col items-center">
          <div className="absolute inset-4 border-[6px] border-[#fbb034] pointer-events-none opacity-90 shadow-[0_0_15px_rgba(251,176,52,0.3)]">
             <div className="absolute -top-2 -left-2 w-8 h-8 bg-[#08102b]"></div>
             <div className="absolute top-1/2 -left-2 w-4 h-12 bg-[#08102b] -translate-y-1/2"></div>
             <div className="absolute -bottom-2 -left-2 w-8 h-8 bg-[#08102b]"></div>
             <div className="absolute -top-2 -right-2 w-10 h-10 bg-[#08102b]"></div>
             <div className="absolute -bottom-2 -right-2 w-12 h-12 bg-[#08102b]"></div>
          </div>
          
          <div className="z-10 text-center space-y-2">
            <h1 className="text-[#fbb034] text-7xl font-greensland-main font-black tracking-tight leading-none mb-1">Greensland</h1>
            <p className="text-[#fbb034] text-2xl font-greensland-sub font-bold uppercase tracking-[0.45em] border-t border-[#fbb034]/40 pt-2 pb-4">RESTAURANT</p>
            
            <div className="flex items-center justify-center space-x-4 pt-2">
               <div className="h-[2px] w-16 bg-[#fbb034]"></div>
               <p className="text-[#fbb034] text-lg font-greensland-sub font-black tracking-[0.2em]">TENKASI</p>
               <div className="h-[2px] w-16 bg-[#fbb034]"></div>
            </div>
          </div>
        </div>
        
        <div className="mt-16 text-[#fbb034] font-bold text-xs uppercase tracking-[0.3em] opacity-40 animate-pulse">
           Staff Attendance System
        </div>
      </div>
    );
  }

  // Determine if selected staff is currently punched in
  const activeRecord = selectedStaff ? history.find(r => r.staffId === selectedStaff.id && !r.exitTimestamp && r.status === 'Verified' && r.timestamp.startsWith(new Date().toISOString().split('T')[0])) : null;

  return (
    <div className="min-h-screen bg-[#08102b] pb-20 font-sans text-slate-100 selection:bg-[#fbb034]/30">
      <header className="sticky top-0 z-40 bg-[#08102b]/95 border-b border-[#fbb034]/20 backdrop-blur-xl px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3 cursor-pointer group" onClick={() => setSelectedStaff(null)}>
          <div className="border-2 border-[#fbb034] p-1.5 rounded-lg group-hover:bg-[#fbb034] transition-colors">
             <span className="text-[#fbb034] font-black text-[10px] leading-none group-hover:text-[#08102b]">G L</span>
          </div>
          <div>
            <h1 className="text-sm font-black text-[#fbb034] tracking-widest uppercase">Greensland</h1>
            <p className="text-[8px] font-bold text-slate-500 uppercase tracking-tighter">Restaurant Staff Attendance</p>
          </div>
        </div>
        <button 
          onClick={() => setShowPinModal(true)} 
          className="p-2.5 bg-white/5 rounded-full text-slate-400 hover:text-[#fbb034] hover:bg-white/10 transition-all border border-white/5"
        >
           <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          </svg>
        </button>
      </header>

      <main className="max-w-xl mx-auto p-6 space-y-8">
        {!selectedStaff ? (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="text-center space-y-2 py-4">
              <h2 className="text-4xl font-black text-[#fbb034] tracking-tight">Staff Portal</h2>
              <p className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Select your identity to continue</p>
            </div>
            
            {staffDirectory.length === 0 ? (
              <div className="bg-white/5 rounded-[2rem] p-16 border border-[#fbb034]/10 text-center space-y-4 shadow-2xl">
                <div className="h-20 w-20 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 border border-white/5">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197" />
                  </svg>
                </div>
                <p className="text-slate-500 font-bold text-sm">Directory Empty.<br/>Manage staff in the Manager Console.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                {staffDirectory.map(s => (
                  <button 
                    key={s.id}
                    onClick={() => setSelectedStaff(s)}
                    className="bg-white/5 p-6 rounded-[2rem] border border-[#fbb034]/10 hover:border-[#fbb034] hover:bg-white/10 transition-all text-left group relative overflow-hidden"
                  >
                    <div className="h-14 w-14 bg-[#fbb034] rounded-2xl flex items-center justify-center text-[#08102b] font-black mb-4 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300 shadow-xl shadow-[#fbb034]/10">
                      {s.profilePhotoUrl ? (
                         <img src={s.profilePhotoUrl} className="h-full w-full object-cover rounded-2xl" />
                      ) : (
                        <span className="text-2xl">{s.name.charAt(0)}</span>
                      )}
                    </div>
                    <p className="font-black text-[#fbb034] truncate text-lg leading-tight">{s.name}</p>
                    <p className="text-[10px] font-bold text-slate-500 truncate uppercase tracking-tighter mt-1">{s.designation}</p>
                    <div className="mt-4 flex items-center space-x-2">
                       <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                       <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">{s.session1.start}-{s.session1.end}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
            <div className="bg-white/5 rounded-[2.5rem] p-8 border border-[#fbb034]/20 text-center relative overflow-hidden backdrop-blur-xl shadow-2xl">
               {appState === AppState.SUCCESS && (
                <div className="absolute inset-0 bg-emerald-600/95 flex flex-col items-center justify-center text-white z-20 animate-in zoom-in duration-300">
                  <div className="h-24 w-24 bg-white/20 rounded-full flex items-center justify-center mb-4">
                    <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-3xl font-black uppercase tracking-widest">Punched In</h3>
                  <p className="text-sm font-bold opacity-80 mt-2">Attendance successfully recorded</p>
                </div>
              )}

              <button onClick={() => setSelectedStaff(null)} className="absolute top-6 left-6 p-2 rounded-full hover:bg-white/10 text-slate-500 hover:text-[#fbb034] transition-colors">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div className="flex justify-center mb-8 pt-4">
                <div className="p-2 rounded-full border-2 border-dashed border-[#fbb034]/30">
                  <div className="h-32 w-32 rounded-full bg-[#08102b] border-2 border-[#fbb034] flex items-center justify-center overflow-hidden shadow-2xl">
                    {selectedStaff.profilePhotoUrl ? (
                      <img src={selectedStaff.profilePhotoUrl} className="h-full w-full object-cover grayscale brightness-90 contrast-125" />
                    ) : (
                      <span className="text-4xl font-black text-slate-700">?</span>
                    )}
                  </div>
                </div>
              </div>

              <h2 className="text-3xl font-black text-[#fbb034] tracking-tight">{selectedStaff.name}</h2>
              <p className="text-slate-500 font-bold text-xs mb-8 uppercase tracking-[0.3em]">{selectedStaff.designation}</p>

              {errorMsg && (
                <div className="mb-8 p-5 bg-rose-500/10 rounded-2xl border border-rose-500/30 text-rose-400 text-xs font-bold leading-relaxed animate-in shake duration-300">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mx-auto mb-2 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  {errorMsg}
                </div>
              )}

              {activeRecord ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-500/10 rounded-2xl border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase tracking-widest">
                    Current Status: Punched In at {new Date(activeRecord.timestamp).toLocaleTimeString()}
                  </div>
                  
                  {activeRecord.exitRequestStatus === 'Pending' ? (
                    <div className="p-4 bg-[#fbb034]/10 rounded-2xl border border-[#fbb034]/30 text-[#fbb034] text-[10px] font-black uppercase tracking-widest animate-pulse">
                      Shop Work Request Sent... Waiting Approval
                    </div>
                  ) : activeRecord.exitRequestStatus === 'Approved' ? (
                    <div className="p-4 bg-blue-500/10 rounded-2xl border border-blue-500/30 text-blue-400 text-[10px] font-black uppercase tracking-widest">
                      Shop Work Approved: You may leave campus
                    </div>
                  ) : (
                    <button 
                      onClick={() => setShowWorkExitModal(true)}
                      className="w-full py-5 border-2 border-[#fbb034] text-[#fbb034] rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-[#fbb034] hover:text-[#08102b] transition-all"
                    >
                      Request Shop Work Exit
                    </button>
                  )}
                </div>
              ) : (
                <button 
                  onClick={startCheckIn}
                  disabled={appState !== AppState.IDLE && appState !== AppState.ERROR}
                  className="w-full py-5 bg-[#fbb034] text-[#08102b] rounded-2xl font-black text-xl uppercase tracking-widest hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-2xl shadow-[#fbb034]/20"
                >
                  {appState === AppState.CHECKING_LOCATION ? (
                    <span className="flex items-center justify-center">
                      <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-[#08102b]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Locating...
                    </span>
                  ) : 'Punch In Now'}
                </button>
              )}
            </div>

            <div className="space-y-4 pt-4">
              <h3 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.4em] px-2">Shift History</h3>
              <AttendanceHistory records={history.filter(h => h.staffId === selectedStaff.id)} />
            </div>
          </div>
        )}
      </main>

      {/* Exit Request Modal */}
      {showWorkExitModal && (
        <div className="fixed inset-0 z-[80] bg-[#08102b]/95 backdrop-blur-2xl flex items-center justify-center p-6 animate-in fade-in">
          <div className="bg-slate-900 border border-[#fbb034]/30 rounded-[2.5rem] p-8 w-full max-w-sm shadow-2xl space-y-6">
            <div className="text-center">
              <h3 className="text-xl font-black text-[#fbb034] uppercase tracking-widest">Shop Work Request</h3>
              <p className="text-[10px] text-slate-500 font-bold uppercase mt-2">Briefly describe the shop-related task</p>
            </div>
            
            <textarea 
              rows={3}
              value={workExitReason}
              onChange={e => setWorkExitReason(e.target.value)}
              placeholder="e.g. Going to purchase ingredients..."
              className="w-full p-4 rounded-2xl bg-[#08102b] border border-[#fbb034]/20 text-white text-sm outline-none focus:border-[#fbb034]"
            />
            
            <div className="flex space-x-3">
              <button onClick={() => setShowWorkExitModal(false)} className="flex-1 py-4 text-[10px] font-black text-slate-500 uppercase">Cancel</button>
              <button 
                onClick={handleRequestWorkExit}
                className="flex-1 py-4 bg-[#fbb034] text-[#08102b] rounded-2xl text-[10px] font-black uppercase shadow-xl"
              >Submit Request</button>
            </div>
          </div>
        </div>
      )}

      {/* Overlays */}
      {(isEnrolling || appState === AppState.CAPTURING_PHOTO) && (
        <Camera 
          onCapture={isEnrolling ? handleEnrollFace : processAttendance}
          onCancel={() => { setIsEnrolling(false); setAppState(AppState.IDLE); }}
        />
      )}

      {showPinModal && (
        <div className="fixed inset-0 z-[60] bg-[#08102b]/95 backdrop-blur-2xl flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-[#fbb034]/30 rounded-[2.5rem] p-10 w-full max-sm shadow-[0_30px_60px_-12px_rgba(251,176,52,0.15)] space-y-8">
            <div className="text-center">
              <div className="h-16 w-16 bg-[#fbb034]/10 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-[#fbb034]/20">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-[#fbb034]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="text-2xl font-black text-[#fbb034] uppercase tracking-tighter">Auth Portal</h3>
              <p className="text-[10px] font-bold text-slate-500 mt-2 uppercase tracking-widest">Enter Merchant or Manager PIN</p>
            </div>
            
            <div className="relative">
              <input 
                type="password" 
                maxLength={4} 
                autoFocus
                value={pinInput} 
                onChange={e => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••" 
                className="w-full text-center text-4xl tracking-[0.6em] font-black p-6 rounded-3xl bg-[#08102b] border border-[#fbb034]/20 text-[#fbb034] outline-none focus:border-[#fbb034] transition-all shadow-inner"
              />
            </div>
            
            <div className="flex space-x-4">
              <button 
                onClick={() => { setShowPinModal(false); setPinInput(''); }} 
                className="flex-1 py-4 text-xs font-black text-slate-500 hover:text-white uppercase tracking-widest"
              >
                Cancel
              </button>
              <button 
                onClick={() => {
                  if (pinInput === merchantConfig.ownerPin) { 
                    setActiveRole('OWNER'); 
                    setViewMode('DASHBOARD'); 
                    setShowPinModal(false); 
                    setPinInput(''); 
                  } else if (pinInput === merchantConfig.merchantPin) { 
                    setActiveRole('MANAGER'); 
                    setViewMode('DASHBOARD'); 
                    setShowPinModal(false); 
                    setPinInput(''); 
                  } else { 
                    alert("Unauthorized PIN"); 
                    setPinInput(''); 
                  }
                }} 
                className="flex-1 py-4 bg-[#fbb034] text-[#08102b] text-xs font-black rounded-2xl shadow-xl shadow-[#fbb034]/10 uppercase tracking-widest active:scale-95"
              >
                Unlock
              </button>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'DASHBOARD' && activeRole && (
        <MerchantDashboard 
          records={history} 
          staff={staffDirectory}
          config={merchantConfig}
          role={activeRole}
          onUpdateConfig={c => { setMerchantConfig(c); localStorage.setItem(STORAGE_KEY_MERCHANT, JSON.stringify(c)); }}
          onAddStaff={handleAddStaff}
          onDeleteStaff={handleDeleteStaff}
          onUpdateStaff={handleUpdateStaff}
          onUpdateAttendance={updateAttendanceRecord}
          onClose={() => { setViewMode('STAFF'); setActiveRole(null); }}
        />
      )}

      {appState === AppState.VERIFYING && (
        <div className="fixed inset-0 z-[70] bg-[#08102b] flex flex-col items-center justify-center text-white p-12 text-center overflow-hidden">
          <div className="relative h-32 w-32 mb-10">
            <div className="absolute inset-0 rounded-full border-[3px] border-[#fbb034]/10" />
            <div className="absolute inset-0 rounded-full border-t-[3px] border-[#fbb034] animate-spin" />
            <div className="absolute inset-4 rounded-full border-b-[3px] border-[#fbb034]/40 animate-spin-slow" />
            <div className="absolute inset-0 flex items-center justify-center">
               <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-[#fbb034] animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 21h7a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v11m0 5l4.879-4.879m0 0a3 3 0 104.243-4.242 3 3 0 00-4.243 4.242z" />
               </svg>
            </div>
          </div>
          <h2 className="text-3xl font-black text-[#fbb034] mb-3 uppercase tracking-[0.2em]">Biometric Scan</h2>
          <p className="text-slate-500 text-sm font-bold max-w-xs leading-relaxed uppercase tracking-tighter opacity-80">
            Analyzing facial skeletal structure through Greensland secure neural core...
          </p>
        </div>
      )}
    </div>
  );
};

export default App;
