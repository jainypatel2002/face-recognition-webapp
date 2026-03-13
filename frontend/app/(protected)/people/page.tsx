"use client";

import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/layout/auth-provider";
import { PersonListCard } from "@/components/people/person-list-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiClient } from "@/lib/api";
import type { PeopleResponse, PersonStatus } from "@/lib/types";

export default function PeoplePage() {
  const { user } = useAuth();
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
          {user?.role === "admin" ? (
            <Link href="/enroll">
              <Button>
                <UserPlus className="mr-2 h-4 w-4" />
                Enroll person
              </Button>
            </Link>
          ) : null}
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_180px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-11"
              placeholder="Search name, nickname, or custom ID"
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
          <PersonListCard key={person.id} person={person} />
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
