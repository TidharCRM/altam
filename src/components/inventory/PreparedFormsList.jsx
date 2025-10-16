import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Radio, Calendar, User, FileCheck } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";

export default function PreparedFormsList({ onSelectForm }) {
  const { data: forms = [], isLoading } = useQuery({
    queryKey: ['preparation-forms'],
    queryFn: () => base44.entities.PreparationForm.filter({ status: 'pending' }, '-created_date'),
    refetchInterval: 10000
  });

  const formatDeviceCount = (count) => {
    if (count === 1) return "משיב אחד";
    return `${count} משיבים`;
  };

  if (isLoading) {
    return (
      <Card className="bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200">
        <CardContent className="p-4">
          <Skeleton className="h-6 w-48 mb-3" />
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (forms.length === 0) {
    return null;
  }

  return (
    <Card className="bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200 shadow-md">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3 justify-end">
          <h3 className="font-bold text-lg text-indigo-900">טפסים מוכנים להשאלה</h3>
          <FileCheck className="w-5 h-5 text-indigo-600" />
        </div>
        
        <div className="space-y-2">
          {forms.map((form) => (
            <Card 
              key={form.id}
              className="bg-white/80 backdrop-blur-sm border-indigo-200 hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => onSelectForm(form)}
            >
              <CardContent className="p-3">
                <div className="flex items-center justify-between">
                  <Button
                    size="sm"
                    className="bg-indigo-600 hover:bg-indigo-700"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectForm(form);
                    }}
                  >
                    בחר לביצוע השאלה
                  </Button>
                  
                  <div className="flex-1 text-right mr-3">
                    <div className="flex items-center gap-2 mb-1 justify-end">
                      <Badge className="bg-indigo-100 text-indigo-800">
                        <Radio className="w-3 h-3 ml-1" />
                        {formatDeviceCount(form.device_numbers.length)}
                      </Badge>
                    </div>
                    
                    <div className="text-xs text-slate-600 space-y-1">
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>{form.technician_name}</span>
                        <User className="w-3 h-3" />
                      </div>
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>{format(new Date(form.created_date), "d MMM, HH:mm")}</span>
                        <Calendar className="w-3 h-3" />
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}