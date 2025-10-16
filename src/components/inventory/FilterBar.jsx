
import React from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue } from
"@/components/ui/select";
import { Search, Filter } from "lucide-react";

export default function FilterBar({ searchTerm, onSearchChange, statusFilter, onStatusFilterChange, flagFilter, onFlagFilterChange }) {
  return (
    <div className="flex flex-col sm:flex-row gap-4">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          placeholder="חיפוש לפי מספר משיב או שם אדם..."
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)} className="bg-background px-32 py-2 text-base text-right rounded-md flex h-10 w-full border border-input ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"

          dir="rtl" />

      </div>
      
      <Select value={statusFilter} onValueChange={onStatusFilterChange}>
        <SelectTrigger className="w-full sm:w-48">
          <Filter className="w-4 h-4 ml-2" />
          <SelectValue placeholder="סנן לפי סטטוס" />
        </SelectTrigger>
        <SelectContent dir="rtl">
          <SelectItem value="all">כל המשיבים</SelectItem>
          <SelectItem value="in_lab">במעבדה</SelectItem>
          <SelectItem value="checked_out">בשימוש</SelectItem>
        </SelectContent>
      </Select>

      <Select value={flagFilter} onValueChange={onFlagFilterChange}>
        <SelectTrigger className="w-full sm:w-48">
          <Filter className="w-4 h-4 ml-2" />
          <SelectValue placeholder="סנן לפי סימון" />
        </SelectTrigger>
        <SelectContent dir="rtl">
          <SelectItem value="all">כל הסימונים</SelectItem>
          <SelectItem value="none">ללא סימון</SelectItem>
          <SelectItem value="machnak">מחנ״ק</SelectItem>
          <SelectItem value="batzat">בצת</SelectItem>
          <SelectItem value="broken">תקול</SelectItem>
          <SelectItem value="lost">אבוד</SelectItem>
        </SelectContent>
      </Select>
    </div>);

}
