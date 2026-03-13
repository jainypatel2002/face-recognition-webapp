"use client";

import { useEffect, useState } from "react";

import { ActivityFeed } from "@/components/logs/activity-feed";
import { LogsFilters, type LogsTabKey } from "@/components/logs/logs-filters";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient } from "@/lib/api";
import type {
  EnrollmentLogItem,
  PaginatedResponse,
  PeopleResponse,
  ScanLogItem,
  ScanResultType,
} from "@/lib/types";

const emptyScanResponse: PaginatedResponse<ScanLogItem> = {
  items: [],
  total: 0,
  limit: 20,
  offset: 0,
  has_more: false,
};

const emptyEnrollmentResponse: PaginatedResponse<EnrollmentLogItem> = {
  items: [],
  total: 0,
  limit: 20,
  offset: 0,
  has_more: false,
};

export default function LogsPage() {
  const [tab, setTab] = useState<LogsTabKey>("scans");
  const [scanLogs, setScanLogs] =
    useState<PaginatedResponse<ScanLogItem>>(emptyScanResponse);
  const [enrollmentLogs, setEnrollmentLogs] =
    useState<PaginatedResponse<EnrollmentLogItem>>(emptyEnrollmentResponse);
  const [people, setPeople] = useState<PeopleResponse>({ items: [], total: 0 });
  const [resultFilter, setResultFilter] = useState<ScanResultType | "all">("all");
  const [personId, setPersonId] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [operatorQuery, setOperatorQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .get<PeopleResponse>("/people")
      .then(setPeople)
      .catch(() => setPeople({ items: [], total: 0 }));
  }, []);

  async function loadScans(offset = 0, append = false) {
    const params = new URLSearchParams();
    params.set("limit", "20");
    params.set("offset", String(offset));
    if (personId !== "all") params.set("person_id", personId);
    if (fromDate) params.set("from_date", new Date(fromDate).toISOString());
    if (resultFilter !== "all") params.set("result_type", resultFilter);
    if (operatorQuery.trim()) params.set("operator", operatorQuery.trim());

    const response = await apiClient.get<PaginatedResponse<ScanLogItem>>(
      `/logs/scans?${params.toString()}`,
    );
    setError(null);
    setScanLogs((current) =>
      append
        ? {
            ...response,
            items: [...current.items, ...response.items],
          }
        : response,
    );
  }

  async function loadEnrollments(offset = 0, append = false) {
    const params = new URLSearchParams();
    params.set("limit", "20");
    params.set("offset", String(offset));
    if (personId !== "all") params.set("person_id", personId);
    if (fromDate) params.set("from_date", new Date(fromDate).toISOString());
    if (operatorQuery.trim()) params.set("operator", operatorQuery.trim());

    const response = await apiClient.get<PaginatedResponse<EnrollmentLogItem>>(
      `/logs/enrollments?${params.toString()}`,
    );
    setError(null);
    setEnrollmentLogs((current) =>
      append
        ? {
            ...response,
            items: [...current.items, ...response.items],
          }
        : response,
    );
  }

  useEffect(() => {
    void loadScans().catch((requestError) => {
      setScanLogs(emptyScanResponse);
      setError(requestError instanceof Error ? requestError.message : "Failed to load scan logs");
    });
  }, [fromDate, operatorQuery, personId, resultFilter]);

  useEffect(() => {
    void loadEnrollments().catch((requestError) => {
      setEnrollmentLogs(emptyEnrollmentResponse);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to load enrollment logs",
      );
    });
  }, [fromDate, operatorQuery, personId]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
            Logs
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-foreground">Audit and scan logs</h1>
          <p className="mt-3 max-w-3xl text-base text-slate-600 dark:text-slate-300">
            Review scans and enrollments with filters for date, result, person, and operator.
          </p>
        </CardHeader>
      </Card>

      <LogsFilters
        tab={tab}
        setTab={setTab}
        people={people}
        personId={personId}
        setPersonId={setPersonId}
        fromDate={fromDate}
        setFromDate={setFromDate}
        resultFilter={resultFilter}
        setResultFilter={setResultFilter}
        operatorQuery={operatorQuery}
        setOperatorQuery={setOperatorQuery}
      />

      {error ? (
        <Card>
          <CardContent className="p-4 text-sm text-rose-700 dark:text-rose-200">
            {error}
          </CardContent>
        </Card>
      ) : null}

      <ActivityFeed
        tab={tab}
        scans={scanLogs}
        enrollments={enrollmentLogs}
        onLoadMore={() => {
          if (tab === "scans") {
            void loadScans(scanLogs.items.length, true);
            return;
          }
          void loadEnrollments(enrollmentLogs.items.length, true);
        }}
      />
    </div>
  );
}
