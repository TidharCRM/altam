
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LogOut, LogIn, Package, AlertCircle, Wifi, Loader2, Hash, Download } from "lucide-react"; // Removed Hammer icon for maintenance
import { Alert, AlertDescription } from "@/components/ui/alert";
import { motion, AnimatePresence } from "framer-motion";
import { format } from 'date-fns'; // Import format for date formatting in CSV
import { Badge } from "@/components/ui/badge"; // Import Badge component

import PingerCard from "../components/inventory/PingerCard";
import CheckoutModal from "../components/inventory/CheckoutModal";
import FilterBar from "../components/inventory/FilterBar";
import CheckinModal from "../components/inventory/CheckinModal";

// Dummy PreparedFormsList component - replace with actual implementation if available
// Modified to accept forms and formsLoading as props instead of fetching internally
const PreparedFormsList = ({ onSelectForm, forms, formsLoading }) => {
  if (formsLoading) {
    return (
      <Card className="mb-6 p-4 text-center text-sm text-gray-500 bg-white shadow-sm border border-gray-200 flex items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
        <span>טוען טפסי הכנה...</span>
      </Card>
    );
  }

  if (forms.length === 0) {
    return null; // No pending forms to display
  }

  return (
    <Card className="mb-6 bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200 shadow-lg" dir="rtl">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-800 text-right">
          <Hash className="w-5 h-5 text-purple-600" />
          טפסי הכנה ממתינים
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {forms.map((form) => (
            <Card
              key={form.id}
              className="p-4 cursor-pointer hover:shadow-md transition-shadow duration-200 bg-white"
              onClick={() => onSelectForm(form)}
            >
              <p className="font-semibold text-purple-700 text-right">טופס ממתין: {form.person_name}</p>
              <p className="text-sm text-gray-600 text-right">כמות משיבים: {form.device_ids?.length || 0}</p>
              <p className="text-xs text-gray-500 text-right">הוכן על ידי: {form.technician_name}</p>
              <Button size="sm" className="mt-2 w-full bg-purple-600 hover:bg-purple-700">בחר לביצוע השאלה</Button>
            </Card>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};


export default function InventoryPage() {
  const [selectedIds, setSelectedIds] = useState(() => {
    // Load selected IDs from sessionStorage on initial load
    const saved = sessionStorage.getItem('selectedPingerIds');
    return saved ? JSON.parse(saved) : [];
  });
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showCheckinModal, setShowCheckinModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [flagFilter, setFlagFilter] = useState("all");
  const [isProcessing, setIsProcessing] = useState(false);
  const [quickSelectNumbers, setQuickSelectNumbers] = useState("");
  const [technicianName, setTechnicianName] = useState("");
const [flagCardIndex, setFlagCardIndex] = useState(2);
  const [updatingIds, setUpdatingIds] = useState([]); // New state for tracking pingers being updated
  const [selectedPrepForm, setSelectedPrepForm] = useState(null); // New state for selected preparation form

  const queryClient = useQueryClient();

  // Save selected IDs to sessionStorage whenever they change
  useEffect(() => {
    sessionStorage.setItem('selectedPingerIds', JSON.stringify(selectedIds));
  }, [selectedIds]);

  useEffect(() => {
    const fetchTechnician = async () => {
      try {
        const user = await base44.auth.me();
        if (user && user.full_name) {
          setTechnicianName(user.full_name);
        }
      } catch (error) {
        console.error("Error fetching user:", error);
      }
    };
    fetchTechnician();
  }, []);

  const { data: pingers = [], isLoading } = useQuery({
    queryKey: ['pingers'],
    queryFn: async () => {
      const data = await base44.entities.Pinger.list('device_number');
      // Cache the data
      sessionStorage.setItem('cachedPingers', JSON.stringify(data));
      sessionStorage.setItem('cachedPingersTime', Date.now().toString());
      return data;
    },
    initialData: () => {
      // Load from cache if recent (less than 30 seconds old)
      const cached = sessionStorage.getItem('cachedPingers');
      const cacheTime = sessionStorage.getItem('cachedPingersTime');
      if (cached && cacheTime) {
        const age = Date.now() - parseInt(cacheTime);
        if (age < 30000) { // 30 seconds
          return JSON.parse(cached);
        }
      }
      return undefined;
    },
    refetchInterval: 30000, // Changed from 10s to 30s
    staleTime: 15000 // Changed from 5s to 15s
  });

  const { data: prepForms = [], isLoading: formsLoading } = useQuery({
    queryKey: ['preparation-forms'],
    queryFn: async () => {
      const data = await base44.entities.PreparationForm.filter({ status: 'pending' });
      sessionStorage.setItem('cachedPrepForms', JSON.stringify(data));
      sessionStorage.setItem('cachedPrepFormsTime', Date.now().toString());
      return data;
    },
    initialData: () => {
      const cached = sessionStorage.getItem('cachedPrepForms');
      const cacheTime = sessionStorage.getItem('cachedPrepFormsTime');
      if (cached && cacheTime) {
        const age = Date.now() - parseInt(cacheTime);
        if (age < 30000) { // 30 seconds
          return JSON.parse(cached);
        }
      }
      return undefined;
    },
    refetchInterval: 30000, // Changed from 10s to 30s
    staleTime: 15000
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions-autocomplete'],
    queryFn: async () => {
      const data = await base44.entities.Transaction.list('-timestamp', 50);
      sessionStorage.setItem('cachedTransactions', JSON.stringify(data));
      sessionStorage.setItem('cachedTransactionsTime', Date.now().toString());
      return data;
    },
    initialData: () => {
      const cached = sessionStorage.getItem('cachedTransactions');
      const cacheTime = sessionStorage.getItem('cachedTransactionsTime');
      if (cached && cacheTime) {
        const age = Date.now() - parseInt(cacheTime);
        if (age < 120000) { // 2 minutes for transactions
          return JSON.parse(cached);
        }
      }
      return undefined;
    },
    staleTime: 120000, // 2 minutes
    refetchInterval: false // Don't auto-refetch, only on demand
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => {
      const data = await base44.entities.CheckoutSession.list();
      return data;
    },
    staleTime: 60000, // 1 minute
    refetchInterval: 60000, // 1 minute
  });

  const uniquePeople = useMemo(() => {
    const peopleMap = new Map();
    transactions.forEach((tx) => {
      if (tx.person_name && !peopleMap.has(tx.person_name)) {
        peopleMap.set(tx.person_name, {
          name: tx.person_name,
          phone: tx.person_phone || '',
          personalNumber: tx.person_personal_number || ''
        });
      }
    });
    return Array.from(peopleMap.values());
  }, [transactions]);

  const handleSelectPinger = useCallback((id) => {
    const isInPendingForm = prepForms.some(form => 
      form.device_ids.includes(id)
    );
    
    if (isInPendingForm) {
      alert('משיב זה כבר נמצא בטופס הכנה ממתין');
      return;
    }
    
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  }, [prepForms]);

  const handleSelectAll = useCallback((filtered) => {
    const pendingFormPingerIds = new Set(
      prepForms.flatMap(form => form.device_ids)
    );
    
    const availableIds = filtered
      .filter((p) =>
        p.status === 'in_lab' && 
        (!p.flag || p.flag === 'none') &&
        !pendingFormPingerIds.has(p.id)
      )
      .map((p) => p.id);
    setSelectedIds(availableIds);
  }, [prepForms]);

  const getConfusingNumbers = useCallback(() => {
    if (!quickSelectNumbers.trim()) return [];
    
    const confusingPairs = {
      6: 9,
      9: 6,
      68: 86,
      69: 96,
      86: 68,
      89: 68,
      96: 69,
      98: 86
    };
    
    const normalizedInput = quickSelectNumbers.replace(/[#*]/g, ','); // Apply normalization here too
    const ranges = normalizedInput.split(/[,\s]+/).map(s => s.trim()).filter(s => s.length > 0);
    const numbersToCheck = new Set();
    
    ranges.forEach(range => {
      if (range.includes('-')) {
        const [start, end] = range.split('-').map(n => parseInt(n.trim()));
        if (!isNaN(start) && !isNaN(end)) {
          for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
            numbersToCheck.add(i);
          }
        }
      } else {
        const num = parseInt(range);
        if (!isNaN(num)) {
          numbersToCheck.add(num);
        }
      }
    });
    
    const warnings = [];
    numbersToCheck.forEach(num => {
      if (confusingPairs[num]) {
        warnings.push({
          number: num,
          confusedWith: confusingPairs[num]
        });
      }
    });
    
    return warnings;
  }, [quickSelectNumbers]);

  const confusingNumbers = useMemo(() => getConfusingNumbers(), [getConfusingNumbers]);

  const checkForMixedStatuses = useCallback(() => {
    if (!quickSelectNumbers.trim()) return { hasMixed: false, inLabCount: 0, checkedOutCount: 0 };
    
    const normalizedInput = quickSelectNumbers.replace(/[#*]/g, ',');
    const ranges = normalizedInput.split(/[,\s]+/).map(s => s.trim()).filter(s => s.length > 0);
    
    let inLabCount = 0;
    let checkedOutCount = 0;
    
    ranges.forEach(range => {
      if (range.includes('-')) {
        const [start, end] = range.split('-').map(n => parseInt(n.trim()));
        if (!isNaN(start) && !isNaN(end)) {
          for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
            const pinger = pingers.find(p => p.device_number === i);
            if (pinger) {
              if (pinger.status === 'in_lab') inLabCount++;
              if (pinger.status === 'checked_out') checkedOutCount++;
            }
          }
        }
      } else {
        const num = parseInt(range);
        if (!isNaN(num)) {
          const pinger = pingers.find(p => p.device_number === num);
          if (pinger) {
            if (pinger.status === 'in_lab') inLabCount++;
            if (pinger.status === 'checked_out') checkedOutCount++;
          }
        }
      }
    });
    
    return {
      hasMixed: inLabCount > 0 && checkedOutCount > 0,
      inLabCount,
      checkedOutCount
    };
  }, [quickSelectNumbers, pingers]);

  const mixedStatusCheck = useMemo(() => checkForMixedStatuses(), [checkForMixedStatuses]);

  const parseQuickSelectNumbers = useCallback((targetStatus = 'in_lab') => { // Default to 'in_lab' for existing use cases
    if (!quickSelectNumbers.trim()) return { valid: [], invalid: [] };
    
    // Replace # and * with spaces to allow them as separators
    const normalizedInput = quickSelectNumbers.replace(/[#*]/g, ',');
    const ranges = normalizedInput.split(/[,\s]+/).map(s => s.trim()).filter(s => s.length > 0);
    const valid = [];
    const invalid = [];
    
    // Get IDs of pingers in pending forms (only relevant for 'in_lab' status)
    const pendingFormPingerIds = new Set(
      targetStatus === 'in_lab' ? prepForms.flatMap(form => form.device_ids) : []
    );
    
    const flagLabels = {
      'broken': 'תקול',
      'lost': 'אבוד',
      'machnak': 'מחנ"ק',
      'batzat': 'בצת'
    };
    
    ranges.forEach(range => {
      if (range.includes('-')) {
        const [start, end] = range.split('-').map(n => parseInt(n.trim()));
        if (!isNaN(start) && !isNaN(end)) {
          const rangeNumbers = [];
          for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
            rangeNumbers.push(i);
          }
          
          const validInRange = rangeNumbers.filter(num => 
            pingers.some(p => {
              const pinger = pingers.find(pinger => pinger.device_number === num);
              
              return pinger &&
                     pinger.status === targetStatus && 
                     (targetStatus !== 'in_lab' || (!pinger.flag || pinger.flag === 'none')) && // Only check flag for 'in_lab'
                     (targetStatus !== 'in_lab' || !pendingFormPingerIds.has(pinger.id)); // Only check pending form for 'in_lab'
            })
          );
          
          const invalidInRange = rangeNumbers.filter(num => {
            const pinger = pingers.find(p => p.device_number === num);
            if (!pinger) return true; // Pinger not found
            
            // Mark as invalid if not found or status doesn't match criteria
            if (pinger.status !== targetStatus) return true;
            if (targetStatus === 'in_lab' && (pinger.flag && pinger.flag !== 'none')) return true;
            if (targetStatus === 'in_lab' && pendingFormPingerIds.has(pinger.id)) return true;
            return false;
          });
          
          if (validInRange.length > 0) {
            valid.push({ text: range, numbers: validInRange, isRange: true });
          }
          if (invalidInRange.length > 0) {
            const invalidNumbersWithReason = invalidInRange.map(num => {
                const pinger = pingers.find(p => p.device_number === num);
                let reason = 'לא קיים';
                if (pinger) {
                    if (pinger.status !== targetStatus) {
                        reason = targetStatus === 'in_lab' ? 'בשימוש' : 'במעבדה';
                    } else if (targetStatus === 'in_lab' && (pinger.flag && pinger.flag !== 'none')) {
                        reason = flagLabels[pinger.flag] || 'מסומן';
                    } else if (targetStatus === 'in_lab' && pendingFormPingerIds.has(pinger.id)) {
                        reason = 'בטופס הכנה';
                    }
                }
                return { number: num, reason };
            });
            invalid.push({ text: range, numbers: invalidInRange, isRange: true, details: invalidNumbersWithReason });
          }
        } else {
          invalid.push({ text: range, numbers: [], isRange: false, reason: 'תחום לא תקין' });
        }
      } else {
        const num = parseInt(range);
        if (isNaN(num)) {
          invalid.push({ text: range, numbers: [], isRange: false, reason: 'לא מספר' });
        } else {
          const pinger = pingers.find(p => 
            p.device_number === num && 
            p.status === targetStatus
          );

          const isValidForSelection = pinger && 
                                     pinger.status === targetStatus && 
                                     (targetStatus !== 'in_lab' || (!pinger.flag || pinger.flag === 'none')) &&
                                     (targetStatus !== 'in_lab' || !pendingFormPingerIds.has(pinger.id));

          if (isValidForSelection) {
            valid.push({ text: range, numbers: [num], isRange: false });
          } else {
            const pingerExists = pingers.find(p => p.device_number === num);
            let reason = 'לא קיים';
            if (pingerExists) {
              if (pingerExists.status !== targetStatus) {
                reason = targetStatus === 'in_lab' ? 'בשימוש' : 'במעבדה';
              } else if (targetStatus === 'in_lab' && pingerExists.flag && pingerExists.flag !== 'none') {
                reason = flagLabels[pingerExists.flag] || 'מסומן';
              } else if (targetStatus === 'in_lab' && pendingFormPingerIds.has(pingerExists.id)) {
                reason = 'בטופס הכנה';
              }
            }
            invalid.push({ text: range, numbers: [num], isRange: false, reason });
          }
        }
      }
    });
    
    return { valid, invalid };
  }, [quickSelectNumbers, pingers, prepForms]);

  const parsedNumbersForCheckout = useMemo(() => parseQuickSelectNumbers('in_lab'), [parseQuickSelectNumbers]);
  const parsedNumbersForCheckin = useMemo(() => parseQuickSelectNumbers('checked_out'), [parseQuickSelectNumbers]);

  const handleQuickSelect = useCallback(() => {
    if (!quickSelectNumbers.trim() || parsedNumbersForCheckout.valid.length === 0) return;

    if (mixedStatusCheck.hasMixed) {
      alert('לא ניתן לבחור משיבים במצבים שונים. חלק מהמשיבים במעבדה וחלק בשימוש. נא לבחור רק משיבים במעבדה או רק משיבים בשימוש.');
      return;
    }

    const idsToSelect = parsedNumbersForCheckout.valid.flatMap(item => 
      item.numbers.map(num => {
        const pinger = pingers.find(p => p.device_number === num);
        return pinger ? pinger.id : null;
      }).filter(Boolean)
    );
    
    setSelectedIds(prev => [...new Set([...prev, ...idsToSelect])]);
    setQuickSelectNumbers('');
  }, [quickSelectNumbers, pingers, parsedNumbersForCheckout.valid, mixedStatusCheck]);

  const handleQuickCheckin = useCallback(() => {
    if (!quickSelectNumbers.trim() || parsedNumbersForCheckin.valid.length === 0) {
        if (parsedNumbersForCheckin.invalid.length > 0 && parsedNumbersForCheckin.valid.length === 0) {
            alert('לא נמצאו משיבים בשימוש מבין המספרים שהוזנו');
        }
        return;
    }

    if (mixedStatusCheck.hasMixed) {
      alert('לא ניתן לחסל משיבים במצבים שונים. חלק מהמשיבים במעבדה וחלק בשימוש. נא לבחור רק משיבים בשימוש.');
      return;
    }

    const idsToSelect = parsedNumbersForCheckin.valid.flatMap(item => 
      item.numbers.map(num => {
        const pinger = pingers.find(p => p.device_number === num && p.status === 'checked_out');
        return pinger ? pinger.id : null;
      }).filter(Boolean)
    );
    
    if (idsToSelect.length === 0) {
      alert('לא נמצאו משיבים בשימוש מהמספרים שהוזנו');
      return;
    }
    
    setSelectedIds(idsToSelect);
    setQuickSelectNumbers('');
    setShowCheckinModal(true);
  }, [quickSelectNumbers, pingers, parsedNumbersForCheckin.valid, parsedNumbersForCheckin.invalid, mixedStatusCheck]);

  const handleUpdate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['pingers'] });
  }, [queryClient]);

  const handleCheckout = async ({ name, phone, personalNumber, borrowerSignatureConfirmed, technicianSignatureConfirmed, preparedFormId, signatureUrl }) => {
    setShowCheckoutModal(false);
    setIsProcessing(true);
    setUpdatingIds(selectedIds);

    try {
      const timestamp = new Date().toISOString();
      const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      await base44.entities.CheckoutSession.create({
        session_id: sessionId,
        person_name: name,
        person_phone: phone,
        person_personal_number: personalNumber,
        technician_name: technicianName,
        device_count: selectedIds.length,
        checked_out_date: timestamp,
        status: 'active',
        borrower_signature_confirmed: borrowerSignatureConfirmed,
        technician_signature_confirmed: technicianSignatureConfirmed,
        signature_url: signatureUrl
      });

      const updates = selectedIds.map(async (id) => {
        const pinger = pingers.find((p) => p.id === id);
        await Promise.all([
          base44.entities.Pinger.update(id, {
            status: 'checked_out',
            checked_out_by: name,
            checked_out_by_phone: phone,
            checked_out_by_personal_number: personalNumber,
            last_checkout_date: timestamp,
            checkout_session_id: sessionId
          }),
          base44.entities.Transaction.create({
            pinger_id: id,
            device_number: pinger.device_number,
            action: 'checkout',
            person_name: name,
            person_phone: phone,
            person_personal_number: personalNumber,
            technician_name: technicianName,
            timestamp,
            checkout_session_id: sessionId,
            borrower_signature_confirmed: borrowerSignatureConfirmed, // New field
            technician_signature_confirmed: technicianSignatureConfirmed // New field
          })
        ]);
      });

      await Promise.all(updates);

      // If using a prepared form, mark it as completed
      if (preparedFormId) {
        await base44.entities.PreparationForm.update(preparedFormId, { status: 'completed' });
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pingers'] }),
        queryClient.invalidateQueries({ queryKey: ['sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['preparation-forms'] }) // Invalidate preparation forms cache
      ]);

      setSelectedIds([]);
      setSelectedPrepForm(null); // Clear selected preparation form
    } catch (error) {
      console.error('Checkout error:', error);
    }
    setIsProcessing(false);
    setUpdatingIds([]);
  };

  const handleSelectPreparedForm = useCallback((form) => {
    // Load the pingers from the form
    setSelectedIds(form.device_ids);
    setSelectedPrepForm(form);
    setShowCheckoutModal(true);
  }, []);

  const handleCheckin = async (technicianSignatureConfirmed) => {
    setShowCheckinModal(false);
    setIsProcessing(true);
    setUpdatingIds(selectedIds);

    try {
      const timestamp = new Date().toISOString();
      const sessionsToUpdate = new Set();
      
      const user = await base44.auth.me();
      const technicianName = user.full_name;

      const updates = selectedIds.map(async (id) => {
        const pinger = pingers.find((p) => p.id === id);
        if (pinger.checkout_session_id) {
          sessionsToUpdate.add(pinger.checkout_session_id);
        }

        await Promise.all([
          base44.entities.Pinger.update(id, {
            status: 'in_lab',
            checked_out_by: null,
            checked_out_by_phone: null,
            checked_out_by_personal_number: null,
            last_checkout_date: null,
            checkout_session_id: null
          }),
          base44.entities.Transaction.create({
            pinger_id: id,
            device_number: pinger.device_number,
            action: 'checkin',
            person_name: pinger.checked_out_by,
            person_phone: pinger.checked_out_by_phone,
            person_personal_number: pinger.checked_out_by_personal_number,
            technician_name: technicianName,
            timestamp,
            checkout_session_id: pinger.checkout_session_id,
            technician_signature_confirmed: technicianSignatureConfirmed // New field
          })
        ]);
      });

      await Promise.all(updates);

      for (const sessionId of sessionsToUpdate) {
        const sessionsData = await base44.entities.CheckoutSession.filter({ session_id: sessionId });
        if (sessionsData.length > 0) {
          const session = sessionsData[0];
          const stillCheckedOut = pingers.some((p) =>
            p.checkout_session_id === sessionId &&
            p.status === 'checked_out' &&
            !selectedIds.includes(p.id)
          );

          if (!stillCheckedOut) {
            await base44.entities.CheckoutSession.update(session.id, { 
              status: 'returned',
              technician_name: technicianName
            });
          }
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pingers'] }),
        queryClient.invalidateQueries({ queryKey: ['sessions'] })
      ]);

      setSelectedIds([]);
    } catch (error) {
      console.error('Checkin error:', error);
    }
    setIsProcessing(false);
    setUpdatingIds([]);
  };

  const filteredPingers = useMemo(() => {
    return pingers.filter((pinger) => {
      const matchesSearch = searchTerm === "" ||
        pinger.device_number.toString().includes(searchTerm) ||
        pinger.checked_out_by?.toLowerCase().includes(searchTerm.toLowerCase());

      let matchesStatus;
      if (statusFilter === "in_lab") {
        matchesStatus = pinger.status === "in_lab" && (!pinger.flag || pinger.flag === "none");
      } else if (statusFilter === "all") {
        matchesStatus = true;
      } else {
        matchesStatus = pinger.status === statusFilter;
      }

      const pingerFlag = pinger.flag || "none";
      const matchesFlag = flagFilter === "all" || pingerFlag === flagFilter;

      return matchesSearch && matchesStatus && matchesFlag;
    });
  }, [pingers, searchTerm, statusFilter, flagFilter]);

  const selectedPingers = useMemo(() =>
    pingers.filter((p) => selectedIds.includes(p.id)),
    [pingers, selectedIds]
  );

  const canCheckout = selectedPingers.length > 0 && selectedPingers.every((p) => p.status === 'in_lab');
  const canCheckin = selectedPingers.length > 0 && selectedPingers.every((p) => p.status === 'checked_out');

  const formatSelectedMessage = (count) => {
    if (count === 1) return "משיב אחד נבחר";
    return `${count} משיבים נבחרו`;
  };

  const { availableCount, checkedOutCount, totalCount } = useMemo(() => ({
    totalCount: pingers.filter((p) => p.flag !== 'batzat').length,
    availableCount: pingers.filter((p) => p.status === 'in_lab' && (!p.flag || p.flag === 'none')).length,
    checkedOutCount: pingers.filter((p) => p.status === 'checked_out').length
  }), [pingers]);

  const flagStats = useMemo(() => ({
    broken: pingers.filter(p => p.flag === 'broken').length,
    lost: pingers.filter(p => p.flag === 'lost').length,
    machnak: pingers.filter(p => p.flag === 'machnak').length,
    batzat: pingers.filter(p => p.flag === 'batzat').length
  }), [pingers]);

  const flagCardStates = [
    { title: 'משיבים תקולים', count: flagStats.broken, color: '#dc2626' }, // red-600
    { title: 'משיבים אבודים', count: flagStats.lost, color: '#b91c1c' }, // red-700
    { title: 'משיבים במחנ"ק', count: flagStats.machnak, color: '#6366f1' }, // indigo-500
    { title: 'משיבים בבצת', count: flagStats.batzat, color: '#ea580c' } // orange-700
  ];

  const currentFlagCard = flagCardStates[flagCardIndex];

  const handleFlagCardClick = () => {
    setFlagCardIndex((prev) => (prev + 1) % flagCardStates.length);
  };

  const overdueSessions = useMemo(() => {
    const overdue = new Set();
    const now = new Date();
    // 3 days overdue threshold
    const overdueThreshold = 3 * 24 * 60 * 60 * 1000; 

    sessions.forEach(session => {
        if (session.checked_out_date) {
            const checkoutDate = new Date(session.checked_out_date);
            if (now.getTime() - checkoutDate.getTime() > overdueThreshold) {
                overdue.add(session.session_id);
            }
        }
    });
    return overdue;
  }, [sessions]);

  const handleExportCurrentStatus = useCallback(() => {
    const headers = ['Device Number', 'Status', 'Flag', 'Checked Out By', 'Phone', 'Personal Number', 'Checkout Date'];
    const csvRows = [headers.join(',')];

    pingers.forEach((pinger) => {
      const escapeCsvField = (field) => {
        if (field === null || field === undefined) return '""';
        const stringField = String(field).replace(/"/g, '""');
        return `"${stringField}"`;
      };

      const statusMap = {
        'in_lab': 'In Lab',
        'checked_out': 'Checked Out'
      };

      const flagMap = {
        'none': 'None',
        'broken': 'Broken',
        'lost': 'Lost',
        'machnak': 'Machnak',
        'batzat': 'Batzat'
      };

      const deviceNumber = String(pinger.device_number || '');
      const status = statusMap[pinger.status] || pinger.status || '';
      const flag = flagMap[pinger.flag || 'none'];
      const checkedOutBy = String(pinger.checked_out_by || '');
      const phone = pinger.checked_out_by_phone ? `\t${String(pinger.checked_out_by_phone)}` : '';
      const personalNumber = String(pinger.checked_out_by_personal_number || '');
      const checkoutDate = pinger.last_checkout_date ? `\t${String(format(new Date(pinger.last_checkout_date), "yyyy-MM-dd HH:mm:ss"))}` : '';

      const row = [
        deviceNumber,
        status,
        flag,
        checkedOutBy,
        phone,
        personalNumber,
        checkoutDate
      ];

      csvRows.push(row.map(escapeCsvField).join(','));
    });

    const csvContent = csvRows.join('\n');
    const BOM = '\ufeff';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    link.setAttribute('href', url);
    link.setAttribute('download', `pinger-status-${format(new Date(), 'yyyy-MM-dd-HHmm')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [pingers]);

  return (
    <div className="p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between mb-4">
          <Button
            onClick={handleExportCurrentStatus}
            variant="outline"
            className="bg-green-50 hover:bg-green-100 text-green-700 border-green-300"
            disabled={pingers.length === 0}
          >
            <Download className="w-4 h-4 ml-2" />
            ייצא סטטוס נוכחי
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">סה"כ משיבים</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 text-right">{totalCount}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-slate-600 text-sm font-medium text-right tracking-tight">משיבים במעבדה</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600 text-right">{availableCount}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">משיבים בשימוש</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-amber-600 text-right">{checkedOutCount}</div>
            </CardContent>
          </Card>

          <Card 
            className="cursor-pointer hover:shadow-lg transition-shadow duration-300"
            onClick={handleFlagCardClick}
          >
            <CardHeader className="pb-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={flagCardIndex} // Key changes to trigger re-animation
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <CardTitle className="text-sm font-medium text-slate-600 text-right">
                    {currentFlagCard.title}
                  </CardTitle>
                </motion.div>
              </AnimatePresence>
            </CardHeader>
            <CardContent>
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${flagCardIndex}-count`} // Key changes to trigger re-animation
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.2 }}
                  className="text-3xl font-bold text-right"
                  style={{ color: currentFlagCard.color }}
                >
                  {currentFlagCard.count}
                </motion.div>
              </AnimatePresence>
            </CardContent>
          </Card>
        </div>

        <PreparedFormsList onSelectForm={handleSelectPreparedForm} forms={prepForms} formsLoading={formsLoading} />

        <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2 justify-end">
                  <span className="text-sm font-medium text-slate-700">בחירה מהירה לפי מספרים</span>
                  <Hash className="w-4 h-4 text-blue-600" />
                </div>
                <Input
                  type="tel" // Changed to type="tel" for numeric keyboard on mobile
                  placeholder="הזן מספרים: 1, 2209, 10-15, 20 (# או * גם עובדים)"
                  value={quickSelectNumbers}
                  onChange={(e) => {
                    // Replace # and * with commas automatically
                    const cleaned = e.target.value.replace(/[#*]/g, ',');
                    setQuickSelectNumbers(cleaned);
                  }}
                  onKeyPress={(e) => e.key === 'Enter' && handleQuickSelect()}
                  className={`bg-white text-right ${
                    mixedStatusCheck.hasMixed
                      ? 'border-red-300 focus-visible:ring-red-500'
                      : quickSelectNumbers.trim() && parsedNumbersForCheckout.invalid.length > 0 
                      ? 'border-amber-300 focus-visible:ring-amber-500' 
                      : ''
                  }`}
                  dir="rtl"
                />
                
                {mixedStatusCheck.hasMixed && (
                  <div className="mt-2 bg-red-50 border border-red-200 rounded-lg p-3 text-right">
                    <p className="text-sm text-red-800 font-medium flex items-center gap-2 justify-end">
                      <span>⚠️ משיבים במצבים שונים!</span>
                    </p>
                    <p className="text-xs text-red-700 mt-1">
                      נא לבחור רק משיבים באותו מצב.
                    </p>
                  </div>
                )}
                
                {!mixedStatusCheck.hasMixed && quickSelectNumbers.trim() && (parsedNumbersForCheckout.valid.length > 0 || parsedNumbersForCheckout.invalid.length > 0) && (
                  <div className="mt-2 space-y-2">
                    {parsedNumbersForCheckout.valid.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 justify-end">
                        {parsedNumbersForCheckout.valid.map((item, idx) => (
                          <Badge key={`valid-${idx}`} className="bg-green-100 text-green-800 border-green-300 text-xs">
                            {item.isRange ? `${item.text} (${item.numbers.length})` : item.text} ✓
                          </Badge>
                        ))}
                      </div>
                    )}
                    
                    {parsedNumbersForCheckout.invalid.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 justify-end">
                        {parsedNumbersForCheckout.invalid.map((item, idx) => (
                          <Badge key={`invalid-${idx}`} className="bg-red-100 text-red-800 border-red-300 text-xs">
                            {item.text} ✗ {item.reason || item.details?.map(d => `${d.number} (${d.reason})`).join(', ')}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                
                {confusingNumbers.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {confusingNumbers.map((warning, idx) => (
                      <div key={`confusing-${idx}`} className="bg-amber-50 border border-amber-200 rounded-lg p-2 text-right">
                        <p className="text-xs text-amber-800 font-medium flex items-center gap-1.5 justify-end">
                          <span>⚠️ שים לב: מספר {warning.number} עלול להתבלבל עם {warning.confusedWith}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex gap-2 sm:flex-col sm:mt-7">
                <Button
                  onClick={handleQuickSelect}
                  disabled={!quickSelectNumbers.trim() || isProcessing || parsedNumbersForCheckout.valid.length === 0 || mixedStatusCheck.hasMixed}
                  className="bg-blue-600 hover:bg-blue-700 flex-1 sm:flex-none"
                >
                  הוסף לבחירה
                </Button>
                <Button
                  onClick={handleQuickCheckin}
                  disabled={!quickSelectNumbers.trim() || isProcessing || parsedNumbersForCheckin.valid.length === 0 || mixedStatusCheck.hasMixed}
                  className="bg-green-600 hover:bg-green-700 flex-1 sm:flex-none"
                >
                  <LogIn className="w-4 h-4 ml-2" />
                  חיסול
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {isProcessing && (
          <Alert className="bg-blue-50 border-blue-200">
            <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />
            <AlertDescription className="text-blue-900 font-medium text-right" dir="rtl">
              מעבד... נא להמתין
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <Button
            variant="outline"
            onClick={() => handleSelectAll(filteredPingers)}
            disabled={isProcessing}
            className="w-full sm:w-auto"
          >
            בחר את כל הזמינים
          </Button>

          <FilterBar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            flagFilter={flagFilter}
            onFlagFilterChange={setFlagFilter}
          />
        </div>

        {selectedIds.length > 0 && !isProcessing && (
          <Alert className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-300 shadow-md">
            <Package className="h-5 w-5 text-blue-600" />
            <AlertDescription className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3" dir="rtl">
              <span className="text-blue-900 font-bold text-lg text-right">
                {formatSelectedMessage(selectedIds.length)}
              </span>
              <div className="flex gap-2 w-full sm:w-auto">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedIds([])}
                  disabled={isProcessing}
                  className="flex-1 sm:flex-none"
                >
                  נקה בחירה
                </Button>
                {canCheckout && (
                  <Button
                    onClick={() => setShowCheckoutModal(true)}
                    disabled={isProcessing}
                    className="flex-1 sm:flex-none bg-blue-600 hover:bg-blue-700 h-10"
                  >
                    <LogOut className="w-4 h-4 ml-2" />
                    השאלה
                  </Button>
                )}
                {canCheckin && (
                  <Button
                    onClick={() => setShowCheckinModal(true)}
                    disabled={isProcessing}
                    className="flex-1 sm:flex-none bg-green-600 hover:bg-green-700 h-10"
                  >
                    <LogIn className="w-4 h-4 ml-2" />
                    חיסול
                  </Button>
                )}
              </div>
            </AlertDescription>
            {!canCheckout && !canCheckin && (
              <AlertDescription className="mt-2 text-amber-800 font-medium text-right" dir="rtl">
                ⚠️ המשיבים שנבחרו במצבים שונים. יש לבחור רק משיבים במעבדה או רק משיבים בשימוש.
              </AlertDescription>
            )}
          </Alert>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4">
            {Array(12).fill(0).map((_, i) => (
              <Card key={i} className="h-36 md:h-32 animate-pulse bg-slate-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4">
            {filteredPingers.map((pinger) => {
              const pingerIsOverdue = pinger.status === 'checked_out' && pinger.checkout_session_id && overdueSessions.has(pinger.checkout_session_id);

              return (
                <PingerCard
                  key={pinger.id}
                  pinger={pinger}
                  isSelected={selectedIds.includes(pinger.id)}
                  onSelect={handleSelectPinger}
                  onUpdate={handleUpdate}
                  selectedIds={selectedIds}
                  allPingers={pingers}
                  onClearSelection={() => setSelectedIds([])}
                  isUpdating={updatingIds.includes(pinger.id)}
                  onSetUpdating={setUpdatingIds}
                  hasPendingForm={prepForms.some(form => form.device_ids.includes(pinger.id))}
                  isOverdue={pingerIsOverdue}
                />
              );
            })}
          </div>
        )}

        {filteredPingers.length === 0 && !isLoading && (
          <Card className="p-12 text-center">
            <AlertCircle className="w-12 h-12 mx-auto text-slate-400 mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2 text-right" dir="rtl">לא נמצאו משיבים</h3>
            <p className="text-slate-500 text-right" dir="rtl">נסה לשנות את החיפוש או הסינונים</p>
          </Card>
        )}
      </div>

      <CheckoutModal
        isOpen={showCheckoutModal}
        onClose={() => {
          setShowCheckoutModal(false);
          setSelectedPrepForm(null); // Clear selected preparation form on close
        }}
        selectedPingers={selectedPingers}
        onConfirm={handleCheckout}
        previousPeople={uniquePeople}
        preparedForm={selectedPrepForm} // Pass the selected preparation form to the modal
        technicianName={technicianName} // Pass technician name to pre-fill if needed
        onClearSelection={() => setSelectedIds([])}
      />

      <CheckinModal
        isOpen={showCheckinModal}
        onClose={() => setShowCheckinModal(false)}
        selectedPingers={selectedPingers}
        onConfirm={handleCheckin}
      />
    </div>
  );
}
