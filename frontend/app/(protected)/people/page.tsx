"use client";

import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiClient } from "@/lib/api";
import type { PeopleResponse, PersonStatus } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default function PeoplePage() {
  const [items, setItems] = useState<PeopleResponse>({ items: [], total: 0 });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<PersonStatus | "all">("all");

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (status !== "all") params.set("status", status);
    apiClient
      .get<PeopleResponse>(`/people?${params.toString()}`)
      .then(setItems)
      .catch(() => setItems({ items: [], total: 0 }));
  }, [query, status]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
              People
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-foreground">Manage enrolled people</h1>
          </div>
          <Link href="/enroll">
            <Button>
              <UserPlus className="mr-2 h-4 w-4" />
              Enroll person
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_180px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-11"
              placeholder="Search name, nickname, or reference code"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value as PersonStatus | "all")}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </Select>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.items.map((person) => (
          <Link key={person.id} href={`/people/${person.id}`}>
            <Card className="h-full transition hover:-translate-y-0.5 hover:border-primary/40">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-foreground">{person.full_name}</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {person.nickname || person.reference_code || "No secondary label"}
                  </p>
                </div>
                <Badge tone={person.status === "active" ? "success" : person.status === "inactive" ? "warning" : "neutral"}>
                  {person.status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-muted px-4 py-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Images</p>
                    <p className="mt-2 text-xl font-semibold text-foreground">{person.enrollment_count}</p>
                  </div>
                  <div className="rounded-2xl bg-muted px-4 py-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Embeddings</p>
                    <p className="mt-2 text-xl font-semibold text-foreground">{person.embedding_count}</p>
                  </div>
                </div>
                <p className="text-sm text-slate-500">Created {formatDateTime(person.created_at)}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {items.items.length === 0 ? (
        <Card>
          <CardContent className="flex min-h-44 flex-col items-center justify-center text-center">
            <Users className="h-8 w-8 text-slate-400" />
            <p className="mt-4 text-lg font-semibold text-foreground">No people found</p>
            <p className="mt-2 text-sm text-slate-500">
              Adjust the filters or start a new enrollment.
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

