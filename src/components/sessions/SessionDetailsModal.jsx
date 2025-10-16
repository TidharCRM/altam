
import React, { useState, useRef, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter } from
"@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SignaturePad from "../inventory/SignaturePad";
import { Radio, User, Phone, Calendar, LogIn, CreditCard, Download, Check, Loader2 } from "lucide-react";
import { format } from "date-fns";

export default function SessionDetailsModal({ session, onClose, onCheckinComplete }) {
  const queryClient = useQueryClient();
  const [selectedDeviceIds, setSelectedDeviceIds] = useState(
    session.devices.filter((d) => d.status === 'checked_out').map((d) => d.id)
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  // Replaced transferName, transferPhone with selectedBorrower
  const [selectedBorrower, setSelectedBorrower] = useState(null);
  const [swapDeviceIds, setSwapDeviceIds] = useState([]);
  const [checklistItems, setChecklistItems] = useState({
    physicalCheck: false,
    washing: false,
    drying: false,
    batteryRemoval: false,
    contactCleaning: false
  });

  // Removed transactions query and related uniquePeople, filteredNameSuggestions as they are no longer needed for autocomplete.

  const { data: pingers = [] } = useQuery({
    queryKey: ['pingers'],
    queryFn: async () => {
      const data = await base44.entities.Pinger.list('device_number');
      return data;
    },
    staleTime: 15000 // Cache for 15 seconds
  });

  // New memo to get a list of active borrowers for the selection dropdown
  const activeBorrowers = useMemo(() => {
    const borrowersMap = new Map();

    pingers.forEach((pinger) => {
      if (pinger.status === 'checked_out' && pinger.checked_out_by) {
        // Exclude the current session's borrower from the transfer list
        if (pinger.checked_out_by === session.person_name) return;

        if (!borrowersMap.has(pinger.checked_out_by)) {
          borrowersMap.set(pinger.checked_out_by, {
            name: pinger.checked_out_by,
            phone: pinger.checked_out_by_phone || '',
            devices: []
          });
        }
        borrowersMap.get(pinger.checked_out_by).devices.push(pinger);
      }
    });

    // Sort by number of devices checked out (descending)
    return Array.from(borrowersMap.values()).sort((a, b) =>
    b.devices.length - a.devices.length
    );
  }, [pingers, session.person_name]);

  // Updated targetPersonDevices to use selectedBorrower
  const targetPersonDevices = useMemo(() => {
    if (!selectedBorrower) return [];
    // Filter out devices already selected for transfer *from* the current user,
    // to prevent circular swaps or double counting.
    return selectedBorrower.devices.filter((p) => !selectedDeviceIds.includes(p.id));
  }, [selectedBorrower, selectedDeviceIds]);

  const toggleSwapDevice = (id) => {
    setSwapDeviceIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((i) => i !== id);
      } else {
        // Check if we've reached the limit
        if (prev.length >= selectedDeviceIds.length) {
          alert(`ניתן לבחור עד ${selectedDeviceIds.length} משיבים להחלפה בלבד`);
          return prev;
        }
        return [...prev, id];
      }
    });
  };

  const toggleDevice = (id) => {
    setSelectedDeviceIds((prev) =>
    prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    const availableIds = session.devices.
    filter((d) => d.status === 'checked_out').
    map((d) => d.id);
    setSelectedDeviceIds(availableIds);
  };

  const allChecklistCompleted = Object.values(checklistItems).every((v) => v);

  const handleCheckin = async () => {
    if (selectedDeviceIds.length > 0 && !allChecklistCompleted) {
      alert('נא להשלים את כל שלבי התחזוקה לפני החיסול');
      return;
    }

    setIsProcessing(true);
    try {
      const timestamp = new Date().toISOString();
      const sessionIdsToUpdate = new Set(); // This is mostly for tracking which original sessions might become empty.

      const user = await base44.auth.me();
      const technicianName = user.full_name;

      for (const deviceId of selectedDeviceIds) {
        const device = session.devices.find((d) => d.id === deviceId);
        if (device.checkout_session_id) {
          sessionIdsToUpdate.add(device.checkout_session_id);
        }

        await base44.entities.Pinger.update(deviceId, {
          status: 'in_lab',
          checked_out_by: null,
          checked_out_by_phone: null,
          checked_out_by_personal_number: null,
          last_checkout_date: null,
          checkout_session_id: null
        });

        await base44.entities.Transaction.create({
          pinger_id: deviceId,
          device_number: device.device_number,
          action: 'checkin',
          person_name: session.person_name,
          person_phone: session.person_phone,
          person_personal_number: session.person_personal_number,
          technician_name: technicianName,
          timestamp,
          checkout_session_id: device.checkout_session_id
        });
      }

      // Update original checkout sessions that might now be empty
      if (session.sessions) {
        for (const sess of session.sessions) {
          const devicesInSession = session.devices.filter((d) => d.checkout_session_id === sess.session_id);
          const stillCheckedOut = devicesInSession.some((d) => d.status === 'checked_out' && !selectedDeviceIds.includes(d.id));

          if (!stillCheckedOut) {
            await base44.entities.CheckoutSession.update(sess.id, {
              status: 'returned',
              technician_name: technicianName
            });
          }
        }
      }

      queryClient.invalidateQueries({ queryKey: ['pingers'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      onCheckinComplete();
    } catch (error) {
      console.error('Checkin error:', error);
      alert('שגיאה בתהליך החיסול');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTransfer = async () => {
    if (!selectedBorrower) {
      alert('נא לבחור לוחם');
      return;
    }
    if (swapDeviceIds.length > 0 && swapDeviceIds.length !== selectedDeviceIds.length) {
      alert(`יש לבחור בדיוק ${selectedDeviceIds.length} משיבים להחלפה`);
      return;
    }

    setShowTransferModal(false);
    setIsProcessing(true);

    try {
      const timestamp = new Date().toISOString();
      const user = await base44.auth.me();
      const technicianName = user.full_name;

      const newSessionIdForSelectedBorrower = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const selectedDevicesToTransferOut = session.devices.filter((d) => selectedDeviceIds.includes(d.id));

      // 1. Transfer devices FROM current session.person_name TO selectedBorrower
      const transferOutPromises = selectedDevicesToTransferOut.map(async (device) => {
        await base44.entities.Pinger.update(device.id, {
          checked_out_by: selectedBorrower.name,
          checked_out_by_phone: selectedBorrower.phone,
          checkout_session_id: newSessionIdForSelectedBorrower, // Assign to new session for selectedBorrower
          last_checkout_date: timestamp // Update checkout date as it's a new "checkout" for the new person
        });
        await base44.entities.Transaction.create({
          pinger_id: device.id,
          device_number: device.device_number,
          action: 'transfer',
          person_name: selectedBorrower.name,
          person_phone: selectedBorrower.phone,
          person_personal_number: "", // Assuming personal number is not transferred for new session
          technician_name: technicianName,
          timestamp,
          checkout_session_id: newSessionIdForSelectedBorrower,
          previous_borrower: session.person_name
        });
      });
      await Promise.all(transferOutPromises);

      let originalPersonReceivingSwapSessionId = null;
      if (swapDeviceIds.length > 0) {
        // Determine a session ID for the original person to receive swapped devices.
        // Try to find an existing session that is not becoming completely empty,
        // otherwise generate a new session ID for the original person.
        originalPersonReceivingSwapSessionId = session.sessions?.find((s) => {
          // Filter devices that *originally* belonged to this specific session 's'
          const devicesOriginallyInThisSession = session.devices.filter((d) => d.checkout_session_id === s.session_id);
          // Check if any of these original devices *will remain* in this session after transfers out
          const devicesRemaining = devicesOriginallyInThisSession.some((d) => !selectedDeviceIds.includes(d.id));
          return devicesRemaining; // This session can absorb swapped devices
        })?.session_id || `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}_swap`;

        // 2. Transfer devices FROM selectedBorrower TO current session.person_name
        const swapInPromises = swapDeviceIds.map(async (deviceId) => {
          const deviceToSwap = pingers.find((p) => p.id === deviceId);
          if (!deviceToSwap) return;

          await base44.entities.Pinger.update(deviceId, {
            checked_out_by: session.person_name,
            checked_out_by_phone: session.person_phone,
            checkout_session_id: originalPersonReceivingSwapSessionId, // Assign to original person's session
            last_checkout_date: timestamp // Update checkout date for the original person
          });

          await base44.entities.Transaction.create({
            pinger_id: deviceId,
            device_number: deviceToSwap.device_number,
            action: 'transfer',
            person_name: session.person_name,
            person_phone: session.person_phone,
            person_personal_number: session.person_personal_number || "",
            technician_name: technicianName,
            timestamp,
            checkout_session_id: originalPersonReceivingSwapSessionId,
            previous_borrower: selectedBorrower.name
          });
        });
        await Promise.all(swapInPromises);
      }

      // 3. Create NEW CheckoutSession for selectedBorrower if devices were transferred to them
      if (selectedDeviceIds.length > 0) {
        await base44.entities.CheckoutSession.create({
          session_id: newSessionIdForSelectedBorrower,
          person_name: selectedBorrower.name,
          person_phone: selectedBorrower.phone,
          person_personal_number: "",
          technician_name: technicianName,
          device_count: selectedDevicesToTransferOut.length,
          checked_out_date: timestamp,
          status: 'active'
        });
      }

      // 4. Update existing CheckoutSessions for the ORIGINAL person (session.person_name)
      if (session.sessions) {
        for (const sess of session.sessions) {
          const devicesOriginallyInThisSession = session.devices.filter((d) => d.checkout_session_id === sess.session_id);

          // Devices that started in THIS specific session 'sess' and are NOT being transferred out
          const remainingDevicesFromThisSession = devicesOriginallyInThisSession.filter((d) => !selectedDeviceIds.includes(d.id));

          // If this session 'sess' is the one chosen to receive swapped devices, it remains 'active'
          const receivesSwappedDevices = swapDeviceIds.length > 0 && sess.session_id === originalPersonReceivingSwapSessionId;

          if (remainingDevicesFromThisSession.length === 0 && !receivesSwappedDevices) {
            // All devices from this session are gone AND it's not receiving swapped devices
            await base44.entities.CheckoutSession.update(sess.id, {
              status: 'returned',
              technician_name: technicianName
            });
          }
          // If it receives swapped devices, or if it still has original devices, it remains 'active'
        }
      }

      // 5. If a new session ID was generated for original person for swaps, and it received devices, create that CheckoutSession
      const isNewOriginalPersonSwapSessionId = originalPersonReceivingSwapSessionId &&
      !session.sessions?.some((s) => s.session_id === originalPersonReceivingSwapSessionId);

      if (isNewOriginalPersonSwapSessionId && swapDeviceIds.length > 0) {
        await base44.entities.CheckoutSession.create({
          session_id: originalPersonReceivingSwapSessionId,
          person_name: session.person_name,
          person_phone: session.person_phone,
          person_personal_number: session.person_personal_number || "",
          technician_name: technicianName,
          device_count: swapDeviceIds.length,
          checked_out_date: timestamp,
          status: 'active'
        });
      }

      await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['pingers'] }),
      queryClient.invalidateQueries({ queryKey: ['sessions'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions-autocomplete'] }) // Invalidate transactions to reflect new transfers
      ]);

      setSelectedBorrower(null); // Clear selected borrower
      setSwapDeviceIds([]);
      onCheckinComplete();
    } catch (error) {
      console.error('Transfer error:', error);
      alert('שגיאה בהעברת המשיבים');
    } finally {
      setIsProcessing(false);
    }
  };

  const formatDeviceCount = (count) => {
    if (count === 1) return "משיב אחד";
    return `${count} משיבים`;
  };

  const formatSelectedMessage = (count) => {
    if (count === 1) return "משיב אחד נבחר לחיסול";
    return `${count} משיבים נבחרו לחיסול`;
  };

  const checkedOutDevices = session.devices.filter((d) => d.status === 'checked_out');

  const handlePrintPDF = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const htmlContent = `
      <!DOCTYPE html>
      <html dir="rtl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>אישור השאלת ציוד - ${session.person_name}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Brush+Script+MT&display=swap'); /* Fallback/example for Brush Script MT */
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
              background: white;
              padding: 20px;
              color: #1e293b;
              direction: rtl;
            }
            .container {
              max-width: 800px;
              margin: 0 auto;
            }
            .header {
              text-align: center;
              margin-bottom: 20px;
              padding-bottom: 15px;
              border-bottom: 3px solid #2563eb;
            }
            .header h1 {
              font-size: 28px;
              font-weight: bold;
              margin-bottom: 5px;
              color: #1e293b;
            }
            .header p {
              font-size: 16px;
              color: #64748b;
            }
            .section {
              margin-bottom: 15px;
              padding: 12px;
              background: #f1f5f9;
              border-radius: 6px;
            }
            .section-title {
              font-size: 18px;
              font-weight: bold;
              margin-bottom: 10px;
              text-align: right;
            }
            .info-row {
              margin-bottom: 8px;
              font-size: 15px;
              text-align: right;
            }
            .info-label {
              color: #64748b;
            }
            .info-value {
              font-weight: 600;
            }
            .devices-grid {
              display: grid;
              grid-template-columns: repeat(8, 1fr);
              gap: 8px;
              margin-top: 10px;
            }
            .device-card {
              border: 2px solid #cbd5e1;
              border-radius: 6px;
              padding: 10px;
              text-align: center;
              background: white;
            }
            .device-number {
              font-size: 18px;
              font-weight: bold;
            }
            .signature-section {
              border: 2px solid #2563eb;
              border-radius: 6px;
              padding: 30px 15px;
              background: white;
              text-align: center;
              margin-top: 10px;
              min-height: 150px; /* Adjusted min-height */
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
            }
            .signature-image {
              max-width: 300px;
              max-height: 100px;
              margin: 10px 0;
            }
            .signature-label {
              font-size: 16px;
              color: #1e293b;
              font-weight: 600;
              margin-top: 15px;
            }
            .signature-text {
              font-size: 28px; /* Adjusted font size for readability */
              font-family: 'Brush Script MT', cursive;
              color: #2563eb;
              margin: 20px 0;
            }
            .footer {
              text-align: center;
              font-size: 11px;
              color: #64748b;
              padding-top: 15px;
              border-top: 1px solid #cbd5e1;
              margin-top: 15px;
            }
            @media print {
              body {
                padding: 15px;
              }
              @page {
                size: A4;
                margin: 15mm;
              }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>אישור השאלת ציוד</h1>
              <p>מערכת ניהול משיבים - אלת"ם</p>
            </div>

            <div class="section">
              <div class="section-title">פרטי הלוחם</div>
              <div class="info-row">
                <span class="info-label">שם מלא: </span>
                <span class="info-value">${session.person_name}</span>
              </div>
              ${session.person_phone ? `
                <div class="info-row">
                  <span class="info-label">טלפון: </span>
                  <span class="info-value">${session.person_phone}</span>
                </div>
              ` : ''}
              <div class="info-row">
                <span class="info-label">תאריך השאלה: </span>
                <span class="info-value">${new Date(session.checked_out_date).toLocaleDateString('he-IL', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })}</span>
              </div>
            </div>

            <div class="section">
              <div class="section-title">רשימת משיבים (${session.devices.length})</div>
              <div class="devices-grid">
                ${session.devices.map((device) => `
                  <div class="device-card">
                    <div class="device-number">#${device.device_number}</div>
                  </div>
                `).join('')}
              </div>
            </div>

            ${session.sessions && session.sessions[0] && session.sessions[0].technician_name ? `
              <div class="section">
                <div class="section-title">פרטי הטכנאי</div>
                <div class="info-row">
                  <span class="info-label">שם טכנאי: </span>
                  <span class="info-value">${session.sessions[0].technician_name}</span>
                </div>
              </div>
            ` : ''}

            <div class="section">
              <div class="section-title">חתימת הלוחם</div>
              <div class="signature-section">
                ${session.sessions && session.sessions[0] && session.sessions[0].signature_url ? `
                  <img src="${session.sessions[0].signature_url}" alt="חתימה" class="signature-image" />
                ` : ''}
                <div class="signature-label">${session.person_name}</div>
              </div>
            </div>

            <div class="footer">
              <p>מסמך זה הופק אוטומטית ממערכת ניהול הציוד | תאריך הפקה: ${new Date().toLocaleDateString('he-IL', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })}</p>
            </div>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 500);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  return (
    <>
      <Dialog open={true} onOpenChange={onClose}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-xl sm:text-2xl flex items-center gap-2 justify-end">
              <span>פרטי השאלה וחיסול</span>
              <User className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600" />
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 sm:space-y-6">
            <div className="bg-blue-50 rounded-lg p-3 sm:p-4 space-y-2 text-right">
              <div className="flex items-center gap-2 text-base sm:text-lg font-semibold justify-end">
                <span>{session.person_name}</span>
                <User className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              {session.person_personal_number &&
              <div className="flex items-center gap-2 text-sm sm:text-base text-slate-600 justify-end">
                  <span>{session.person_personal_number}</span>
                  <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              }
              {session.person_phone &&
              <div className="flex items-center gap-2 text-sm sm:text-base text-slate-600 justify-end">
                  <span>{session.person_phone}</span>
                  <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              }
              <div className="flex items-center gap-2 text-sm sm:text-base text-slate-600 justify-end">
                <span className="text-xs sm:text-sm">השאלה ראשונה: {format(new Date(session.checked_out_date), "d MMM, yyyy 'בשעה' h:mm a")}</span>
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              {session.sessions && session.sessions.length > 1 &&
              <Badge className="bg-purple-100 text-purple-800 border-purple-300 text-xs">
                  {session.sessions.length} השאלות נפרדות אוחדו
                </Badge>
              }
              <div className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintPDF}
                  className="w-full bg-white hover:bg-slate-50 text-xs sm:text-sm">
                  <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 ml-2" />
                  ייצא PDF של ההשאלה
                </Button>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-3 sm:mb-4 flex-row-reverse">
                <h3 className="font-semibold text-base sm:text-lg text-right">
                  משיבים ({checkedOutDevices.length} עדיין בחוץ)
                </h3>
                {checkedOutDevices.length > 0 &&
                <Button
                  variant="outline"
                  size="sm"
                  onClick={selectAll}
                  className="text-xs sm:text-sm">
                    בחר הכל
                  </Button>
                }
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 max-h-80 sm:max-h-96 overflow-y-auto p-1">
                {session.devices.map((device) => {
                  const isCheckedOut = device.status === 'checked_out';
                  const isSelected = selectedDeviceIds.includes(device.id);

                  return (
                    <Card
                      key={device.id}
                      className={`p-2 sm:p-3 transition-all duration-200 ${
                      !isCheckedOut ? 'opacity-50 bg-green-50 border-green-200' :
                      isSelected ? 'ring-2 ring-blue-500 bg-blue-50 border-blue-300' : 'hover:shadow-md cursor-pointer border-slate-200'}`
                      }
                      onClick={() => isCheckedOut && toggleDevice(device.id)}>

                      <div className="flex items-center gap-2 flex-row-reverse">
                        <div className="flex-1 text-right">
                          <div className="flex items-center gap-1.5 justify-end">
                            <span className="font-semibold text-xs sm:text-sm">#{device.device_number}</span>
                            <Radio className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${isCheckedOut ? 'text-amber-600' : 'text-green-600'}`} />
                          </div>
                          <Badge
                            variant="secondary"
                            className={`text-xs mt-1 ${
                            isCheckedOut ?
                            'bg-amber-100 text-amber-800' :
                            'bg-green-100 text-green-800'}`
                            }>

                            {isCheckedOut ? 'בחוץ' : 'חוסל'}
                          </Badge>
                        </div>
                        {isCheckedOut &&
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleDevice(device.id)}
                          onClick={(e) => e.stopPropagation()} />

                        }
                      </div>
                    </Card>);

                })}
              </div>
            </div>

            {selectedDeviceIds.length > 0 &&
            <>
                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-green-300 shadow-sm">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-4">
                      <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const allChecked = allChecklistCompleted;
                        setChecklistItems({
                          physicalCheck: !allChecked,
                          washing: !allChecked,
                          drying: !allChecked,
                          batteryRemoval: !allChecked,
                          contactCleaning: !allChecklistCompleted
                        });
                      }}
                      className="bg-white/80 hover:bg-white border-green-200 shadow-sm">

                        {allChecklistCompleted ? 'נקה הכל' : 'סמן הכל'}
                      </Button>
                      <h3 className="font-bold text-lg flex items-center gap-2 text-green-900">
                        <span className="bg-green-50 px-4 py-4 opacity-100 rounded-xl">רשימת בדיקות תחזוקה</span>
                        <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                        </svg>
                      </h3>
                    </div>
                    <div className="space-y-2.5">
                      <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-green-100 hover:border-green-200 hover:shadow-sm group">
                        <Checkbox
                        checked={checklistItems.physicalCheck}
                        onCheckedChange={(checked) =>
                        setChecklistItems((prev) => ({ ...prev, physicalCheck: checked }))
                        }
                        className="mt-0.5" />

                        <div className="flex-1 text-right">
                          <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-green-900 transition-colors">1. בדיקה פיזית</div>
                          <p className="text-xs text-slate-600 leading-relaxed">בדוק כי לא נגרם נזק פיזי למשיב</p>
                        </div>
                      </label>

                      <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-green-100 hover:border-green-200 hover:shadow-sm group">
                        <Checkbox
                        checked={checklistItems.washing}
                        onCheckedChange={(checked) =>
                        setChecklistItems((prev) => ({ ...prev, washing: checked }))
                        }
                        className="mt-0.5" />

                        <div className="flex-1 text-right">
                          <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-green-900 transition-colors">2. שטיפה</div>
                          <p className="text-xs text-slate-600 leading-relaxed">שטוף את המשיב היטב במים מתוקים</p>
                        </div>
                      </label>

                      <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-green-100 hover:border-green-200 hover:shadow-sm group">
                        <Checkbox
                        checked={checklistItems.drying}
                        onCheckedChange={(checked) =>
                        setChecklistItems((prev) => ({ ...prev, drying: checked }))
                        }
                        className="mt-0.5" />

                        <div className="flex-1 text-right">
                          <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-green-900 transition-colors">3. ייבוש</div>
                          <p className="text-xs text-slate-600 leading-relaxed">יבש את המשיב לפני פתיחתו</p>
                        </div>
                      </label>

                      <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-green-100 hover:border-green-200 hover:shadow-sm group">
                        <Checkbox
                        checked={checklistItems.batteryRemoval}
                        onCheckedChange={(checked) =>
                        setChecklistItems((prev) => ({ ...prev, batteryRemoval: checked }))
                        }
                        className="mt-0.5" />

                        <div className="flex-1 text-right">
                          <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-green-900 transition-colors">4. הסרת סוללות</div>
                          <p className="text-xs text-slate-600 leading-relaxed">הסר את הסוללות במידת הצורך של אחסון מעל 3 חודשים</p>
                        </div>
                      </label>

                      <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-green-100 hover:border-green-200 hover:shadow-sm group">
                        <Checkbox
                        checked={checklistItems.contactCleaning}
                        onCheckedChange={(checked) =>
                        setChecklistItems((prev) => ({ ...prev, contactCleaning: checked }))
                        }
                        className="mt-0.5" />

                        <div className="flex-1 text-right">
                          <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-green-900 transition-colors">5. ניקוי מגעים</div>
                          <p className="text-xs text-slate-600 leading-relaxed">נקה בעדינות באמצעות מברשת רכה את מגעי ההפעלה של המשיב. הסר קורוזיה אשר עלולה להצטבר עליהם</p>
                        </div>
                      </label>
                    </div>
                  </CardContent>
                </Card>

                <div className="bg-blue-50 p-4 text-right rounded-lg border border-green-200" dir="rtl">
                  <p className="text-green-900 font-medium">
                    {formatSelectedMessage(selectedDeviceIds.length)}
                  </p>
                  {!allChecklistCompleted &&
                <p className="text-amber-700 text-sm mt-2">
                      ⚠️ יש להשלים את כל שלבי התחזוקה לפני החיסול
                    </p>
                }
                </div>
              </>
            }
          </div>

          <DialogFooter className="flex-col sm:flex-row-reverse gap-2 mt-4">
            <Button
              onClick={handleCheckin}
              disabled={selectedDeviceIds.length === 0 || isProcessing || !allChecklistCompleted}
              className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-sm">

              <LogIn className="w-4 h-4 mr-2" />
              {isProcessing ? 'מעבד...' : `חסל ${formatDeviceCount(selectedDeviceIds.length)}`}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowTransferModal(true);
                setSelectedBorrower(null); // Reset selected borrower
                setSwapDeviceIds([]); // Ensure swap devices are cleared when opening transfer modal
              }}
              disabled={selectedDeviceIds.length === 0 || isProcessing}
              className="w-full sm:w-auto bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200 text-sm">

              <User className="w-4 h-4 ml-2" />
              העבר ללוחם אחר
            </Button>
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isProcessing}
              className="w-full sm:w-auto text-sm">

              ביטול
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transfer Modal */}
      <Dialog open={showTransferModal} onOpenChange={(open) => {
        setShowTransferModal(open);
        if (!open) {
          setSelectedBorrower(null); // Reset selected borrower on close
          setSwapDeviceIds([]);
        }
      }}>
        <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-lg sm:text-xl text-right">
              העברת משיבים ללוחם אחר
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="bg-blue-50 rounded-lg p-4 text-right border border-blue-200">
              <p className="text-sm text-slate-600 mb-2">
                מעביר מ: <span className="font-semibold">{session.person_name}</span>
              </p>
              <p className="text-sm text-slate-600 mb-2">
                משיבים להעברה: <span className="font-semibold">{selectedDeviceIds.length}</span>
              </p>
              <div className="flex flex-wrap gap-1 justify-end">
                {session.devices.
                filter((d) => selectedDeviceIds.includes(d.id)).
                map((device) =>
                <Badge key={device.id} variant="secondary" className="bg-white text-xs">
                      #{device.device_number}
                    </Badge>
                )}
              </div>
            </div>

            {/* Display active borrowers for selection */}
            {activeBorrowers.length === 0 ?
            <div className="text-center py-8 text-slate-500">
                <User className="w-12 h-12 mx-auto text-slate-400 mb-3" />
                <p className="text-lg font-medium">אין לוחמים אחרים עם משיבים</p>
                <p className="text-sm mt-1">כל המשיבים האחרים במעבדה</p>
              </div> :

            <>
                <div>
                  <h3 className="font-semibold text-lg mb-3 text-right">בחר לוחם להעברה:</h3>
                  <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto">
                    {activeBorrowers.map((borrower, idx) =>
                  <Card
                    key={idx}
                    className={`p-4 cursor-pointer transition-all ${
                    selectedBorrower?.name === borrower.name ?
                    'ring-2 ring-blue-500 bg-blue-50 border-blue-300' :
                    'hover:shadow-md hover:bg-slate-50'}`
                    }
                    onClick={() => {
                      setSelectedBorrower(borrower);
                      setSwapDeviceIds([]); // Clear swap selections when a new borrower is chosen
                    }}>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-amber-100 text-amber-800 border-amber-300">
                              <Radio className="w-3 h-3 ml-1" />
                              {borrower.devices.length} משיבים
                            </Badge>
                            {selectedBorrower?.name === borrower.name &&
                        <Check className="w-5 h-5 text-blue-600" />
                        }
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-slate-900">{borrower.name}</div>
                            {borrower.phone &&
                        <div className="text-xs text-slate-500 flex items-center gap-1 justify-end">
                                <span>{borrower.phone}</span>
                                <Phone className="w-3 h-3" />
                              </div>
                        }
                          </div>
                        </div>
                      </Card>
                  )}
                  </div>
                </div>

                {/* Swap Devices section, conditionally rendered */}
                {selectedBorrower && targetPersonDevices.length > 0 &&
              <div className="space-y-3">
                    <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-right">
                      <h4 className="font-semibold text-purple-900 mb-2">
                        משיבים של {selectedBorrower.name} (בחר להחלפה)
                      </h4>
                      <p className="text-xs text-purple-700 mb-2">
                        המשיבים שתבחר יועברו ל-{session.person_name}
                      </p>
                      <div className="bg-purple-100 border border-purple-300 rounded-lg p-2 mb-3">
                        <p className="text-sm text-purple-900 font-semibold text-center">
                          נבחרו {swapDeviceIds.length} מתוך {selectedDeviceIds.length} משיבים להחלפה
                        </p>
                        {swapDeviceIds.length < selectedDeviceIds.length &&
                    <p className="text-xs text-purple-700 text-center mt-1">
                            יש לבחור עוד {selectedDeviceIds.length - swapDeviceIds.length} משיבים
                          </p>
                    }
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {targetPersonDevices.map((device) => {
                      const isSelected = swapDeviceIds.includes(device.id);
                      const isDisabled = !isSelected && swapDeviceIds.length >= selectedDeviceIds.length;
                      return (
                        <Card
                          key={device.id}
                          className={`p-2 cursor-pointer transition-all ${
                          isSelected ? 'ring-2 ring-purple-500 bg-purple-100' :
                          isDisabled ? 'opacity-50 cursor-not-allowed bg-gray-100' :
                          'hover:shadow-md bg-white'}`
                          }
                          onClick={() => !isDisabled && toggleSwapDevice(device.id)}>

                              <div className="flex flex-col items-center gap-1">
                                <Checkbox
                              checked={isSelected}
                              disabled={isDisabled}
                              onCheckedChange={() => !isDisabled && toggleSwapDevice(device.id)}
                              onClick={(e) => e.stopPropagation()} />

                                <div className="flex items-center gap-1">
                                  <Radio className="w-3 h-3 text-purple-600" />
                                  <span className="font-semibold text-sm">#{device.device_number}</span>
                                </div>
                              </div>
                            </Card>);

                    })}
                      </div>
                    </div>

                    <div className={`border rounded-lg p-3 text-right ${
                swapDeviceIds.length === selectedDeviceIds.length ?
                'bg-green-50 border-green-200' :
                'bg-amber-50 border-amber-200'}`
                }>
                      {swapDeviceIds.length === selectedDeviceIds.length ?
                  <p className="text-sm text-green-800 font-medium">
                          ✓ החלפה מלאה: {selectedDeviceIds.length} משיבים ל-{selectedBorrower.name}, {swapDeviceIds.length} משיבים ל-{session.person_name}
                        </p> :

                  <p className="text-sm text-amber-800 font-medium">
                          ⚠️ נבחרו {swapDeviceIds.length} משיבים, יש לבחור {selectedDeviceIds.length} משיבים להחלפה מלאה
                        </p>
                  }
                    </div>
                  </div>
              }

                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-right">
                  <p className="text-xs text-amber-800">
                    💡 {swapDeviceIds.length > 0 ?
                  'החלפה חייבת להיות באותה כמות משיבים בדיוק' :
                  'ניתן להעביר משיבים ללוחם ללא החלפה, או לבחור משיבים להחלפה באותה כמות'}
                  </p>
                </div>
              </>
            }
          </div>

          <DialogFooter className="flex-col sm:flex-row-reverse gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowTransferModal(false);
                setSelectedBorrower(null); // Reset selected borrower on cancel
                setSwapDeviceIds([]);
              }}
              disabled={isProcessing}>

              ביטול
            </Button>
            <Button
              onClick={handleTransfer}
              disabled={!selectedBorrower || isProcessing || swapDeviceIds.length > 0 && swapDeviceIds.length !== selectedDeviceIds.length}
              className="bg-blue-600 hover:bg-blue-700">

              {isProcessing ?
              <>
                  <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                  מעביר...
                </> :

              <>
                  <User className="w-4 h-4 ml-2" />
                  {swapDeviceIds.length > 0 && swapDeviceIds.length === selectedDeviceIds.length ?
                'אשר החלפה מלאה' :
                swapDeviceIds.length > 0 ? 'אשר החלפה' : 'אשר העברה'}
                </>
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>);

}