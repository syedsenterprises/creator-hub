"use client";

import { useEffect, useState } from "react";

export function useQuery() {
  const [query, setQuery] = useState<Record<string, string>>({});
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const value: Record<string, string> = {};
    params.forEach((entry, key) => {
      value[key] = entry;
    });
    setQuery(value);
  }, []);
  return query;
}
