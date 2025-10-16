
import React, { useState, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, LogOut, LogIn, Radio, User, Phone, Calendar, Wifi, ChevronLeft, ChevronRight, MoreVertical, Trash2, Edit, Download, CreditCard } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger } from
"@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle } from
"@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter } from
"@/components/ui/dialog";
import { Label } from "@/components/ui/label";

export default function HistoryPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [editForm, setEditForm] = useState({ person_name: "", person_phone: "" });
  const itemsPerPage = 20;

  const queryClient = useQueryClient();

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ['transactions'],
    queryFn: async () => {
      const data = await base44.entities.Transaction.list('-timestamp');
      sessionStorage.setItem('cachedAllTransactions', JSON.stringify(data));
      sessionStorage.setItem('cachedAllTransactionsTime', Date.now().toString());
      return data;
    },
    initialData: () => {
      const cached = sessionStorage.getItem('cachedAllTransactions');
      const cacheTime = sessionStorage.getItem('cachedAllTransactionsTime');
      if (cached && cacheTime) {
        const age = Date.now() - parseInt(cacheTime, 10); // Ensure parseInt uses base 10
        if (age < 60000) {// Changed from 30s to 60s
          return JSON.parse(cached);
        }
      }
      return undefined;
    },
    refetchInterval: 60000, // Changed from 30s to 60s
    staleTime: 30000 // Changed from 15s to 30s
  });

  const { checkoutCount, checkinCount } = useMemo(() => ({
    checkoutCount: transactions.filter((t) => t.action === 'checkout').length,
    checkinCount: transactions.filter((t) => t.action === 'checkin').length
  }), [transactions]);

  const filteredTransactions = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return transactions.filter((tx) =>
    tx.device_number.toString().includes(search) ||
    tx.person_name?.toLowerCase().includes(search) ||
    tx.person_phone?.includes(search) ||
    tx.person_personal_number?.includes(search) || // Added search for personal number
    tx.technician_name?.toLowerCase().includes(search) // Added search for technician name
    );
  }, [transactions, searchTerm]);

  const { totalPages, currentTransactions } = useMemo(() => {
    const total = Math.ceil(filteredTransactions.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return {
      totalPages: total,
      currentTransactions: filteredTransactions.slice(startIndex, endIndex)
    };
  }, [filteredTransactions, currentPage, itemsPerPage]);

  const goToPage = useCallback((page) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  }, [totalPages]);

  const handleExportCSV = useCallback(() => {
    const headers = ['Device Number', 'Action', 'Person Name', 'Personal Number', 'Phone Number', 'Technician', 'Date & Time'];
    const csvRows = [headers.join(',')];

    filteredTransactions.forEach((tx) => {
      const escapeCsvField = (field) => {
        if (field === null || field === undefined) return '""';
        const stringField = String(field).replace(/"/g, '""');
        return `"${stringField}"`;
      };

      // Convert all fields to strings with special handling for phone and date
      const deviceNumber = String(tx.device_number || '');
      const action = String(tx.action === 'checkout' ? 'Check Out' : 'Check In');
      const personName = String(tx.person_name || '');
      const personalNumber = String(tx.person_personal_number || '');
      // Add tab prefix to prevent Excel from reformatting phone as number
      const phone = tx.person_phone ? `\t${String(tx.person_phone)}` : '';
      const technician = String(tx.technician_name || '');
      // Add tab prefix to prevent Excel from reformatting date
      const dateTime = `\t${String(format(new Date(tx.timestamp), "yyyy-MM-dd HH:mm:ss"))}`;

      const row = [
      deviceNumber,
      action,
      personName,
      personalNumber,
      phone,
      technician,
      dateTime];


      csvRows.push(row.map(escapeCsvField).join(','));
    });

    const csvContent = csvRows.join('\n');
    const BOM = '\ufeff';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    link.setAttribute('href', url);
    link.setAttribute('download', `pinger-history-${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [filteredTransactions]);

  const generatePDFContent = useCallback((sessionData) => {
    return `
      <div class="checkout-document">
        <div class="header">
          <h1>אישור השאלת ציוד</h1>
          <p>מערכת ניהול משיבים - אלת"ם</p>
        </div>

        <div class="section">
          <div class="section-title">פרטי הלוחם</div>
          <div class="info-row">
            <span class="info-label">שם מלא: </span>
            <span class="info-value">${sessionData.person_name || ''}</span>
          </div>
          ${sessionData.person_phone ? `
            <div class="info-row">
              <span class="info-label">טלפון: </span>
              <span class="info-value">${sessionData.person_phone}</span>
            </div>
          ` : ''}
          ${sessionData.person_personal_number ? `
            <div class="info-row">
              <span class="info-label">מס' אישי: </span>
              <span class="info-value">${sessionData.person_personal_number}</span>
            </div>
          ` : ''}
          <div class="info-row">
            <span class="info-label">תאריך השאלה: </span>
            <span class="info-value">${new Date(sessionData.timestamp).toLocaleDateString('he-IL', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })}</span>
          </div>
        </div>

        <div class="section">
          <div class="section-title">רשימת משיבים (${sessionData.devices.length})</div>
          <div class="devices-grid">
            ${sessionData.devices.map((deviceNum) => `
              <div class="device-card">
                <div class="device-number">#${deviceNum}</div>
              </div>
            `).join('')}
          </div>
        </div>

        ${sessionData.technician_name ? `
          <div class="section">
            <div class="section-title">פרטי הטכנאי</div>
            <div class="info-row">
              <span class="info-label">שם טכנאי: </span>
              <span class="info-value">${sessionData.technician_name}</span>
            </div>
          </div>
        ` : ''}

        <div class="section">
          <div class="section-title">חתימת טכנאי</div>
          <div class="signature-section">
            <div class="signature-placeholder">
              <p class="signature-instruction">חתימה ידנית</p>
            </div>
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
    `;
  }, []);

  const handleExportLast3MonthsPDFs = useCallback(async () => {
    try {
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

      const recentCheckouts = transactions.filter((tx) =>
      tx.action === 'checkout' &&
      tx.checkout_session_id && // Ensure it's part of a session
      new Date(tx.timestamp) >= threeMonthsAgo
      );

      const sessionMap = new Map();
      recentCheckouts.forEach((tx) => {
        if (tx.checkout_session_id) {
          if (!sessionMap.has(tx.checkout_session_id)) {
            sessionMap.set(tx.checkout_session_id, {
              person_name: tx.person_name,
              person_phone: tx.person_phone,
              person_personal_number: tx.person_personal_number,
              technician_name: tx.technician_name,
              timestamp: tx.timestamp,
              devices: []
            });
          }
          sessionMap.get(tx.checkout_session_id).devices.push(tx.device_number);
        }
      });

      // Removed previous code that fetched CheckoutSession entities for signature_url
      // as it's no longer used for the PDF generation.

      if (sessionMap.size === 0) {
        alert('לא נמצאו השאלות ב-3 החודשים האחרונים');
        return;
      }

      // Create combined HTML with all checkouts
      const allDocuments = Array.from(sessionMap.values()).
      filter((sessionData) => sessionData.person_name) // Only include sessions with a person name
      .map((sessionData) => generatePDFContent(sessionData)).
      join('');

      const fullHTML = `
        <!DOCTYPE html>
        <html dir="rtl">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>אישורי השאלת ציוד - ${sessionMap.size} השאלות</title>
            <style>
              * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
              }
              body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
                color: #1e293b;
                direction: rtl;
              }
              .checkout-document {
                max-width: 800px;
                margin: 0 auto;
                page-break-after: always;
              }
              .checkout-document:last-child {
                page-break-after: auto;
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
                min-height: 120px;
                display: flex;
                align-items: center;
                justify-content: center;
              }
              .signature-placeholder {
                width: 100%;
                min-height: 80px;
                border-bottom: 2px solid #cbd5e1;
                display: flex;
                align-items: flex-end;
                justify-content: center;
                padding-bottom: 5px;
              }
              .signature-instruction {
                font-size: 14px;
                color: #64748b;
                font-weight: 500;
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
                  padding: 0;
                }
                .checkout-document {
                  padding: 15mm;
                }
                @page {
                  size: A4;
                  margin: 0;
                }
              }
              @media screen {
                body {
                  background: #f8fafc;
                  padding: 20px;
                }
                .checkout-document {
                  background: white;
                  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                  margin-bottom: 30px;
                  border-radius: 8px;
                }
              }
            </style>
          </head>
          <body>
            ${allDocuments}
            <script>
              window.onload = function() {
                setTimeout(function() {
                  window.print();
                }, 1000);
              };
            </script>
          </body>
        </html>
      `;

      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        alert('נא לאפשר חלונות קופצים על מנת לייצא את ה-PDF');
        return;
      }

      printWindow.document.write(fullHTML);
      printWindow.document.close();

    } catch (error) {
      console.error('Error exporting PDFs:', error);
      alert('שגיאה בייצוא ה-PDF');
    }
  }, [transactions, generatePDFContent]);

  const handleDeleteClick = useCallback((transaction) => {
    setSelectedTransaction(transaction);
    setDeleteDialogOpen(true);
  }, []);

  const handleEditClick = useCallback((transaction) => {
    setSelectedTransaction(transaction);
    setEditForm({
      person_name: transaction.person_name || "",
      person_phone: transaction.person_phone || ""
    });
    setEditDialogOpen(true);
  }, []);

  const handleDeleteConfirm = async () => {
    if (selectedTransaction) {
      try {
        await base44.entities.Transaction.delete(selectedTransaction.id);
        await queryClient.invalidateQueries({ queryKey: ['transactions'] });
        setDeleteDialogOpen(false);
        setSelectedTransaction(null);
      } catch (error) {
        console.error("Error deleting transaction:", error);
        // Optionally, show a toast notification for error
      }
    }
  };

  const handleEditSave = async () => {
    if (selectedTransaction) {
      try {
        // Only update person_name and person_phone as per existing functionality
        await base44.entities.Transaction.update(selectedTransaction.id, {
          person_name: editForm.person_name,
          person_phone: editForm.person_phone
        });
        await queryClient.invalidateQueries({ queryKey: ['transactions'] });
        setEditDialogOpen(false);
        setSelectedTransaction(null);
      } catch (error) {
        console.error("Error updating transaction:", error);
        // Optionally, show a toast notification for error
      }
    }
  };

  return (
    <div className="p-4 md:p-8" dir="rtl">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-right">
          <div className="flex items-center gap-2 flex-row-reverse justify-end">
            <h1 className="text-3xl font-bold text-slate-900">ארכיון </h1>
            <div className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
              <Wifi className="w-3 h-3" />
              <span>פעיל</span>
            </div>
          </div>
          <p className="text-slate-500 mt-1 text-right">ארכיון מלא של כל תנועות המשיבים</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">סה"כ תנועות</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 text-right">{transactions.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">השאלות</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-amber-600 text-right">{checkoutCount}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">החזרות</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600 text-right">{checkinCount}</div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex gap-2">
            <Button
              onClick={handleExportCSV}
              variant="outline"
              className="bg-green-50 hover:bg-green-100 text-green-700 border-green-300"
              disabled={filteredTransactions.length === 0}>

              <Download className="w-4 h-4 ml-2" />
              ייצא ל-CSV
            </Button>

            <Button
              onClick={handleExportLast3MonthsPDFs}
              variant="outline"
              className="bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-300"
              disabled={transactions.length === 0}>

              <Download className="w-4 h-4 ml-2" />
              ייצא PDFs (3 חודשים)
            </Button>
          </div>

          <div className="relative flex-1 max-w-md w-full">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="חיפוש לפי מספר משיב, שם, טלפון, מס' אישי או טכנאי..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-10 text-right"
              dir="rtl" />
          </div>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            {totalPages > 1 &&
            <div className="flex items-center gap-2">
                <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}>

                  <ChevronRight className="w-4 h-4" />
                </Button>
                <span className="text-sm text-slate-600">
                  עמוד {currentPage} מתוך {totalPages}
                </span>
                <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}>

                  <ChevronLeft className="w-4 h-4" />
                </Button>
              </div>
            }
            <CardTitle className="px-1 text-2xl font-semibold text-right tracking-tight leading-none">תנועות אחרונות</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {isLoading ?
              Array(10).fill(0).map((_, i) =>
              <Card key={i} className="p-4">
                    <Skeleton className="h-20 w-full" />
                  </Card>
              ) :
              currentTransactions.length === 0 ?
              <div className="text-center py-12 text-slate-500">
                    <p className="text-lg font-medium">לא נמצאו תנועות</p>
                    <p className="text-sm mt-1">נסה לשנות את החיפוש</p>
                  </div> :

              currentTransactions.map((tx) =>
              <Card key={tx.id} className="hover:shadow-md transition-shadow duration-200">
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3" dir="rtl">
                          <div className="flex items-start gap-3 flex-1 order-2 sm:order-1">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreVertical className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEditClick(tx)}>
                                  <Edit className="w-4 h-4 ml-2" />
                                  ערוך פרטים
                                </DropdownMenuItem>
                                <DropdownMenuItem
                            onClick={() => handleDeleteClick(tx)}
                            className="text-red-600 focus:text-red-600">
                                  <Trash2 className="w-4 h-4 ml-2" />
                                  מחק
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          
                          <div className="flex items-start gap-3 flex-1 order-1 sm:order-2">
                            <div className="flex-1 text-right">
                              <div className="flex items-center gap-2 mb-1 flex-wrap flex-row-reverse">
                                <Badge
                            variant="secondary"
                            className={tx.action === 'checkout' ?
                            'bg-amber-100 text-amber-800 border-amber-200' :
                            'bg-green-100 text-green-800 border-green-200'}>
                                  {tx.action === 'checkout' ? 'השאלה' : 'חיסול'}
                                </Badge>
                                <Radio className="w-4 h-4 text-blue-600" />
                                <span className="font-bold text-slate-900">משיב #{tx.device_number}</span>
                              </div>
                              {tx.person_name &&
                        <div className="flex items-center gap-2 text-sm text-slate-600 flex-wrap flex-row-reverse">
                                  <User className="w-3.5 h-3.5" />
                                  <span>{tx.person_name}</span>
                                  {tx.person_personal_number &&
                          <>
                                      <CreditCard className="w-3.5 h-3.5 mr-2" />
                                      <span>{tx.person_personal_number}</span>
                                    </>
                          }
                                  {tx.person_phone &&
                          <>
                                      <Phone className="w-3.5 h-3.5 mr-2" />
                                      <span>{tx.person_phone}</span>
                                    </>
                          }
                                </div>
                        }
                              {tx.technician_name &&
                        <div className="flex items-center gap-2 text-xs text-blue-600 mt-1 flex-row-reverse">
                                  <User className="w-3 h-3" />
                                  <span>טכנאי: {tx.technician_name}</span>
                                </div>
                        }
                              <div className="flex items-center gap-2 text-sm text-slate-600 mt-1 flex-row-reverse">
                                <Calendar className="w-3.5 h-3.5" />
                                <span>{format(new Date(tx.timestamp), "d MMM, yyyy 'בשעה' h:mm a")}</span>
                              </div>
                            </div>
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                      tx.action === 'checkout' ? 'bg-amber-100' : 'bg-green-100'}`
                      }>
                              {tx.action === 'checkout' ?
                        <LogOut className="w-5 h-5 text-amber-600" /> :
                        <LogIn className="w-5 h-5 text-green-600" />
                        }
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
              )
              }
            </div>

            {totalPages > 1 &&
            <div className="flex items-center justify-center gap-2 mt-6 pt-4 border-t">
                <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(1)}
                disabled={currentPage === 1}>

                  ראשון
                </Button>
                <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}>

                  <ChevronRight className="w-4 h-4" /> {/* ChevronRight for previous in RTL */}
                </Button>
                <span className="text-sm text-slate-600 px-4">
                  עמוד {currentPage} מתוך {totalPages}
                </span>
                <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}>

                  <ChevronLeft className="w-4 h-4" /> {/* ChevronLeft for next in RTL */}
                </Button>
                <Button
                variant="outline"
                size="sm"
                onClick={() => goToPage(totalPages)}
                disabled={currentPage === totalPages}>

                  אחרון
                </Button>
              </div>
            }
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">למחוק תנועה זו?</AlertDialogTitle>
            <AlertDialogDescription className="text-right">
              האם אתה בטוח שברצונך למחוק תנועה זו? פעולה זו תסיר אותה מההיסטוריה לצמיתות.
              {selectedTransaction &&
              <div className="mt-3 p-3 bg-slate-50 rounded-lg text-right">
                  <p className="font-medium text-slate-900">
                    משיב #{selectedTransaction.device_number} - {selectedTransaction.action === 'checkout' ? 'השאלה' : 'החזרה'}
                  </p>
                  {selectedTransaction.person_name &&
                <p className="text-sm text-slate-600 mt-1">
                      {selectedTransaction.person_name}
                      {selectedTransaction.person_personal_number && ` (${selectedTransaction.person_personal_number})`}
                      {selectedTransaction.technician_name && ` | טכנאי: ${selectedTransaction.technician_name}`}
                    </p>
                }
                </div>
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ביטול</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-red-600 hover:bg-red-700">

              מחק
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-right">עריכת פרטי תנועה</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {selectedTransaction &&
            <div className="p-3 bg-blue-50 rounded-lg text-right">
                <p className="font-medium text-slate-900">
                  משיב #{selectedTransaction.device_number} - {selectedTransaction.action === 'checkout' ? 'השאלה' : 'החזרה'}
                </p>
                <p className="text-sm text-slate-600 mt-1">
                  {format(new Date(selectedTransaction.timestamp), "d MMM, yyyy 'בשעה' h:mm a")}
                </p>
                {selectedTransaction.person_personal_number &&
              <p className="text-sm text-slate-600 mt-1">
                    מספר אישי: {selectedTransaction.person_personal_number}
                  </p>
              }
                {selectedTransaction.technician_name &&
              <p className="text-sm text-slate-600 mt-1">
                    טכנאי: {selectedTransaction.technician_name}
                  </p>
              }
              </div>
            }
            <div className="space-y-2 text-right">
              <Label htmlFor="edit-name">שם איש קשר</Label>
              <Input
                id="edit-name"
                value={editForm.person_name}
                onChange={(e) => setEditForm({ ...editForm, person_name: e.target.value })}
                placeholder="הכנס שם"
                className="text-right"
                dir="rtl" />

            </div>
            <div className="space-y-2 text-right">
              <Label htmlFor="edit-phone">מספר טלפון</Label>
              <Input
                id="edit-phone"
                value={editForm.person_phone}
                onChange={(e) => setEditForm({ ...editForm, person_phone: e.target.value })}
                placeholder="הכנס מספר טלפון"
                className="text-right"
                dir="rtl" />

            </div>
            {/* Note: Personal Number and Technician Name are not editable from here as per current outline. If needed, add similar input fields. */}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              ביטול
            </Button>
            <Button onClick={handleEditSave} className="bg-blue-600 hover:bg-blue-700">
              שמור שינויים
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>);
}