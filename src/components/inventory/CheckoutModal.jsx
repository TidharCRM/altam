
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { UserPlus, Radio, Clock, ShieldCheck, Loader2, Check } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import SignaturePad from "./SignaturePad";

export default function CheckoutModal({ isOpen, onClose, selectedPingers, onConfirm, previousPeople, preparedForm = null, onClearSelection }) {
  const queryClient = useQueryClient();
  const [currentStep, setCurrentStep] = useState('technician'); // Start with technician step by default
  const [isSubmitting, setIsSubmitting] = useState(false); // New state for loading spinner
  const [isSavingPreparation, setIsSavingPreparation] = useState(false); // New state for loading spinner during preparation save

  // Technician step state
  const [preparationChecklist, setPreparationChecklist] = useState(
    preparedForm?.preparation_checklist || {
      registration: false,
      batteryVoltage: false,
      batteryInstall: false,
      batteryCard: false,
      electronicSealing: false,
      externalSealing: false,
      functionality: false
    }
  );
  const [technicianAgreed, setTechnicianAgreed] = useState(false); // New state for technician agreement

  // Borrower step state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState(null);

  const filteredNameSuggestions = useMemo(() => {
    if (!name || name.length === 0) return [];
    return previousPeople.filter((p) =>
      p.name.toLowerCase().includes(name.toLowerCase())
    ).slice(0, 5);
  }, [name, previousPeople]);

  const handleSelectPerson = useCallback((person) => {
    setName(person.name);
    setPhone(person.phone);
    setShowNameSuggestions(false);
  }, []);

  const allPreparationCompleted = useMemo(() =>
    Object.values(preparationChecklist).every(v => v),
    [preparationChecklist]
  );

  const handleCheckAll = () => {
    const allChecked = allPreparationCompleted;
    setPreparationChecklist({
      registration: !allChecked,
      batteryVoltage: !allChecked,
      batteryInstall: !allChecked,
      batteryCard: !allChecked,
      electronicSealing: !allChecked,
      externalSealing: !allChecked,
      functionality: !allChecked
    });
  };

  const handleSaveTechnicianPreparation = async () => {
    if (!allPreparationCompleted) {
      alert('נא להשלים את כל שלבי ההכנה');
      return;
    }

    if (!technicianAgreed) {
      alert('נא לאשר את האחריות');
      return;
    }

    if (isSavingPreparation) {
      return; // Already processing, ignore duplicate clicks
    }

    setIsSavingPreparation(true);

    try {
      const user = await base44.auth.me();
      const technicianName = user.full_name;

      const formId = `form_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

      await base44.entities.PreparationForm.create({
        form_id: formId,
        device_ids: selectedPingers.map(p => p.id),
        device_numbers: selectedPingers.map(p => p.device_number),
        preparation_checklist: preparationChecklist,
        technician_name: technicianName,
        created_date: new Date().toISOString(),
        status: 'pending'
      });

      await queryClient.invalidateQueries({ queryKey: ['preparation-forms'] });

      // Clear the selection after saving the form
      if (onClearSelection) {
        onClearSelection();
      }

      onClose();
    } catch (error) {
      console.error('Save preparation error:', error);
      alert('שגיאה בשמירת הטופס');
    } finally {
      setIsSavingPreparation(false);
    }
  };

  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    setShowValidationErrors(true);

    if (!name.trim()) {
      return;
    }

    if (!signatureDataUrl) {
      alert('נא לחתום לפני ביצוע ההשאלה');
      return;
    }

    setIsSubmitting(true);

    try {
      // Upload signature
      const signatureBlob = await fetch(signatureDataUrl).then(r => r.blob());
      const signatureFile = new File([signatureBlob], 'signature.png', { type: 'image/png' });
      const { file_url } = await base44.integrations.Core.UploadFile({ file: signatureFile });

      await onConfirm({
        name: name.trim(),
        phone: phone.trim(),
        personalNumber: "",
        borrowerSignatureConfirmed: true,
        technicianSignatureConfirmed: true,
        preparedFormId: preparedForm?.id,
        signatureUrl: file_url
      });

      // Reset form
      setName("");
      setPhone("");
      setSignatureDataUrl(null);
      setShowValidationErrors(false);
      setCurrentStep('technician');
    } catch (error) {
      console.error('Checkout error:', error);
      alert('שגיאה בביצוע ההשאלה');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDeviceCount = (count) => {
    if (count === 1) return "משיב אחד";
    return `${count} משיבים`;
  };

  useEffect(() => {
    if (isOpen) {
      // Start at borrower step if there's a prepared form
      setCurrentStep(preparedForm ? 'borrower' : 'technician');
      setName("");
      setPhone("");
      setSignatureDataUrl(null);
      setShowNameSuggestions(false);
      setTechnicianAgreed(false); // Reset technician agreement
      setShowValidationErrors(false);
      if (!preparedForm) {
        setPreparationChecklist({
          registration: false,
          batteryVoltage: false,
          batteryInstall: false,
          batteryCard: false,
          electronicSealing: false,
          externalSealing: false,
          functionality: false
        });
      }
    }
  }, [isOpen, preparedForm]);


  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="font-semibold tracking-tight flex items-center gap-2 text-xl flex-row-reverse">
            {currentStep === 'technician' ? 'הכנת משיבים להשאלה' : 'הנפקת משיבים'}
          </DialogTitle>
        </DialogHeader>

        {isSubmitting && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center z-50 rounded-lg">
            <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
            <p className="text-lg font-semibold text-slate-900">מבצע השאלה...</p>
            <p className="text-sm text-slate-600 mt-2">נא להמתין</p>
          </div>
        )}

        {currentStep === 'technician' ? (
          <form className="space-y-6">
            <div className="bg-blue-50 rounded-lg p-4 text-right">
              <p className="text-sm text-slate-600 mb-2">משיבים נבחרים:</p>
              <ScrollArea className="max-h-32">
                <div className="flex flex-wrap gap-2 justify-end">
                  {selectedPingers.map((pinger) => (
                    <Badge key={pinger.id} variant="secondary" className="bg-white">
                      <Radio className="w-3 h-3 ml-1" />
                      #{pinger.device_number}
                    </Badge>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Preparation Checklist */}
            <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-300 shadow-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCheckAll}
                    className="bg-white/80 hover:bg-white border-blue-200 shadow-sm"
                  >
                    {allPreparationCompleted ? 'נקה הכל' : 'סמן הכל'}
                  </Button>
                  <h3 className="font-bold text-lg flex items-center gap-2 text-blue-900">
                    <span>רשימת בדיקות הכנה</span>
                    <Check className="w-5 h-5 text-blue-600" />
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {/* Checklist items */}
                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.registration}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, registration: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">1. רישום</div>
                      <p className="text-xs text-slate-600 leading-relaxed">סמן בפנקס ע"י מרקר את מספר המשיבים</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.batteryVoltage}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, batteryVoltage: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">2. בדיקת מתח סוללות</div>
                      <p className="text-xs text-slate-600 leading-relaxed">בדוק באמצעות מד מתח של 33Ω נגד עומס של 8.2V (מתחת למתח זה – החלף סוללה)</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.batteryInstall}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, batteryInstall: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">3. הרכבת סוללות</div>
                      <p className="text-xs text-slate-600 leading-relaxed">הרכב הסוללות ע"י נעיצת הסוללות בשקעים המתאימים. חבר את הסוללות בסרט דבק כדי למנוע תזוזות</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.batteryCard}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, batteryCard: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">4. סוללות בכרטיס</div>
                      <p className="text-xs text-slate-600 leading-relaxed">הרכב סוללות ע"י הכנסת הסוללות לשקעים המתאימים בכרטיס. אין צורך לסמן עבור channel 7</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.electronicSealing}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, electronicSealing: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">5. אטימות אלקטרוניקה</div>
                      <p className="text-xs text-slate-600 leading-relaxed">ודא אטימות לאלקטרוניקה ולגוף המשיב</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.externalSealing}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, externalSealing: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">6. אטימות חיצונית</div>
                      <p className="text-xs text-slate-600 leading-relaxed">ודא אטימות החיבורים החיצוניים (כולל הברגים). מרח את האורינג בגריז</p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-xl hover:bg-white/80 transition-all duration-200 cursor-pointer border border-blue-100 hover:border-blue-200 hover:shadow-sm group">
                    <Checkbox
                      checked={preparationChecklist.functionality}
                      onCheckedChange={(checked) =>
                        setPreparationChecklist(prev => ({ ...prev, functionality: checked }))
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 text-right">
                      <div className="font-semibold text-slate-900 text-sm mb-1 group-hover:text-blue-900 transition-colors">7. תקינות</div>
                      <p className="text-xs text-slate-600 leading-relaxed">וודא תקינות המשיב מיוצח מיוצח מול חוקר המכוון לערוץ במים</p>
                    </div>
                  </label>
                </div>
              </CardContent>
            </Card>

            {!allPreparationCompleted && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-right" dir="rtl">
                <p className="text-amber-800 text-sm font-medium">
                  ⚠️ יש להשלים את כל שלבי ההכנה
                </p>
              </div>
            )}

            {/* Technician Agreement */}
            <Card className="bg-blue-50 border-blue-200 p-4">
              <div className="flex items-start gap-3 flex-row-reverse text-right" dir="rtl">
                <div className="space-y-3 flex-1">
                  <div className="flex items-center gap-2 justify-end">
                    <h3 className="font-semibold text-slate-900 text-sm">אחריות טכנאי</h3>
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    אני מאשר/ת בזאת כטכנאי שביצעתי את כל שלבי ההכנה והבדיקה כנדרש לפני השאלת הציוד.
                    אני לוקח/ת אחריות מקצועית על כך שהמשיבים נבדקו כראוי, הוכנו בצורה תקינה ומוכנים להשאלה בטוחה.
                    אני מתחייב/ת שכל הסעיפים ברשימת ההכנה בוצעו בקפידה ובהתאם לנהלים.
                  </p>
                  <div className="flex items-center gap-3 pt-2 flex-row-reverse">
                    <label
                      htmlFor="tech-agree"
                      className="text-sm font-medium text-slate-900 cursor-pointer"
                    >
                      אני מאשר/ת ולוקח/ת אחריות על ביצוע כל השלבים
                    </label>
                    <Checkbox
                      id="tech-agree"
                      checked={technicianAgreed}
                      onCheckedChange={setTechnicianAgreed}
                    />
                  </div>
                </div>
              </div>
            </Card>

            <DialogFooter className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSavingPreparation}>
                ביטול
              </Button>
              <Button
                type="button"
                onClick={handleSaveTechnicianPreparation}
                disabled={!allPreparationCompleted || !technicianAgreed || isSavingPreparation}
                className="bg-indigo-600 hover:bg-indigo-700"
              >
                {isSavingPreparation ? (
                  <>
                    <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                    שומר...
                  </>
                ) : (
                  'שמור והמתן לשואל'
                )}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (!allPreparationCompleted || !technicianAgreed) {
                    alert('נא להשלים את כל השלבים ולאשר אחריות');
                    return;
                  }
                  setCurrentStep('borrower');
                }}
                disabled={!allPreparationCompleted || !technicianAgreed || isSavingPreparation}
                className="bg-blue-600 hover:bg-blue-700"
              >
                המשך לשואל הציוד
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={handleFinalSubmit} className="space-y-6">
            <div className="bg-blue-50 rounded-lg p-4 text-right" dir="rtl">
              <p className="text-sm text-slate-600 mb-2">מכשירים נבחרים:</p>
              <ScrollArea className="max-h-32">
                <div className="flex flex-wrap gap-2 justify-end">
                  {selectedPingers.map((pinger) => (
                    <Badge key={pinger.id} variant="secondary" className="bg-white">
                      <Radio className="w-3 h-3 ml-1" />
                      #{pinger.device_number}
                    </Badge>
                  ))}
                </div>
              </ScrollArea>
            </div>

            <div className="space-y-4">
              <div className="space-y-2 relative">
                <Label htmlFor="name" className="text-right block">שם מלא *</Label>
                <Input
                  id="name"
                  placeholder="הזן שם מלא"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (e.target.value.length > 0) {
                      setShowNameSuggestions(true);
                    } else {
                      setShowNameSuggestions(false);
                    }
                  }}
                  onFocus={() => {
                    if (name.length > 0) {
                      setShowNameSuggestions(true);
                    }
                  }}
                  onBlur={() => setTimeout(() => setShowNameSuggestions(false), 200)}
                  required
                  autoFocus
                  autoComplete="off"
                  className="text-right"
                  dir="rtl"
                />

                {showNameSuggestions && filteredNameSuggestions.length > 0 && (
                  <Card className="absolute z-50 w-full mt-1 shadow-lg border-2 border-blue-200">
                    <div className="p-2">
                      <div className="flex items-center gap-2 px-2 py-1 mb-1 justify-end">
                        <span className="text-xs text-slate-500 font-medium">שמות אחרונים</span>
                        <Clock className="w-3 h-3 text-slate-400" />
                      </div>
                      {filteredNameSuggestions.map((person, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectPerson(person)}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-blue-50 transition-colors duration-150 text-right"
                          dir="rtl"
                        >
                          <div className="font-medium text-slate-900">{person.name}</div>
                          {person.phone && (
                            <div className="text-xs text-slate-500">{person.phone}</div>
                          )}
                        </button>
                      ))}
                    </div>
                  </Card>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone" className="text-right block">מספר טלפון</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="הזן מספר טלפון"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="off"
                  className="text-right"
                  dir="rtl"
                />
              </div>
            </div>

            <SignaturePad
              onSave={(dataUrl) => setSignatureDataUrl(dataUrl)}
              onClear={() => setSignatureDataUrl(null)}
            />

            {signatureDataUrl && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-right">
                <p className="text-sm text-green-800 font-medium flex items-center gap-2 justify-end">
                  <span>חתימה נשמרה בהצלחה</span>
                  <Check className="w-4 h-4" />
                </p>
              </div>
            )}

            <DialogFooter>
              {!preparedForm && (
                <Button type="button" variant="outline" onClick={() => setCurrentStep('technician')} disabled={isSubmitting}>
                  חזור
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                ביטול
              </Button>
              <Button
                type="submit"
                disabled={!name.trim() || !signatureDataUrl || isSubmitting}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                    מעבד...
                  </>
                ) : (
                  `השאל ${formatDeviceCount(selectedPingers.length)}`
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
