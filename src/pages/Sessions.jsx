
import React, { useState, useCallback, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users, Radio, User, Phone, Calendar, Wifi, PackageCheck, CreditCard, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";

import SessionDetailsModal from "../components/sessions/SessionDetailsModal";

export default function SessionsPage() {
  const [selectedSession, setSelectedSession] = useState(null);
  const queryClient = useQueryClient();

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => {
      const data = await base44.entities.CheckoutSession.list('-checked_out_date');
      sessionStorage.setItem('cachedSessions', JSON.stringify(data));
      sessionStorage.setItem('cachedSessionsTime', Date.now().toString());
      return data;
    },
    initialData: () => {
      const cached = sessionStorage.getItem('cachedSessions');
      const cacheTime = sessionStorage.getItem('cachedSessionsTime');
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

  const { data: pingers = [], isLoading: pingersLoading } = useQuery({
    queryKey: ['pingers'],
    queryFn: async () => {
      const data = await base44.entities.Pinger.list('device_number');
      sessionStorage.setItem('cachedPingers', JSON.stringify(data));
      sessionStorage.setItem('cachedPingersTime', Date.now().toString());
      return data;
    },
    initialData: () => {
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

  const getSessionDevices = useCallback((sessionId) => {
    return pingers.filter((p) => p.checkout_session_id === sessionId);
  }, [pingers]);

  const getCheckedOutDevicesCount = useCallback((sessionId) => {
    return pingers.filter((p) => p.checkout_session_id === sessionId && p.status === 'checked_out').length;
  }, [pingers]);

  const groupedSessions = useMemo(() => {
    const activeGroupsMap = new Map();
    const returnedGroupsMap = new Map();
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);

    sessions.forEach((session) => {
      const hasCheckedOut = getCheckedOutDevicesCount(session.session_id) > 0;
      const isOverdue = new Date(session.checked_out_date) < twoWeeksAgo;

      const key = `${session.person_name}|${session.person_phone || ''}`;

      if (hasCheckedOut) {
        if (!activeGroupsMap.has(key)) {
          activeGroupsMap.set(key, {
            person_name: session.person_name,
            person_phone: session.person_phone,
            person_personal_number: session.person_personal_number,
            sessions: [],
            total_checked_out: 0,
            earliest_checkout: session.checked_out_date,
            hasActiveDevices: true,
            isOverdue: false // Initialize isOverdue for the group
          });
        }

        const group = activeGroupsMap.get(key);
        group.sessions.push(session);
        group.total_checked_out += getCheckedOutDevicesCount(session.session_id);

        if (isOverdue) {
          group.isOverdue = true; // Set group as overdue if any session within it is overdue
        }

        if (!group.earliest_checkout || new Date(session.checked_out_date) < new Date(group.earliest_checkout)) {
          group.earliest_checkout = session.checked_out_date;
        }
      } else if (session.status === 'returned') {
        if (!returnedGroupsMap.has(key)) {
          returnedGroupsMap.set(key, {
            person_name: session.person_name,
            person_phone: session.person_phone,
            person_personal_number: session.person_personal_number,
            sessions: [],
            earliest_checkout: session.checked_out_date,
            latest_checkout: session.checked_out_date
          });
        }

        const group = returnedGroupsMap.get(key);
        group.sessions.push(session);

        if (!group.latest_checkout || new Date(session.checked_out_date) > new Date(group.latest_checkout)) {
          group.latest_checkout = session.checked_out_date;
        }
        if (!group.earliest_checkout || new Date(session.checked_out_date) < new Date(group.earliest_checkout)) {
          group.earliest_checkout = session.checked_out_date;
        }
      }
    });

    return {
      active: Array.from(activeGroupsMap.values()),
      returned: Array.from(returnedGroupsMap.values()).sort((a, b) =>
        new Date(b.latest_checkout).getTime() - new Date(a.latest_checkout).getTime()
      )
    };
  }, [sessions, getCheckedOutDevicesCount]);

  const formatDeviceCount = (count) => {
    if (count === 1) return "משיב אחד";
    return `${count} משיבים`;
  };

  const activeGroups = groupedSessions.active;
  const returnedGroups = groupedSessions.returned;

  const handleSessionClick = useCallback((group) => {
    // Collect all devices from all sessions for this person
    const allDevices = [];
    const sessionIds = [];

    group.sessions.forEach((session) => {
      const devices = getSessionDevices(session.session_id);
      allDevices.push(...devices);
      sessionIds.push(session.session_id);
    });

    setSelectedSession({
      person_name: group.person_name,
      person_phone: group.person_phone,
      person_personal_number: group.person_personal_number, // Included personal_number in selected session details
      checked_out_date: group.earliest_checkout,
      devices: allDevices,
      session_ids: sessionIds,
      sessions: group.sessions
    });
  }, [getSessionDevices]);

  const handleCheckinComplete = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    await queryClient.invalidateQueries({ queryKey: ['pingers'] });
    setSelectedSession(null);
  }, [queryClient]);

  const isLoading = sessionsLoading || pingersLoading;

  return (
    <div className="p-4 md:p-8" dir="rtl">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-right">
          <div className="flex items-center gap-2 flex-row-reverse justify-end">
            <h1 className="text-3xl font-bold text-slate-900">חיסול משיבים</h1>
            <div className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
              <Wifi className="w-3 h-3" />
              <span>פעיל</span>
            </div>
          </div>
          <p className="text-slate-500 mt-1 text-right"></p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">סה"כ אנשים</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 text-right">{activeGroups.length + returnedGroups.length}</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">השאלות פעילות</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-amber-600 text-right">{activeGroups.length}</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 text-right">חיסולים שבוצעו</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600 text-right">{returnedGroups.length}</div>
            </CardContent>
          </Card>
        </div>

        {/* Active Sessions */}
        <div className="text-right">
          <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2 flex-row-reverse justify-end">
            <span>השאלות פעילות</span>
            <Users className="w-5 h-5" />
          </h2>
          {isLoading ?
          <div className="grid gap-4">
              {Array(3).fill(0).map((_, i) =>
            <Card key={i} className="animate-pulse">
                  <CardContent className="p-6">
                    <Skeleton className="h-6 w-48 mb-2" />
                    <Skeleton className="h-4 w-32" />
                  </CardContent>
                </Card>
            )}
            </div> :
          activeGroups.length === 0 ?
          <Card className="p-8 text-center">
              <PackageCheck className="w-12 h-12 mx-auto text-slate-400 mb-3" />
              <h3 className="text-lg font-semibold text-slate-900 mb-2 text-right" dir="rtl">אין השאלות פעילות</h3>
              <p className="text-slate-500 text-right" dir="rtl">כל המכשירים נמצאים כרגע במעבדה</p>
            </Card> :

          <div className="grid gap-4">
              {activeGroups.map((group, idx) => (
                <Card
                  key={idx}
                  className={`cursor-pointer hover:shadow-lg transition-all duration-300 border-r-4 ${
                    group.isOverdue ? 'border-r-red-500' : 'border-r-amber-500'
                  } border-l-0`}
                  onClick={() => handleSessionClick(group)}
                >
                  <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div className="flex-1 text-right">
                        <div className="flex items-center justify-end gap-3 mb-3">
                          <div>
                            <div className="flex items-center justify-end gap-2">
                              <span className="font-bold text-slate-900">{group.person_name}</span>
                              <User className="w-4 h-4 text-slate-500" />
                            </div>
                            {group.person_personal_number && (
                              <div className="flex items-center justify-end gap-2 text-sm text-slate-600">
                                <span>{group.person_personal_number}</span>
                                <CreditCard className="w-3.5 h-3.5" />
                              </div>
                            )}
                            {group.person_phone && (
                              <div className="flex items-center justify-end gap-2 text-sm text-slate-600">
                                <span>{group.person_phone}</span>
                                <Phone className="w-3.5 h-3.5" />
                              </div>
                            )}
                          </div>
                          <div className={`w-10 h-10 ${
                            group.isOverdue ? 'bg-red-100' : 'bg-amber-100'
                          } rounded-lg flex items-center justify-center`}>
                            <Users className={`w-5 h-5 ${
                              group.isOverdue ? 'text-red-600' : 'text-amber-600'
                            }`} />
                          </div>
                        </div>
                        
                        <div className="flex flex-wrap gap-3 text-sm justify-end">
                          <Badge variant="secondary" className={`${
                            group.isOverdue ? 'bg-red-100 text-red-800 border-red-300' : 'bg-blue-100 text-blue-800'
                          } mx-2 text-xs font-semibold rounded-full inline-flex items-center border transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 hover:bg-secondary/80`}>
                            <Radio className="w-3 h-3 mr-1" />
                            {formatDeviceCount(group.total_checked_out)} בחוץ
                          </Badge>
                          {group.isOverdue && (
                            <Badge className="bg-red-600 text-white border-red-700">
                              <AlertTriangle className="w-3 h-3 ml-1" /> {/* Changed mr-1 to ml-1 for RTL */}
                              מעל שבועיים!
                            </Badge>
                          )}
                          {group.sessions && group.sessions.length > 1 && (
                            <Badge className="bg-purple-100 text-purple-800 border-purple-300">
                              {group.sessions.length} השאלות נפרדות אוחדו
                            </Badge>
                          )}
                          <div className="flex items-center justify-end gap-2 text-slate-600">
                            <span>{format(new Date(group.earliest_checkout), "d MMM, yyyy")}</span>
                            <Calendar className="w-4 h-4" />
                          </div>
                          {group.sessions && group.sessions[0] && group.sessions[0].technician_name && (
                            <div className="flex items-center justify-end gap-2 text-sm text-blue-600 mt-2">
                              <span>טופל ע״י: {group.sessions[0].technician_name}</span>
                              <User className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                      </div>
                      
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSessionClick(group);
                        }}
                        className="bg-teal-600 hover:bg-teal-700"
                      >
                        צפה ובצע חיסול
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          }
        </div>

        {/* Recent Returned Sessions */}
        {returnedGroups.length > 0 &&
        <div className="text-right">
            <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2 flex-row-reverse justify-end">
              <span>חיסולים אחרונים</span>
              <PackageCheck className="w-5 h-5" />
            </h2>
            <div className="grid gap-4">
              {returnedGroups.slice(0, 3).map((group, idx) =>
            <Card
              key={idx}
              className="border-r-4 border-r-green-500 border-l-0 opacity-75">

                  <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" dir="rtl">
                      <div className="flex-1 text-right">
                        <div className="flex items-center justify-end gap-3 mb-2">
                          <div>
                            <div className="flex items-center justify-end gap-2">
                              <span className="font-bold text-slate-900">{group.person_name}</span>
                              <Badge variant="outline" className="bg-green-50 text-green-700">
                                חוסל
                              </Badge>
                            </div>
                            {group.person_personal_number &&
                        <div className="flex items-center justify-end gap-2 text-sm text-slate-600">
                                <span>{group.person_personal_number}</span>
                                <CreditCard className="w-3.5 h-3.5" />
                              </div>
                        }
                            <div className="flex items-center justify-end gap-2 text-sm text-slate-600">
                              <span>{format(new Date(group.latest_checkout), "d MMM, yyyy")}</span>
                              <Calendar className="w-3.5 h-3.5" />
                            </div>
                          </div>
                          <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                            <PackageCheck className="w-5 h-5 text-green-600" />
                          </div>
                        </div>
                        
                        {group.sessions && group.sessions[0] && group.sessions[0].technician_name &&
                    <div className="flex items-center justify-end gap-2 text-xs text-green-600 mt-2">
                            <span>חוסל ע״י: {group.sessions[0].technician_name}</span>
                            <User className="w-3 h-3" />
                          </div>
                    }
                      </div>
                      
                      <div className="flex gap-2">
                        {group.sessions.length > 1 &&
                    <Badge variant="secondary" className="bg-slate-100 text-slate-700">
                            {group.sessions.length} השאלות
                          </Badge>
                    }
                      </div>
                    </div>
                  </CardContent>
                </Card>
            )}
            </div>
          </div>
        }
      </div>

      {selectedSession &&
      <SessionDetailsModal
        session={selectedSession}
        onClose={() => setSelectedSession(null)}
        onCheckinComplete={handleCheckinComplete} />

      }
    </div>);

}
