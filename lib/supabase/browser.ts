'use client';
import {createBrowserClient} from '@supabase/ssr';
import type {Config} from '../config';

export function createClient({url, key}: Config) {
  return createBrowserClient(url, key, {auth: {detectSessionInUrl: false}});
}
