
import React, { useState, memo } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Radio, User, Phone, MoreVertical, AlertTriangle, XCircle, Archive, Loader2, CreditCard, History, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { format } from "date-fns"; // Import format from date-fns

import MalfunctionHistoryModal from "./MalfunctionHistoryModal";

const PingerCard = memo(function PingerCard({ pinger, isSelected, onSelect, onUpdate, selectedIds, allPingers, onClearSelection, isUpdating, onSetUpdating, hasPendingForm }) {
  const [showBrokenDialog, setShowBrokenDialog] = useState(false);
  const [malfunctionDescription, setMalfunctionDescription] = useState("");
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [touchStart, setTouchStart] = useState({ x: 0, y: 0 });
  const [isScrolling, setIsScrolling] = useState(false);
  
  const queryClient = useQueryClient();
  const isAvailable = pinger.status === "in_lab";
  const isFlagged = pinger.flag && pinger.flag !== "none";
  
  // Check if pinger is overdue
  const isOverdue = pinger.checked_out_until && new Date(pinger.checked_out_until) < new Date();
  
  const canSelect = !isFlagged && !hasPendingForm && !isOverdue;

  const handleTouchStart = (e) => {
    const touch = e.touches[0];
    setTouchStart({ x: touch.clientX, y: touch.clientY });
    setIsScrolling(false);
  };

  const handleTouchMove = (e) => {
    if (!touchStart.x) return;
    
    const touch = e.touches[0];
    const deltaX = Math.abs(touch.clientX - touchStart.x);
    const deltaY = Math.abs(touch.clientY - touchStart.y);
    
    // If user moved more than 10px, consider it scrolling
    if (deltaX > 10 || deltaY > 10) {
      setIsScrolling(true);
    }
  };

  const handleTouchEnd = () => {
    setTouchStart({ x: 0, y: 0 });
    // Reset scrolling state after a short delay
    setTimeout(() => setIsScrolling(false), 100);
  };
  
  const handleFlagChange = async (flag) => {
    if (isUpdating) return;
    
    if (flag === "broken") {
      setShowBrokenDialog(true);
      return;
    }
    
    try {
      // Check if this pinger is part of selected pingers
      const shouldApplyToAll = selectedIds.includes(pinger.id) && selectedIds.length > 1;
      
      if (shouldApplyToAll) {
        // Set all selected pingers as updating
        onSetUpdating(selectedIds);
        
        // Apply to all selected pingers
        const updatePromises = selectedIds.map(id => 
          base44.entities.Pinger.update(id, { flag })
        );
        await Promise.all(updatePromises);
        onClearSelection(); // Clear selection after bulk operation
      } else {
        // Set only current pinger as updating
        onSetUpdating([pinger.id]);
        
        // Apply only to current pinger
        await base44.entities.Pinger.update(pinger.id, { flag });
      }
      
      await queryClient.invalidateQueries({ queryKey: ['pingers'] });
    } catch (error) {
      console.error('Flag update error:', error);
    } finally {
      onSetUpdating([]); // Clear updating status for all pingers
    }
  };

  const handleBrokenSubmit = async () => {
    setShowBrokenDialog(false);
    
    try {
      const user = await base44.auth.me();
      const timestamp = new Date().toISOString();
      const description = malfunctionDescription.trim() || "לא ידוע";
      
      // Check if this pinger is part of selected pingers
      const shouldApplyToAll = selectedIds.includes(pinger.id) && selectedIds.length > 1;
      
      if (shouldApplyToAll) {
        // Set all selected pingers as updating
        onSetUpdating(selectedIds);
        
        // Apply to all selected pingers
        const selectedPingers = allPingers.filter(p => selectedIds.includes(p.id));
        
        const updatePromises = selectedPingers.map(async (p) => {
          await base44.entities.Pinger.update(p.id, { flag: "broken" });
          await base44.entities.MalfunctionHistory.create({
            pinger_id: p.id,
            device_number: p.device_number,
            description: description,
            reported_by: user.full_name,
            timestamp
          });
        });
        
        await Promise.all(updatePromises);
        onClearSelection(); // Clear selection after bulk operation
      } else {
        // Set only current pinger as updating
        onSetUpdating([pinger.id]);
        
        // Apply only to current pinger
        await Promise.all([
          base44.entities.Pinger.update(pinger.id, { flag: "broken" }),
          base44.entities.MalfunctionHistory.create({
            pinger_id: pinger.id,
            device_number: pinger.device_number,
            description: description,
            reported_by: user.full_name,
            timestamp
          })
        ]);
      }
      
      await queryClient.invalidateQueries({ queryKey: ['pingers'] });
      setMalfunctionDescription("");
    } catch (error) {
      console.error('Broken flag update error:', error);
    } finally {
      onSetUpdating([]); // Clear updating status for all pingers
    }
  };

  const getFlagColor = () => {
    if (pinger.flag === "broken" || isOverdue) return "bg-red-100 border-red-300";
    if (pinger.flag === "lost") return "bg-red-200 border-red-400";
    if (pinger.flag === "machnak") return "bg-indigo-100 border-indigo-300";
    if (pinger.flag === "batzat") return "bg-orange-100 border-orange-300";
    return isAvailable ? "bg-white" : "bg-amber-50";
  };

  const getFlagBadge = () => {
    if (pinger.flag === "broken") {
      return (
        <Badge className="bg-red-600 text-white border-red-700">
          <AlertTriangle className="w-3 h-3 mr-1" />
          תקול
        </Badge>
      );
    }
    if (pinger.flag === "lost") {
      return (
        <Badge className="bg-red-700 text-white border-red-800">
          <XCircle className="w-3 h-3 mr-1" />
          אבוד
        </Badge>
      );
    }
    if (pinger.flag === "machnak") {
      return (
        <Badge className="bg-indigo-500 text-white border-indigo-600">
          <Archive className="w-3 h-3 mr-1" />
          מחנ״ק
        </Badge>
      );
    }
    if (pinger.flag === "batzat") {
      return (
        <Badge className="bg-orange-500 text-white border-orange-600">
          <Radio className="w-3 h-3 mr-1" />
          בצת
        </Badge>
      );
    }
    if (isOverdue) {
        return (
            <Badge className="bg-red-500 text-white border-red-600">
                <AlertTriangle className="w-3 h-3 mr-1" />
                אחרי מועד
            </Badge>
        );
    }
    return (
      <Badge 
        variant={isAvailable ? "default" : "secondary"}
        className={isAvailable 
          ? 'bg-green-100 text-green-800 border-green-200' 
          : 'bg-amber-100 text-amber-800 border-amber-200'}
      >
        {isAvailable ? 'במעבדה' : 'בחוץ'}
      </Badge>
    );
  };

  // Show selection order badge
  const selectionOrder = selectedIds.includes(pinger.id) && selectedIds.length > 0 
    ? selectedIds.indexOf(pinger.id) + 1 
    : null;
  
  // For dropdown menu, show total count if this is a selected pinger with multiple selections
  const selectedCount = selectedIds.includes(pinger.id) && selectedIds.length > 1 ? selectedIds.length : null;
  
  return (
    <>
      <Card 
        className={`relative overflow-hidden transition-all duration-300 ${
          isFlagged || hasPendingForm || isOverdue ? 'opacity-90' : 'cursor-pointer hover:shadow-lg active:scale-95'
        } ${
          isSelected ? 'ring-2 ring-blue-500 shadow-lg' : ''
        } ${
          isUpdating ? 'opacity-60' : ''
        } ${
          hasPendingForm ? 'ring-2 ring-indigo-400 shadow-md' : ''
        } ${
          isOverdue && !isFlagged ? 'ring-2 ring-red-400 shadow-md' : ''
        } ${getFlagColor()}`}
        onClick={() => canSelect && !isUpdating && onSelect(pinger.id)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {isUpdating && (
          <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center z-10">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          </div>
        )}
        
        {selectionOrder && (
          <div className="absolute top-1 left-1 bg-blue-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center z-10 shadow-md">
            {selectionOrder}
          </div>
        )}
        
        {hasPendingForm && (
          <div className="absolute top-1 right-1 bg-indigo-600 text-white text-xs font-bold rounded-full px-2 py-1 z-10 shadow-md flex items-center gap-1">
            <span>מוכן</span>
            <Check className="w-3 h-3" />
          </div>
        )}

        {!hasPendingForm && isOverdue && (
            <div className="absolute top-1 right-1 bg-red-600 text-white text-xs font-bold rounded-full px-2 py-1 z-10 shadow-md flex items-center gap-1">
                <span>אחרי מועד</span>
                <AlertTriangle className="w-3 h-3" />
            </div>
        )}

        <div className="p-3 md:p-4">
          <div className="flex items-start justify-between mb-2 md:mb-3">
            <div className="flex items-center gap-2 md:gap-3">
              {canSelect && (
                <Checkbox
                  checked={isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(pinger.id);
                  }}
                  className="mt-0.5 w-5 h-5 md:w-4 md:h-4"
                  disabled={isUpdating}
                />
              )}
              <div>
                <div className="flex items-center gap-1.5 md:gap-2">
                  <Radio className={`w-4 h-4 md:w-4 md:h-4 ${
                    pinger.flag === "broken" || pinger.flag === "lost" || isOverdue ? 'text-red-600' : 
                    pinger.flag === "machnak" ? 'text-indigo-600' :
                    pinger.flag === "batzat" ? 'text-orange-600' :
                    isAvailable ? 'text-green-600' : 'text-amber-600'
                  }`} />
                  <span className="font-bold text-base md:text-sm text-slate-900">#{pinger.device_number}</span>
                </div>
              </div>
            </div>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-8 w-8 md:h-8 md:w-8 touch-none" 
                  disabled={isUpdating || isScrolling}
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    handleTouchStart(e);
                  }}
                  onTouchMove={(e) => {
                    e.stopPropagation();
                    handleTouchMove(e);
                  }}
                  onTouchEnd={(e) => {
                    e.stopPropagation();
                    handleTouchEnd();
                  }}
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" dir="rtl" onClick={(e) => e.stopPropagation()}>
                {selectedCount && (
                  <>
                    <div className="px-2 py-1.5 text-xs font-semibold text-blue-600 text-right">
                      פעולה על {selectedCount} משיבים
                    </div>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onClick={(e) => {
                  e.stopPropagation();
                  setShowHistoryModal(true);
                }}>
                  <History className="w-4 h-4 ml-2 text-blue-600" />
                  צפה בהיסטוריית תקלות
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={(e) => {
                  e.stopPropagation();
                  handleFlagChange("none");
                }}>
                  נקה סימון
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={(e) => {
                  e.stopPropagation();
                  handleFlagChange("machnak");
                }}>
                  <Archive className="w-4 h-4 ml-2 text-indigo-600" />
                  העבר למחנ״ק
                </DropdownMenuItem>
                <DropdownMenuItem onClick={(e) => {
                  e.stopPropagation();
                  handleFlagChange("batzat");
                }}>
                  <Radio className="w-4 h-4 ml-2 text-orange-600" />
                  העבר לבצת
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={(e) => {
                  e.stopPropagation();
                  handleFlagChange("broken");
                }}>
                  <AlertTriangle className="w-4 h-4 ml-2 text-red-600" />
                  סמן כתקול
                </DropdownMenuItem>
                <DropdownMenuItem onClick={(e) => {
                  e.stopPropagation();
                  handleFlagChange("lost");
                }}>
                  <XCircle className="w-4 h-4 ml-2 text-red-700" />
                  סמן כאבוד
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="mb-2 space-y-1">
            {getFlagBadge()}
          </div>
          
          {!isAvailable && pinger.checked_out_by && (
            <div className="space-y-1 md:space-y-1.5 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-1.5 md:gap-2 text-xs md:text-sm text-slate-600">
                <User className="w-3 h-3 md:w-3.5 md:h-3.5" />
                <span className="font-medium truncate">{pinger.checked_out_by}</span>
              </div>
              {pinger.checked_out_by_phone && (
                <div className="flex items-center gap-1.5 md:gap-2 text-xs text-slate-500">
                  <Phone className="w-2.5 h-2.5 md:w-3 md:h-3" />
                  <span className="truncate">{pinger.checked_out_by_phone}</span>
                </div>
              )}
              {pinger.checked_out_until && (
                <div className={`flex items-center gap-1.5 md:gap-2 text-xs ${isOverdue ? 'text-red-600 font-bold' : 'text-slate-500'}`}>
                    <CreditCard className="w-2.5 h-2.5 md:w-3 md:h-3" />
                    <span>חובה להחזיר עד: {format(new Date(pinger.checked_out_until), "d MMM, yyyy HH:mm")}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Broken Flag Dialog */}
      <Dialog open={showBrokenDialog} onOpenChange={setShowBrokenDialog}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-right">
              דיווח תקלה - {selectedCount ? `${selectedCount} משיבים` : `משיב #${pinger.device_number}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {selectedCount && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-right">
                <p className="text-sm text-blue-900 font-medium">
                  תיאור זה יחול על כל {selectedCount} המשיבים המסומנים
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="malfunction" className="text-right block">תיאור התקלה (אופציונלי)</Label>
              <Textarea
                id="malfunction"
                placeholder="תאר את התקלה במשיב... (אם לא ידוע - השאר ריק)"
                value={malfunctionDescription}
                onChange={(e) => setMalfunctionDescription(e.target.value)}
                className="min-h-32 text-right"
                dir="rtl"
              />
              <p className="text-xs text-slate-500 text-right">
                אם לא תמלא תיאור, יירשם "לא ידוע"
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowBrokenDialog(false);
              setMalfunctionDescription("");
            }}>
              ביטול
            </Button>
            <Button 
              onClick={handleBrokenSubmit}
              disabled={isUpdating}
              className="bg-red-600 hover:bg-red-700"
            >
              דווח תקלה וסמן כתקול
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Malfunction History Modal */}
      {showHistoryModal && (
        <MalfunctionHistoryModal
          pingerId={pinger.id}
          deviceNumber={pinger.device_number}
          onClose={() => setShowHistoryModal(false)}
        />
      )}
    </>
  );
});

export default PingerCard;
