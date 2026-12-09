import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseConnection } from "./config";

export function publicDatabase() {
  const config = supabaseConnection();
  return config ? createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) : null;
}

export const authenticatedDatabase = cache(async function authenticatedDatabase() {
  const config = supabaseConnection();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (updates) => {
        try {
          for (const { name, value, options } of updates) jar.set(name, value, options);
        } catch {
          // Read-only Server Components receive refreshed cookies from proxy.ts.
        }
      },
    },
  });
});

export const authenticatedUser = cache(async function authenticatedUser() {
  const db = await authenticatedDatabase();
  if (!db) return null;
  const { data } = await db.auth.getUser();
  return data.user;
});

export function serviceDatabase() {
  const config = supabaseConnection();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!config || !secret) throw new Error("Missing Supabase server configuration.");
  return createClient(config.url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
