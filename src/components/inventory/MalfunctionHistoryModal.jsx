import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, User, Calendar } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";

export default function MalfunctionHistoryModal({ pingerId, deviceNumber, onClose }) {
  const { data: history = [], isLoading } = useQuery({
    queryKey: ['malfunction-history', pingerId],
    queryFn: () => base44.entities.MalfunctionHistory.filter(
      { pinger_id: pingerId },
      '-timestamp'
    ),
  });

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh]" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2 justify-end">
            <span>היסטוריית תקלות - משיב #{deviceNumber}</span>
            <AlertTriangle className="w-6 h-6 text-red-600" />
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 max-h-96 overflow-y-auto">
          {isLoading ? (
            Array(3).fill(0).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-20 w-full" />
                </CardContent>
              </Card>
            ))
          ) : history.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <AlertTriangle className="w-12 h-12 mx-auto text-slate-400 mb-3" />
              <p className="text-lg font-medium">אין היסטוריית תקלות</p>
              <p className="text-sm mt-1">לא דווחו תקלות עבור משיב זה</p>
            </div>
          ) : (
            history.map((record) => (
              <Card key={record.id} className="bg-red-50 border-red-200">
                <CardContent className="p-4">
                  <div className="space-y-3 text-right">
                    <div className="flex items-start gap-2 justify-end">
                      <div className="flex-1">
                        <p className="text-slate-900 font-medium whitespace-pre-wrap">
                          {record.description}
                        </p>
                      </div>
                      <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                    </div>
                    
                    <div className="flex flex-wrap gap-3 text-sm text-slate-600 justify-end">
                      {record.reported_by && (
                        <div className="flex items-center gap-1.5">
                          <span>{record.reported_by}</span>
                          <User className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <span>{format(new Date(record.timestamp), "d MMM, yyyy 'בשעה' HH:mm")}</span>
                        <Calendar className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}