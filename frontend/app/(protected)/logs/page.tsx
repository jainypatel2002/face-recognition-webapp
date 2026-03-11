"use client";

import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiClient } from "@/lib/api";
import type {
  AuditLogItem,
  EnrollmentLogItem,
  PeopleResponse,
  ScanLogItem,
} from "@/lib/types";
import { formatDateTime, statusTone } from "@/lib/utils";

type TabKey = "scans" | "enrollments" | "admin";

export default function LogsPage() {
  const [tab, setTab] = useState<TabKey>("scans");
  const [scanLogs, setScanLogs] = useState<ScanLogItem[]>([]);
  const [enrollmentLogs, setEnrollmentLogs] = useState<EnrollmentLogItem[]>([]);
  const [adminLogs, setAdminLogs] = useState<AuditLogItem[]>([]);
  const [people, setPeople] = useState<PeopleResponse>({ items: [], total: 0 });
  const [resultFilter, setResultFilter] = useState("all");
  const [personId, setPersonId] = useState("all");
  const [fromDate, setFromDate] = useState("");

  useEffect(() => {
    apiClient
      .get<PeopleResponse>("/people")
      .then(setPeople)
      .catch(() => setPeople({ items: [], total: 0 }));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (personId !== "all") params.set("person_id", personId);
    if (fromDate) params.set("from_date", new Date(fromDate).toISOString());
    if (resultFilter !== "all") params.set("result_type", resultFilter);

    apiClient
      .get<{ items: ScanLogItem[] }>(`/logs/scans?${params.toString()}`)
      .then((response) => setScanLogs(response.items))
      .catch(() => setScanLogs([]));
  }, [fromDate, personId, resultFilter]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (personId !== "all") params.set("person_id", personId);
    if (fromDate) params.set("from_date", new Date(fromDate).toISOString());

    apiClient
      .get<{ items: EnrollmentLogItem[] }>(`/logs/enrollments?${params.toString()}`)
      .then((response) => setEnrollmentLogs(response.items))
      .catch(() => setEnrollmentLogs([]));
  }, [fromDate, personId]);

  useEffect(() => {
    apiClient
      .get<{ items: AuditLogItem[] }>("/logs/admin")
      .then((response) => setAdminLogs(response.items))
      .catch(() => setAdminLogs([]));
  }, []);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
            Logs
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-foreground">Audit and scan logs</h1>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Select value={tab} onChange={(event) => setTab(event.target.value as TabKey)}>
            <option value="scans">Scan logs</option>
            <option value="enrollments">Enrollment logs</option>
            <option value="admin">Admin logs</option>
          </Select>
          <Select value={personId} onChange={(event) => setPersonId(event.target.value)}>
            <option value="all">All people</option>
            {people.items.map((person) => (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ))}
          </Select>
          <Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
          {tab === "scans" ? (
            <Select value={resultFilter} onChange={(event) => setResultFilter(event.target.value)}>
              <option value="all">All results</option>
              <option value="match_found">Match found</option>
              <option value="no_match">No match</option>
              <option value="capture_invalid">Capture invalid</option>
              <option value="liveness_failed">Liveness failed</option>
            </Select>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4 sm:p-6">
          {tab === "scans"
            ? scanLogs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.matched_person_name ?? "No matched person"}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDateTime(item.created_at)} • {item.scanned_by_email ?? "Unknown operator"}
                      </p>
                    </div>
                    <Badge tone={statusTone(item.result_type) as "success" | "danger" | "warning"}>
                      {item.result_type.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl bg-muted p-3 text-sm">
                      Confidence {item.confidence_score?.toFixed(3) ?? "n/a"}
                    </div>
                    <div className="rounded-2xl bg-muted p-3 text-sm">
                      Liveness {item.liveness_score?.toFixed(3) ?? "n/a"}
                    </div>
                    <div className="rounded-2xl bg-muted p-3 text-sm">
                      Reason {item.rejection_reason ?? "accepted"}
                    </div>
                  </div>
                </div>
              ))
            : null}

          {tab === "enrollments"
            ? enrollmentLogs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.person_name ?? "No person linked"}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDateTime(item.created_at)} • {item.performed_by_email ?? "Unknown operator"}
                      </p>
                    </div>
                    <Badge>{item.action_type.replaceAll("_", " ")}</Badge>
                  </div>
                </div>
              ))
            : null}

          {tab === "admin"
            ? adminLogs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.event_type.replaceAll("_", " ")}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDateTime(item.created_at)} • {item.actor_email ?? "system"}
                      </p>
                    </div>
                    <Badge tone={item.success ? "success" : "danger"}>
                      {item.success ? "success" : "failed"}
                    </Badge>
                  </div>
                </div>
              ))
            : null}
        </CardContent>
      </Card>
    </div>
  );
}

