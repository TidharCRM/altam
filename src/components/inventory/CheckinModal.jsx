
import React, { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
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
import { Radio, LogIn, ShieldCheck, Loader2, Check } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

export default function CheckinModal({ isOpen, onClose, selectedPingers, onConfirm }) {
  const [checklistItems, setChecklistItems] = useState({
    physicalCheck: false,
    washing: false,
    drying: false,
    batteryRemoval: false,
    contactCleaning: false
  });
  const [technicianAgreed, setTechnicianAgreed] = useState(false);

  const allChecklistCompleted = Object.values(checklistItems).every((v) => v);

  const handleCheckAll = () => {
    const allChecked = allChecklistCompleted;
    setChecklistItems({
      physicalCheck: !allChecked,
      washing: !allChecked,
      drying: !allChecked,
      batteryRemoval: !allChecked,
      contactCleaning: !allChecked
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!allChecklistCompleted) {
      alert('נא להשלים את כל שלבי התחזוקה לפני החיסול');
      return;
    }

    if (!technicianAgreed) {
      alert('נא לאשר את האחריות');
      return;
    }

    onConfirm(null); // No signature needed
    onClose();
  };

  const formatDeviceCount = (count) => {
    if (count === 1) return "משיב אחד";
    return `${count} משיבים`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-semibold tracking-tight flex items-center gap-2 text-xl flex-row-reverse">
            חיסול משיבים
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="bg-sky-100 p-4 text-right rounded-lg" dir="rtl">
            <p className="text-sm text-slate-600 mb-2">משיבים נבחרים לחיסול:</p>
            <ScrollArea className="max-h-32">
              <div className="flex flex-wrap gap-2 justify-end">
                {selectedPingers.map((pinger) =>
                <Badge key={pinger.id} variant="secondary" className="bg-white">
                    <Radio className="w-3 h-3 ml-1" />
                    #{pinger.device_number}
                  </Badge>
                )}
              </div>
            </ScrollArea>
          </div>

          <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-green-300 shadow-sm">
            <CardContent className="bg-sky-100 p-4">
              <div className="flex items-center justify-between mb-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCheckAll}
                  className="bg-white/80 hover:bg-white border-green-200 shadow-sm">

                  {allChecklistCompleted ? 'נקה הכל' : 'סמן הכל'}
                </Button>
                <h3 className="font-bold text-lg flex items-center gap-2 text-green-900">
                  <span className="text-slate-700 mt-1 text-lg text-right"> רשימת בדיקות תחזוקה</span>
                  <Check className="w-5 h-5 text-green-600" />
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

          {!allChecklistCompleted &&
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-right" dir="rtl">
              <p className="text-amber-800 text-sm font-medium">
                ⚠️ יש להשלים את כל שלבי התחזוקה לפני החיסול
              </p>
            </div>
          }

          {/* Technician Responsibility Agreement */}
          <Card className="bg-blue-50 border-blue-200 p-4">
            <div className="flex items-start gap-3 flex-row-reverse text-right" dir="rtl">
              <div className="space-y-3 flex-1">
                <div className="flex items-center gap-2 justify-end">
                  <h3 className="font-semibold text-slate-900 text-sm">אחריות טכנאי</h3>
                  <ShieldCheck className="w-5 h-5 text-blue-600" />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  אני מאשר/ת בזאת כטכנאי שביצעתי את כל שלבי התחזוקה והבדיקה כנדרש. 
                  אני לוקח/ת אחריות מקצועית על כך שהמשיבים נבדקו כראוי, עברו תחזוקה מלאה והם במצב תקין לאחסון במעבדה. 
                  אני מתחייב/ת שכל הסעיפים ברשימת התחזוקה בוצעו בקפידה ובהתאם לנהלים.
                </p>
                <div className="flex items-center gap-3 pt-2 flex-row-reverse">
                  <label
                    htmlFor="tech-checkin-agree"
                    className="text-sm font-medium text-slate-900 cursor-pointer">

                    אני מאשר/ת ולוקח/ת אחריות על ביצוע כל השלבים
                  </label>
                  <Checkbox
                    id="tech-checkin-agree"
                    checked={technicianAgreed}
                    onCheckedChange={setTechnicianAgreed} />

                </div>
              </div>
            </div>
          </Card>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              ביטול
            </Button>
            <Button
              type="submit"
              disabled={!allChecklistCompleted || !technicianAgreed}
              className="bg-green-600 hover:bg-green-700">

              <LogIn className="w-4 h-4 ml-2" />
              חסל {formatDeviceCount(selectedPingers.length)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);

}