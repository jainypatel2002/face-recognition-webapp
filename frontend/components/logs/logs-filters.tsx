"use client";

import type { PeopleResponse, ScanResultType } from "@/lib/types";

import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export type LogsTabKey = "scans" | "enrollments";

export function LogsFilters({
  tab,
  setTab,
  people,
  personId,
  setPersonId,
  fromDate,
  setFromDate,
  resultFilter,
  setResultFilter,
  operatorQuery,
  setOperatorQuery,
}: {
  tab: LogsTabKey;
  setTab: (value: LogsTabKey) => void;
  people: PeopleResponse;
  personId: string;
  setPersonId: (value: string) => void;
  fromDate: string;
  setFromDate: (value: string) => void;
  resultFilter: ScanResultType | "all";
  setResultFilter: (value: ScanResultType | "all") => void;
  operatorQuery: string;
  setOperatorQuery: (value: string) => void;
}) {
  return (
    <Card>
      <CardContent className="grid gap-4 p-4 md:grid-cols-3 xl:grid-cols-5">
        <Select value={tab} onChange={(event) => setTab(event.target.value as LogsTabKey)}>
          <option value="scans">Scan logs</option>
          <option value="enrollments">Enrollment logs</option>
        </Select>
        <Select value={personId} onChange={(event) => setPersonId(event.target.value)}>
          <option value="all">All people</option>
          {people.items.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name}
            </option>
          ))}
        </Select>
        <Input
          type="date"
          value={fromDate}
          onChange={(event) => setFromDate(event.target.value)}
        />
        <Input
          placeholder="Filter operator email"
          value={operatorQuery}
          onChange={(event) => setOperatorQuery(event.target.value)}
        />
        {tab === "scans" ? (
          <Select
            value={resultFilter}
            onChange={(event) => setResultFilter(event.target.value as ScanResultType | "all")}
          >
            <option value="all">All results</option>
            <option value="match_found">Match found</option>
            <option value="no_match">No match</option>
            <option value="capture_invalid">Invalid capture</option>
            <option value="liveness_failed">Liveness failed</option>
          </Select>
        ) : (
          <div />
        )}
      </CardContent>
    </Card>
  );
}
